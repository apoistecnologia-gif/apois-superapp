#!/usr/bin/env python3
"""Private transfer of aggregate-only IBGE index; no database or user data."""
import base64,csv,hashlib,json,os,pathlib,sys,urllib.request,urllib.error
TARGET="apoistecnologia-gif/apois-openshift-hml"
BRANCH="hml/cnefe-private-import-20261130"
PARENT="78a0cb41170c142d98aecc761194adb64bade896"
PREFIX="cartography-transfer/cnefe-2022-v1/"
CITIES={"2611101":5657,"2918407":3641,"2208007":1468,"2205003":346}
root=pathlib.Path(sys.argv[1])
def require(ok,msg):
    if not ok:raise RuntimeError(msg)
def prepare():
    out=root/"private-transfer";out.mkdir(mode=0o700)
    manifest={"format":"cnefe-aggregates-v1","files":[],"counts":{"street":11112,"alias":4131},"municipalities":CITIES}
    for table,width,total in (("street",13,11112),("alias",5,4131)):
        with (root/(table+".csv")).open(encoding="utf-8",newline="") as f: rows=list(csv.reader(f,strict=True))
        require(len(rows)==total and all(len(r)==width for r in rows),"aggregate shape mismatch")
        if table=="street":
            require({c:sum(r[1]==c for r in rows) for c in CITIES}==CITIES,"municipality count mismatch")
            require(all(r[0].startswith("cnefe2022:street:") and r[10]=="IBGE_CNEFE_2022" and int(r[9])>=5 for r in rows),"nonaggregate data")
        for i in range(0,total,750):
            name=f"{table}-{i//750:03d}.json"
            data=json.dumps(rows[i:i+750],ensure_ascii=False,separators=(",",":")).encode("utf-8")
            require(len(data)<500000,"batch size")
            (out/name).write_bytes(data)
            manifest["files"].append({"name":name,"table":table,"rows":len(rows[i:i+750]),"sha256":hashlib.sha256(data).hexdigest()})
    (out/"manifest.json").write_text(json.dumps(manifest,sort_keys=True,separators=(",",":")),encoding="utf-8")
    print("CNEFE_AGGREGATES_PREPARED_FOR_PRIVATE_TRANSFER")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise RuntimeError("unexpected redirect")
def transfer():
    token=os.environ.get("APOIS_PRIVATE_TRANSFER_TOKEN","")
    require(bool(token),"private transfer credential unavailable")
    opener=urllib.request.build_opener(NoRedirect)
    def api(path,method="GET",data=None):
        req=urllib.request.Request("https://api.github.com/repos/"+TARGET+path,
            data=None if data is None else json.dumps(data,separators=(",",":")).encode(),
            headers={"Authorization":"Bearer "+token,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json"},method=method)
        try:
            with opener.open(req,timeout=30) as res:return json.load(res)
        except urllib.error.HTTPError as e:raise RuntimeError("GitHub API status "+str(e.code)) from None
    meta=api("")
    require(meta.get("private") is True and meta.get("full_name")==TARGET and meta.get("permissions",{}).get("push") is True,"private target/write permission required")
    ref="/git/ref/heads/"+BRANCH
    require(api(ref)["object"]["sha"]==PARENT,"private transfer branch changed")
    base=api("/git/commits/"+PARENT)["tree"]["sha"]
    out=root/"private-transfer";manifest=json.loads((out/"manifest.json").read_text())
    entries=[]
    for name in [e["name"] for e in manifest["files"]]+["manifest.json"]:
        data=(out/name).read_bytes()
        blob=api("/git/blobs","POST",{"content":base64.b64encode(data).decode(),"encoding":"base64"})["sha"]
        entries.append({"path":PREFIX+name,"mode":"100644","type":"blob","sha":blob})
    tree=api("/git/trees","POST",{"base_tree":base,"tree":entries})["sha"]
    commit=api("/git/commits","POST",{"message":"data(hml): private aggregate-only CNEFE transfer for isolated import","tree":tree,"parents":[PARENT]})["sha"]
    require(api(ref)["object"]["sha"]==PARENT,"private transfer branch moved")
    actual=api("/git/refs/heads/"+BRANCH,"PATCH",{"sha":commit,"force":False})["object"]["sha"]
    require(actual==commit,"private transfer not confirmed")
    print("PRIVATE_CNEFE_AGGREGATE_TRANSFER_OK "+commit)
if sys.argv[2]=="prepare":prepare()
elif sys.argv[2]=="transfer":transfer()
else:raise RuntimeError("unknown stage")
