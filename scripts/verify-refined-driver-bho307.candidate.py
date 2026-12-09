#!/usr/bin/env python3
"""BHO307: offline structural checks of the refined Driver assets. No emission authority."""
import base64
import hashlib
import pathlib
import re
import sys
import zipfile

PHOTO_SHA256="16ed263d68d8f91011405b1d09e6b397b70a467e3247a1ea1c07c9de6dc0f3d2"
MARKERS=("data-apois-contextual-passenger-contact","data-apois-navigation-redundant-control",
         "data-apois-driver-confirmation","apois-offer-pickup-line","apois-offer-trip-line",
         "data-apois-nav-guidance-v2","data-apois-slide-action","data-apois-driver-rating-compact-v1")
def verify(js, css):
    for marker in MARKERS:
        assert any(marker in f for f in js), "BHO307 missing "+marker
    assert any("data-apois-navigation-redundant-control" in f for f in css), "BHO307 hidden controls CSS absent"
    matches=set()
    for f in js:
        for value in re.findall(r"data:image/webp;base64,([A-Za-z0-9+/]+={0,2})",f):
            if len(value)>1000000: continue
            raw=base64.b64decode(value,validate=True)
            if hashlib.sha256(raw).hexdigest()==PHOTO_SHA256: matches.add(value)
    assert len(matches)==1, "BHO307 photographic car missing"
    assert not any("Nova tentativa de rota pendente" in f or "Tentar rota" in f for f in js), "BHO307 obsolete retry label"
    print("BHO307_REFINED_DRIVER_ASSETS_OK_NOT_PHYSICAL_APPROVAL")
def read(entries):
    js=[]; css=[]; total=0
    for name,data in entries:
        total+=len(data)
        assert len(data)<=64*1024*1024 and total<=256*1024*1024
        (js if name.endswith(".js") else css).append(data.decode("utf-8",errors="strict"))
    assert js and css
    verify(js,css)
if __name__=="__main__":
    path=pathlib.Path(sys.argv[1])
    if path.is_dir():
        assert not path.is_symlink()
        files=[p for p in path.rglob("*") if p.is_file() and p.suffix in (".js",".css")]
        assert all(not p.is_symlink() and p.stat().st_size<=64*1024*1024 for p in files)
        read((str(p),p.read_bytes()) for p in files)
    else:
        assert path.is_file() and not path.is_symlink()
        with zipfile.ZipFile(path) as z:
            prefix="assets/public/modules/motorista/"
            files=[i for i in z.infolist() if i.filename.startswith(prefix) and i.filename.endswith((".js",".css"))]
            assert len({i.filename for i in files})==len(files)
            assert all(i.file_size<=64*1024*1024 for i in files)
            read((i.filename,z.read(i)) for i in files)
