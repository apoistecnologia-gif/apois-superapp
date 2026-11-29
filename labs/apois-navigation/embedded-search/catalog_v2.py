"""Separate inactive Vale search candidate v2. No change to the pinned v1 or operational catalogue."""
import argparse, collections, hashlib, json, math, pathlib, re, subprocess, tempfile, xml.etree.ElementTree as ET
from catalog import clean, inside, key, MAX_NODES, MAX_ROWS, MAX_BYTES

EXTRACT="c50dd021ab11518b230c191bc9fa85f683c9b82810f605476532c16172f55238"
BOUNDS=(-40.80,-9.65,-40.20,-9.10)
ROADS={"motorway","trunk","primary","secondary","tertiary","unclassified","residential","living_street","service","road"}
PLACES={"city","town","village","hamlet","suburb","neighbourhood","quarter"}
POI_TAGS=("amenity","shop","tourism","leisure","healthcare","office","public_transport","aeroway")
ALIASES=("alt_name","official_name","loc_name","name:pt","name:pt-BR")
QUERIES=("Rua Raul Lins","Raulins","Rua Quinze","Cohab VI","João de Deus","José e Maria","Núcleo 4","N4","Hospital Universitário","Bodódromo","Aeroporto","Mercado do Produtor","Ilha do Fogo","Avenida da Integração","Avenida Cardoso de Sá","Avenida Adolfo Viana")

def aliases(tags,name):
    values={}
    for field in ALIASES:
        for value in (tags.get(field) or "").split(";"):
            value=clean(value)
            if value and key(value)!=key(name): values.setdefault(key(value),value)
    return list(values.values())[:16]

def read_xml_v2(path,bounds=BOUNDS):
    nodes,rows={},[]
    parser=ET.iterparse(path,events=("start","end"))
    _,root=next(parser)
    if root.tag!="osm":raise ValueError("invalid OSM root")
    def add(kind,source,osm_id,label,point,tags,number="",names=None):
        if not label or len(label)>240 or not inside(*point,bounds):return
        if len(rows)>=MAX_ROWS:raise ValueError("candidate count exceeds pilot capacity")
        rows.append({"id":f"{source}:{osm_id}:{kind}","kind":kind,"label":label,
            "lat":point[0],"lon":point[1],"number":number,
            "city":clean(tags.get("addr:city")),"neighborhood":clean(tags.get("addr:suburb")) or clean(tags.get("addr:neighbourhood")),
            "aliases":names or [],"geometry":"osm_node" if source=="node" else "osm_way_vertex",
            "requires_confirmation":True})
    for event,e in parser:
        if event!="end" or e.tag not in ("node","way","relation"):continue
        osm_id=int(e.attrib["id"])
        if osm_id<=0:raise ValueError("invalid source ID")
        tags={t.get("k"):t.get("v") for t in e.findall("tag")}
        name=clean(tags.get("name"));number=clean(tags.get("addr:housenumber"))
        street=clean(tags.get("addr:street")) or clean(tags.get("addr:place"))
        is_road=e.tag=="way" and name and tags.get("highway") in ROADS
        is_place=name and tags.get("place") in PLACES
        is_poi=name and any(clean(tags.get(k)) not in ("","no","disused","abandoned") for k in POI_TAGS)
        if e.tag=="node":
            point=(float(e.attrib["lat"]),float(e.attrib["lon"]))
            if not all(math.isfinite(v) for v in point) or len(nodes)>=MAX_NODES or osm_id in nodes:raise ValueError("node capacity, duplicate or invalid geometry")
            nodes[osm_id]=point
        elif e.tag=="way" and (is_road or is_place or is_poi or (number and street)):
            refs=[int(n.attrib["ref"]) for n in e.findall("nd")]
            if any(r not in nodes for r in refs):raise ValueError("missing referenced node")
            points=[nodes[r] for r in refs if inside(*nodes[r],bounds)]
            point=points[len(points)//2] if points else None
        else:point=None
        if point is not None:
            if number and street:add("address",e.tag,osm_id,f"{street}, {number}",point,tags,number)
            if is_road:add("street",e.tag,osm_id,name,point,tags,names=aliases(tags,name))
            if is_place:add("place",e.tag,osm_id,name,point,tags,names=aliases(tags,name))
            if is_poi and not is_place:add("poi",e.tag,osm_id,name,point,tags,names=aliases(tags,name))
        root.clear()
    if len({r["id"] for r in rows})!=len(rows):raise ValueError("duplicate candidate IDs")
    return sorted(rows,key=lambda r:r["id"])

# Explicit, region-reviewed spelling/suffix normalization. A neighborhood
# tag, an unknown municipality, or a different state's city is never a match.
CITY_VARIANTS={"petrolina":"petrolina","petrolina pe":"petrolina","juazeiro":"juazeiro","juazeiro ba":"juazeiro","sobradinho":"sobradinho","sobradinho ba":"sobradinho"}
def city_key(value):
    return CITY_VARIANTS.get(key(value),"") if isinstance(value,str) else ""
def search_v2(rows,query,limit=20,city=None):
    if not isinstance(query,str) or len(query)>120 or not isinstance(limit,int) or limit<1:return []
    q=key(query);terms=q.split()
    if len(q)<2 or not terms:return []
    citykey=city_key(city)
    if city is not None and not citykey:return []
    found=[]
    for row in rows:
        # A requested municipality must match explicit source metadata.
        # Never assign a municipality by nearest town or return unknown as exact.
        if citykey and city_key(row["city"])!=citykey:continue
        labels=[key(row["label"]),*[key(a) for a in row["aliases"]]]
        words=set(" ".join([*labels,key(row["city"]),key(row["neighborhood"])]).split())
        exact=q in labels
        numeric={t for t in terms if t.isdigit()}
        if numeric and not exact:
            if row["kind"]!="address" or not numeric<=set(key(row["number"]).split()):continue
        if not exact and not all(t in words or (not t.isdigit() and len(t)>=3 and any(w.startswith(t) for w in words)) for t in terms):continue
        rank=(0 if exact else 1,{"address":0,"poi":1,"place":2,"street":3}[row["kind"]],0 if row["geometry"]=="osm_node" else 1,row["label"],row["id"])
        found.append((rank,row))
    return [r for _,r in sorted(found,key=lambda x:x[0])[:min(limit,20)]]

def generate(extract,out):
    with extract.open("rb") as f:digest=hashlib.file_digest(f,"sha256").hexdigest()
    if digest!=EXTRACT:raise ValueError("OSM source differs from expected regional extract")
    with tempfile.TemporaryDirectory() as d:
        filtered=pathlib.Path(d)/"filtered.osm.pbf";xml=pathlib.Path(d)/"filtered.osm"
        tags=["w/highway","nw/addr:housenumber","nw/place",*["nw/"+k for k in POI_TAGS]]
        subprocess.run(["osmium","tags-filter",str(extract),*tags,"-o",str(filtered)],check=True,timeout=240)
        subprocess.run(["osmium","cat",str(filtered),"-f","osm","-o",str(xml)],check=True,timeout=240)
        rows=read_xml_v2(xml)
    counts=dict(collections.Counter(r["kind"] for r in rows))
    if not all(counts.get(k,0)>0 for k in ("street","place","poi")):raise ValueError("missing expected source categories")
    report={"schema":2,"active":False,"operational":False,"extract_sha256":digest,"rows":len(rows),"kinds":counts,
            "cityMissing":sum(not r["city"] for r in rows),"neighborhoodMissing":sum(not r["neighborhood"] for r in rows),
            "numberPresent":sum(bool(r["number"]) for r in rows),"numberContainsDigits":sum(bool(re.search(r"[0-9]",r["number"])) for r in rows),"numberWithoutDigits":sum(bool(r["number"]) and not re.search(r"[0-9]",r["number"]) for r in rows),"knownCityTags":dict(collections.Counter(city_key(r["city"]) or "unconfirmed" for r in rows)),"wayVertexRows":sum(r["geometry"]=="osm_way_vertex" for r in rows),
            "queries":[{"query":q,"results":len(search_v2(rows,q)),"kinds":dict(collections.Counter(r["kind"] for r in search_v2(rows,q)))} for q in QUERIES],
            "cityScopedQueries":[{"query":q,"city":city,"results":len(search_v2(rows,q,city=city))} for q in QUERIES for city in ("Petrolina","Juazeiro")],
            "limits":"Search results capped at 20. Explicit source tags only; no municipal polygon assignment, no verified entrances, no operational authority."}
    pack={"schema":2,"active":False,"extract_sha256":digest,"license":"ODbL-1.0","attribution":"© OpenStreetMap contributors","bounds":BOUNDS,"rows":rows}
    data=(json.dumps(pack,ensure_ascii=False,separators=(",",":"))+"\n").encode()
    if len(data)>MAX_BYTES:raise ValueError("catalog byte capacity exceeded")
    out.mkdir(parents=True,exist_ok=False)
    (out/"search-candidates-v2-inactive.json").write_bytes(data)
    report.update(bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
    (out/"search-report-v2.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print("APOIS_VALE_SEARCH_V2_INACTIVE",json.dumps(report,ensure_ascii=False))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("extract",type=pathlib.Path);p.add_argument("out",type=pathlib.Path)
    a=p.parse_args();generate(a.extract,a.out)
