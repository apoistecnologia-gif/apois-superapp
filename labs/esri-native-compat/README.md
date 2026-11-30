# Esri native compatibility — isolated experiment

- Candidate minimum Android 10/API 29. SDK 200.8.3 candidate compiles against API 36 and remains on the maintained 200.x security/bugfix line. Previous 300.1.0 isolated compile succeeded but integrated AAR metadata requires API 37; runner could not install platforms;android-37. Preserve historical commits and re-evaluate 300.x separately when the platform and toolchain are available. This does not change production APKs or the partner build.
- Compile-only native surface: RouteTracker, pt-BR parameters, location input, progress and voice guidance events. No Activity, GPS registration, real speech, live solve, API key, APK, or production access.
- Online routing requires a separately implemented replacement-route mechanism. Esri documentation limits automatic RouteTracker rerouting to supported local datasets. Offline policy prototypes quality checks, sustained deviation, per-session budget, single flight, cooldown, stale response rejection. Numbers are candidate parameters, not calibrated physical behavior.
- Never accept tracker arrival as authority to board/start/finish/rate. Keep original backend-confirmed ride actions, PIN, rating, and fallback. No provider results stored.
- Next gates: actual host lifecycle/serialized audio, secure server route authorization, provider licensing and storage rules, physical performance on budget/mid-range devices, test route tracking and voice.
- API: https://developers.arcgis.com/kotlin/route-and-directions/navigate-a-route/
- Requirements: https://developers.arcgis.com/kotlin/system-requirements-heading/

Version 200.8.3 requirements: https://developers.arcgis.com/kotlin/v200/system-requirements/system-requirements-for-200-8/ . Setup: https://developers.arcgis.com/kotlin/v200/install-and-set-up/ . No metadata bypass, no downgrade of security patch level within 200.x, and no activation until full compile and runtime tests.

## Disabled online route candidate
The native SDK adapter is compile-only and hard disabled. Exact official route URL, two ordered stops, explicit driving mode, pt-BR directions, WGS84, in-memory result, scoped issuer, no retry, timeout and stop validation. No issuer is installed; do not reuse the localhost-referrer HML key in Android. Only separately authorized destination provenance is eligible; temporary geocodes and Google/unknown coordinates are blocked. The local policy tests do not establish actual licensing or server permission. Before activation the issuer, backend quota, result provenance, map credentials, terms and runtime checks must be independently validated.

Route coordinator: initial result is single-use, tied to an approved leg and accepted only from its own solver. Replacement is single-flight and canceled on pause/revocation. The host still needs a trusted credential issuer, target authorization and initial passive GPS acquisition. Both activation flags remain false; no actual network execution is enabled.
