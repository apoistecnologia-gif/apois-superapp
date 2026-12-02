"""Stage the exact previously verified Vale basemap; no offline routing engine."""
import hashlib, json, pathlib, re, sys
MANIFEST="367c0104a8a5de7f11bdf2c965eb91a73e1cf21b5a3809f78f53e7170b7cdebb"
MAP="18dc74cfea6ab6a8365b48df0731173b794825b108ed1f72db740ed16c3490fe"
PACK="8b27746f727f258c8180c0d3a1c917c62f14a94c083025767eef4ec7682dba40"
EXTRACT="c50dd021ab11518b230c191bc9fa85f683c9b82810f605476532c16172f55238"
REQUIRED={"vale.pmtiles","style.json","LICENSE-Open-Sans.txt","OSM-NOTICE.txt","glyphs/Open Sans Regular/0-255.pbf"}
LIMIT=16*1024*1024

def read_checked(root, name, digest, size=None):
    f=root/name
    assert f.resolve()==f and f.is_file() and 0<f.stat().st_size<=LIMIT, name
    data=f.read_bytes()
    assert (size is None or len(data)==size) and hashlib.sha256(data).hexdigest()==digest, name
    return data

def verify(root):
    root=pathlib.Path(root).absolute()
    assert root.resolve()==root
    m=read_checked(root,"manifest.json",MANIFEST)
    manifest=json.loads(m)
    assert manifest["schema"]==1 and manifest["region"]=="vale-pe-ba"
    assert manifest["pack_id"]==PACK and manifest["extract_sha256"]==EXTRACT
    files=manifest["files"]
    assert 5<=len(files)<=36
    data={}
    for f in files:
        name=f["path"]
        match=re.fullmatch(r"glyphs/Open Sans Regular/(\d{1,5})-(\d{1,5})\.pbf",name)
        assert name in REQUIRED or (match and int(match[1])%256==0 and int(match[1])<=65280 and int(match[2])==int(match[1])+255 and name==f"glyphs/Open Sans Regular/{int(match[1])}-{int(match[2])}.pbf")
        assert name not in data
        assert isinstance(f["bytes"],int) and 0<f["bytes"]<=LIMIT
        assert re.fullmatch("[a-f0-9]{64}",f["sha256"])
        data[name]=read_checked(root,name,f["sha256"],f["bytes"])
    assert REQUIRED<=data.keys() and sum(map(len,data.values()))<=LIMIT
    assert hashlib.sha256("".join(f["sha256"] for f in sorted(files,key=lambda x:x["path"])).encode()).hexdigest()==PACK
    assert hashlib.sha256(data["vale.pmtiles"]).hexdigest()==MAP
    assert data["vale.pmtiles"].startswith(b"PMTiles")
    style=json.loads(data["style.json"])
    assert style["version"]==8 and list(style["sources"])==["regional"]
    src=style["sources"]["regional"]
    assert src["type"]=="vector" and src["url"]=="pmtiles://asset://apois-regional/vale.pmtiles" and "tiles" not in src
    assert style["glyphs"]=="asset://apois-regional/glyphs/{fontstack}/{range}.pbf"
    assert not any(k in style for k in ("sprite","imports"))
    assert "OpenStreetMap" in data["OSM-NOTICE.txt"].decode()
    assert set(str(f.relative_to(root)) for f in root.rglob("*") if f.is_file())==set(data)|{"manifest.json"}
    data["manifest.json"]=m
    return data

def stage(root,dest):
    data=verify(root)
    dest=pathlib.Path(dest).absolute()
    assert dest.name=="apois-regional" and dest.parent.resolve()==dest.parent
    dest.mkdir(exist_ok=False)
    for name,b in data.items():
        f=dest/name
        f.parent.mkdir(parents=True,exist_ok=True)
        with f.open("xb") as out: out.write(b)
    assert verify(dest)==data
    print("APOIS_PINNED_NATIVE_MAP_OK",json.dumps({"files":len(data),"bytes":sum(map(len,data.values())),"pack":PACK,"offlineRoutingIncluded":False}))

if __name__=="__main__":
    assert len(sys.argv)==3
    stage(sys.argv[1],sys.argv[2])
