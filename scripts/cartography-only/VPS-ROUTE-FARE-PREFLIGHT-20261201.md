# VPS pilot route/fare preflight — 2026-12-01

Scope: read-only production inspection, HML evidence only. No ride creation, financial transactions, migrations, deployment or Entregas changes.

## Android CI recovery
Runs 46776382237 and 46776390658 compiled and passed original QA signer and manifest checks, then exited 1 before launching emulator. The shared smoke script required only refs/heads/hml/restore-official-build-baselines-20261128. Fixed exact allowlist in f7cfbe8966d7b67d2a84dd02e041c74c3327295c; added shared-script path filters in 8ca0c2cd39df368d9103da44003d28343ebdd4c5 and 2475c158868eee1e868f7e090cfbbc53dd2918b5. Replacement runs: passenger 46777556764, partner 46777564795. Neither APK is approved until final package, encrypted artifact, emulator and device gates pass.

## Deployed Corridas project read-only evidence
Supabase tbbzkrfupmqdywnzgnms:
- request-ride v33 index.ts lines 39–94 Google traffic-aware then public OSRM; km rounded to 2 decimals and duration rounded up to whole minutes. Lines 125–155 authoritative tariff. Lines 343–369 recompute and optional expected_price_cents exact comparison; 409 price_changed only if supplied. Lines 371–394 persist authoritative amount, distance, time and polyline.
- passenger-routes-compute v28 lines 24–65 Google; 70–126 OSRM; 142–147 fallback. No Valhalla in live function.
- passenger-pricing-estimate v26 lines 16–36 fare and extras, 48–49 accepts finite client metrics, 67–70 tariff selection, 79–81 raw metres/1000 and seconds/60. Thus preview and request can diverge even for identical underlying metrics. Both prefer Petrolina rule, blank city, then first candidate; investigate municipal scope before commercial launch.
- passenger-ride-request absent from active function list and get returned NotFound. Transport repository pin 81ba01c1fc82f40b7129cd22c4c66c2ab725655b request-ride/index.ts is a compatibility proxy to passenger-ride-request, unlike deployed v33. Do not deploy that repository implementation blindly.
- Original passenger app submodule pin 7b047f75a1a919a5336c0df6e0d60b14b02f2618: src/services/routes/route-service.ts lines 130–131 invokes passenger-routes-compute; src/hooks/use-pricing.tsx lines 45–46 passes route metres/seconds; src/services/pricing/pricing-service.ts lines 106–107 invokes passenger-pricing-estimate. src/hooks/rides/use-ride-request.tsx lines 136–152 contains a submission path without expected_price_cents; confirm reachability in generated app, including its build-time guards. src/services/rides/ride-request-service.ts lines 95–110 may collapse non-2xx error details. Do not infer every UI path uses those functions.
- Renderer-only overlay changes map origin/transport, PMTiles retry and original session checks, not authoritative ride routing/pricing.
- Existing gateway public HML ingress is IP restricted; do not assume hosted Edge egress can reach it or loosen the allowlist. Validate a dedicated least-privilege server transport in isolated HML before changing routing.

## Offline arithmetic reproduction, no ride created
Inputs from infrastructure authenticated HML reference: 4663 m, 395.884 s. Rates read from active tariff_rules joined to ride_categories, one default row per category; no extras. Apply actual live preview vs request rounding to identical metrics (illustrative, not real Google/OSRM response):
| Category | Preview BRL | Request BRL |
| --- | ---: | ---: |
| carros | 19.50 | 19.63 |
| motos | 11.35 | 11.42 |
| fretes | 30.22 | 30.41 |
| guincho | 105.65 | 105.63 |
| envios | 17.33 | 17.32 |

## Required next HML gate
1. Reconcile deployed source vs repo before creating a patch. Keep production unchanged; no paid Supabase branch without approval.
2. Confirm actual compiled UI request path, error 409 parsing, quote invalidation on edited stops/category and session changes. Verify current fallback and pricing contracts.
3. In isolated tests, use one authoritative route/fare snapshot, consistent raw metric units and explicit rounding; don't change fare policy without decision. Verify exact cents, category extras, min fare, zero/invalid metrics, multi-stop routes, repeated request key, tampering, changed tariff, 429, timeout, stale quote and no network. Block request on unconfirmed quote; test compatibility plan for old clients.
4. Verify protected Valhalla server connectivity, contract/geometry precision, timeout/no-route and quota behavior, then test dispatch and completion without real charges. Preserve current gateway IP allowlist and all payment/wallet paths.
5. Physical device QA is mandatory; test Wi-Fi/mobile allowlisted networks and CNEFE pin confirmation. Production cutover requires explicit authorization.
