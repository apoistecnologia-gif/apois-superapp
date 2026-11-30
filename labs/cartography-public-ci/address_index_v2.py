"""Isolated v2 search benchmark. Not the live v1 schema or a ride catalog.
Input: osmium export GeoJSON sequence with @type and @id. All candidates
retain original OSM identity; no synthetic address number or municipality.
"""
import argparse, collections, io, json, math, pathlib, re, sqlite3, unicodedata

BBOX=(-46.8,-18.6,-34.5,-1.0)
SHA="edd896e13cbafb17b11c589e8d72249e66e7ea6618db4cd54d1a655629decfcf"
UF={"Alagoas":"AL","Bahia":"BA","Ceará":"CE","Maranhão":"MA","Paraíba":"PB","Pernambuco":"PE","Piauí":"PI","Rio Grande do Norte":"RN","Sergipe":"SE"}
CATEGORY={"hospital":"hospital","clinic":"clínica","doctors":"consultório","pharmacy":"farmácia","school":"escola","kindergarten":"creche","university":"universidade","fuel":"posto de combustível","restaurant":"restaurante","fast_food":"lanchonete","cafe":"café","supermarket":"supermercado","convenience":"mercado","bakery":"padaria","hotel":"hotel","bank":"banco","police":"delegacia","bus_station":"rodoviária"}
PLACE={"city","town","village","hamlet","suburb","neighbourhood","quarter","locality"}
POI_KEYS=("amenity","shop","healthcare","tourism","office","leisure")
MAX_ROWS=5_000_000

def clean(v):
    if not isinstance(v,str): return ""
    t=" ".join(unicodedata.normalize("NFC",v).split())
    return t if len(t)<=160 and not any(unicodedata.category(c).startswith("C") for c in t) else ""
def norm(v):
    return "".join(c for c in unicodedata.normalize("NFD",clean(v).casefold()) if not unicodedata.combining(c))
def features(path):
    with open(path,encoding="utf-8") as f:
        for line in f:
            if line.strip("\x1e\r\n "): yield json.loads(line.lstrip("\x1e"))
def coords(p):
    return math.isfinite(p.x) and math.isfinite(p.y) and BBOX[0]<=p.x<=BBOX[2] and BBOX[1]<=p.y<=BBOX[3]
def tags(f): return f.get("properties") or {}
def geom(f):
    from shapely.geometry import shape
    try:
        g=shape(f["geometry"])
        return g if not g.is_empty else None
    except (ValueError,TypeError,KeyError): return None
def state_code(v):
    t=clean(v)
    if t.startswith("BR-"): t=t[3:]
    return t if t in UF.values() else next((uf for name,uf in UF.items() if norm(name)==norm(t)),"")
class Boundaries:
    def __init__(self,features):
        from shapely.strtree import STRtree
        self.geoms=[]; self.meta=[]; self.skipped=0
        for f in features:
            t=tags(f)
            if t.get("boundary")!="administrative" or t.get("admin_level") not in ("4","8"):continue
            name=clean(t.get("name"))
            if not name:continue
            g=geom(f)
            if g is None or g.geom_type not in ("Polygon","MultiPolygon") or not g.is_valid:
                self.skipped+=1;continue
            level=t["admin_level"]
            uf=state_code(t.get("ISO3166-2")) or (state_code(name) if level=="4" else "")
            self.geoms.append(g);self.meta.append((level,name,uf))
        self.tree=STRtree(self.geoms)
    def context(self,p):
        # STRtree returns indices with Shapely 2.x. Do not infer the nearest
        # municipality when geometry is missing or conflicting.
        results=[self.meta[int(i)] for i in self.tree.query(p,predicate="within")]
        cities={name for level,name,_ in results if level=="8"}
        states={uf for level,_,uf in results if level=="4" and uf}
        return (next(iter(cities)) if len(cities)==1 else "",next(iter(states)) if len(states)==1 else "")
def rows(f,boundaries):
    t=tags(f);typ=t.get("@type");oid=t.get("@id")
    if typ not in ("node","way","relation") or not isinstance(oid,int) or oid<=0:return
    name=clean(t.get("name"));street=clean(t.get("addr:street")) or clean(t.get("addr:place"))
    number=clean(t.get("addr:housenumber"));postcode=clean(t.get("addr:postcode"))
    postcode_digits=re.sub(r"\D","",postcode) if re.fullmatch(r"\d{5}-?\d{3}",postcode) else ""
    entries=[]
    g=geom(f)
    if g is None:return
    gt=g.geom_type
    if typ=="way" and name and t.get("highway") not in (None,"construction","proposed") and gt=="LineString":
        entries.append(("street",name,name,""))
    if gt in ("Point","Polygon","MultiPolygon"):
        if street and number:entries.append(("address",street+", "+number,street,number))
        if name and t.get("place") in PLACE:entries.append(("place",name,"",""))
        raw=next((clean(t.get(k)) for k in POI_KEYS if clean(t.get(k)) and t.get(k) not in ("yes","no")),"")
        if raw and name:entries.append(("poi",name,street,number))
    if not entries:return
    p=g if gt=="Point" else g.interpolate(0.5,normalized=True) if gt=="LineString" else g.representative_point()
    if not coords(p):return
    admin_city,admin_uf=boundaries.context(p)
    explicit_city=clean(t.get("addr:city"));explicit_uf=state_code(t.get("addr:state"))
    # A contradictory explicit tag is not silently replaced by spatial assignment.
    city="" if explicit_city and admin_city and norm(explicit_city)!=norm(admin_city) else explicit_city or admin_city
    uf="" if explicit_uf and admin_uf and explicit_uf!=admin_uf else explicit_uf or admin_uf
    if not city and t.get("place") in ("city","town") and name and not admin_city and not explicit_city:city=name
    neighborhood=clean(t.get("addr:suburb")) or clean(t.get("addr:neighbourhood"))
    for kind,label,road,house in entries:
        cat=CATEGORY.get(raw,raw.replace("_"," ")) if kind=="poi" else ""
        place_type=t.get("place","") if kind=="place" else ""
        yield (typ,str(oid),kind,label,road,house,city,uf,neighborhood,postcode_digits,cat,p.y,p.x,gt,place_type)
SCHEMA="""
PRAGMA journal_mode=DELETE;
PRAGMA temp_store=FILE;
CREATE TABLE candidate(rowid INTEGER PRIMARY KEY,osm_type TEXT,osm_id TEXT,kind TEXT,
 label TEXT,street TEXT,house_number TEXT,city TEXT,uf TEXT,neighborhood TEXT,postcode TEXT,category TEXT,
 lat REAL,lng REAL,geometry TEXT,place_type TEXT NOT NULL DEFAULT '',UNIQUE(osm_type,osm_id,kind));
CREATE VIRTUAL TABLE search USING fts5(label,street,city,uf,neighborhood,postcode,category,content='candidate',content_rowid='rowid',tokenize='unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE search_vocab USING fts5vocab(search,'row');
CREATE INDEX postcode_idx ON candidate(postcode);
CREATE TABLE provenance(key TEXT PRIMARY KEY,value TEXT NOT NULL);
"""
def build(path,db):
    b=Boundaries(features(path))
    db.executescript(SCHEMA)
    sql="INSERT OR IGNORE INTO candidate(osm_type,osm_id,kind,label,street,house_number,city,uf,neighborhood,postcode,category,lat,lng,geometry,place_type) VALUES("+",".join("?" for _ in range(15))+")"
    batch=[]; n=0
    for f in features(path):
        for row in rows(f,b):
            batch.append(row);n+=1
            if n>MAX_ROWS:raise ValueError("candidate capacity exceeded")
            if len(batch)>=2000:db.executemany(sql,batch);batch.clear()
    db.executemany(sql,batch)
    db.execute("INSERT INTO search(search) VALUES('rebuild')")
    db.executemany("INSERT INTO provenance VALUES(?,?)",[("source","OSM_PBF"),("extract_sha256",SHA),("license","ODbL-1.0"),("attribution","© OpenStreetMap contributors"),("status","isolated_v2_candidate_not_authorized")])
    db.commit()
    assert db.execute("PRAGMA integrity_check").fetchone()==("ok",)
    db.execute("INSERT INTO search(search,rank) VALUES('integrity-check',1)");db.commit()
    return {"boundaries":len(b.geoms),"invalid_boundaries_skipped":b.skipped,"counts":dict(db.execute("SELECT kind,count(*) FROM candidate GROUP BY kind")),"with_city":db.execute("SELECT count(*) FROM candidate WHERE city<>''").fetchone()[0],"with_uf":db.execute("SELECT count(*) FROM candidate WHERE uf<>''").fetchone()[0]}
def edit_distance(a,b,maximum):
    # Bounded Levenshtein distance; no unbounded fuzzy scan.
    if abs(len(a)-len(b))>maximum:return maximum+1
    prev=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        cur=[i]
        for j,y in enumerate(b,1):
            cur.append(min(cur[-1]+1,prev[j]+1,prev[j-1]+(x!=y)))
        if min(cur)>maximum:return maximum+1
        prev=cur
    return prev[-1]

def corrected_tokens(db,words):
    # Only one misspelled alphabetic token per request; never edit a house
    # number, CEP, short abbreviation or UF. Prefix-constrained vocabulary
    # scan, capped at 128 terms and 4 alternatives per query.
    candidates=[]
    for i,word in enumerate(words):
        if len(word)<5 or len(word)>40 or not word.isalpha():continue
        if db.execute("SELECT 1 FROM search_vocab WHERE term=? LIMIT 1",(word,)).fetchone():continue
        prefix=word[:2]
        possible=db.execute("SELECT term,doc FROM search_vocab WHERE term>=? AND term<? ORDER BY term LIMIT 128",(prefix,prefix+"\uffff")).fetchall()
        maximum=1 if len(word)<9 else 2
        for term,doc in possible:
            if not term.isalpha():continue
            d=edit_distance(word,term,maximum)
            if d<=maximum:candidates.append((d,-doc,term,i))
    for _,_,term,i in sorted(candidates)[:4]:
        yield words[:i]+[term]+words[i+1:]

def fts_rows(db,words,bias=None):
    # A numeric final token must be exact: 12 is not 120 or 123.
    expression=" AND ".join('"'+w+'"' + ("*" if i==len(words)-1 and w.isalpha() else "") for i,w in enumerate(words))
    sql="SELECT c.*,bm25(search,8,4,3,3,2,4,2) AS relevance FROM search s JOIN candidate c ON c.rowid=s.rowid WHERE search MATCH ?"
    order=" ORDER BY relevance,c.rowid LIMIT 300"
    global_rows=db.execute(sql+order,(expression,)).fetchall()
    if not bias:return global_rows
    lat,lng=bias
    # Local candidates must enter the shortlist before the global LIMIT.
    # Keep global candidates as well: a bias is not a geographic restriction.
    delta_lat=0.36
    delta_lng=delta_lat/max(0.8,math.cos(math.radians(lat)))
    local_rows=db.execute(sql+" AND c.lat BETWEEN ? AND ? AND c.lng BETWEEN ? AND ?"+order,(expression,lat-delta_lat,lat+delta_lat,lng-delta_lng,lng+delta_lng)).fetchall()
    return list({r["rowid"]:r for r in global_rows+local_rows}.values())

def query(db,text,limit=20,bias=None):
    if not isinstance(text,str) or len(text)>120 or type(limit)!=int or not 1<=limit<=20:return []
    if bias is not None and (not isinstance(bias,(tuple,list)) or len(bias)!=2 or any(type(v) not in (int,float) or not math.isfinite(v) for v in bias) or not (BBOX[1]<=bias[0]<=BBOX[3] and BBOX[0]<=bias[1]<=BBOX[2])):return []
    q=norm(text)
    m=re.match(r"^(r|av|rod|trav|tv|al)\.?\s+(.+)$",q)
    if m:q={"r":"rua","av":"avenida","rod":"rodovia","trav":"travessa","tv":"travessa","al":"alameda"}[m[1]]+" "+m[2]
    words=re.findall(r"[^\W_]+",q)
    if not 1<=len(words)<=12 or sum(map(len,words))<3:return []
    db.row_factory=sqlite3.Row
    if re.fullmatch(r"\d{5}-?\d{3}",q):
        records=db.execute("SELECT *,0 AS relevance FROM candidate WHERE postcode=? LIMIT 300",(re.sub(r"\D","",q),)).fetchall()
    else:
        records=fts_rows(db,words,bias)
        if not records:
            # Keep real returned labels and identities; no fabricated addresses.
            for alternative in corrected_tokens(db,words):
                records=fts_rows(db,alternative,bias)
                if records:break
    def dist(r):
        if not bias:return 0
        lat,lng=bias;rad=math.pi/180
        a=math.sin((r["lat"]-lat)*rad/2)**2+math.cos(lat*rad)*math.cos(r["lat"]*rad)*math.sin((r["lng"]-lng)*rad/2)**2
        return 12742000*math.asin(math.sqrt(min(1,max(0,a))))
    def rank(r):
        label=norm(r["label"]);city=norm(r["city"]);uf=norm(r["uf"])
        # Exact city/state-qualified labels rank before broad textual matches.
        qualified={" ".join(t for t in (label,city,uf) if t)," ".join(t for t in (label,uf) if t)," ".join(t for t in (label,city) if t)}
        exact=0 if label==q or " ".join(words) in qualified else 1 if label.startswith(q+" ") else 2
        # A bare municipality name must not put a homonymous hamlet ahead of
        # its actual city/town. Preserve every distinct candidate and its type.
        settlement_rank={"city":0,"town":0,"village":1,"suburb":2,"neighbourhood":2,"quarter":2,"hamlet":3,"locality":4}
        place_rank=settlement_rank.get(r["place_type"],5) if r["kind"]=="place" and label==q else 0
        return (exact,place_rank,not bool(r["city"] and r["uf"]),dist(r),r["relevance"],r["rowid"])
    found=[]; groups=collections.defaultdict(list)
    for r in sorted(records,key=rank):
        # Group only road segments with verified municipality, state, street
        # and neighbourhood context; never collapse numbered addresses.
        key=(norm(r["label"]),norm(r["city"]),r["uf"],norm(r["neighborhood"]))
        if r["kind"]=="street" and r["city"] and r["uf"]:
            if any(abs(r["lat"]-p[0])<0.002 and abs(r["lng"]-p[1])<0.002 for p in groups[key]):continue
            groups[key].append((r["lat"],r["lng"]))
        item={k:r[k] for k in ("osm_type","osm_id","kind","label","street","house_number","city","uf","neighborhood","postcode","category","lat","lng","geometry","place_type")}
        item.update(candidate=True,eligible_for_ride=False,requires_confirmation=True)
        found.append(item)
        if len(found)==limit:break
    return found
def benchmark(db):
    results={}
    for q in ("Petrolina","Juazeiro","Picos","Itainópolis","Hospital Petrolina","Farmácia Picos","Supermercado Juazeiro","Escola Itainópolis","Posto Petrolina","Restaurante Picos"):
        r=query(db,q)
        results[q]={"count_top20":len(r),"with_municipality":sum(bool(x["city"]) for x in r),"with_state":sum(bool(x["uf"]) for x in r),"all_unconfirmed":all(x["requires_confirmation"] and not x["eligible_for_ride"] for x in r)}
    return results
def search_self_test():
    # Synthetic rows only: run without Shapely or the PBF. Verify ranking,
    # bounded FTS, abbreviations, CEP, typo tolerance and real identity.
    with sqlite3.connect(":memory:") as db:
        db.executescript(SCHEMA)
        rows=[
          ("way","1","street","Rua Exemplo","Rua Exemplo","","Município Alfa","PE","","","",-9.4,-40.5,"LineString"),
          ("way","2","street","Rua Exemplo","Rua Exemplo","","Município Alfa","PE","","","",-9.4001,-40.5001,"LineString"),
          ("way","3","street","Rua Exemplo","Rua Exemplo","","Município Beta","PI","","","",-7.08,-41.46,"LineString"),
          ("node","4","address","Rua Exemplo, 12","Rua Exemplo","12","Município Alfa","PE","","12345678","",-9.4,-40.5,"Point"),
          ("node","5","poi","Farmácia Exemplo","","","Município Alfa","PE","","","farmácia",-9.4,-40.5,"Point"),
          ("node","6","place","Município Alfa","","","Município Alfa","PE","","","",-9.4,-40.5,"Point"),
          ("node","7","address","Rua Exemplo, 120","Rua Exemplo","120","Município Alfa","PE","","12345679","",-9.4,-40.5,"Point"),
        ]
        db.executemany("INSERT INTO candidate(osm_type,osm_id,kind,label,street,house_number,city,uf,neighborhood,postcode,category,lat,lng,geometry) VALUES("+",".join("?" for _ in range(14))+")",rows)
        db.execute("UPDATE candidate SET place_type='city' WHERE osm_id='6'")
        db.execute("INSERT INTO candidate(osm_type,osm_id,kind,label,street,house_number,city,uf,neighborhood,postcode,category,lat,lng,geometry,place_type) VALUES("+",".join("?" for _ in range(15))+")",("node","8","place","Município Alfa","","","Município Beta","PI","","","",-7.08,-41.46,"Point","hamlet"))
        db.execute("INSERT INTO search(search) VALUES('rebuild')")
        assert query(db,"Município Alfa",bias=(-7.08,-41.46))[0]["osm_id"]=="6"
        assert query(db,"Município Alfa PE")[0]["osm_id"]=="6"
        assert query(db,"Município Alfa PI")[0]["osm_id"]=="8"
        assert query(db,"Farmacia Exemplo")[0]["osm_id"]=="5"
        assert query(db,"Farmaca Exemplo")[0]["osm_id"]=="5"
        assert query(db,"R. Exemplo 12")[0]["osm_id"]=="4"
        assert not query(db,"Rua Exemplo 13")
        assert [r["osm_id"] for r in query(db,"Rua Exemplo 12")]==["4"]
        assert [r["osm_id"] for r in query(db,"Rua Exemplo 120")]==["7"]
        assert query(db,"12345-678")[0]["osm_id"]=="4"
        assert query(db,"12345-679")[0]["osm_id"]=="7"
        assert not query(db,"12345-677")
        streets=[r for r in query(db,"Rua Exemplo",bias=(-7.08,-41.46)) if r["kind"]=="street"]
        assert [r["osm_id"] for r in streets]==["3","1"],streets
        assert all(r["candidate"] and not r["eligible_for_ride"] and r["requires_confirmation"] for r in streets)
        assert query(db,"Municipio Alfa")[0]["kind"]=="place"
        assert not query(db,"*") and not query(db,"Rua Exemplo",bias=(91,0))
        # More than 300 identical candidates: the remote exact matches must
        # not starve the nearby one merely because it has a larger rowid.
        db.executemany("INSERT INTO candidate(osm_type,osm_id,kind,label,street,house_number,city,uf,neighborhood,postcode,category,lat,lng,geometry) VALUES("+",".join("?" for _ in range(14))+")",[("node",str(1000+i),"poi","Mercado Repetido","","","Município Alfa","PE","","","mercado",-9.4,-40.5,"Point") for i in range(320)])
        db.execute("INSERT INTO candidate(osm_type,osm_id,kind,label,street,house_number,city,uf,neighborhood,postcode,category,lat,lng,geometry) VALUES("+",".join("?" for _ in range(14))+")",("node","9999","poi","Mercado Repetido","","","Município Beta","PI","","","mercado",-7.08,-41.46,"Point"))
        db.execute("INSERT INTO search(search) VALUES('rebuild')")
        assert query(db,"Mercado Repetido",bias=(-7.08,-41.46))[0]["osm_id"]=="9999"
        query(db,'x" OR * --')
        print("V2_OFFLINE_FTS_ABBREVIATIONS_TYPO_CEP_HOMONYMS_OK")

def self_test():
    import tempfile
    def f(t,g):return {"type":"Feature","properties":t,"geometry":g}
    poly={"type":"Polygon","coordinates":[[[-41,-10],[-40,-10],[-40,-9],[-41,-9],[-41,-10]]]}
    fixture=[f({"@type":"relation","@id":1,"boundary":"administrative","admin_level":"4","name":"Pernambuco","ISO3166-2":"BR-PE"},poly),
      f({"@type":"relation","@id":2,"boundary":"administrative","admin_level":"8","name":"Petrolina"},poly),
      f({"@type":"way","@id":99,"highway":"residential","name":"Rua Exemplo Norte"},{"type":"LineString","coordinates":[[-40.5,-9.4],[-40.49,-9.4]]}),
      f({"@type":"node","@id":99,"amenity":"pharmacy","name":"Farmácia Exemplo","addr:street":"Rua Exemplo Norte","addr:housenumber":"12","addr:postcode":"12345-678"},{"type":"Point","coordinates":[-40.5,-9.4]})]
    with tempfile.TemporaryDirectory() as d:
        p=pathlib.Path(d)/"fixture.geojsonseq"
        p.write_text("".join("\x1e"+json.dumps(x)+"\n" for x in fixture))
        with sqlite3.connect(":memory:") as db:
            report=build(p,db);assert report["counts"]=={"address":1,"poi":1,"street":1}
            rr=query(db,"R. Exemplo Norte");assert any(x["osm_type"]=="way" and x["kind"]=="street" and x["city"]=="Petrolina" and x["uf"]=="PE" for x in rr)
            assert query(db,"farmacia Petrolina")[0]["kind"]=="poi"
            assert query(db,"farmaca Petrolina")[0]["kind"]=="poi"
            assert query(db,"Rua Exemplo Norte 12")[0]["kind"]=="address"
            assert not query(db,"Rua Exemplo Norte 13")
            assert not query(db,"Petrolina",bias=(float("nan"),-40.5))
            assert edit_distance("farmaca","farmacia",1)==1
            assert edit_distance("12345","12346",1)==1
            assert all(x["postcode"]=="12345678" for x in query(db,"12345-678"))
            assert all(not x["eligible_for_ride"] for x in rr)
            assert not query(db,"") and not query(db,"*")
            query(db,'x" OR * --')
    print("V2_SYNTHETIC_STREET_POI_CEP_ADMIN_CONTRACT_OK")
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--self-test",action="store_true");p.add_argument("--search-self-test",action="store_true");p.add_argument("--features",type=pathlib.Path);p.add_argument("--index",type=pathlib.Path);p.add_argument("--report",type=pathlib.Path);a=p.parse_args()
    if a.search_self_test:search_self_test()
    elif a.self_test:search_self_test();self_test()
    else:
        if not all((a.features,a.index,a.report)) or a.index.exists():raise ValueError("new candidate output required")
        with sqlite3.connect(a.index) as db:
            report=build(a.features,db)
            report["queries"]=benchmark(db)
        report["index_bytes"]=a.index.stat().st_size
        a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
        print(json.dumps(report,ensure_ascii=False,indent=2))
        assert all(report["counts"].get(k,0)>0 for k in ("street","address","poi","place"))
        assert report["boundaries"]>0 and report["with_uf"]>0 and report["with_city"]>0
        print("V2_REAL_PINNED_OSM_CANDIDATE_BENCHMARK_OK_NOT_DEPLOYED")
