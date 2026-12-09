#!/usr/bin/env python3
"""BHO324: test actual compiled Motorista classes and CSS in offline Chromium."""
import html
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

OLD="pointer-events-none fixed left-1/2 z-40 w-full max-w-md -translate-x-1/2 px-3"
NEW="pointer-events-none absolute inset-x-0 z-40 w-full"
PHASES=("pickup","trip")
WIDTHS=(320,360,412,540,800)

def contents(path):
    limit=64*1024*1024
    if path.is_dir():
        entries=[(str(p),p.read_bytes()) for p in path.rglob("*") if p.is_file() and not p.is_symlink() and p.suffix in (".js",".css") and p.stat().st_size<=limit]
    else:
        with zipfile.ZipFile(path) as z:
            entries=[(n.filename,z.read(n)) for n in z.infolist() if n.filename.startswith("assets/public/modules/motorista/") and n.filename.endswith((".js",".css")) and n.file_size<=limit]
    assert 0<sum(len(b) for _,b in entries)<=256*1024*1024
    return ([b.decode() for n,b in entries if n.endswith(".js")],
            [b.decode() for n,b in entries if n.endswith(".css")])

def verify(path):
    js,css=contents(path)
    for phase in PHASES:
        marker="data-apois-qa221-"+phase+"-hud"
        windows=[s[m.start():m.start()+600] for s in js for m in re.finditer(re.escape(marker),s)]
        assert len(windows)==1 and NEW in windows[0] and OLD not in windows[0], "BHO324_HUD_CLASS_MISMATCH"
    relevant=[s for s in css if "data-apois-qa221-pickup-hud" in s and "data-apois-nav-guidance-v2" in s]
    assert relevant and any("translate:none!important" in s or "translate: none !important" in s for s in relevant), "BHO324_TRANSLATE_RESET_MISSING"
    stylesheet="\n".join(relevant)
    assert "</style" not in stylesheet.lower()
    frames=[]
    for phase in PHASES:
        for width in WIDTHS:
            body=f'''<!doctype html><html data-app-role="motorista"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>{stylesheet}</style></head><body style="margin:0"><main data-apois-driver-main-map-owner="true" data-apois-fullscreen-navigation="true" style="position:fixed;inset:0"><div data-apois-qa221-{phase}-hud="true" class="{NEW}" style="top:max(8px,calc(env(safe-area-inset-top) + 8px))"><div class="relative pointer-events-auto rounded-2xl border border-[#E5E7EB] bg-white/95 px-3 py-2 text-[#111827] shadow-sm"><section data-apois-nav-guidance-v2="true" class="mb-2 overflow-hidden rounded-2xl bg-[#202124] text-white"><div class="flex min-h-[76px] items-center gap-3 px-3 py-3"><span class="w-12 shrink-0">↑</span><div class="min-w-0 flex-1"><p class="break-words text-[20px] font-bold leading-tight">Siga em direção ao norte pela Avenida Monsenhor Ângelo Sampaio.</p></div></div><div class="flex items-center gap-2 border-t border-white/20 bg-[#34363A] px-3 py-2 text-sm font-semibold"><span>Depois</span><span>→</span><span class="min-w-0 break-words">Vire à direita.</span></div></section><div class="flex min-h-10 items-center justify-between gap-2"><button>Mais opções</button></div></div></div></main></body></html>'''
            frames.append(f'<iframe data-phase="{phase}" data-width="{width}" style="display:block;width:{width}px;height:420px;border:0" srcdoc="{html.escape(body,quote=True)}"></iframe>')
    script="""<script>window.addEventListener('load',()=>{try{let n=0; for(const f of document.querySelectorAll('iframe')){const d=f.contentDocument; const w=Number(f.dataset.width);const a=d.querySelector('[data-apois-qa221-'+f.dataset.phase+'-hud]'); const s=a.querySelector('section'); const x=a.getBoundingClientRect();const y=s.getBoundingClientRect(); const p=s.querySelector('p');const z=p.getBoundingClientRect(); const c=f.contentWindow.getComputedStyle(a);if(Math.abs(x.left)>1||Math.abs(x.right-w)>1||Math.abs(y.left)>1||Math.abs(y.right-w)>1||z.left<0||z.right>w||p.scrollWidth>p.clientWidth+1||c.translate!=='none')throw Error('geometry');n++;}if(n!==10)throw Error('case count');document.body.dataset.result='BHO324_BROWSER_GEOMETRY_OK';}catch(e){document.body.dataset.result='BHO324_BROWSER_GEOMETRY_FAILED';}});</script>"""
    chrome=next((p for n in ("google-chrome","google-chrome-stable","chromium","chromium-browser") if (p:=shutil.which(n))),None)
    assert chrome,"BHO324_BROWSER_REQUIRED"
    with tempfile.TemporaryDirectory(prefix="apois-bho324-") as temp:
        page=pathlib.Path(temp)/"geometry.html"
        page.write_text("<!doctype html><html><head><meta charset='utf-8'></head><body>"+"".join(frames)+script+"</body></html>")
        proc=subprocess.run([chrome,"--headless","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND","--no-first-run","--no-default-browser-check","--user-data-dir="+temp+"/profile","--dump-dom","--virtual-time-budget=8000",page.as_uri()],capture_output=True,timeout=60)
        assert proc.returncode==0 and b'<body data-result="BHO324_BROWSER_GEOMETRY_OK">' in proc.stdout,"BHO324_BROWSER_GEOMETRY_FAILED"
    print("BHO324_COMPILED_HUD_FULL_WIDTH_10_CASES_OK_NOT_PHYSICAL_APPROVAL")

if __name__=="__main__":
    assert len(sys.argv)==2
    verify(pathlib.Path(sys.argv[1]))
