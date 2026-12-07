"""Read-only asset inventory: identify actual tracked logo references and colors."""
import base64,collections,hashlib,io,pathlib,subprocess
from PIL import Image
P=pathlib.Path
assets=['superapp/branding/apois-client-red-logo.b64','superapp/branding/apois-launcher.png','superapp/branding/apois-launcher-foreground.png']
for p in assets:
    path=P(p)
    raw=path.read_bytes()
    data=base64.b64decode(raw,validate=True) if p.endswith('.b64') and raw==raw.strip() else (base64.b64decode(raw.strip(),validate=True) if p.endswith('.b64') else raw)
    im=Image.open(io.BytesIO(data)).convert('RGBA')
    count=collections.Counter()
    for r,g,b,a in im.getdata():
        if a<128:count['transparent']+=1
        elif r<65 and g<65 and b<65:count['dark']+=1
        elif r>180 and g>180 and b>180 and max(r,g,b)-min(r,g,b)<45:count['white']+=1
        elif r>100 and r>g*1.5 and r>b*1.4:count['red']+=1
        elif r>100 and g>65 and r>=g and g>b*1.3:count['gold']+=1
        else:count['other']+=1
    print('BRAND_ASSET',p,im.size,hashlib.sha256(data).hexdigest(),dict(count))
    pattern=path.name
    q=subprocess.run(['git','grep','-l','-F',pattern,'--','.',':!scripts/qa/inventory-brand-assets.py'],capture_output=True,text=True)
    if q.returncode not in (0,1):raise SystemExit('git grep failed')
    print('BRAND_REFERENCES',p,q.stdout.strip().replace('\n',','))
