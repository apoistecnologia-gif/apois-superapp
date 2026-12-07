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
def verify(dest,apk):
    expected=manifest(dest/'shell')
    with zipfile.ZipFile(apk) as z:
        assert z.testzip() is None
        found={rel:hashlib.sha256(z.read(info)).hexdigest() for rel,info in entries(z).items()}
        assert found==expected
        assert ROOT+DRIVER+'index.html' in z.namelist()
    # Same signed app package is checked by CI. Also preserve effective
    # WebView origin, since Android localStorage is keyed by origin.
    def origin_identity(path):
        with zipfile.ZipFile(path) as z:
            cfg=json.loads(z.read('assets/capacitor.config.json'))
            server=cfg.get('server') or {}
            assert not server.get('url'), 'remote WebView origin forbidden'
            return (cfg.get('appId'), server.get('androidScheme','https'), server.get('hostname','localhost'))
    old_origin=origin_identity(dest/'original.apk')
    new_origin=origin_identity(apk)
    assert old_origin==new_origin, 'APK upgrade changes WebView session storage origin'
    assert new_origin[0]=='br.com.apois.parceiro'
    print('APOIS_DRIVER_APK_UPGRADE_STORAGE_ORIGIN_MATCH')
    # Confirm the actual compiled driver JS contains the new recovery UI and
    # storage compatibility policy, not just the original non-driver assets.
    with zipfile.ZipFile(apk) as z:
        driver_js=[z.read(n) for n in z.namelist() if n.startswith(ROOT+DRIVER) and n.endswith('.js')]
        assert driver_js, 'driver JS missing'
        for marker in ('Não foi possível verificar sua sessão. Aguardando conexão para tentar novamente.', '-auth-token', 'session_id', 'data-apois-navigation-viewport-v2', 'data-apois-navigation-map-layer', 'data-apois-navigation-floating-controls', 'data-apois-navigation-destination', 'data-apois-nav-guidance-v2', 'O passageiro solicitou desembarque neste local?', 'finish_confirmation_required', 'completion_intent'):
            assert any(marker.encode() in f for f in driver_js), 'driver session continuity marker missing: '+marker
    print('APOIS_DRIVER_SESSION_CONTINUITY_FINAL_APK_MARKERS_OK')
    print('FINAL_APK_ORIGINAL_NON_DRIVER_WEB_BYTES_MATCH='+str(len(found)))
mode=sys.argv[1]
dest=pathlib.Path(sys.argv[2])
assert dest.name=='partner-original-private'
if mode=='extract': extract(dest)
elif mode=='restore': restore(dest,pathlib.Path(sys.argv[3]))
elif mode=='verify': verify(dest,pathlib.Path(sys.argv[3]))
else: raise SystemExit('invalid mode')
