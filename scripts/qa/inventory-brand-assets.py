"""Ensure retired logo assets cannot return, preserve current official logo."""
import base64,hashlib,json,pathlib,subprocess
P=pathlib.Path
m=json.loads(P('docs/build-center-workflow-inventory.json').read_text())
for a in m['retiredBrandAssets']:
    path=P(a['path'])
    if path.exists() or path.is_symlink():raise SystemExit('RETIRED_BRAND_ASSET_RETURNED '+str(path))
    q=subprocess.run(['git','grep','-l','-F',path.name,'--','.',':!docs/build-center-workflow-inventory.json',':!scripts/audit-partner-red-visual-v16.mjs'],capture_output=True,text=True)
    if q.returncode!=1:raise SystemExit('Unexpected legacy asset reference or grep failure: '+q.stdout)
    print('RETIRED_BRAND_ASSET_ABSENT',path)
logo=m['currentBrand']
data=base64.b64decode(P(logo['path']).read_bytes().strip(),validate=True)
if hashlib.sha256(data).hexdigest()!=logo['decodedSha256']:raise SystemExit('Current official logo changed')
print('OFFICIAL_RED_LOGO_UNCHANGED',logo['decodedSha256'])
