# Original Partner Esri compatibility

This workflow derives a disposable Motorista-only host from the already approved original build, with exact pinned upstream source, recovered visual reconciliation, and the reviewed inactive Ferrostar host. Adds Esri into the same Kotlin module only to exercise compilation with the existing shared audio arbiter. Candidate minSdk 29 is limited to the disposable generated Gradle files; original variables.gradle and source submodules unchanged.

Hard-disabled constants for both navigation engines. No Esri plugin or activity registered; no credentials or map/route calls. Passive GPS hooks in the generated DriverLocationService do nothing while disabled; no extra GPS subscription. EsriSharedSpeech uses the original exclusive audio permit, but is not acquired by this build. No change to existing authentication, ride operations, courier, map fallback, Firebase, or production.

This is a compatibility build, not an operational integration. Still required: authenticated host binding, endpoint/ride/phase authorization, legal and cost approval, runtime route provider, UI handoff to original PIN/finish/rating, physical GPS/voice/route testing. No APK/AAB or deployment.

2026-11-29 local: select maintained Esri SDK 200.8.3 for API36 / AGP8.13 / Gradle8.14.3 compatibility trial. SDK 300.1.0 historical trial is preserved; integrated compile was blocked by minCompileSdk 37 and unavailable runner SDK platform. The isolated gate now explicitly checks AAR metadata too. Production SDK policy is not changed.

## Native opening and handoff

The disabled opening candidate verifies the native ride assignment, asks a future trusted target resolver and map resolver, obtains a fresh passive GPS fix, prepares exactly one initial route and rechecks the ride before mounting a dedicated panel. The panel mount does not replace the original WebView or other content. The original UI callback can be requested only after panel teardown acknowledgement and a fresh authenticated proof. No PIN, price, payment or rating payload enters a new native bridge. The callback is NOT wired to the actual WebView; opening original screens in place or in an acknowledged transition needs separate host integration and physical QA.

## Credential and billing decision (not deployed)

The test API key is referrer-constrained for localhost; do not inject it into Android, add a false production referrer, expose it in logs or copy it into this repository. Esri SDK 200.8.3 documents that referrer keys are unsupported directly and exposes an interception option; that is not a cost or client security boundary.

Prefer a private, authenticated APOIS server component using Esri OAuth app authentication and explicit privileges. The client_secret must remain server-side. A short-lived Esri bearer token sent to the device still authorizes its allowed privileges outside our local leg policy; it does not enforce a per-ride budget. Prefer a narrowly scoped REST-compatible server proxy for the route task, which the SDK must be demonstrated to accept, with allowlisted metadata/solve operations, authenticated exact ride/phase/target validation and atomic cost quota prior to forwarding. No arbitrary URL forwarding, token logging, automatic retries, durable raw coordinates, or temporary geocode persistence. Map rendering needs a separately reviewed least-privilege design; avoid granting geocoding/route access with map credentials. No provider token service, server proxy or map issuer has been installed; these are release blockers.

Sources:
- https://developers.arcgis.com/kotlin/v200/api-reference/arcgis-maps-kotlin/com.arcgismaps/-api-key-resource/api-key.html
- https://developers.arcgis.com/documentation/security-and-authentication/security-best-practices/
- https://developers.arcgis.com/rest/users-groups-and-items/authentication/

2026-11-30: Android route slot now points only to the proposed separate apois-esri-sdk-hml slug. The original apois-esri-hml grant issuer remains JWT protected. The SDK cannot receive the original session or access control endpoints through the route interceptor. Neither slug is operational through this host; separate live platform proof and activation approval are required.

EsriHandoffReference and openForOriginal define the exact four-field native event and use verified post-detach proof. Finish is ESRI_OPEN_FINISH, deliberately not the legacy FINISH mutation. External requests return to the original provider controls, never launch another Activity automatically. No plugin is registered by this change.

The generated original WebView now stages a receiver for ESRI_OPEN_FINISH / ESRI_OPEN_RATING / ESRI_RETURN_EXTERNAL, behind the existing false feature gate. It revalidates the ride before and after acknowledged detachment; no mutation or external provider is invoked by these events. OPEN_PIN reuses the existing verified original PIN path. The native transport still needs registration, session close acknowledgement, verified local WebView scope and end-to-end physical acceptance. Tests run on the actual disposable Motorista controller, not a replacement application.

The disposable host now compiles EsriOriginalHost and the mutually exclusive ApoisEsriNavigationPlugin under the existing Capacitor plugin name. Native identity is obtained from original authenticated reads; local WebView voice proof and native source stamp must remain current. Exact-session cancellation/close and dedicated overlay ownership are wired. All gates remain false; registration code is conditional and not executed. Muted voice currently causes fail-closed return rather than enabling a silent native mode; physical lifecycle, back behavior, live interceptor registration and map token display remain unvalidated.

Silent navigation candidate: independent native-read Esri descriptor proves stopped Web Speech and original native stop even when the stored voice preference is disabled. No shared speech permit or SDK voice readiness is acquired in SILENT mode. Existing legacy descriptor is unchanged. Mode change, account change, stale proof or missing acknowledgement closes the candidate session; reopening is explicit and never automatically speaks. Tests exercise real staged voice code with disabled preference, pending speech and scope release. No runtime activation.

Android back is registered only while the exact native session/preparation exists, using the original Activity dispatcher. Back closes the overlay without a ride mutation and removes its callback only after physical detach. Preparation cancellation now resolves only after the original job has stopped and overlay removal is acknowledged; timeout or ambiguous cleanup reports false. No runtime activation or new manifest permission.

HTTP candidate: EsriSdkNetwork initializes the SDK client only before BridgeActivity.onCreate and only under its independent false gate. One process-wide grant slot is used by the transport and interceptor; four metadata dispatches maximum, one solve, explicit revocation on overlay close. Exact method/form/header policy and direct commercial route refusal are unit-tested. The SDK redirect handling and cache/retry semantics remain unproven; checking response headers after proceed is NOT a substitute for pre-redirect enforcement. Do not enable the network or deploy until the actual SDK transport can demonstrably enforce this boundary.

SDK 200.8.3 compile correction: the public builder does not expose proxy(Proxy.NO_PROXY); that API arrived in 300.0. Removed the unsupported call without upgrading the dependency or weakening the disabled runtime gate. A separately controlled route transport is required if the SDK cannot guarantee no redirects or retries.

Added actual SDK loopback redirect instrumentation: an isolated 302 source points to an intentionally forbidden local sink. The sink is counted even when no credential arrives. The test fails if the SDK follows the redirect below the interceptor, rather than treating a rejected final response as proof of prevention. The existing actual SDK test logs only synthetic HTTP method names and form names. The emulator disables external connectivity; no commercial token or route is used.
