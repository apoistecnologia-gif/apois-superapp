"""Reuse verified original non-driver APK assets. Never extract credentials or change Courier source."""
import hashlib, json, pathlib, shutil, sys, zipfile
ROOT = 'assets/public/'
DRIVER = 'modules/motorista/'
COURIER = 'modules/entregador/'
OLD_APK_SHA = '4e3398f363e8e0eedad40862f9d55ec90c3c514914733c14119970ee1c770640'
def sha(p):
    with p.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()
def entries(z):
    result = {}
    total=0
    for info in z.infolist():
        n=info.filename
        if info.is_dir() or not n.startswith(ROOT): continue
        rel=n[len(ROOT):]
        p=pathlib.PurePosixPath(rel)
        assert rel and not p.is_absolute() and '..' not in p.parts and '\\' not in rel
        assert (info.external_attr >> 16) & 0o170000 != 0o120000
        if rel.startswith(DRIVER): continue
        assert rel not in result and info.file_size <= 100_000_000
        total += info.file_size
        assert total < 400_000_000
        result[rel]=info
    assert 'index.html' in result and 'motorista-welcome.html' in result and COURIER+'index.html' in result
    return result
def manifest(root):
    return {p.relative_to(root).as_posix():sha(p) for p in root.rglob('*') if p.is_file() and not p.relative_to(root).as_posix().startswith(DRIVER)}
def extract(dest):
    with zipfile.ZipFile(dest/'old.zip') as z:
        assert len(z.infolist()) == 3
        assert set(z.namelist()) == {'APOIS-Parceiro-TESTE.apk','SHA256SUMS','TEST-SCOPE.txt'}
        assert z.getinfo('APOIS-Parceiro-TESTE.apk').file_size < 400_000_000
        with z.open('APOIS-Parceiro-TESTE.apk') as r,(dest/'original.apk').open('xb') as w: shutil.copyfileobj(r,w)
        assert z.read('SHA256SUMS').decode()==OLD_APK_SHA+'  APOIS-Parceiro-TESTE.apk\n'
    assert sha(dest/'original.apk') == OLD_APK_SHA
    (dest/'old.zip').unlink()
    shell=dest/'shell'
    shell.mkdir()
    with zipfile.ZipFile(dest/'original.apk') as z:
        assert z.testzip() is None
        for rel,info in entries(z).items():
            p=shell/rel
            p.parent.mkdir(parents=True,exist_ok=True)
            with z.open(info) as r,p.open('xb') as w: shutil.copyfileobj(r,w)
    print('ORIGINAL_PRIVATE_SHELL_RETAINED_FILES='+str(len(manifest(shell))))
def restore(dest,dist):
    original=dest/'shell'
    assert (dist/DRIVER/'index.html').is_file()
    for p in list(dist.rglob('*')):
        if p.is_file() and not p.relative_to(dist).as_posix().startswith(DRIVER): p.unlink()
    shutil.copytree(original,dist,dirs_exist_ok=True)
    assert manifest(original)==manifest(dist)
    print('ORIGINAL_NON_DRIVER_WEB_BYTES_MATCH')
# BHO318: preserve the historical custody and origin checks. The BHO298
# UX explicitly retired the persistent passenger/destination row. Require
# its actual contextual replacement, not a dummy copy of the old marker.
RETIRED = "data-apois-navigation-destination"
MARKERS = (
    "Não foi possível verificar sua sessão. Aguardando conexão para tentar novamente.",
    "-auth-token", "session_id", "data-apois-navigation-viewport-v2",
    "data-apois-navigation-map-layer", "data-apois-navigation-floating-controls",
    "data-apois-contextual-passenger-contact", "Abrir contato do passageiro",
    "Ligar para o passageiro", "data-apois-nav-guidance-v2",
    "O passageiro solicitou desembarque neste local?", "finish_confirmation_required",
    "completion_intent", "data-apois-driver-confirmation", "data-apois-slide-action",
)

class CheckError(Exception):
    def __init__(self, code):
        self.code = code

def require(ok, code):
    if not ok:
        raise CheckError(code)

def driver_markers(driver_js):
    require(bool(driver_js), 34)
    for marker in MARKERS:
        require(any(marker.encode() in f for f in driver_js), 34)
    require(not any(RETIRED.encode() in f for f in driver_js), 35)

def origin_identity(path):
    with zipfile.ZipFile(path) as z:
        cfg = json.loads(z.read('assets/capacitor.config.json'))
        server = cfg.get('server') or {}
        require(not server.get('url'), 33)
        return (cfg.get('appId'), server.get('androidScheme','https'), server.get('hostname','localhost'))

def verify(dest, apk):
    expected = manifest(dest/'shell')
    with zipfile.ZipFile(apk) as z:
        require(z.testzip() is None, 31)
        found = {rel:hashlib.sha256(z.read(info)).hexdigest() for rel,info in entries(z).items()}
        require(found == expected, 32)
        require(ROOT+DRIVER+'index.html' in z.namelist(), 32)
        driver_js = [z.read(n) for n in z.namelist() if n.startswith(ROOT+DRIVER) and n.endswith('.js')]
    old_origin = origin_identity(dest/'original.apk')
    new_origin = origin_identity(apk)
    require(old_origin == new_origin and new_origin[0]=='br.com.apois.parceiro', 33)
    driver_markers(driver_js)
    print('BHO318_ORIGINAL_BYTES_ORIGIN_AND_REFINED_SESSION_OK')

def verify_web(root):
    require(root.is_dir() and not root.is_symlink(), 34)
    files = sorted(root.rglob('*.js'))
    require(bool(files), 34)
    total = 0
    js = []
    for p in files:
        require(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(root.resolve()), 34)
        n = p.stat().st_size
        total += n
        require(n <= 64*1024*1024 and total <= 256*1024*1024, 34)
        js.append(p.read_bytes())
    driver_markers(js)
    print('BHO318_REFINED_WEB_SESSION_MARKERS_OK')

def self_test():
    import tempfile
    import copy
    good = '\\n'.join(MARKERS).encode()
    driver_markers([good])
    checks=0
    def rejected(fn, code):
        nonlocal checks
        try: fn()
        except CheckError as e:
            require(e.code == code, 39)
            checks += 1
        else: raise CheckError(39)
    for marker in MARKERS:
        rejected(lambda m=marker: driver_markers([good.replace(m.encode(), b'')]), 34)
    rejected(lambda: driver_markers([good+RETIRED.encode()]), 35)
    rejected(lambda: driver_markers([]), 34)
    with tempfile.TemporaryDirectory(prefix='apois-bho318-synthetic-') as d:
        root=pathlib.Path(d)
        dest=root/'partner-original-private'
        shell=dest/'shell'
        preserved={'index.html':b'index', 'motorista-welcome.html':b'welcome',
                   COURIER+'index.html':b'courier', COURIER+'assets/example.js':b'unchanged'}
        for rel,data in preserved.items():
            p=shell/rel
            p.parent.mkdir(parents=True,exist_ok=True)
            p.write_bytes(data)
        cfg={'appId':'br.com.apois.parceiro','server':{'hostname':'localhost','androidScheme':'https'}}
        def write_zip(p, assets, config, driver):
            with zipfile.ZipFile(p,'w') as z:
                for rel,b in assets.items(): z.writestr(ROOT+rel,b)
                z.writestr(ROOT+DRIVER+'index.html',b'driver')
                z.writestr(ROOT+DRIVER+'assets/app.js',driver)
                z.writestr('assets/capacitor.config.json',json.dumps(config))
        write_zip(dest/'original.apk',preserved,cfg,b'historical synthetic driver')
        apk=root/'synthetic.zip'
        write_zip(apk,preserved,cfg,good)
        verify(dest,apk)
        changed=dict(preserved); changed[COURIER+'assets/example.js']=b'changed'
        write_zip(apk,changed,cfg,good)
        rejected(lambda:verify(dest,apk),32)
        changed=dict(preserved); changed['extra.js']=b'extra'
        write_zip(apk,changed,cfg,good)
        rejected(lambda:verify(dest,apk),32)
        different=copy.deepcopy(cfg); different['server']['hostname']='different'
        write_zip(apk,preserved,different,good)
        rejected(lambda:verify(dest,apk),33)
        different=copy.deepcopy(cfg); different['server']['url']='https://example.invalid'
        write_zip(apk,preserved,different,good)
        rejected(lambda:verify(dest,apk),33)
        write_zip(apk,preserved,cfg,good+RETIRED.encode())
        rejected(lambda:verify(dest,apk),35)
        web=root/'web';web.mkdir();(web/'app.js').write_bytes(good)
        verify_web(web)
        (web/'app.js').write_bytes(good.replace(MARKERS[0].encode(),b''))
        rejected(lambda:verify_web(web),34)
    print('BHO318_SYNTHETIC_NEGATIVES_OK count='+str(checks))

if __name__ == '__main__':
    try:
        if sys.argv[1:] == ['--self-test']:
            self_test()
        elif len(sys.argv)==3 and sys.argv[1]=='--web':
            verify_web(pathlib.Path(sys.argv[2]))
        elif len(sys.argv)==4 and sys.argv[1]=='verify':
            dest=pathlib.Path(sys.argv[2])
            require(dest.name=='partner-original-private', 39)
            verify(dest,pathlib.Path(sys.argv[3]))
        else: raise CheckError(39)
    except CheckError as e:
        print('BHO318_VERIFIER_REJECTED code='+str(e.code),file=sys.stderr)
        sys.exit(e.code)
    except Exception:
        print('BHO318_VERIFIER_REJECTED code=39',file=sys.stderr)
        sys.exit(39)
