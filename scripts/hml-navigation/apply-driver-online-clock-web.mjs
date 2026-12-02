// Patch only disposable Motorista UI, not courier or GPS operation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=realpathSync(process.argv[2]),here=dirname(fileURLToPath(import.meta.url));
assert.ok(root.replaceAll('\\','/').endsWith('/.work/partner-motorista'));
const p=resolve(root,'src/routes/motorista.app.tsx');
let s=readFileSync(p,'utf8');
function once(a,b){assert.equal(s.split(a).length,2,'online clock anchor drift: '+a);s=s.replace(a,()=>b)}
s='import {useDriverOnlineClock} from "@/hooks/useDriverOnlineClock";\n'+s;
once('  const [driverName, setDriverName] = useState<string>("");','  const [driverName, setDriverName] = useState<string>("");');
const mount=s.indexOf('<IdleBottomPanel');
assert.ok(mount>=0&&s.indexOf('<IdleBottomPanel',mount+1)<0);
s=s.slice(0,mount)+s.slice(mount).replace('<IdleBottomPanel','<IdleBottomPanel onlineClockUserId={userId}');
once('function IdleBottomPanel({','function IdleBottomPanel({\n  onlineClockUserId,');
const panel=s.indexOf('function IdleBottomPanel('),types=s.indexOf('}: {',panel);
assert.ok(types>panel&&types-panel<500);
s=s.slice(0,types)+s.slice(types).replace('}: {','}: {\n  onlineClockUserId:string|null;');
const panelBody=s.indexOf('}) {',types);
assert.ok(panelBody>types&&panelBody-types<800);
s=s.slice(0,panelBody)+s.slice(panelBody).replace('}) {','}) {\n  const onlineElapsed=useDriverOnlineClock(onlineClockUserId,online);');
once('label="Tempo online" ariaLabel="Tempo online indisponível" value="—"','label="Online (sessão)" ariaLabel="Tempo online confirmado nesta sessão" value={onlineElapsed}');
const dest=resolve(root,'src/hooks/useDriverOnlineClock.ts');assert.ok(!existsSync(dest));copyFileSync(resolve(here,'useDriverOnlineClock.ts'),dest);writeFileSync(p,s);
console.log('DRIVER_CONFIRMED_ONLINE_SESSION_CLOCK_UI');
