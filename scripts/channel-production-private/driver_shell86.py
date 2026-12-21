"""BHO318 checks for the new chat and the two deterministic startup pages."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import hashlib
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from recipe import ROOT, need, pinned

SOURCE = 'scripts/verify-refined-private-shell-bho318.candidate.py'
PAGES = ('index.html', 'motorista-welcome.html')


def checker():
    pinned(SOURCE, '9a65bb3d52ed79d584ca29d7d748cb668b111efc')
    spec = spec_from_file_location('shell318', ROOT / SOURCE)
    old = module_from_spec(spec)
    spec.loader.exec_module(old)
    retired = ('Abrir contato do passageiro', 'Ligar para o passageiro')
    need(all(old.MARKERS.count(s) == 1 for s in retired))
    old.MARKERS = tuple(s for s in old.MARKERS if s not in retired) + (
        'data-apois-driver-tools86', 'data-apois-driver-chat86', 'data-apois-ride-chat86',
        'apois_ride_chat_v1', 'data-apois-perspective-86', 'data-apois-pin-form86',
    )
    return old


def expected(old, dest):
    original = dest / 'shell'
    # Check the source of truth again, including the unchanged courier module.
    need(old.sha(dest / 'original.apk') == old.OLD_APK_SHA)
    with zipfile.ZipFile(dest / 'original.apk') as archive:
        manifest = {k: hashlib.sha256(archive.read(v)).hexdigest() for k, v in old.entries(archive).items()}
    need(manifest == old.manifest(original))
    with tempfile.TemporaryDirectory(dir=dest) as work:
        for name in PAGES:
            (Path(work) / name).write_bytes((original / name).read_bytes())
        subprocess.run(['node', HERE / 'corridas-opening.mjs', 'driver', work, 'apply', original], check=True)
        for name in PAGES:
            manifest[name] = old.sha(Path(work) / name)
    return manifest


def verify(old, dest, package):
    need(dest.name == 'partner-original-private')
    required = expected(old, dest)
    with zipfile.ZipFile(package) as archive:
        old.require(archive.testzip() is None, 31)
        found = {k: hashlib.sha256(archive.read(v)).hexdigest() for k, v in old.entries(archive).items()}
        old.require(found == required and old.ROOT + old.DRIVER + 'index.html' in archive.namelist(), 32)
        old.driver_markers([archive.read(n) for n in archive.namelist()
                            if n.startswith(old.ROOT + old.DRIVER) and n.endswith('.js')])
    identity = old.origin_identity(dest / 'original.apk')
    old.require(identity == old.origin_identity(package) and identity[0] == 'br.com.apois.parceiro', 33)


if __name__ == '__main__':
    checks = checker()
    if len(sys.argv) == 3 and sys.argv[1] == '--web':
        checks.verify_web(Path(sys.argv[2]))
    elif len(sys.argv) == 4 and sys.argv[1] == 'verify':
        verify(checks, Path(sys.argv[2]), Path(sys.argv[3]))
        print('BHO1186_SHELL_SESSION_AND_ORIGIN_OK')
    else:
        raise SystemExit('BHO1186_SHELL_MODE')
