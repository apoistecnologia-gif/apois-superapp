// Final presentation pass in the disposable Motorista workspace. Keep the native
// modal, including its fail-closed event handlers, and the trip authority intact.
import assert from 'node:assert/strict';
import {lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const attribute = 'data-apois-early-finish';
const dialog = `dialog[data-apois-driver-confirmation][${attribute}]`;
const night = `
  color-scheme:dark; --panel:#1b2434; --ink:#f8fafc; --muted:#cbd5e1;
  --edge:#37465b; --accent:#ff9a9e; --tint:#40242f; --ring:#93c5fd;`;
const card = `
/* APOIS_DRIVER_EARLY_FINISH: scoped to the exceptional drop-off decision. */
${dialog} {
  color-scheme:light; --panel:#fff; --ink:#1f2937; --muted:#475569;
  --edge:#e2e8f0; --accent:#b91c1c; --tint:#fff1f2; --ring:#2563eb;
  --edge-x:max(16px,env(safe-area-inset-left),env(safe-area-inset-right));
  --edge-y:max(16px,env(safe-area-inset-top),env(safe-area-inset-bottom));
  box-sizing:border-box; position:fixed; inset:0; margin:auto;
  width:calc(100% - 2 * var(--edge-x)); max-width:26rem; height:fit-content;
  max-height:calc(100vh - 2 * var(--edge-y)); max-height:calc(100dvh - 2 * var(--edge-y));
  overflow:auto; overscroll-behavior:contain; text-align:left;
  padding:clamp(16px,5vw,24px); background:var(--panel); color:var(--ink);
  border:1px solid var(--edge); border-radius:22px; box-shadow:0 16px 48px #0f172a38;
}
${dialog}[${attribute}="night"] {${night}}
@media (prefers-color-scheme:dark) {
  ${dialog}[${attribute}="auto"] {${night}}
}
${dialog}::backdrop { background:rgb(15 23 42 / 46%); }
${dialog} h2 {
  display:flex; align-items:center; gap:14px; margin:0 0 14px; color:var(--ink);
  font-size:1.25rem; font-weight:750; line-height:1.25; overflow-wrap:anywhere;
}
${dialog} h2::before {
  content:""; flex:none; width:18px; height:18px; margin:0 7px;
  border-radius:50% 50% 50% 8%; transform:rotate(-45deg);
  background:radial-gradient(circle,var(--tint) 3px,var(--accent) 3.5px);
  box-shadow:0 0 0 7px var(--tint);
}
${dialog} p { margin:0 0 20px; font-size:1rem; line-height:1.45; color:var(--muted); }
${dialog} p span { display:block; margin-top:8px; color:var(--ink); font-weight:550; }
${dialog} .apois-driver-confirm-actions { display:flex; flex-wrap:wrap; gap:10px; }
${dialog} button {
  flex:1 1 9.5rem; min-width:0; min-height:48px; padding:12px 10px;
  border:1px solid transparent; border-radius:14px; background:var(--ink); color:var(--panel);
  font:inherit; font-weight:700; line-height:1.3; overflow-wrap:anywhere;
}
${dialog} button.apois-driver-confirm-primary { background:var(--tint); border-color:var(--accent); color:var(--accent); }
${dialog} button:focus-visible { outline:3px solid var(--ring); outline-offset:3px; }
@media (max-height:400px) {
  ${dialog} { padding:16px; }
  ${dialog} h2, ${dialog} p { margin-bottom:12px; }
}
`;

// Decorate only the early-finish call. Other users of the common dialog (stop,
// cancellation, pending operation) must keep their content and full-screen CSS.
const insertAt = 'body.textContent=message;';
const changes = [
  ['rejectLabel:string):Promise<boolean>{', 'rejectLabel:string,kind?:"early-finish"):Promise<boolean>{'],
  [insertAt, `${insertAt}
    if(kind==="early-finish"){
      let theme="auto";
      try {
        const mode=window.localStorage.getItem("apois.maps.appearance.v1");
        if(mode==="night")theme="night";
        else if(mode==="classic"||mode==="drive"||mode==="rural")theme="day";
      } catch { /* Match the device when the map preference is unavailable. */ }
      dialog.setAttribute("${attribute}",theme);
      const hint=document.createElement("span");
      hint.textContent="O passageiro solicitou desembarque neste local? Só encerre com o veículo parado em segurança.";
      body.append(hint);
    }`],
  ['const confirmed=await confirmMotoristaAction("Finalizar fora do destino?",message+" O passageiro solicitou desembarque neste local? Pare em um local seguro.","Encerrar corrida","Manter viagem");',
   'const confirmed=await confirmMotoristaAction("Encerrar a corrida aqui?",message,"Encerrar corrida","Manter viagem","early-finish");']
];

function count(s, marker) { return s.split(marker).length - 1; }

export function patchEarlyFinish(route, css) {
  const applied = route.includes(attribute);
  assert.equal(applied, css.includes(attribute), 'early finish: incomplete installation');
  assert.ok(route.includes('APOIS_BHO964_DRIVER') && css.includes('APOIS_BHO964_SAFE_AREAS'), 'early finish: final pass required');
  for (const token of ['function confirmMotoristaAction(', 'async function askDriverEarlyFinish(',
    'dialog.showModal();decline.focus();', 'dialog.addEventListener("cancel",', 'dialog.addEventListener("close",dismiss)',
    'window.addEventListener("pagehide",dismiss', 'accept.addEventListener("click",()=>finish(true))',
    'decline.addEventListener("click",dismiss)', 'onConfirm={handleComplete}']) {
    assert.equal(count(route,token), 1, 'early finish: confirmation contract changed');
  }
  assert.equal(count(route,'await askDriverEarlyFinish(ride,'), 3, 'early finish: unexpected decision paths');
  for (const [before,after] of changes) {
    assert.equal(count(route,applied ? after : before), 1, 'early finish: route anchor changed');
    if (!applied) route = route.replace(before, () => after);
  }

  // The two map-hiding selectors, the full-page dialog and its opaque backdrop
  // must all opt out together. :where() leaves specificity unchanged elsewhere.
  const full = 'dialog[data-apois-driver-confirmation][open]';
  const other = `${full}:where(:not([${attribute}]))`;
  const selector = applied ? other : full;
  const start = css.indexOf('/* APOIS_BHO826_NOTICES');
  const backdrop = css.indexOf(selector+'::backdrop{', start);
  const end = css.indexOf('}',backdrop);
  assert.ok(start>=0 && backdrop>start && end>backdrop, 'early finish: missing full-screen rules');
  const notices = css.slice(start,end+1);
  assert.equal(count(notices,`body:has(${selector})`), 2, 'early finish: map visibility contract changed');
  assert.equal(count(notices,selector+'{'), 1, 'early finish: dialog layout changed');
  assert.equal(count(css,full), 4, 'early finish: unexpected full-screen selector');
  if (applied) {
    assert.equal(count(css,card), 1, 'early finish: card stylesheet changed');
    return {route,css};
  }
  return {route,css:css.slice(0,start)+notices.replaceAll(full,other)+css.slice(end+1)+card};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length,3);
  const root=realpathSync(process.argv[2]);
  assert.ok(basename(root)==='partner-motorista' && basename(dirname(root))==='.work');
  const files=['routes/motorista.app.tsx','styles.css'].map(relative=>{
    const path=join(root,'src',relative), stat=lstatSync(path);
    assert.ok(stat.isFile() && stat.nlink===1 && stat.size<4*1024*1024 && realpathSync(path)===path);
    return path;
  });
  const input=files.map(path=>readFileSync(path,'utf8'));
  const {route,css}=patchEarlyFinish(...input);
  if (route!==input[0]) writeFileSync(files[0],route);
  if (css!==input[1]) writeFileSync(files[1],css);
  console.log('APOIS_DRIVER_EARLY_FINISH_CARD_OK');
}
