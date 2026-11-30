#!/usr/bin/env python3
"""Create a temporary, self-contained Edge Function source package. No deploy."""
import pathlib, shutil, sys, hashlib, json
src=pathlib.Path(__file__).resolve().parents[1]
target=pathlib.Path(sys.argv[1])
target.mkdir(mode=0o700,parents=False,exist_ok=False)
files={
 "index.ts":src/"postgres"/"edge-index.ts",
 "bootstrap.mjs":src/"postgres"/"edge-bootstrap.mjs",
 "supabase-cnefe-edge.mjs":src/"supabase-cnefe-edge.mjs",
 "supabase-pilot-auth.mjs":src/"supabase-pilot-auth.mjs",
 "supabase-street-rpc.mjs":src/"supabase-street-rpc.mjs",
 "street-search-boundary.mjs":src/"street-search-boundary.mjs",
}
manifest={}
for name,source in files.items():
    data=source.read_bytes()
    (target/name).write_bytes(data)
    manifest[name]=hashlib.sha256(data).hexdigest()
(target/"source-sha256.json").write_text(json.dumps(manifest,sort_keys=True,indent=2)+"\n",encoding="utf-8")
print("CNEFE_EDGE_SOURCE_PACKAGE_CREATED_NO_DEPLOY")
