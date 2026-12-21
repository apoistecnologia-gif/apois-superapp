// BHO1188. Apply to the final web sources after BHO1186, before typecheck.
import assert from 'node:assert/strict';
import {existsSync, lstatSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

function one(text, anchor, replacement) {
  assert.equal(text.split(anchor).length, 2, 'PIX88_CONTRACT: ' + anchor.slice(0, 70));
  return text.replace(anchor, () => replacement);
}

function label(text, variable) {
  const old = `if (${variable} === "pix_direct") return "Pix direto ao motorista";`;
  return one(text, old, `if (${variable} === "pix_direct_apois") return "Pix direto ao motorista";\n  ` + old);
}

export function driverRoute88(source) {
  for (const anchor of ['<RideChat86 key={active.id} rideId={active.id}/>', 'data-apois-driver-tools86="true"',
    '<SafetyCard key={active.id} role="driver"', 'apois:driver-resync-964', 'duration_min,payment_method,',
    'onConfirm={onStartPin}', 'safety_code:code', 'stillAssigned964()', 'onConfirm={handleComplete}']) {
    assert.ok(source.includes(anchor), 'PIX88_BASE_CONTRACT: ' + anchor);
  }
  let route = 'import {DriverPixWait88, useDriverPix88} from "@/components/DriverPix88";\n' + label(source, 'method');
  const patch = (old, value) => { route = one(route, old, value); };
  const pinState = 'const [qa236PinOpen,setQa236PinOpen]=useState<string|null>(null);';
  patch(pinState, `const pix88 = useDriverPix88(active,driverId);
  const pixBlocked88 = pix88.blocked;
  const operationalRide88 = pixBlocked88 ? null : active;
  ${pinState}`);

  // A partial accept/Realtime response must not silently demote a known Pix ride.
  patch('const accepted = r as RideRow;', `const accepted = offer.payment_method==="pix_direct_apois"
        ? {...(r as RideRow),payment_method:offer.payment_method} : r as RideRow;`);
  patch('const clean = {...row} as Record<string, unknown>;', `const clean = {...row} as Record<string, unknown>;
      const knownPix88 = [activeRef.current,queuedRideRef.current,incomingRef.current].some(
        known => known?.id===row.id && known.payment_method==="pix_direct_apois");
      if (knownPix88) clean.payment_method="pix_direct_apois";`);
  patch('if(!active?.id){pinArrivalSeen.current=null;', 'if(pixBlocked88 || !active?.id){pinArrivalSeen.current=null;');
  patch('},[active?.id,active?.status]);\n  const [qa280Recovering', '},[active?.id,active?.status,pixBlocked88]);\n  const [qa280Recovering');
  patch('if(!active||active.status!=="motorista_a_caminho"||gpsStatus', 'if(pixBlocked88||!active||active.status!=="motorista_a_caminho"||gpsStatus');
  patch('},[active?.id,active?.status,position,gpsStatus,callArrive]);', '},[active?.id,active?.status,position,gpsStatus,callArrive,pixBlocked88]);');
  patch('{active && qa236PinOpen===active.id', '{!pixBlocked88 && active && qa236PinOpen===active.id');
  patch('const stillAssigned964 = () => !!driverId', 'const stillAssigned964 = () => !pixBlocked88 && !!driverId');
  patch('{!incoming && !ratingRide && active && active.status === "motorista_a_caminho" && (',
    '{!pixBlocked88 && !incoming && !ratingRide && active && active.status === "motorista_a_caminho" && (');
  patch('{!incoming && !ratingRide && active?.status==="motorista_chegou" && qa236PinOpen!==active.id',
    '{!pixBlocked88 && !incoming && !ratingRide && active?.status==="motorista_chegou" && qa236PinOpen!==active.id');

  // Do not arm Android pickup arrival on acceptance, retry or app resume until received.
  // Keep the normal driver presence/GPS and active-ride ownership throughout the wait.
  const notification = route.split('\n').find(s => s.includes('useApoisOperationalNotification("motorista",'));
  assert.ok(notification && notification.includes('active.origin_lng') && notification.includes('active?.status'));
  patch(notification, notification.replace(/\bactive\b/g, 'operationalRide88'));
  patch('void setApoisOperationalNotification("motorista", true, accepted.id,',
    'if (accepted.payment_method!=="pix_direct_apois") void setApoisOperationalNotification("motorista", true, accepted.id,');
  patch('if (!ride || !userId || !["motorista_a_caminho","motorista_chegou","em_viagem"].includes(ride.status) || qa280Recovering)',
    'if (pixBlocked88 || !ride || !userId || !["motorista_a_caminho","motorista_chegou","em_viagem"].includes(ride.status) || qa280Recovering)');

  // Gate both route calculation and voice/camera; the normal phase key re-arms on release.
  patch('const inNavigationMode = isNavigationRideStatus(active?.status);', 'const inNavigationMode = isNavigationRideStatus(operationalRide88?.status);');
  patch('const activeRouteKey = active ?', 'const activeRouteKey = !pixBlocked88 && active ?');
  patch('const activeNavigationDestination = useMemo(() => {\n    if (!active)',
    'const activeNavigationDestination = useMemo(() => {\n    if (pixBlocked88 || !active)');
  patch('}, [active,stopCompleted]);', '}, [active,stopCompleted,pixBlocked88]);');
  patch('const qa239ExternalOnly=():boolean=>!active||', 'const qa239ExternalOnly=():boolean=>pixBlocked88||!active||');
  patch('active?.destination_lng,previewTargetKey]);', 'active?.destination_lng,previewTargetKey,pixBlocked88]);');
  patch('const s = active?.status as RideStatus | undefined;', 'const s = operationalRide88?.status as RideStatus | undefined;');
  patch('notifyRideStatus("motorista", s);\n  }, [active?.status]);', 'notifyRideStatus("motorista", s);\n  }, [operationalRide88?.status]);');
  patch('if (!active) { lastSpokenStatusRef.current = null; return; }',
    'if (pixBlocked88 || !active) { lastSpokenStatusRef.current = null; return; }');
  patch('}, [active?.id, active?.status]);\n  const spokenGuidanceRef',
    '}, [active?.id, active?.status, pixBlocked88]);\n  const spokenGuidanceRef');

  // Only server-originated terminal states release the current offer. Do not
  // time out locally, redispatch the old QR or clear a different assignment.
  const core = 'const applyActiveCore = (r: RideRow, authoritativeSnapshot = false, suppressRating535 = false) => {';
  patch(core, `const pixEnded88 = (r:RideRow) => r.status==="expired" && r.payment_method==="pix_direct_apois" &&
      ["apois_pix_timeout","apois_pix_timeout_review","apois_pix_driver_cancel"].includes(r.cancellation_reason??"");
    ${core}`);
  patch('const terminalEvent = r.status === "finalizada"', 'const terminalEvent = pixEnded88(r) || r.status === "finalizada"');
  patch('const terminal = ["finalizada", "cancelada_passageiro", "cancelada_motorista"].includes(r.status);',
    'const terminal = pixEnded88(r) || ["finalizada", "cancelada_passageiro", "cancelada_motorista"].includes(r.status);');
  patch('["finalizada","cancelada_passageiro","cancelada_motorista"].includes(r.status) ? r : null;',
    '(pixEnded88(r) || ["finalizada","cancelada_passageiro","cancelada_motorista"].includes(r.status)) ? r : null;');
  // A Pix timeout has no rating sheet to show. If the authoritative snapshot also
  // has a fresh offer, show it immediately rather than losing another poll cycle.
  patch('if (canReceiveNext && !previousTerminal && !ratingRef.current && pending) presentOffer(pending);',
    'if (canReceiveNext && (!previousTerminal || pixEnded88(previousTerminal)) && !ratingRef.current && pending) presentOffer(pending);');
  patch('} else if (r.status === "cancelada_passageiro" || r.status === "cancelada_motorista") {',
    '} else if (pixEnded88(r) || r.status === "cancelada_passageiro" || r.status === "cancelada_motorista") {');
  patch('if (wasActive && r.status === "cancelada_passageiro") {',
    `if (wasActive && pixEnded88(r) && r.cancellation_reason==="apois_pix_timeout_review") {
          toast.warning("O prazo do Pix terminou. Não se desloque.", {
            description:"Se houve crédito, confira o extrato e procure o suporte. Não solicite outro Pix.",duration:10000,
          });
        } else if (wasActive && pixEnded88(r) && r.cancellation_reason==="apois_pix_timeout") {
          toast.info("O prazo do Pix terminou. Corrida cancelada.");
        }
        if (wasActive && r.status === "cancelada_passageiro") {`);
  const rail = '<div data-apois-driver-tools86="true">';
  patch(rail, `{!ratingRide && active && pixBlocked88 && <DriverPixWait88 key={active.id} pix={pix88} onCancel={async()=>{
          if(!await confirmMotoristaAction("Cancelar corrida?","Se houve um Pix, confira o extrato e procure o suporte. Não solicite outro pagamento.","Cancelar corrida","Manter corrida"))return;
          if(!bho422Mounted.current || bho422AuthRevoked.current || !driverId || !userId || bho422Scope.current!==userId ||
             activeRef.current?.id!==active.id || activeRef.current.driver_id!==driverId ||
             activeRef.current.status!==active.status || activeRef.current.payment_method!=="pix_direct_apois")return;
          await handleDriverCancelRide("Cancelado pelo motorista");
        }}/>}
        ${rail}`);
  return route;
}

export const sources88 = {
  route: 'routes/motorista.app.tsx', profile: 'routes/motorista.perfil.tsx',
  recovery: 'components/DriverActiveRideRecovery.tsx', history:'routes/motorista.corridas.tsx',
  detail:'routes/motorista.corridas.$id.tsx', earnings:'routes/motorista.ganhos.tsx', receipt:'lib/driverReceipt.ts',
};

export function transform88({route,profile,recovery,history,detail,earnings,receipt}) {
  const summary = '<section data-apois-driver-stats-bho419';
  profile = 'import {DriverPixKey88} from "@/components/DriverPix88";\n' + one(profile, summary,
    `{driver && userId && !loggingOut && <DriverPixKey88 key={userId} authId={userId}/>}
          ${summary}`);
  // This read-only fallback also mounts away from the main route (bottom nav).
  // Leave the entire Pix pickup, including recovery, to its authoritative owner.
  const columns = 'id,status,origin_lat,origin_lng,destination_lat,destination_lng';
  assert.equal(recovery.split(columns).length,3,'PIX88_RECOVERY');
  recovery = one(recovery.replaceAll(columns, columns+',payment_method'),
    'type ActiveRide = {', 'type ActiveRide = {\n  payment_method: string;');
  recovery = one(recovery, 'if (!ride) return null;\n    return ride.status',
    'if (!ride || (ride.payment_method==="pix_direct_apois" && ride.status!=="em_viagem")) return null;\n    return ride.status');
  recovery = one(recovery, 'if (!ride || ride.status === "motorista_chegou") return null;',
    'if (!ride || !destination || ride.status === "motorista_chegou") return null;');
  earnings = one(label(earnings,'value'), 'item.paymentMethod === "pix_direct" ?',
    'item.paymentMethod === "pix_direct_apois" ? "Pix direto (sem verificação bancária)" : item.paymentMethod === "pix_direct" ?');
  detail = one(label(detail,'method'), '{ride.status === "finalizada" && ride.payment_method !== "pix_direct" ? (',
    `{ride.status === "finalizada" && ride.payment_method === "pix_direct_apois" && <p className="text-sm">Recebimento declarado pelo motorista, sem verificação bancária.</p>}
              {ride.status === "finalizada" && ride.payment_method !== "pix_direct_apois" && ride.payment_method !== "pix_direct" ? (`);
  return {route:driverRoute88(route), profile, recovery, history:label(history,'method'), detail, earnings, receipt:label(receipt,'value')};
}

export function install88(directory) {
  const root = realpathSync(directory);
  assert.ok(basename(root)==='partner-motorista' && basename(dirname(root))==='.work');
  const input={}, paths={};
  for (const [name,source] of Object.entries(sources88)) {
    const path=join(root,'src',source), stat=lstatSync(path);
    assert.ok(stat.isFile() && stat.nlink===1 && stat.size<4*1024*1024 && realpathSync(path)===path);
    paths[name]=path;
    input[name]=readFileSync(path,'utf8');
  }
  const output=transform88(input);
  const target=join(root,'src','components','DriverPix88.tsx');
  assert.ok(!existsSync(target) && realpathSync(dirname(target))===dirname(target));
  writeFileSync(target,readFileSync(new URL('DriverPix88.tsx', import.meta.url)),{flag:'wx'});
  for (const [name,path] of Object.entries(paths)) writeFileSync(path,output[name],'utf8');
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length,3);
  install88(process.argv[2]);
  console.log('BHO1188_DRIVER_PIX_DIRECT_BOUND');
}
