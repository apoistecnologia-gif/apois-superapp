#!/usr/bin/env python3
"""BHO324: test actual compiled Motorista classes and CSS in offline Chromium."""
import html
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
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

# BHO337: the optimizer removes CSS individual translate from compiled rules.
# A small local compatibility stylesheet is intentionally copied after Vite
# and linked by the real Motorista entry point; no hashed asset is rewritten.
COMPAT_NAME="assets/apois-driver-hud-compat-bho337.css"
COMPAT_LINK='<link rel="stylesheet" href="/modules/motorista/'+COMPAT_NAME+'">'
COMPAT_CSS="""/* APOIS_BHO337_HUD_COMPAT */
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"] :is([data-apois-qa221-pickup-hud],[data-apois-qa221-trip-hud]){
 translate:none!important;transform:none!important;
 --tw-translate-x:0px!important;--tw-translate-y:0px!important;
}
[data-apois-driver-main-map-owner][data-apois-fullscreen-navigation="true"][data-apois-driver-idle="true"] :is([data-apois-driver-idle-menu],[data-apois-driver-availability-bho381]){
 translate:none!important;transform:none!important;
 --tw-translate-x:0px!important;--tw-translate-y:0px!important;
}
"""

class EntryLinks(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.bases=[]
        self.styles=[]
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if tag=="base" and "href" in d:
            self.bases.append(d["href"])
        if tag=="link" and "stylesheet" in (d.get("rel") or "").lower().split():
            self.styles.append(d.get("href"))

def check_entry_link(raw, require_link):
    parser=EntryLinks()
    parser.feed(raw)
    assert len(parser.bases)<=1,"BHO338_AMBIGUOUS_BASE"
    origin="https://localhost"
    document=origin+"/modules/motorista/index.html"
    base=urljoin(document,parser.bases[0]) if parser.bases else document
    b=urlsplit(base)
    assert (b.scheme,b.netloc)==("https","localhost") and not b.username and not b.password,"BHO338_NONLOCAL_BASE"
    if require_link:
        resolved=[urljoin(base,s) for s in parser.styles if s]
        assert resolved.count(origin+"/modules/motorista/"+COMPAT_NAME)==1,"BHO338_COMPAT_RESOLUTION_MISMATCH"

def install_compat(path):
    assert path.name=="motorista" and path.is_dir() and not path.is_symlink(),"BHO337_MODULE_REQUIRED"
    entry=path/"index.html"
    assets=path/"assets"
    assert entry.is_file() and not entry.is_symlink() and assets.is_dir() and not assets.is_symlink(),"BHO337_ENTRY_REQUIRED"
    raw=entry.read_text(encoding="utf-8")
    assert raw.count("</head>")==1 and "./assets/" in raw and COMPAT_NAME not in raw,"BHO337_ENTRY_ANCHOR_MISSING"
    check_entry_link(raw,False)
    target=path/COMPAT_NAME
    with target.open("x",encoding="utf-8",newline="") as out:out.write(COMPAT_CSS)
    entry.write_text(raw.replace("</head>",COMPAT_LINK+"\n</head>",1),encoding="utf-8")
    verify_compat(path)
    print("BHO337_LOCAL_HUD_STYLESHEET_LINKED",flush=True)

def verify_compat(path):
    if path.is_dir():
        entry=(path/"index.html").read_bytes()
        raw=(path/COMPAT_NAME).read_bytes()
    else:
        with zipfile.ZipFile(path) as z:
            prefix="assets/public/modules/motorista/"
            assert z.namelist().count(prefix+"index.html")==1 and z.namelist().count(prefix+COMPAT_NAME)==1,"BHO337_APK_COMPAT_ENTRY_MISSING"
            entry=z.read(prefix+"index.html")
            raw=z.read(prefix+COMPAT_NAME)
    assert entry.count(COMPAT_LINK.encode())==1 and raw==COMPAT_CSS.encode(),"BHO337_COMPAT_INTEGRITY_MISMATCH"
    check_entry_link(entry.decode("utf-8"),True)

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

# BHO1035: the same discovery function is exercised by the offline preflight and Chrome.
CDP_DISCOVERY = r'''async function discoverPage(port,read,wait,alive){
  if(!Number.isInteger(port)||port<1||port>65535) throw Error('port');
  const address='127.0.0.1:'+port;
  // Chrome may write DevToolsActivePort before it publishes the blank tab.
  // Only discovery can wait; never replay a WebSocket, navigation or assertion.
  for(let i=0;i<12;i++){
    if(!alive()) throw Error('closed');
    let targets;
    try { targets=await read('http://'+address+'/json/list'); }
    catch { targets=null; }
    if(targets!==null&&!Array.isArray(targets)) throw Error('targets');
    const page=targets?.find(t=>t?.type==='page'&&t.url==='about:blank');
    if(page?.webSocketDebuggerUrl){
      if(typeof page.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(page.id)||
         page.webSocketDebuggerUrl!=='ws://'+address+'/devtools/page/'+page.id)
        throw Error('unexpected socket');
      return page;
    }
    if(i<11) await wait(150);
  }
  throw Error('no page');
}
'''

def test_discovery():
    script = CDP_DISCOVERY + r'''async function testDiscovery(discoverPage){
  const page={type:'page',url:'about:blank',id:'A1b2',webSocketDebuggerUrl:'ws://127.0.0.1:9900/devtools/page/A1b2'};
  const always=()=>true;
  let passed=0;
  async function check(seq,limit,reason='',alive=always,port=9900){
    let count=0,result,err='';
    try{
      result=await discoverPage(port,async url=>{
        if(url!=='http://127.0.0.1:9900/json/list')throw Error('bad address');
        const item=seq[count++]??[];
        if(item==='busy')throw Error('not ready');
        return item;
      },async()=>{},alive);
    }catch(e){err=e.message}
    if(count!==limit||err!==reason||(!reason&&result!==page))throw Error('discovery case '+passed);
    passed++;
  }
  await check([[page]],1);
  await check([[],[{...page,type:'worker'}],[page]],3);
  await check(['busy',[page]],2);
  await check([[]],12,'no page');
  await check([[{...page,url:'chrome://version'}]],12,'no page');
  await check([[{...page,id:'../bad'}]],1,'unexpected socket');
  await check([[{...page,webSocketDebuggerUrl:page.webSocketDebuggerUrl.replace('9900','9901')}]],1,'unexpected socket');
  await check([{}],1,'targets');
  await check([],0,'closed',()=>false);
  await check([],0,'port',always,99999);
  return passed;
}
if(await testDiscovery(discoverPage)!==10) throw Error('case count');
'''
    subprocess.run(['node','--input-type=module','-'],input=script.encode('utf-8'),check=True,timeout=10)
    print('BHO1035_CDP_DISCOVERY_10_OK')

def verify(path):
    verify_compat(path)
    js,css=contents(path)
    for phase in PHASES:
        marker="data-apois-qa221-"+phase+"-hud"
        windows=[s[m.start():m.start()+600] for s in js for m in re.finditer(re.escape(marker),s)]
        assert len(windows)==1 and NEW in windows[0] and OLD not in windows[0], "BHO324_HUD_CLASS_MISMATCH_"+phase.upper()
    # CSS chunks can be split; inspect the complete compiled Motorista cascade.
    stylesheet="\n".join(css)
    for marker in ("data-apois-qa221-pickup-hud","data-apois-qa221-trip-hud","data-apois-nav-guidance-v2"):
        assert marker in stylesheet,"BHO330_COMPILED_CSS_MARKER_MISSING"
    # Minifiers may serialize a zero translation as 0 or 0px rather than none.
    # The browser below must also override an injected nonzero translation.
    # Report only categorical properties from the compiled selector rules.
    hud_rules=[m.group(2) for m in re.finditer(r"([^{}]+)\{([^{}]*)\}",stylesheet) if "data-apois-qa221-pickup-hud" in m.group(1) or "data-apois-qa221-trip-hud" in m.group(1)]
    def has_decl(prop):
        return any(re.search(r"(?:^|;)\s*"+re.escape(prop)+r"\s*:",rule) for rule in hud_rules)
    print("BHO333_HUD_CSS_DECLARATIONS",json.dumps(dict(rules=len(hud_rules),translate=has_decl("translate"),transform=has_decl("transform"),tw_x=has_decl("--tw-translate-x"),tw_y=has_decl("--tw-translate-y"))),flush=True)
    assert hud_rules and has_decl("transform"),"BHO333_HUD_COMPILED_RULE_MISSING"
    # The decisive test is the computed cascade on both actual HUD selectors.
    # It must override a deliberately injected nonzero inline translate and transform.
    # A textual serialization is not a substitute for the browser stress assertion.
    assert "</style" not in stylesheet.lower()
    frames=[]
    for phase in PHASES:
        for width in WIDTHS:
            body=f'''<!doctype html><html data-app-role="motorista"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>{stylesheet}</style></head><body style="margin:0"><main data-apois-driver-main-map-owner="true" data-apois-fullscreen-navigation="true" style="position:fixed;inset:0"><div data-apois-qa221-{phase}-hud="true" class="{NEW}" style="top:max(8px,calc(env(safe-area-inset-top) + 8px))"><div class="relative pointer-events-auto rounded-2xl border border-[#E5E7EB] bg-white/95 px-3 py-2 text-[#111827] shadow-sm"><section data-apois-nav-guidance-v2="true" class="mb-2 overflow-hidden rounded-2xl bg-[#202124] text-white"><div class="flex min-h-[76px] items-center gap-3 px-3 py-3"><span class="w-12 shrink-0">↑</span><div class="min-w-0 flex-1"><p class="break-words text-[20px] font-bold leading-tight">Siga em direção ao norte pela Avenida Monsenhor Ângelo Sampaio.</p></div></div><div class="flex items-center gap-2 border-t border-white/20 bg-[#34363A] px-3 py-2 text-sm font-semibold"><span>Depois</span><span>→</span><span class="min-w-0 break-words">Vire à direita.</span></div></section><div class="flex min-h-10 items-center justify-between gap-2"><button>Mais opções</button></div></div></div></main></body></html>'''
            frames.append(f'<iframe data-phase="{phase}" data-width="{width}" style="display:block;width:{width}px;height:420px;border:0" srcdoc="{html.escape(body,quote=True)}"></iframe>')
    # BHO390: independent idle-control geometry on compiled CSS, for all availability states.
    assert "data-apois-driver-availability-bho381" in stylesheet and "data-apois-driver-idle-menu" in stylesheet,"BHO390_COMPILED_IDLE_MARKER_MISSING"
    for width in WIDTHS:
        for state in ("Online","Offline","Aguarde…"):
            body=f'''<!doctype html><html data-app-role="motorista"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>{stylesheet}</style></head><body style="margin:0"><main data-apois-driver-main-map-owner="true" data-apois-fullscreen-navigation="true" data-apois-driver-idle="true" style="position:fixed;inset:0"><button data-apois-driver-idle-menu="true" aria-label="Abrir menu lateral" class="absolute z-40 grid h-12 w-12 place-items-center rounded-full border border-[#E5E7EB] bg-white text-[#B91C1C] shadow-md" style="top:10px;left:12px">☰</button><button data-apois-driver-availability-bho381="true" role="switch" class="absolute z-40 inline-flex min-h-11 max-w-[calc(100%-80px)] items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-[#111827] shadow-md" style="top:10px;right:12px"><span>{state}</span><span class="relative h-5 w-9 shrink-0 rounded-full bg-[#15803D]"><span class="absolute top-0.5 h-4 w-4 rounded-full bg-white right-0.5"></span></span></button></main></body></html>'''
            frames.append(f'<iframe data-phase="idle" data-width="{width}" style="display:block;width:{width}px;height:420px;border:0" srcdoc="{html.escape(body,quote=True)}"></iframe>')
    script="""<script>window.addEventListener('load',()=>{try{let n=0,idle=0; for(const f of document.querySelectorAll('iframe')){const d=f.contentDocument; const w=Number(f.dataset.width);if(f.dataset.phase==='idle'){const m=d.querySelector('[data-apois-driver-idle-menu]'),s=d.querySelector('[data-apois-driver-availability-bho381]');const check=()=>{const a=m.getBoundingClientRect(),b=s.getBoundingClientRect();if(a.left<11||a.left>13||Math.abs(b.right-(w-12))>1||b.left-a.right<12||Math.abs(a.top-b.top)>1||a.width<44||a.height<44||b.width<44||b.height<44||b.left<0||b.right>w||f.contentWindow.getComputedStyle(m).pointerEvents==='none'||f.contentWindow.getComputedStyle(s).pointerEvents==='none')throw Error('idle overlap');};check();s.style.left='0px';s.style.right='auto';s.style.translate='-50%';s.style.transform='translateX(-50%)';m.style.right='0px';check();idle++;continue;}const a=d.querySelector('[data-apois-qa221-'+f.dataset.phase+'-hud]'); const s=a.querySelector('section'); const x=a.getBoundingClientRect();const y=s.getBoundingClientRect(); const p=s.querySelector('p');const z=p.getBoundingClientRect(); const c=f.contentWindow.getComputedStyle(a);const translateZero=v=>v==='none'||/^(?:0(?:px|%)?)(?: 0(?:px|%)?){0,2}$/.test(v);if(Math.abs(x.left)>1||Math.abs(x.right-w)>1||Math.abs(y.left)>1||Math.abs(y.right-w)>1||z.left<0||z.right>w||p.scrollWidth>p.clientWidth+1||!translateZero(c.translate)||c.transform!=='none'){document.body.dataset.result='BHO337_GEOMETRY_'+f.dataset.phase.toUpperCase()+'_'+w+'_BASE';throw Error('geometry');}a.style.translate='-50%';a.style.transform='translateX(-50%)';const stress=a.getBoundingClientRect();if(Math.abs(stress.left)>1||Math.abs(stress.right-w)>1||!translateZero(c.translate)||c.transform!=='none'){document.body.dataset.result='BHO337_GEOMETRY_'+f.dataset.phase.toUpperCase()+'_'+w+'_OVERRIDE';throw Error('override');}n++;}if(n!==10||idle!==15)throw Error('case count');document.body.dataset.result='BHO324_BROWSER_GEOMETRY_OK';}catch(e){if(!document.body.dataset.result?.startsWith('BHO337_GEOMETRY_'))document.body.dataset.result='BHO324_BROWSER_GEOMETRY_FAILED';}});</script>"""
    chrome=next((p for n in ("google-chrome","google-chrome-stable","chromium","chromium-browser") if (p:=shutil.which(n))),None)
    assert chrome,"BHO324_BROWSER_REQUIRED"
    with tempfile.TemporaryDirectory(prefix="apois-bho324-", ignore_cleanup_errors=True) as temp:
        page=pathlib.Path(temp)/"geometry.html"
        page.write_text("<!doctype html><html><head><meta charset='utf-8'></head><body>"+"".join(frames)+script+"</body></html>")
        # CDP reads the live DOM rather than relying on dump-dom virtual time.
        runner=pathlib.Path(temp)/"geometry.mjs"
        runner.write_text(CDP_DISCOVERY + r'''
import {spawn} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
const [chrome,profile,url]=process.argv.slice(2);
const child=spawn(chrome,["--headless","--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND","--no-first-run","--no-default-browser-check","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","pipe"]});
let spawnFailed=false,diagnostic="NONE";
child.on("error",()=>{spawnFailed=true;diagnostic="SPAWN_ERROR";});
child.stderr?.on("data",chunk=>{
 const msg=String(chunk);
 // Never emit raw Chrome logs, paths, URLs, or command arguments.
 if(/error while loading shared libraries|cannot open shared object file/i.test(msg))diagnostic="MISSING_LIBRARY";
 else if(/no space left on device|disk quota exceeded/i.test(msg))diagnostic="DISK";
 else if(/resource temporarily unavailable|cannot allocate memory|out of memory|pthread_create/i.test(msg))diagnostic="RESOURCE";
 else if(/permission denied|operation not permitted/i.test(msg)&&diagnostic==="NONE")diagnostic="PERMISSION";
});
let socket;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let stage="CHROME_START";
try{
 let port;
 for(let i=0;i<220;i++){
  if(spawnFailed||child.exitCode!==null||child.signalCode!==null){if(diagnostic==="NONE")diagnostic="EARLY_EXIT";throw Error("chrome exited");}
  try{port=Number((await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]);if(port>0)break;}catch{}
  await sleep(100);
 }
 if(!port){if(diagnostic==="NONE")diagnostic="PORT_TIMEOUT";throw Error("no port");}
 stage="CDP_DISCOVERY";
 const target=await discoverPage(port,async address=>{
  const response=await fetch(address,{redirect:'error',signal:AbortSignal.timeout(1200)});
  if(!response.ok)throw Error('not ready');
  return response.json();
 },sleep,()=>!spawnFailed&&child.exitCode===null&&child.signalCode===null);
 stage="CDP_CONNECT";
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("socket timeout")),5000);socket.onopen=()=>{clearTimeout(timer);resolve()};socket.onerror=()=>{clearTimeout(timer);reject(Error("socket error"))};});
 let id=0;const pending=new Map();
 socket.onmessage=e=>{const message=JSON.parse(e.data);const p=pending.get(message.id);if(p){pending.delete(message.id);clearTimeout(p.timer);message.error?p.reject(Error("cdp error")):p.resolve(message.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;const timer=setTimeout(()=>{pending.delete(key);reject(Error("cdp timeout"));},5000);pending.set(key,{resolve,reject,timer});socket.send(JSON.stringify({id:key,method,params}));});
 stage="CDP_NAVIGATE";
 await send("Page.enable");const nav=await send("Page.navigate",{url});if(nav.errorText)throw Error("navigation");
 stage="CDP_GEOMETRY_RESULT";
 for(let i=0;i<200;i++){
  const result=await send("Runtime.evaluate",{expression:"document.body?.dataset.result || ''",returnByValue:true});
  const value=result.result?.value;
  if(typeof value==="string"&&/^(?:BHO324_BROWSER_GEOMETRY_(?:OK|FAILED)|BHO337_GEOMETRY_(?:PICKUP|TRIP)_(?:320|360|412|540|800)_(?:BASE|OVERRIDE))$/.test(value)){process.stdout.write(value);process.exitCode=value.endsWith("_OK")?0:1;stage="DONE";break;}
  await sleep(100);
 }
 if(stage!=="DONE")throw Error("no result");
}catch{if(stage==="CHROME_START")process.stderr.write("BHO424_CHROME_"+(diagnostic==="NONE"?"UNKNOWN":diagnostic)+"\n");process.stdout.write("BHO328_"+stage+"_FAILED");process.exitCode=1;}
finally{try{socket?.close();}catch{}if(child.exitCode===null&&child.signalCode===null){const closed=new Promise(resolve=>child.once("close",resolve));child.kill("SIGTERM");await Promise.race([closed,sleep(3000)]);if(child.exitCode===null&&child.signalCode===null){child.kill("SIGKILL");await Promise.race([closed,sleep(3000)]);}}}
''',encoding='utf-8')
        node=shutil.which("node")
        assert node,"BHO328_NODE_REQUIRED"
        try:
            proc=subprocess.run([node,str(runner),chrome,temp+"/profile",page.as_uri()],capture_output=True,timeout=90)
        except subprocess.TimeoutExpired:
            raise AssertionError("BHO328_CDP_PROCESS_TIMEOUT") from None
        def report_launch_diagnostic(result):
            diagnostic=result.stderr.decode(errors="replace").strip()
            allowed={"BHO424_CHROME_SPAWN_ERROR","BHO424_CHROME_MISSING_LIBRARY","BHO424_CHROME_DISK","BHO424_CHROME_RESOURCE","BHO424_CHROME_PERMISSION","BHO424_CHROME_EARLY_EXIT","BHO424_CHROME_PORT_TIMEOUT","BHO424_CHROME_UNKNOWN"}
            if diagnostic in allowed: print(diagnostic,flush=True)
        report_launch_diagnostic(proc)
        code=proc.stdout.decode(errors="replace").strip()
        # A fresh browser profile may recover from a transient launch failure.
        # Never retry a failed geometry assertion or bypass a CDP failure.
        if proc.returncode!=0 and code=="BHO328_CHROME_START_FAILED":
            print("BHO379_CHROME_START_RETRY_FRESH_PROFILE",flush=True)
            try:
                proc=subprocess.run([node,str(runner),chrome,temp+"/profile-retry",page.as_uri()],capture_output=True,timeout=90)
            except subprocess.TimeoutExpired:
                raise AssertionError("BHO328_CDP_PROCESS_TIMEOUT") from None
            report_launch_diagnostic(proc)
            code=proc.stdout.decode(errors="replace").strip()
        allowed={"BHO328_CHROME_START_FAILED","BHO328_CDP_DISCOVERY_FAILED","BHO328_CDP_CONNECT_FAILED","BHO328_CDP_NAVIGATE_FAILED","BHO328_CDP_GEOMETRY_RESULT_FAILED","BHO324_BROWSER_GEOMETRY_FAILED"}
        assert proc.returncode==0 and code=="BHO324_BROWSER_GEOMETRY_OK",code if code in allowed or re.fullmatch(r"BHO337_GEOMETRY_(?:PICKUP|TRIP)_(?:320|360|412|540|800)_(?:BASE|OVERRIDE)",code) else "BHO328_CDP_UNEXPECTED_RESULT"
    print("BHO324_COMPILED_HUD_FULL_WIDTH_10_CASES_OK_NOT_PHYSICAL_APPROVAL")
    print("BHO390_COMPILED_IDLE_CONTROLS_15_CASES_OK_NOT_PHYSICAL_APPROVAL")

if __name__=="__main__":
    assert len(sys.argv)==2 or (len(sys.argv)==3 and sys.argv[1]=="--install-compat")
    try:
        if sys.argv[1:]==["--test-discovery"]:test_discovery()
        elif len(sys.argv)==3:install_compat(pathlib.Path(sys.argv[2]))
        else:verify(pathlib.Path(sys.argv[1]))
    except AssertionError as e:
        code=str(e)
        print(code if re.fullmatch(r"BHO(?:324|328|330|333|337|338)_[A-Z0-9_]+",code) else "BHO328_STATIC_ASSERTION_FAILED",flush=True)
        sys.exit(1)
    except OSError as e:
        print("BHO350_VERIFIER_OS_ERROR errno="+str(e.errno if isinstance(e.errno,int) else 0),flush=True)
        sys.exit(1)
    except Exception as e:
        allowed={"ValueError","TypeError","UnicodeDecodeError","RuntimeError","BadZipFile","IndexError","KeyError"}
        print("BHO350_VERIFIER_UNEXPECTED_"+(type(e).__name__ if type(e).__name__ in allowed else "OTHER"),flush=True)
        sys.exit(1)
