import test from 'node:test';
import assert from 'node:assert/strict';
import {patchMenuBho381} from './apply-driver-menu-bho381.candidate.mjs';
const paths=['app','corridas','carteira','ganhos','notificacoes','perfil','seguranca','status','suporte','configuracoes'];
const fixtureRoute=()=>'{!active && !incoming && !ratingRide && (<button data-apois-driver-idle-menu="true">Menu</button>)}\n<DriverSideMenu homeControls={!active&&!incoming&&!ratingRide?<div data-apois-driver-menu-home-controls="true" className="space-y-3"><section><button aria-checked={online} disabled={(!online&&!!effectiveStatusBlock)||gpsStatus==="loading"} onClick={toggleOnline}>Online</button>{effectiveStatusBlock&&<p role="alert">{effectiveStatusBlock}</p>}</section><IdleBottomPanel/></div>:null}/>';
const fixtureMenu=(routes,earnings='Financeiro')=>'const NAV_LINKS = [\n'+routes.map(k=>'{ to: "/motorista/'+k+'", label: "'+(k==='ganhos'?earnings:k)+'", icon: Icon },').join('\n')+'\n] as const;\nfunction normalizeApprovalStatus(){}\n<SheetContent data-apois-driver-menu-fixed-v5 onOpenChange={onOpenChange}><SheetHeader data-apois-driver-menu-header-v5 className="old"><MovviLogo size={56}/><SheetTitle>Title</SheetTitle><SheetDescription>Menu</SheetDescription></SheetHeader><div data-apois-driver-menu-scroll-v5 className="scroll">{homeControls}<div data-apois-driver-sidebar-profile-v3>{profile?.rating}{profile?.total_ratings}</div><section data-apois-driver-sidebar-tools-v1><button onClick={() => openOperationalTool("calls")}>Solicitações disponíveis</button><button onClick={() => openOperationalTool("status")}>Teste de Status</button></section><nav aria-label="Navegação do motorista">{NAV_LINKS.map((item) => (<Link to={item.to} onClick={()=>onOpenChange(false)} activeProps={{className:"active"}}>{item.label}</Link>))}</nav><button onClick={handleSwitchPartnerProfile}>Trocar perfil de parceiro</button><button onClick={onLogout}>Sair</button></div></SheetContent>';
for(const [label,rs,earnings] of [['historical full list',paths,'Financeiro'],['wallet compatibility redirect only',paths.filter(x=>x!=='carteira'),'Ganhos'],['additional existing route',paths.concat('documentos'),'Financeiro']]){
 test(label,()=>{const result=patchMenuBho381(fixtureRoute(),fixtureMenu(rs,earnings),'');
  assert.equal(result.route.split('onClick={toggleOnline}').length,2);
  assert.equal(result.menu.split('data-apois-driver-menu-group-bho381').length,4);
  assert.equal(result.menu.split('openOperationalTool("calls")').length,2);
  assert.equal(result.menu.split('openOperationalTool("status")').length,2);
  assert.ok(result.menu.includes('label: "Ganhos"'));
  for(const p of rs)assert.ok(result.menu.includes('to: "/motorista/'+p+'"'));
  if(!rs.includes('carteira'))assert.ok(!result.menu.includes('to: "/motorista/carteira"'));
 });
}
test('required route missing',()=>assert.throws(()=>patchMenuBho381(fixtureRoute(),fixtureMenu(paths.filter(x=>x!=='perfil')),''),/NAV_REQUIRED_PERFIL/));
test('duplicate destination rejected',()=>assert.throws(()=>patchMenuBho381(fixtureRoute(),fixtureMenu(paths.concat('perfil')),''),/NAV_ROUTE_UNIQUENESS/));
test('duplicate patch rejected',()=>{const r=patchMenuBho381(fixtureRoute(),fixtureMenu(paths),'');assert.throws(()=>patchMenuBho381(r.route,r.menu,r.css),/ALREADY_APPLIED/);});

test('BHO390 explicit opposite anchors preserve original click handlers',()=>{const r=patchMenuBho381(fixtureRoute(),fixtureMenu(paths),'');assert.equal(r.route.split('onClick={toggleOnline}').length,2);assert.equal(r.route.split('data-apois-driver-idle-menu="true"').length,2);assert.match(r.css,/APOIS_BHO390_IDLE_CONTROL_SEPARATION/);assert.ok(r.css.includes('left:auto!important;right:max(12px,env(safe-area-inset-right))!important'));assert.ok(r.css.includes('left:max(12px,env(safe-area-inset-left))!important;right:auto!important'));});
