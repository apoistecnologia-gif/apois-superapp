// HML-PAX-028/029/043/049: scoped late-stage overlay, no server mutation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,realpathSync} from "node:fs";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=realpathSync(process.argv[2]);assert.ok(root.endsWith("/.work/corridas"));
const here=dirname(fileURLToPath(import.meta.url));
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"passenger read-model anchor "+a);return s.replace(a,()=>b);};
const edit=(p,fn)=>{const f=join(root,p),s=readFileSync(f,"utf8"),next=fn(s);assert.notEqual(next,s,p);writeFileSync(f,next);};
edit("src/hooks/use-auth.tsx",s=>{
 s=once(s,"  average_rating: number | null;","  average_rating: number | null;\n  total_ratings?: number | null;");
 s=once(s,'    average_rating: readNullableNumber("average_rating"),','    average_rating: readNullableNumber("average_rating"),\n    total_ratings: readNullableNumber("total_ratings"),');
 return s;
});
edit("src/routes/_authenticated.perfil.tsx",s=>{
 s='import { passengerRating } from "@/lib/passengerReadModel";\n'+s;
 s=once(s,"  averageRating: number;","  averageRating: number | null;");
 s=once(s,'    averageRating:\n      typeof profile?.average_rating === "number" && Number.isFinite(profile.average_rating)\n        ? profile.average_rating\n        : 5,','    averageRating: passengerRating(profile?.average_rating, profile?.total_ratings),');
 return once(s,"{currentProfile.averageRating}",'{currentProfile.averageRating === null ? "Sem avaliação" : currentProfile.averageRating.toLocaleString("pt-BR",{maximumFractionDigits:2})}');
});
edit("src/routes/_authenticated.notificacoes.tsx",s=>{
 s='import { uniqueOwnedNotifications, legacyFeePaymentNotice } from "@/lib/passengerReadModel";\n'+s;
 s=once(s,"{notification.title}",'{legacyFeePaymentNotice(notification) ? "Aviso de pagamento de taxa" : notification.title}');
 s=once(s,"{notification.body}",'{legacyFeePaymentNotice(notification) ? <><span>O sistema registrou um aviso de pagamento. Consulte sua carteira para verificar a situação atual.</span><span className="mt-1 block text-xs font-medium">Ref. {legacyFeePaymentNotice(notification)} · Não é comprovante de pagamento.</span></> : notification.body}');
 s=once(s,"  const requestSequence = useRef(0);","  const requestSequence = useRef(0);\n  const ownerRef = useRef(userId);\n  ownerRef.current = userId;");
 s=once(s,"    if (requestId !== requestSequence.current) return;","    if (requestId !== requestSequence.current || ownerRef.current !== userId) return;");
 s=once(s,"    setNotifications(data ?? []);","    setNotifications(uniqueOwnedNotifications(data ?? [],userId));");
 // Render only the current domain owner, even before the owner-change effect
 // clears old state. This closes the transient old-account render window.
 s=once(s,'  const unreadCount = useMemo(\n    () => notifications.filter((notification) => notification.read_at === null).length,\n    [notifications],\n  );','  const visibleNotifications = useMemo(() => userId ? uniqueOwnedNotifications(notifications,userId) : [], [notifications,userId]);\n  const unreadCount = useMemo(\n    () => visibleNotifications.filter((notification) => notification.read_at === null).length,\n    [visibleNotifications],\n  );');
 s=once(s,'state === "ready" && notifications.length === 0','state === "ready" && visibleNotifications.length === 0');
 s=once(s,'state === "ready" && notifications.length > 0','state === "ready" && visibleNotifications.length > 0');
 s=once(s,'{notifications.map((notification) => {','{visibleNotifications.map((notification) => {');
 // Keep server rows and read-state authoritative; old account mutation may never refresh new account.
 s=once(s,"    if (error) {\n      console.error(\"[Notifications] Failed to mark notification as read\",","    if (ownerRef.current !== userId) return;\n    if (error) {\n      console.error(\"[Notifications] Failed to mark notification as read\",");
 s=once(s,"    if (error) {\n      console.error(\"[Notifications] Failed to mark all notifications as read\",","    if (ownerRef.current !== userId) return;\n    if (error) {\n      console.error(\"[Notifications] Failed to mark all notifications as read\",");
 s=once(s,"      void loadNotifications(true);\n    }\n  }, [loadNotifications, userId]);","    }\n    void loadNotifications(true);\n  }, [loadNotifications, userId]);");
 s=once(s,"    setIsMarkingAll(false);\n  }, [isMarkingAll, unreadCount, userId]);","    setIsMarkingAll(false);\n    void loadNotifications(true);\n  }, [isMarkingAll, unreadCount, userId, loadNotifications]);");
 s=once(s,"    void loadNotifications();\n\n    if (!userId) return;","    setNotifications([]);\n    setIsMarkingAll(false);\n    void loadNotifications();\n\n    if (!userId) return;\n    let timer: ReturnType<typeof setTimeout> | undefined;\n    let disposed = false;\n    const refresh = () => {\n      if (disposed || navigator.onLine === false || document.visibilityState !== \"visible\") return;\n      clearTimeout(timer);\n      timer = setTimeout(() => { if (!disposed && ownerRef.current === userId) void loadNotifications(true); }, 250);\n    };\n    window.addEventListener(\"online\", refresh);\n    document.addEventListener(\"visibilitychange\", refresh);\n    const interval = window.setInterval(refresh, 30000);");
 s=once(s,"        () => {\n          void loadNotifications(true);\n        },","        refresh,");
 s=once(s,'      .subscribe((status) => {\n        if (status === "CHANNEL_ERROR"','      .subscribe((status) => {\n        if (status === "SUBSCRIBED") refresh();\n        if (status === "CHANNEL_ERROR"');
 s=once(s,"      requestSequence.current += 1;\n      void supabase.removeChannel(channel);","      disposed = true;\n      clearTimeout(timer);\n      window.clearInterval(interval);\n      window.removeEventListener(\"online\", refresh);\n      document.removeEventListener(\"visibilitychange\", refresh);\n      requestSequence.current += 1;\n      void supabase.removeChannel(channel);");
 return s;
});
edit("src/components/notifications/PushStatusCard.tsx",s=>{
 // Do not mount a second navigation/registration hook just to read status.
 s=once(s,'import { usePushNotifications } from "@/hooks/use-push-notifications";','import { useEffect, useState } from "react";\nimport { Capacitor } from "@capacitor/core";\nimport { getPushState, subscribeToPushState } from "@/services/push/push-service";\nimport { pushAvailability } from "@/lib/passengerReadModel";');
 s=once(s,'  const { status } = usePushNotifications();\n\n  if (status === "idle" || status === "prompt") return null;','  const [state,setState] = useState(getPushState);\n  useEffect(() => subscribeToPushState(setState), []);\n  const availability = pushAvailability(state.status,state.token,Capacitor.isNativePlatform(),import.meta.env["VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED"] === "0");');
 s=once(s,'    status === "granted"','    availability === "registered"');
 s=once(s,'text: "Notificações ativas neste dispositivo.",','text: "Dispositivo registrado para notificações. A entrega dos avisos depende da conexão e do serviço de envio.",');
 s=once(s,'      : status === "denied"','      : availability === "denied"');
 return once(s,'text: "Avisos em tempo real ficam disponíveis no aplicativo instalado no celular.",','text: availability === "disabled" ? "Push de corridas ainda não está habilitado nesta versão de homologação. Consulte os avisos nesta central." : availability === "permission_only" ? "Permissão concedida, mas o registro do dispositivo ainda não foi confirmado." : availability === "error" ? "Não foi possível registrar o dispositivo para notificações." : availability === "pending" ? "Registro de notificações ainda não confirmado." : "Push indisponível neste ambiente.",');
});
edit("src/components/auth/AuthGuard.tsx",s=>{
 const a="  // Public routes always render immediately";
 assert.ok(s.includes(a),"auth guard comment changed");
 return once(s,a,`  // Reconnect only for recoverable errors; do not trigger new login or bypass guard.
  useEffect(() => {
    if (isPublicPath || (authState !== "connection_error" && authState !== "profile_missing")) return;
    let pending = false;
    const retry = () => {
      if (pending || navigator.onLine === false || document.visibilityState !== "visible") return;
      pending = true;
      void refreshSession().finally(() => { pending = false; });
    };
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [authState, isPublicPath, refreshSession]);

`+a);
});
edit("src/services/rides/active-ride-service.ts",s=>{
 s='import { ownedPassengerRide } from "@/lib/passengerReadModel";\n'+s;
 s=once(s,"  private channel: RealtimeChannel | null = null;","  private channel: RealtimeChannel | null = null;\n  private channelGeneration = 0;");
 s=once(s,"    void this.unsubscribe();\n    this.lastUpdateTimestamp = 0;","    void this.unsubscribe();\n    const generation = ++this.channelGeneration;\n    this.lastUpdateTimestamp = 0;");
 s=once(s,"        (payload) => {\n          try {","        (payload) => {\n          if (generation !== this.channelGeneration) return;\n          try {");
 s=once(s,"      .subscribe((status) => {\n        const connected","      .subscribe((status) => {\n        if (generation !== this.channelGeneration) return;\n        const connected");
 s=once(s,"    if (!this.channel) return;\n\n    const channel = this.channel;","    ++this.channelGeneration;\n    if (!this.channel) return;\n\n    const channel = this.channel;");
 s=once(s,'    return data ? this.normalizeRide(data) : null;', '    if (!data) return null;\n    const row = this.normalizeRide(data);\n    if (!ownedPassengerRide(row,userId)) throw new Error("unauthorized");\n    return row;');
 s=once(s,'    if (data.passenger_id !== userId) throw new Error("unauthorized");','    if (data.passenger_id !== userId || data.id !== rideId) throw new Error("unauthorized");');
 return s;
});
edit("src/hooks/rides/use-active-ride.tsx",s=>{
 assert.ok(s.includes("APOIS_REPORT08_PASSENGER_REDISPATCH_V1"),"existing redispatch hardener missing");
 s='import { isCurrentScope, ownedPassengerRide } from "@/lib/passengerReadModel";\n'+s;
 s=once(s,"  const currentRideIdRef = useRef<string | null>(null);","  const currentRideIdRef = useRef<string | null>(null);\n  const ownerRef = useRef(userId);\n  ownerRef.current = userId;\n  const previousOwnerRef = useRef(userId);\n  const lifecycleRef = useRef(0);");
 s=once(s,"  const clearRide = useCallback(() => {\n    requestSequenceRef.current += 1;","  const clearRide = useCallback(() => {\n    lifecycleRef.current += 1;\n    requestSequenceRef.current += 1;");
 s=once(s,"    if (!activeId || updatedRide.id !== activeId) return;","    if (!activeId || updatedRide.id !== activeId || !userId || ownerRef.current !== userId || updatedRide.passenger_id !== userId) return;");
 s=once(s,"      const requestSequence = requestSequenceRef.current;\n      const pending =","      const requestSequence = requestSequenceRef.current;\n      const generation = lifecycleRef.current;\n      const pending =");
 s=once(s,"          if (currentRideIdRef.current !== activeId || requestSequence !== requestSequenceRef.current) return;","          if (currentRideIdRef.current !== activeId || requestSequence !== requestSequenceRef.current || !isCurrentScope(userId,generation,ownerRef.current,lifecycleRef.current) || snapshot.passenger_id !== userId) return;");
 s=once(s,"      const requestId = ++requestSequenceRef.current;","      const requestId = ++requestSequenceRef.current;\n      const generation = lifecycleRef.current;\n      const valid = () => requestId === requestSequenceRef.current && isCurrentScope(userId,generation,ownerRef.current,lifecycleRef.current);");
 assert.equal(s.split("if (requestId !== requestSequenceRef.current) return;").length,3);
 s=s.replaceAll("if (requestId !== requestSequenceRef.current) return;","if (!valid()) return;");
 s=once(s,"if (requestId === requestSequenceRef.current) setIsRefreshing(false);","if (valid()) setIsRefreshing(false);");
 s=once(s,"    const rideId = currentRideIdRef.current;\n    const polling =","    const rideId = currentRideIdRef.current;\n    const generation = lifecycleRef.current;\n    const valid = () => currentRideIdRef.current === rideId && isCurrentScope(userId,generation,ownerRef.current,lifecycleRef.current);\n    const polling =");
 s=once(s,"        if (currentRideIdRef.current !== rideId) return;","        if (!valid()) return;");
 s=once(s,'      } catch (caughtError: unknown) {\n        const message = readErrorMessage(caughtError);','      } catch (caughtError: unknown) {\n        if (!valid()) return;\n        const message = readErrorMessage(caughtError);');
 s=once(s,"      } finally {\n        pollingPromiseRef.current = null;\n      }","      }");
 s=once(s,"    await polling;","    try { await polling; } finally { if (pollingPromiseRef.current === polling) pollingPromiseRef.current = null; }");
 // Keep Report08 authoritative version/redispatch decision, including microseconds and terminal status.
 s=once(s,"          activeRideService.subscribeToRide(rideId, handleUpdate, setIsRealtimeConnected);","          if (lastAcceptedRideRef.current?.id === rideId && !isTerminalRideStatus(lastAcceptedRideRef.current.status)) activeRideService.subscribeToRide(rideId, handleUpdate, setIsRealtimeConnected);");
 s=once(s,"    const recovery = (async () => {","    const generation = lifecycleRef.current;\n    const valid = () => isCurrentScope(userId,generation,ownerRef.current,lifecycleRef.current);\n    const recovery = (async () => {");
 s=once(s,"        const activeRide = await activeRideService.getActiveRide(userId);\n        if (!activeRide) {","        const activeRide = await activeRideService.getActiveRide(userId);\n        if (!valid()) return null;\n        if (!activeRide) {");
 s=once(s,"            await loadRide(currentRideId);","            await loadRide(currentRideId);\n            if (!valid()) return null;");
 s=once(s,"        return activeRide.id;","        return valid() ? activeRide.id : null;");
 s=once(s,"        setIsRecovering(false);\n        recoveryPromiseRef.current = null;","        if (valid()) setIsRecovering(false);");
 s=once(s,"    return recovery;","    try { return await recovery; } finally { if (recoveryPromiseRef.current === recovery) recoveryPromiseRef.current = null; }");
 s=once(s,"  useEffect(() => {\n    if (!userId) {\n      clearRide();","  useEffect(() => {\n    if (previousOwnerRef.current !== userId) {\n      previousOwnerRef.current = userId;\n      clearRide();\n    }\n    if (!userId) {\n      clearRide();");
 s=once(s,"      requestSequenceRef.current += 1;\n      void activeRideService.unsubscribe();","      lifecycleRef.current += 1;\n      requestSequenceRef.current += 1;\n      recoveryPromiseRef.current = null;\n      pollingPromiseRef.current = null;\n      reconcilePromiseRef.current = null;\n      void activeRideService.unsubscribe();");
 // Suppress old account data in render, not only after the owner-change effect.
 s=once(s,'  const actionAvailability = ride\n    ? activeRideService.getActionAvailability(ride.status, ride)\n    : null;', '  const scopeChanged = previousOwnerRef.current !== userId;\n  const visibleRide = scopeChanged ? null : ownedPassengerRide(ride,userId);\n  const hideOldScope = scopeChanged || Boolean(ride && !visibleRide);\n  const visibleScreenState: RideScreenState = hideOldScope ? (userId ? "loading" : "idle") : screenState;\n  const actionAvailability = visibleRide ? activeRideService.getActionAvailability(visibleRide.status, visibleRide) : null;');
 s=once(s,'        ride,\n        status: ride?.status || null,\n        screenState,\n        isInitialLoading: screenState === "loading",\n        isRefreshing,\n        isRecovering,\n        isRealtimeConnected,\n        lastUpdateAt,\n        error,','        ride: visibleRide,\n        status: visibleRide?.status || null,\n        screenState: visibleScreenState,\n        isInitialLoading: visibleScreenState === "loading",\n        isRefreshing: !hideOldScope && isRefreshing,\n        isRecovering: !hideOldScope && isRecovering,\n        isRealtimeConnected: !hideOldScope && isRealtimeConnected,\n        lastUpdateAt: hideOldScope ? null : lastUpdateAt,\n        error: hideOldScope ? null : error,');
 for(const marker of ["report08RideDecision(lastAcceptedRideRef.current, updatedRide, authoritative)","report08RideDecision(lastAcceptedRideRef.current, snapshot, true)","handleUpdate(data, true)","handleUpdate(latestRide, true)","handleUpdate(activeRide, true)","await loadRide(currentRideId)","APOIS_CLIENT_STATUS_FAST_POLL_V1"])assert.ok(s.includes(marker),"lost existing lifecycle: "+marker);
 return s;
});
edit("src/routes/_authenticated.corrida.$rideId.tsx",s=>{
 // A previous route may retain a valid same-account snapshot during navigation.
 // Do not show its PIN, driver, controls or map on a different URL.
 s=once(s,'  if (screenState === "loading" || screenState === "idle") {','  if (screenState === "loading" || screenState === "idle" || (ride && ride.id !== rideId && !["not_found","unauthorized","failed"].includes(screenState))) {');
 s=once(s,'  if (!ride || !status) return null;','  if (!ride || ride.id !== rideId || !status) return null;');
 // Keep all per-ride local controls (rating, skip, dialogs) out of the next ride/session.
 s='import {useAuth as useRideScopeAuth} from "@/hooks/use-auth";\nimport {ratingSessionScope} from "@/lib/passengerReadModel";\n'+s;
 s=once(s,'function ActiveRidePage() {','function ActiveRidePage() {\n  const {rideId}=Route.useParams();\n  const {session}=useRideScopeAuth();\n  return <ScopedActiveRidePage key={(ratingSessionScope(session)??"unconfirmed")+":"+rideId}/>;\n}\n\nfunction ScopedActiveRidePage() {');
 return s;
});
edit("src/components/rides/active/PassengerDriverRating.tsx",s=>{
 s=once(s,'import {useState} from "react";','import {useState,useEffect,useRef} from "react";\nimport {useAuth} from "@/hooks/use-auth";\nimport {ratingSessionScope} from "@/lib/passengerReadModel";');
 s=once(s,'  const [stars,setStars]=useState(0);','  const {session}=useAuth();\n  const scope=ratingSessionScope(session);\n  const scopeRef=useRef(scope);scopeRef.current=scope;\n  const mounted=useRef(false),pending=useRef(false);\n  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);\n  const [stars,setStars]=useState(0);');
 s=once(s,'    if(busy||stars<1||stars>5)return;\n    setBusy(true);setError(null);\n    try {','    if(pending.current||busy||!scope||!canRate||alreadyRated||stars<1||stars>5)return;\n    pending.current=true;setBusy(true);setError(null);\n    const live=()=>mounted.current&&scopeRef.current===scope;\n    const verify=async()=>{\n      const first=await supabase.auth.getSession();\n      if(!live()||first.error||!first.data.session||ratingSessionScope(first.data.session)!==scope)return false;\n      const user=await supabase.auth.getUser(first.data.session.access_token);\n      const current=await supabase.auth.getSession();\n      return live()&&!user.error&&user.data.user?.id===first.data.session.user.id&&!current.error&&ratingSessionScope(current.data.session)===scope;\n    };\n    try {\n      if(!await verify())throw Error("Sessão não confirmada. Entre novamente para avaliar.");');
 s=once(s,'      if(rpcError)throw Error(rpcError.message);','      if(!live())return;\n      if(rpcError)throw Error(rpcError.message);');
 s=once(s,'      setDone(true);\n      await onRated();','      if(!await verify())return;\n      setDone(true);\n      await onRated();');
 s=once(s,'      setError(err instanceof Error?err.message:"Não foi possível enviar a avaliação.");\n    }finally{setBusy(false);}','      if(live())setError(err instanceof Error?err.message:"Não foi possível enviar a avaliação.");\n    }finally{pending.current=false;if(live())setBusy(false);}');
 return s;
});
writeFileSync(join(root,"src/lib/passengerReadModel.ts"),readFileSync(join(here,"passenger-read-model.template.ts")));
console.log("PASSENGER_READ_MODEL_RECOVERY_PATCHED");
