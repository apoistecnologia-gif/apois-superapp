"""Offline IBGE municipal evidence for the pinned Vale V2 candidate; never activates it."""
import collections, hashlib, json, math, pathlib, sys
import geopandas as gpd
from shapely import Point, box
from shapely.strtree import STRtree
from catalog_v2 import search_v2, QUERIES, BOUNDS, EXTRACT
from catalog import key

PIN="c6b06b54cccfc5319e4fdba7f441f556c1a0fb438d6d0787bb98b89afc86cd8c"
BOUNDARY_PINS={"PE":"534bc4d7a146a37c579d688bf75f5b19250070531d675c575a40943ede0d2cb8","BA":"cac0d02febfaaf1da20d0d5c1fe5d6289377ffaa745c8334ec9b7d85a413956f"}
BASE="https://geoftp.ibge.gov.br/organizacao_do_territorio/malhas_territoriais/malhas_municipais/municipio_2025/UFs/"
def sha(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()
def read_boundaries(path,uf):
    if sha(path)!=BOUNDARY_PINS[uf]:raise ValueError("IBGE municipal archive differs from reviewed snapshot")
    g=gpd.read_file("zip://"+str(path.resolve()))
    if g.crs is None or not {"CD_MUN","NM_MUN","SIGLA_UF"}.issubset(g.columns):
        raise ValueError("unexpected IBGE schema")
    # Filter only after explicit CRS transformation; do not assume the source CRS.
    g=g.to_crs(4326)
    g=g[g.geometry.intersects(box(*BOUNDS))]
    records=[]
    for _,r in g.iterrows():
        code,name,state=str(r.CD_MUN),str(r.NM_MUN),str(r.SIGLA_UF)
        geom=r.geometry
        if state!=uf or len(code)!=7 or not code.isdigit() or geom is None or geom.is_empty or not geom.is_valid or geom.geom_type not in ("Polygon","MultiPolygon"):
            raise ValueError("unexpected IBGE municipality geometry")
        records.append((code,name,state,geom))
    if not records:raise ValueError("empty municipal selection")
    return records
def assign(rows,records):
    if len({r[0] for r in records})!=len(records):raise ValueError("duplicate municipality")
    tree=STRtree([r[3] for r in records]);result=[]
    for row in rows:
        p=Point(row["lon"],row["lat"])
        hit=[records[int(i)] for i in tree.query(p,predicate="within")]
        tagged=row["city"]
        if len(hit)!=1:
            result.append({**row,"municipality":None,"municipalityStatus":"unresolved"});continue
        code,name,state,_=hit[0]
        # A contradictory explicit tag is not silently overwritten; preserve raw OSM field.
        tagged_key=key(tagged)
        conflict=bool(tagged_key and tagged_key not in {key(name),key(name+" "+state)})
        result.append({**row,"municipality":{"code":code,"name":name,"uf":state},
            "municipalityStatus":"conflict" if conflict else "ibge_polygon",
            "requires_confirmation":True})
    return result
def scoped(rows,q,code):
    candidates=[{**r,"city":r["municipality"]["name"]} for r in rows
                if r["municipalityStatus"]=="ibge_polygon" and r["municipality"]["code"]==code]
    return len(search_v2(candidates,q))
def main(src,pe,ba,out):
    if sha(src)!=PIN:raise ValueError("unexpected OSM candidate digest")
    data=json.loads(src.read_bytes())
    if data["schema"]!=2 or data["active"] is not False or data["extract_sha256"]!=EXTRACT or len(data["rows"])!=11182:raise ValueError("unexpected OSM catalogue")
    records=read_boundaries(pe,"PE")+read_boundaries(ba,"BA")
    expected={"2611101":("Petrolina","PE"),"2918407":("Juazeiro","BA")}
    actual={r[0]:(r[1],r[2]) for r in records}
    if any(actual.get(k)!=v for k,v in expected.items()):raise ValueError("required municipalities not found")
    rows=assign(data["rows"],records)
    report={"schema":1,"active":False,"operational":False,"osmSha256":PIN,"ibgeEdition":2025,
        "sources":[{"url":BASE+uf+"/"+uf+"_Municipios_2025.zip","sha256":sha(p)} for uf,p in [("PE",pe),("BA",ba)]],
        "rows":len(rows),"statuses":dict(collections.Counter(r["municipalityStatus"] for r in rows)),
        "municipalities":dict(collections.Counter(r["municipality"]["name"]+"-"+r["municipality"]["uf"] for r in rows if r["municipalityStatus"]=="ibge_polygon")),
        "scopedQueries":[{"query":q,"city":name,"results":scoped(rows,q,code)} for q in QUERIES for code,(name,uf) in expected.items()],
        "limitations":"Point within unsimplified official municipal polygon, not proof of house number, entrance or routing. Border, overlaps and conflicts remain unresolved for use. Original OSM labels and coordinates unchanged. IBGE archive hashes pinned from reviewed successful acquisition; no claim of publisher-signed checksum. No release."}
    out.mkdir(parents=True,exist_ok=False)
    pack={**data,"schema":3,"active":False,"municipalitySource":"IBGE 2025","rows":rows}
    raw=(json.dumps(pack,ensure_ascii=False,separators=(",",":"))+"\n").encode()
    if len(raw)>16*1024*1024:raise ValueError("candidate exceeds byte limit")
    (out/"vale-municipal-candidate-inactive.json").write_bytes(raw)
    report["candidateSha256"]=hashlib.sha256(raw).hexdigest()
    (out/"vale-municipal-report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    print("APOIS_VALE_MUNICIPAL_EVIDENCE",json.dumps(report,ensure_ascii=False))
if __name__=="__main__":main(*map(pathlib.Path,sys.argv[1:]))
