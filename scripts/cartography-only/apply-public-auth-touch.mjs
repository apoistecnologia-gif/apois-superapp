// Final public auth touch-target correction, shared by exact HML QA and APK chain.
// Public touch and narrowly scoped authenticated visual correction. No handler, route, identity, or submission changes.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
const [kind,path]=process.argv.slice(2);
assert.ok(['passenger','driver'].includes(kind));
const root=realpathSync(path);
assert.ok(root.endsWith(kind==='passenger'?'/.work/corridas':'/.work/partner-motorista'));
const target=' data-apois-public-touch-v1="true" style={{minHeight:44,minWidth:44,display:"inline-flex",alignItems:"center",justifyContent:"center"}}';
function patch(file,patterns){
 const p=join(root,'src/routes',file);
 let s=readFileSync(p,'utf8');
 assert.ok(!s.includes('data-apois-public-touch-v1'),file+' already patched');
 for(const [re,min,max] of patterns){
  const matches=[...s.matchAll(re)];
  assert.ok(matches.length>=min&&matches.length<=max,file+' anchor count '+re+' '+matches.length);
  s=s.replace(re,m=>m+target);
 }
 writeFileSync(p,s);
 console.log('APOIS_PUBLIC_TOUCH_V1 '+file);
}
if(kind==='passenger'){
 patch('_public.login.tsx',[[/<Link to="\/recuperar-senha"/g,1,1],[/<Link to="\/cadastro"/g,1,1]]);
 patch('_public.cadastro.tsx',[[/aria-label=\{showPassword\s*\?\s*"[^"]+"\s*:\s*"Mostrar senha"\}/g,1,1],[/<Checkbox id="terms"/g,1,1]]);
 patch('_public.recuperar-senha.tsx',[[/<Link to="\/login"/g,1,3]]);
}else{
 patch('motorista.login.tsx',[[/<Link to="\/motorista\/cadastro"/g,1,1]]);
}

function privateEdit(file,changes){
 const p=join(root,'src/routes',file);
 let s=readFileSync(p,'utf8');
 for(const [from,to] of changes){
  assert.equal(s.split(from).length,2,file+' private visual anchor '+from);
  s=s.replace(from,()=>to);
 }
 writeFileSync(p,s);
 console.log('APOIS_PRIVATE_VISUAL_V1 '+file);
}
if(kind==='passenger'){
 // Find the actual version paragraph, including a JSX version expression.
 // Scope the change to the profile footer; never depend on historical color tokens.
 const profile=join(root,'src/routes/_authenticated.perfil.tsx');
 const profileSource=readFileSync(profile,'utf8');
 const paragraphs=[...profileSource.matchAll(/<p\b([^>]*)>((?:(?!<\/p>).)*)<\/p>/gs)];
 const versions=paragraphs.filter(m=>/\bVersão\b|\b(?:appVersionLabel|versionLabel|appVersion|versionText)\b/i.test(m[2]));
 assert.equal(versions.length,1,'Passenger version footer visual anchor (paragraphs: '+paragraphs.map(m=>m[2].trim().slice(0,160)).join(' | ')+')');
 const [whole,attrs,body]=versions[0];
 assert.ok(!/\bstyle\s*=|\bdata-apois-version-contrast-v1\b/.test(attrs),'Unexpected version footer inline style or duplicate marker');
 const versionNext='<p'+attrs+' data-apois-version-contrast-v1="true" style={{color:"#4B5563"}}>'+body+'</p>';
 assert.equal(profileSource.split(whole).length,2,'Unique version footer');
 let refinedProfile=profileSource.replace(whole,()=>versionNext);
 // MenuLink's value is visible identity data, not an intentional hidden label.
 // Preserve the full name and any other long value by wrapping inside its existing column.
 const valueParagraphs=[...refinedProfile.matchAll(/<p className="([^"]*\btruncate\b[^"]*)">\{value\}<\/p>/g)];
 assert.equal(valueParagraphs.length,1,'Passenger profile menu value visual anchor');
 const [valueParagraph,valueClasses]=valueParagraphs[0];
 const wrappedValue='<p data-apois-profile-value-v1="true" className="'+valueClasses.replace(/\btruncate\b/,'whitespace-normal [overflow-wrap:anywhere]')+'">{value}</p>';
 refinedProfile=refinedProfile.replace(valueParagraph,()=>wrappedValue);
 writeFileSync(profile,refinedProfile);
 console.log('APOIS_PASSENGER_PROFILE_VALUE_WRAP_V1');
 console.log('APOIS_PASSENGER_VERSION_CONTRAST_V1');
 // Keep all five destinations and the existing safe area. Remove horizontal
 // padding from each link so the full notification label fits at 320px.
 const navPath=join(root,'src/components/BottomNavigation.tsx');
 let nav=readFileSync(navPath,'utf8');
 const navAnchor='rounded-xl px-1 transition-all active:scale-90';
 assert.equal(nav.split(navAnchor).length,2,'Passenger footer link spacing anchor');
 nav=nav.replace(navAnchor,'rounded-xl px-0 transition-all active:scale-90');
 // At 320px the equal tracks measured 61px; keep the 10px font and give
 // Notifications a wider track only below 360px, without changing safe area.
 const gridAnchor='grid-cols-5';
 assert.equal(nav.split(gridAnchor).length,2,'Passenger footer grid anchor');
 nav=nav.replace(gridAnchor,'grid-cols-5 max-[359px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)]');
 const labelAnchor='"text-[10px] font-black leading-none"';
 assert.equal(nav.split(labelAnchor).length,2,'Passenger footer label anchor');
 nav=nav.replace(labelAnchor,'"text-[10px] font-black leading-none tracking-normal text-center"');
 const linkAnchor='to={item.path}';
 assert.equal(nav.split(linkAnchor).length,2,'Passenger footer route link anchor');
 nav=nav.replace(linkAnchor,linkAnchor+' data-apois-bottom-nav-v1="true"');
 writeFileSync(navPath,nav);
 console.log('APOIS_PASSENGER_BOTTOM_NAV_FIT_V1');
 privateEdit('_authenticated.corridas.tsx',[
  ['aria-pressed={filter===option.id}','aria-pressed={filter===option.id} data-apois-private-touch-v1="history-filter" style={{minHeight:44,minWidth:44}}']
 ]);
 privateEdit('_authenticated.carteira.tsx',[
  ['text-xs leading-relaxed text-[#818793]">Você pode alterar','text-xs leading-relaxed text-[#4B5563]">Você pode alterar'],
  ['text-center text-xs leading-relaxed text-[#818793]">','text-center text-xs leading-relaxed text-[#4B5563]">']
 ]);
}else{
 privateEdit('motorista.perfil.tsx',[
  ['<Body className="break-words font-semibold">Mensalidade APOIS</Body>','<Body className="break-words font-semibold text-[#111827]">Mensalidade APOIS</Body>']
 ]);
 privateEdit('motorista.corridas.tsx',[
  ['!active && "bg-card text-muted-foreground hover:text-foreground"','!active && "bg-white text-[#4B5563] hover:text-[#111827]"'],
  ['<Caption className="break-words pl-1">O resumo cobre','<Caption className="break-words pl-1 text-[#4B5563]">O resumo cobre'],
  ['<EmptyState\n              icon={ClipboardList}','<EmptyState\n              className="bg-white [&_p]:text-[#4B5563] [&_h4]:text-[#111827]"\n              icon={ClipboardList}']
 ]);
}
