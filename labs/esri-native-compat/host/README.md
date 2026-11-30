# Original Partner Esri compatibility

This workflow derives a disposable Motorista-only host from the already approved original build, with exact pinned upstream source, recovered visual reconciliation, and the reviewed inactive Ferrostar host. Adds Esri into the same Kotlin module only to exercise compilation with the existing shared audio arbiter. Candidate minSdk 29 is limited to the disposable generated Gradle files; original variables.gradle and source submodules unchanged.

Hard-disabled constants for both navigation engines. No Esri plugin or activity registered; no credentials or map/route calls. Passive GPS hooks in the generated DriverLocationService do nothing while disabled; no extra GPS subscription. EsriSharedSpeech uses the original exclusive audio permit, but is not acquired by this build. No change to existing authentication, ride operations, courier, map fallback, Firebase, or production.

This is a compatibility build, not an operational integration. Still required: authenticated host binding, endpoint/ride/phase authorization, legal and cost approval, runtime route provider, UI handoff to original PIN/finish/rating, physical GPS/voice/route testing. No APK/AAB or deployment.
