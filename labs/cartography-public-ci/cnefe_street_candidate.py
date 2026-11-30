#!/usr/bin/env python3
"""Disposable CNEFE street-level candidate. Never persist individual addresses.
This is not OSM, not an address-point geocoder, and not authorized for service.
"""
import argparse, collections, csv, hashlib, io, json, math, pathlib, re, sqlite3, zipfile
from probe_ibge_cnefe import CITIES, FIELDS, MAX_ZIP, MAX_CSV, norm, read_url, url_for, require

PINNED={
"2611101":"0426bd37678cde46d5a9c24f01dab8037abd423d54d99f8abbb8770267f64684",
"2918407":"28e13cca9a58627f30ae6a72f3efa83723d57236a8da11e3cc4c9be1f4fa31b4",
"2208007":"9b5c2b8d5cebe439a8ebf3188fc8af034fa7a1b61c409c7f4b60bcf32f0913b0",
"2205003":"c5675888d779d3acdfd2d9fcbca1f5a27e12d4289d997a3ba188bd22fef90f6f"}
MIN_DISTINCT_POINTS=5
SOURCE="IBGE_CNEFE_2022"
SCHEMA="""
CREATE TABLE street(
 id TEXT PRIMARY KEY, municipality_code TEXT NOT NULL, municipality TEXT NOT NULL, uf TEXT NOT NULL,
 label TEXT NOT NULL, locality TEXT NOT NULL, postcode TEXT NOT NULL,
 lat REAL NOT NULL, lng REAL NOT NULL, observations INTEGER NOT NULL,
 source TEXT NOT NULL CHECK(source='IBGE_CNEFE_2022'),
 CHECK(observations>=5), CHECK(length(postcode)=0 OR length(postcode)=8));
CREATE VIRTUAL TABLE fts USING fts5(id UNINDEXED,label,locality,municipality,uf,postcode,tokenize='unicode61 remove_diacritics 2');
CREATE INDEX cep_idx ON street(postcode);
CREATE INDEX municipality_label_idx ON street(municipality_code,label);
CREATE TABLE street_alias(
 municipality_code TEXT NOT NULL, compact TEXT NOT NULL, kind TEXT NOT NULL,
 label_key TEXT NOT NULL, label TEXT NOT NULL,
 PRIMARY KEY(municipality_code,compact,kind,label_key,label));
CREATE INDEX street_alias_prefix_idx ON street_alias(municipality_code,compact);
"""
def clean(v):
    v=" ".join((v or "").split())
    return v if 0<len(v)<=160 and not any(ord(c)<32 or ord(c)==127 for c in v) else ""
def rows_from_zip(data):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        files=[f for f in z.infolist() if not f.is_dir() and f.filename.lower().endswith(".csv")]
        require(len(files)==1 and files[0].file_size<=MAX_CSV,"unexpected archive")
        with z.open(files[0]) as f:
            head=f.read(4096);f.seek(0)
            try:head.decode("utf8");enc="utf-8-sig"
            except UnicodeDecodeError:enc="latin-1"
            with io.TextIOWrapper(f,encoding=enc,newline="") as t:
                rows=csv.DictReader(t,delimiter=";")
                require(FIELDS<=set(rows.fieldnames or []),"CNEFE schema drift")
                yield from rows
def aggregate(rows,code):
    # Store only deduplicated, temporary spatial bins and public street labels.
    # No names of people, house numbers, complements, use/type, raw identifiers,
    # individual point records, or cross-linking to passenger data.
    groups={};stats=collections.Counter();uf=CITIES[code][0].split("_")[1];city=CITIES[code][1]
    for r in rows:
        require(r["COD_MUNICIPIO"].strip()==code,"municipality mismatch")
        stats["source_rows"]+=1
        if r["NV_GEO_COORD"].strip()!="1":continue
        name=clean(r["NOM_SEGLOGR"]);kind=clean(r["NOM_TIPO_SEGLOGR"]);title=clean(r["NOM_TITULO_SEGLOGR"])
        if not name or norm(name) in ("sem denominacao","sem nome","s/n"):continue
        label=clean(" ".join(x for x in (kind,title,name) if x))
        if not label:continue
        locality=clean(r["DSC_LOCALIDADE"])
        cep=r["CEP"].strip()
        if not re.fullmatch(r"\d{8}",cep) or cep=="00000000":cep=""
        try:y=float(r["LATITUDE"].replace(",","."));x=float(r["LONGITUDE"].replace(",","."))
        except (ValueError,AttributeError):continue
        if not(math.isfinite(y) and math.isfinite(x) and -18.6<=y<=-1 and -46.8<=x<=-34.5):continue
        # ~1 km grouping and ~11 m distinct bins; repeated flats at same
        # location never inflate the distinct-location threshold.
        fine=(round(y*10000),round(x*10000))
        key=(norm(label),norm(locality),cep,math.floor(y*100),math.floor(x*100))
        if key not in groups:groups[key]=[label,locality,set()]
        groups[key][2].add(fine)
        stats["valid_original_named_rows"]+=1
    for key,(label,locality,points) in sorted(groups.items()):
        if len(points)<MIN_DISTINCT_POINTS:continue
        # Approximate cluster center, rounded to ~100m. Do not represent it
        # as a measured individual address, street geometry, or pickup point.
        lat=round(sum(p[0] for p in points)/len(points)/10000,3)
        lng=round(sum(p[1] for p in points)/len(points)/10000,3)
        ident="cnefe2022:street:"+hashlib.sha256(json.dumps([code,*key],ensure_ascii=False).encode()).hexdigest()[:32]
        yield (ident,code,city,uf,label,locality,key[2],lat,lng,len(points),SOURCE)
        stats["retained_clusters"]+=1
def build(db,code,rows):
    db.executemany("INSERT INTO street VALUES(?,?,?,?,?,?,?,?,?,?,?)",aggregate(rows,code))
STREET_TYPES={"rua","avenida","rodovia","travessa","alameda","praca","estrada","ladeira"}
def compact_alias(value):
    words=norm(value).split()
    kind=words.pop(0) if words and words[0] in STREET_TYPES else ""
    if not words or not all(w.isalpha() for w in words):return kind,""
    compact="".join(words)
    return kind,compact if 5<=len(compact)<=60 else ""
def one_edit(a,b):
    if a==b:return 0
    if abs(len(a)-len(b))>1:return 2
    if len(a)==len(b):return min(2,sum(x!=y for x,y in zip(a,b)))
    if len(a)>len(b):a,b=b,a
    i=0
    while i<len(a) and a[i]==b[i]:i+=1
    return 1 if a[i:]==b[i+1:] else 2
def recover_street(db,q,municipality,limit):
    # Only a known, explicitly supplied municipality can enable recovery.
    # Never edit numbers/CEP or choose arbitrarily among distinct street names.
    if municipality not in CITIES:return []
    kind,compact=compact_alias(q)
    if not compact:return []
    prefix=compact[:2]
    rows=db.execute("""SELECT compact,kind,label_key,label FROM street_alias
        WHERE municipality_code=? AND compact>=? AND compact<?
        AND length(compact) BETWEEN ? AND ?
        AND (?='' OR kind=?) ORDER BY compact,kind,label_key,label LIMIT 129""",
        (municipality,prefix,prefix+"\uffff",len(compact)-1,len(compact)+1,kind,kind)).fetchall()
    if len(rows)>128:return []
    matches=[(one_edit(compact,r["compact"]),r) for r in rows]
    matches=[(d,r) for d,r in matches if d<=1]
    if not matches:return []
    best=min(d for d,_ in matches)
    labels={r["label_key"] for d,r in matches if d==best}
    if len(labels)!=1:return []
    originals=sorted({r["label"] for d,r in matches if d==best})
    placeholders=",".join("?" for _ in originals)
    return db.execute("SELECT * FROM street WHERE municipality_code=? AND label IN ("+placeholders+") ORDER BY observations DESC,id LIMIT ?",(municipality,*originals,limit)).fetchall()
def finish(db):
    db.execute("INSERT INTO fts SELECT id,label,locality,municipality,uf,postcode FROM street")
    for code,label in db.execute("SELECT DISTINCT municipality_code,label FROM street").fetchall():
        kind,compact=compact_alias(label)
        if compact:db.execute("INSERT OR IGNORE INTO street_alias VALUES(?,?,?,?,?)",(code,compact,kind,norm(label),label))
    db.commit()
    require(db.execute("PRAGMA integrity_check").fetchone()==("ok",),"database integrity")
def search(db,q,limit=20,municipality=None):
    if not isinstance(q,str) or not 3<=len(q.strip())<=120 or type(limit)!=int or not 1<=limit<=20:return []
    if municipality is not None and municipality not in CITIES:return []
    q=norm(q)
    m=re.match(r"^(r|av|rod|trav|tv|al)\.?\s+(.+)$",q)
    if m:q={"r":"rua","av":"avenida","rod":"rodovia","trav":"travessa","tv":"travessa","al":"alameda"}[m[1]]+" "+m[2]
    db.row_factory=sqlite3.Row
    db.create_function("normalized_label",1,norm,deterministic=True)
    recovered=False
    city_filter=" AND s.municipality_code=?" if municipality else ""
    params=[municipality] if municipality else []
    if re.fullmatch(r"\d{5}-?\d{3}",q):
        rows=db.execute("SELECT s.* FROM street s WHERE s.postcode=?"+city_filter+" ORDER BY observations DESC,id LIMIT ?",[q.replace("-",""),*params,limit]).fetchall()
    else:
        words=re.findall(r"[^\W_]+",q)
        # This index intentionally cannot answer a house-number query.
        if not 1<=len(words)<=12 or any(any(c.isdigit() for c in w) for w in words):return []
        match=" AND ".join('"'+w+'"'+("*" if i==len(words)-1 else "") for i,w in enumerate(words))
        rows=db.execute("SELECT s.* FROM fts JOIN street s ON s.id=fts.id WHERE fts MATCH ?"+city_filter+" ORDER BY CASE WHEN normalized_label(s.label)=? THEN 0 ELSE 1 END,bm25(fts,0,8,3,4,2,2),observations DESC,s.id LIMIT ?",[match,*params,q,limit]).fetchall()
        if not rows and municipality is not None:
            rows=recover_street(db,q,municipality,limit)
            recovered=bool(rows)
    return [{"id":r["id"],"source":SOURCE,"kind":"street_cluster","label":r["label"],"municipality":r["municipality"],"uf":r["uf"],"locality":r["locality"],"postcode":r["postcode"],"lat":r["lat"],"lng":r["lng"],"precision":"approximate_street_cluster_2022","match_type":"recovered_street_name" if recovered else "indexed_search","candidate":True,"eligible_for_ride":False,"requires_confirmation":True} for r in rows]
def self_test():
    def row(y,x,**kw):
        r=dict.fromkeys(FIELDS,"");r.update(COD_MUNICIPIO="2611101",NOM_TIPO_SEGLOGR="RUA",NOM_SEGLOGR="EXEMPLO",DSC_LOCALIDADE="BAIRRO",CEP="12345678",LATITUDE=str(y),LONGITUDE=str(x),NV_GEO_COORD="1");r.update(kw);return r
    with sqlite3.connect(":memory:") as db:
        db.executescript(SCHEMA)
        fixture=[row(-9.401+i*.00015,-40.501) for i in range(6)]
        fixture += [row(-9.403,-40.503,NOM_SEGLOGR="REPETIDO")]*10
        fixture += [row(-9.403,-40.503,NOM_SEGLOGR="SEM DENOMINACAO")]*10
        fixture += [row(-9.401+i*.00015,-40.501,NOM_SEGLOGR="IMPRECISO",NV_GEO_COORD="2") for i in range(6)]
        build(db,"2611101",fixture);finish(db)
        assert db.execute("SELECT count(*) FROM street").fetchone()[0]==1
        r=search(db,"R. Exemplo Petrolina")
        assert len(r)==1 and r[0]["source"]==SOURCE and r[0]["id"].startswith("cnefe2022:street:")
        assert r[0]["eligible_for_ride"] is False and r[0]["requires_confirmation"]
        assert r[0]["precision"]=="approximate_street_cluster_2022"
        assert len(search(db,"12345-678"))==1 and not search(db,"12345-679")
        assert not search(db,"Rua Exemplo 12") and not search(db,"Rua Exemplo",municipality="2208007")
        assert not search(db,"*") and not search(db,"' OR 1=1")
    with sqlite3.connect(":memory:") as db:
        db.executescript(SCHEMA)
        fixture=[]
        for name in ("VILA NOVA","VILA NOVA SUL","PONTE ALFA","PONTE ALFO"):
            fixture.extend(row(-9.401+i*.00015,-40.501,NOM_SEGLOGR=name) for i in range(6))
        build(db,"2611101",fixture);finish(db)
        for q in ("Rua VilaNova","R. Vila Nva","Vilanva"):
            recovered=search(db,q,municipality="2611101")
            assert recovered and all(r["label"]=="RUA VILA NOVA" and r["match_type"]=="recovered_street_name" and not r["eligible_for_ride"] and r["requires_confirmation"] for r in recovered),q
        assert search(db,"Rua Vila Nova",municipality="2611101",limit=1)[0]["label"]=="RUA VILA NOVA"
        assert search(db,"Rua Vila Nova Sul",municipality="2611101",limit=1)[0]["label"]=="RUA VILA NOVA SUL"
        assert not search(db,"Rua VilaNova")
        assert not search(db,"Rua VilaNova",municipality="2208007")
        assert not search(db,"Rua VilaNova 12",municipality="2611101")
        assert not search(db,"Avenida VilaNova",municipality="2611101")
        assert not search(db,"Rua Ponte Alfx",municipality="2611101")
    print("CNEFE_STREET_CLUSTER_SYNTHETIC_PRIVACY_CONTRACT_OK")
    print("CNEFE_SCOPED_JOINED_AND_ONE_EDIT_RECOVERY_OK")
def benchmark(path):
    require(not path.exists(),"candidate must be new")
    with sqlite3.connect(path) as db:
        db.executescript(SCHEMA)
        for code in CITIES:
            data=read_url(url_for(code),MAX_ZIP)
            require(hashlib.sha256(data).hexdigest()==PINNED[code],"source hash changed: "+code)
            build(db,code,rows_from_zip(data))
            del data
            db.commit()
        finish(db)
        db.row_factory=sqlite3.Row
        results={}
        for code,(_,name) in CITIES.items():
            results[name]={"street_clusters":db.execute("SELECT count(*) FROM street WHERE municipality_code=?",(code,)).fetchone()[0],"distinct_labels":db.execute("SELECT count(DISTINCT label) FROM street WHERE municipality_code=?",(code,)).fetchone()[0]}
            require(results[name]["street_clusters"]>0,"missing municipality")
        # Only aggregate counters leave the disposable benchmark. Test real
        # public street names chosen deterministically from each city without
        # printing names, coordinates, postal codes or individual records.
        for code,(_,name) in CITIES.items():
            labels=db.execute("SELECT DISTINCT label FROM street WHERE municipality_code=? ORDER BY label",(code,)).fetchall()
            eligible=[r[0] for r in labels if compact_alias(r[0])[1] and len(norm(r[0]).split())>=3]
            selected=eligible[::max(1,len(eligible)//100)][:100]
            stats={"sampled":len(selected),"exact_top_match":0,"joined_recovered":0,"one_edit_recovered":0,"incorrect_city":0}
            for label in selected:
                kind,compact=compact_alias(label)
                for mode,q in (("exact_top_match",label),("joined_recovered",kind+" "+compact),("one_edit_recovered",kind+" "+compact[:-1])):
                    matches=search(db,q,municipality=code)
                    require(all(r["municipality"]==name and not r["eligible_for_ride"] and r["requires_confirmation"] for r in matches),"unsafe candidate")
                    stats[mode]+=int(bool(matches) and norm(matches[0]["label"])==norm(label))
                    stats["incorrect_city"]+=sum(r["municipality"]!=name for r in matches)
                require(not search(db,label+" 999999",municipality=code),"invented house number")
            require(stats["incorrect_city"]==0 and stats["sampled"]>0,"invalid sample")
            require(stats["exact_top_match"]==stats["sampled"],"exact label ranking regression")
            results[name]["search_quality"]=stats
        print(json.dumps({"source":SOURCE,"municipalities":results,"database_bytes":path.stat().st_size,"individual_addresses_persisted":False,"deployment_authorized":False},ensure_ascii=False,sort_keys=True))
        print("CNEFE_REAL_FOUR_CITY_STREET_CANDIDATE_BENCHMARK_OK")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--index",type=pathlib.Path);a=p.parse_args()
    if a.self_test:self_test()
    else:require(a.index is not None,"temporary index required");benchmark(a.index)
