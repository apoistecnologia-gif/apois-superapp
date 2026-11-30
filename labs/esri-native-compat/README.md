# Esri native compatibility — isolated experiment

- Candidate minimum Android 10/API 29, SDK 300.1.0. Official minimum SDK 28 in 300.1; Android 9 is deprecated and Android 10 is next minimum. This does not change production APKs or the partner build.
- Compile-only native surface: RouteTracker, pt-BR parameters, location input, progress and voice guidance events. No Activity, GPS registration, real speech, live solve, API key, APK, or production access.
- Online routing requires a separately implemented replacement-route mechanism. Esri documentation limits automatic RouteTracker rerouting to supported local datasets. Offline policy prototypes quality checks, sustained deviation, per-session budget, single flight, cooldown, stale response rejection. Numbers are candidate parameters, not calibrated physical behavior.
- Never accept tracker arrival as authority to board/start/finish/rate. Keep original backend-confirmed ride actions, PIN, rating, and fallback. No provider results stored.
- Next gates: actual host lifecycle/serialized audio, secure server route authorization, provider licensing and storage rules, physical performance on budget/mid-range devices, test route tracking and voice.
- API: https://developers.arcgis.com/kotlin/route-and-directions/navigate-a-route/
- Requirements: https://developers.arcgis.com/kotlin/system-requirements-heading/
