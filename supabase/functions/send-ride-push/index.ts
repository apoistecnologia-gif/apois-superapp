import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { importPKCS8, SignJWT } from "npm:jose@5.9.6";
import { getCorsHeaders } from "./cors.ts";
import { scopePushRecipients, canonicalPushData, firebaseConfigurationStatus, requireFirebaseConfiguration, GOOGLE_FCM_TOKEN_URI, checkPushDeliveryEligibility, completePushPreferences, completePushTokens, type FirebaseAccount as ServiceAccount } from "./scope-policy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CALLER_API_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const FIREBASE_B64 = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_B64") ?? "";
// REVIEW/HML: require separately verified client/server project match before any dispatch.
const EXPECTED_FIREBASE_PROJECT = (Deno.env.get("APOIS_CORRIDAS_FIREBASE_PROJECT_ID") ?? "").trim();

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "content-type": "application/json" },
  });
}



type PushBody = {
  user_ids?: string[];
  event: string;
  title?: string;
  body?: string;
  url?: string;
  ride_id?: string;
  data?: Record<string, string>;
};

type RideRow = {
  passenger_id: string;
  driver_id: string | null;
  status: string;
};

const CLIENT_EVENT_RULES: Record<
  string,
  { actor: "driver" | "participant"; statuses: string[]; title: string; body: string }
> = {
  "ride.accepted": {
    actor: "driver",
    statuses: ["motorista_a_caminho"],
    title: "Corrida aceita",
    body: "Um motorista aceitou sua solicitação.",
  },
  "ride.driver_arrived": {
    actor: "driver",
    statuses: ["motorista_chegou"],
    title: "Motorista no local",
    body: "Seu motorista chegou ao ponto de embarque.",
  },
  "ride.started": {
    actor: "driver",
    statuses: ["em_viagem"],
    title: "Corrida iniciada",
    body: "Sua viagem começou. Tenha um bom trajeto!",
  },
  "ride.completed": {
    actor: "driver",
    statuses: ["finalizada"],
    title: "Corrida finalizada",
    body: "Você chegou ao seu destino.",
  },
  "ride.cancelled": {
    actor: "participant",
    statuses: ["cancelada_passageiro", "cancelada_motorista"],
    title: "Corrida cancelada",
    body: "A solicitação de corrida foi cancelada.",
  },
};

function parseServiceAccount(): unknown {
  if (!FIREBASE_B64) return null;
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(FIREBASE_B64), (c) => c.charCodeAt(0)))); }
  catch { return null; }
}
function readServiceAccount(): ServiceAccount {
  return requireFirebaseConfiguration(parseServiceAccount(), EXPECTED_FIREBASE_PROJECT);
}

async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(account.private_key, "RS256");
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(GOOGLE_FCM_TOKEN_URI)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const response = await fetch(GOOGLE_FCM_TOKEN_URI, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) throw new Error(`firebase_oauth_failed:${response.status}`);
  const result = await response.json();
  if (!result.access_token) throw new Error("firebase_token_missing");
  return result.access_token;
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response(null, { headers: getCorsHeaders(req) });
    if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);

    const token = (req.headers.get("Authorization") ?? "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    if (!token) return json(req, { error: "unauthorized" }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const isServiceRequest = token === SERVICE_ROLE;
    let isAdmin = false;
    let callerId: string | null = null;
    let callerDomainId: string | null = null;
    let callerDriverId: string | null = null;

    if (!isServiceRequest) {
      const { data: userData, error: authError } = await admin.auth.getUser(token);
      if (authError || !userData.user) return json(req, { error: "unauthorized" }, 401);
      callerId = userData.user.id;
      // user_roles.user_id referencia public.users.id (UUID interno),
      // enquanto callerId é o UUID de auth.users -> resolver via users.auth_user_id.
      const { data: profileRow, error: profileError } = await admin
        .from("users")
        .select("id")
        .eq("auth_user_id", callerId)
        .is("deleted_at", null)
        .maybeSingle();
      if(profileError)return json(req,{error:"push_identity_lookup_unavailable"},503);
      if (profileRow?.id) {
        callerDomainId = String(profileRow.id);
        const { data: driverRow, error: driverError } = await admin.from("drivers").select("id").eq("user_id", callerDomainId).maybeSingle();
        if(driverError)return json(req,{error:"push_identity_lookup_unavailable"},503);
        callerDriverId = driverRow?.id ? String(driverRow.id) : null;
      }

    }

    const input = (await req.json()) as PushBody;
    if (!input || typeof input.event!=="string" || !input.event.trim()) return json(req, { error: "invalid_payload" }, 422);
    // No administrative authority from legacy domain roles or caller-supplied claims.
    // The caller JWT, not the service-role token, must reach the dedicated SQL gate.
    const privilegedPayload=input.event==="diagnostics.readiness" || Array.isArray(input.user_ids);
    if(!isServiceRequest && privilegedPayload && CALLER_API_KEY){
      const caller=createClient(SUPABASE_URL,CALLER_API_KEY,{
        auth:{persistSession:false,autoRefreshToken:false},
        global:{headers:{Authorization:"Bearer "+token}},
      });
      try{
        const {data,error}=await caller.rpc("apois_push_staff_authorized_v1");
        isAdmin=!error&&data===true;
      }catch{isAdmin=false;}
    }

    // Diagnóstico de prontidão: NÃO envia notificação e NÃO revela segredos.
    // Retorna apenas presença/ausência e formato da configuração.
    if (input.event === "diagnostics.readiness") {
      if (!isServiceRequest && !isAdmin) return json(req, { error: "forbidden" }, 403);

      const config = firebaseConfigurationStatus(parseServiceAccount(), EXPECTED_FIREBASE_PROJECT);

      const { count: activeTokens, error: readinessTokenError } = await admin
        .from("user_notification_tokens")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true)
        .eq("permission_status", "granted");

      const {data:leaseReadiness,error:leaseReadinessError}=await admin.rpc("apois_push_delivery_eligible_v1",{_token_id:null,_owner_id:null,_token_updated_at:null});
      const leaseReady=!leaseReadinessError&&leaseReadiness===false;
      const tokenCountKnown=!readinessTokenError&&typeof activeTokens==="number"&&Number.isSafeInteger(activeTokens)&&activeTokens>=0;
      return json(req, {
        ok: tokenCountKnown && config.ready && leaseReady,
        mode: "readiness",
        sent: 0,
        firebase_secret_present: FIREBASE_B64.length > 0,
        service_account_parsable: config.project && config.email && config.privateKey,
        expected_project_configured: config.expected,
        project_match_confirmed: config.projectMatches,
        oauth_endpoint_verified: config.tokenUri,
        delivery_verified: false,
        session_lease_check_available: leaseReady,
        service_account_fields: {
          project_id: config.project,
          client_email: config.email,
          private_key_pkcs8: config.privateKey,
        },
        fcm_api: "https://fcm.googleapis.com/v1/projects/{project_id}/messages:send",
        android_channel_id: "apois_rides",
        active_device_tokens: tokenCountKnown ? activeTokens : null,
      }, 200);
    }

    let finalUserIds: string[] = [];
    let finalTitle = "";
    let finalBody = "";
    const finalUrl = input.url ?? "";
    const finalData = input.data ?? {};

    if (isServiceRequest || isAdmin) {
      if (!input.user_ids?.length || !input.title) {
        return json(req, { error: "admin_payload_incomplete" }, 422);
      }
      // INV-043: não cortar a audiência silenciosamente.
      if (!Array.isArray(input.user_ids) || input.user_ids.length > 100) {
        return json(req, { error: "too_many_recipients", maximum: 100 }, 422);
      }
      finalUserIds = [...new Set(input.user_ids.filter((id): id is string => typeof id === "string" && id.length > 0))];
      finalTitle = input.title.slice(0, 100);
      finalBody = (input.body ?? "").slice(0, 500);
    } else {
      if (!input.ride_id || !callerId) return json(req, { error: "invalid_payload" }, 422);
      const rule = Object.hasOwn(CLIENT_EVENT_RULES,input.event) ? CLIENT_EVENT_RULES[input.event] : undefined;
      if (!rule) return json(req, { error: "event_not_allowed" }, 403);

      const { data, error: rideError } = await admin
        .from("rides")
        .select("passenger_id,driver_id,status")
        .eq("id", input.ride_id)
        .maybeSingle();
      if (rideError || !data) return json(req, { error: "ride_not_found" }, 404);

      const ride = data as RideRow;
      const isPassenger = callerDomainId !== null && callerDomainId === ride.passenger_id;
      const isDriver = callerDriverId !== null && callerDriverId === ride.driver_id;
      const allowedActor = rule.actor === "driver" ? isDriver : isPassenger || isDriver;
      if (!allowedActor) return json(req, { error: "forbidden" }, 403);
      if (!rule.statuses.includes(ride.status)) {
        return json(req, { error: "event_status_mismatch" }, 409);
      }

      if (isDriver) {
        finalUserIds = [ride.passenger_id];
      } else if (ride.driver_id) {
        const { data: assignedDriver, error: assignedDriverError } = await admin.from("drivers").select("user_id").eq("id", ride.driver_id).maybeSingle();
        if(assignedDriverError)return json(req,{error:"push_identity_lookup_unavailable"},503);
        finalUserIds = assignedDriver?.user_id ? [String(assignedDriver.user_id)] : [];
      } else {
        finalUserIds = [];
      }
      finalTitle = rule.title;
      finalBody = rule.body;
      if (!finalUserIds.length) {
        return json(req, { ok: true, sent: 0, reason: "no_recipients_derived" }, 200);
      }
    }

    // Preserve the official HML pilot/commercial partition. Fail closed before
    // reading preferences, looking up tokens or requesting Firebase credentials.
    const scoped = await scopePushRecipients(
      input.event, input.ride_id, finalUserIds,
      async (ride, event, users) => await admin.rpc("apois_hml_push_recipients", {
        _ride: ride, _event: event, _users: users,
      }),
    );
    if (scoped.kind === "missing_ride") return json(req, { error: "ride_id_required" }, 422);
    if (scoped.kind === "unavailable") return json(req, { error: "push_scope_unavailable" }, 503);
    finalUserIds = scoped.users;
    if (!finalUserIds.length) return json(req, { ok: true, sent: 0, reason: "scope_suppressed" }, 200);

    const preferencePage = await admin
      .from("user_notification_preferences")
      .select("user_id,ride_updates,ride_requests",{count:"exact"})
      .in("user_id", finalUserIds);
    const preferences=completePushPreferences(preferencePage,finalUserIds);
    if(!preferences)return json(req,{error:"notification_preferences_lookup_incomplete",sent:0},503);
    const prefMap = new Map(preferences.map((preference) => [preference.user_id, preference]));
    const requestEvent = input.event === "driver.new_ride_request";
    const allowedUsers = finalUserIds.filter((userId) => {
      const preference = prefMap.get(userId);
      if (!preference) return true;
      return requestEvent ? preference.ride_requests !== false : preference.ride_updates !== false;
    });
    // FKs de preferências, tokens e logs referenciam public.users(id).
    // O AUTH ID autenticado e o ID do motorista não substituem DOMAIN USER ID.
    let tokenRows: { id: string; user_id: string; token: string; updated_at: string }[] = [];
    if (allowedUsers.length) {
      const tokenPage = await admin
        .from("user_notification_tokens")
        .select("id,user_id,token,updated_at",{count:"exact"})
        .in("user_id", allowedUsers)
        .eq("is_active", true)
        .eq("permission_status", "granted");
      const complete=completePushTokens(tokenPage,allowedUsers);
      if(!complete)return json(req,{error:"notification_token_lookup_incomplete",sent:0},503);
      tokenRows = complete;
    }
    // Require server-only live session eligibility; never use an unbound historical token.
    const deliveryLookup=async(id:string,owner:string,updatedAt:string)=>await admin.rpc("apois_push_delivery_eligible_v1",{_token_id:id,_owner_id:owner,_token_updated_at:updatedAt});
    const eligibleRows:typeof tokenRows=[];
    let staleTokens=0;
    const staleOwners=new Set<string>();
    for(const row of tokenRows){
      const state=await checkPushDeliveryEligibility(row,deliveryLookup);
      if(state==="unavailable")return json(req,{error:"push_delivery_authority_unavailable",sent:0},503);
      if(state==="eligible")eligibleRows.push(row);else {staleTokens++;staleOwners.add(row.user_id);}
    }
    tokenRows=eligibleRows;
    // Sem dispositivos elegíveis não há motivo para consultar Firebase.
    const account = tokenRows?.length ? readServiceAccount() : null;
    const bearer = account ? await accessToken(account) : null;
    let sent = 0;
    let failedDevices = 0;
    let unknownDevices = 0;
    let transportUnavailable = false;
    let unattemptedDueToTransport = 0;
    const transportOwners = new Set<string>();
    let deliveryAuthorityUnavailable=false;
    const unavailableOwners=new Set<string>();
    let unattemptedDueToAuthority=0;
    const outcomes = new Map<string, { sent: number; failed: number; unknown: number }>();

    for (const row of tokenRows ?? []) {
      if (!account || !bearer) throw new Error("firebase_credentials_unavailable");
      // Recheck just before the network request; this narrows but cannot eliminate the external-send race.
      if(transportUnavailable){transportOwners.add(row.user_id);unattemptedDueToTransport++;continue;}
      if(deliveryAuthorityUnavailable){unavailableOwners.add(row.user_id);unattemptedDueToAuthority++;continue;}
      const current=await checkPushDeliveryEligibility(row,deliveryLookup);
      if(current==="unavailable"){deliveryAuthorityUnavailable=true;unavailableOwners.add(row.user_id);unattemptedDueToAuthority++;continue;}
      if(current==="stale"){staleTokens++;staleOwners.add(row.user_id);continue;}
      const outcome = outcomes.get(row.user_id) ?? { sent: 0, failed: 0, unknown: 0 };
      outcomes.set(row.user_id, outcome);
      let response: Response;
      try {
        response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
        {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          headers: {
            authorization: `Bearer ${bearer}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: row.token,
              notification: { title: finalTitle, body: finalBody },
              data: canonicalPushData(finalData, input.event, finalUrl, input.ride_id),
              android: {
                priority: "high",
                notification: { channel_id: "apois_rides", sound: "default" },
              },
            },
          }),
        },
      );
      } catch {
        // The provider may have accepted before the response was lost. Never retry automatically.
        unknownDevices++;outcome.unknown++;transportUnavailable=true;transportOwners.add(row.user_id);
        continue;
      }
      if (response.ok) {
        sent += 1;
        outcome.sent += 1;
      } else {
        failedDevices += 1;
        outcome.failed += 1;
        // O FCM devolve HTTP 400 também para payload inválido (google.rpc.BadRequest).
        // Desativação somente com detalhe tipado FcmError.UNREGISTERED.
        let failureBody: { error?: { details?: Array<Record<string, unknown>> } } | null = null;
        try { failureBody = await response.json(); } catch { /* corpo não estruturado */ }
        const unregistered = response.status === 404 &&
          Array.isArray(failureBody?.error?.details) && failureBody.error.details.some((detail) =>
            detail !== null && typeof detail === "object" && detail["@type"] === "type.googleapis.com/google.firebase.fcm.v1.FcmError" &&
            detail.errorCode === "UNREGISTERED");
        if (unregistered) {
          const { error: deactivateError } = await admin.from("user_notification_tokens")
            // A delayed FCM response must not deactivate a newer registration.
            .update({ is_active: false })
            .eq("id", row.id).eq("user_id", row.user_id)
            .eq("token", row.token).eq("updated_at", row.updated_at)
            .eq("is_active", true);
          if (deactivateError) console.error("[APOIS FCM] token_deactivation_failed");
        }
      }
    }

    const suppressedIds = finalUserIds.filter((id) => !allowedUsers.includes(id));
    const noTokenIds = allowedUsers.filter((id) => !outcomes.has(id) && !unavailableOwners.has(id) && !transportOwners.has(id));
    const failedUsers = allowedUsers.filter((id) => {
      const outcome = outcomes.get(id);
      return (outcome?.sent ?? 0) === 0 && ((outcome?.failed ?? 0)>0 || (outcome?.unknown ?? 0)>0 || unavailableOwners.has(id) || transportOwners.has(id));
    });
    const partialUsers = allowedUsers.filter((id) => {
      const outcome = outcomes.get(id);
      return !!outcome && outcome.sent > 0 && (outcome.failed > 0 || outcome.unknown > 0 || unavailableOwners.has(id) || transportOwners.has(id));
    });
    const { error: logError } = await admin.from("notification_logs").insert(
      finalUserIds.map((userId) => {
        const outcome = outcomes.get(userId);
        const status = suppressedIds.includes(userId) ? "suppressed"
          : !outcome ? (unavailableOwners.has(userId) || transportOwners.has(userId) ? "failed" : "no_token") : outcome.sent > 0 ? "sent" : "failed";
        return {
          user_id: userId, event: input.event, channel: "fcm", title: finalTitle,
          body: finalBody || null, ride_id: input.ride_id ?? null, status,
          data: { url: finalUrl || null, attempted: (outcome?.sent ?? 0) + (outcome?.failed ?? 0) + (outcome?.unknown ?? 0),
            unknown_delivery: outcome?.unknown ?? 0, transport_unavailable: transportOwners.has(userId),
            accepted: outcome?.sent ?? 0, failed: outcome?.failed ?? 0,
            partial: partialUsers.includes(userId), stale_snapshot: staleOwners.has(userId),
            delivery_authority_unavailable: unavailableOwners.has(userId) },
        };
      }),
    );
    if (logError) console.error("[APOIS FCM] notification_log_failed", logError.message);
    return json(req, {
      ok: failedDevices === 0 && unknownDevices === 0 && !deliveryAuthorityUnavailable && !transportUnavailable, selected: finalUserIds.length, processed: finalUserIds.length,
      attempted: sent + failedDevices + unknownDevices, sent, failed: failedDevices,
      unknown_delivery: unknownDevices, transport_unavailable: transportUnavailable,
      unattempted_due_to_transport: unattemptedDueToTransport,
      stale_tokens: staleTokens, delivery_authority_unavailable: deliveryAuthorityUnavailable,
      unattempted_due_to_authority: unattemptedDueToAuthority,
      failed_users: failedUsers.length, partial_users: partialUsers.length,
      no_tokens: noTokenIds.length, suppressed: suppressedIds.length,
    }, 200);
  } catch (error) {
    // Never log credential parsing errors, request contents or raw provider tokens.
    console.error("[APOIS FCM] push_failed", error instanceof Error && error.message === "firebase_configuration_unconfirmed" ? "firebase_configuration_unconfirmed" : "request_failed");
    return json(req, { error: "push_failed" }, 500);
  }
});
