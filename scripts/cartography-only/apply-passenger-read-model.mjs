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
 s='import { uniqueOwnedNotifications } from "@/lib/passengerReadModel";\n'+s;
 s=once(s,"  const requestSequence = useRef(0);","  const requestSequence = useRef(0);\n  const ownerRef = useRef(userId);\n  ownerRef.current = userId;");
 s=once(s,"    if (requestId !== requestSequence.current) return;","    if (requestId !== requestSequence.current || ownerRef.current !== userId) return;");
 s=once(s,"    setNotifications(data ?? []);","    setNotifications(uniqueOwnedNotifications(data ?? [],userId));");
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
writeFileSync(join(root,"src/lib/passengerReadModel.ts"),readFileSync(join(here,"passenger-read-model.template.ts")));
console.log("PASSENGER_READ_MODEL_RECOVERY_PATCHED");
