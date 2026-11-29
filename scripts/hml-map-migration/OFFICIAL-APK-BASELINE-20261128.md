# Recovery of the latest complete Corridas APK baselines

Device rejection: driver login succeeded; map blank, availability disabled, obsolete launcher. Passenger V1 launch failed. V2 physical result not yet known.

Recovered exact historical APK artifacts (not authorized for new HML runtime):
- Client run 45281501802 artifact 14870880940.
- Driver run 45281501847 artifact 14871135023.
- Both source 8248c7759caf6cc4c4fc8f7c675988d779aa7992, branch feature/apois-corridas-only-mensalidade-9990-20261123.
- Both submodule pins match earlier recovered sources, but final complete shell and postprocessing were omitted by the previous HML APK workflow. Historical host identities br.com.apois.app and br.com.apois.parceiro, module paths assets/public/modules/corridas and assets/public/modules/motorista; rejected HML packages used the standalone module projects and root assets/public/index.html.
- Original launchers share official brand pixels (packaged PNG SHA256 prefix 7872cb517b80); rejected driver APK includes different launcher resources. Passenger V2 restores this image but is still standalone.
- Original official driver availability checks approval, subscription, profile completeness and feature status. HML adapter projects partial data, discards hml_test_presence_authorized, and marks profile incomplete. Do not falsify subscription, KYC or enable production payments. Inspect live explicit test authorization and wire it separately from production eligibility. HML temporary presence authorization is not an entitlement for production.
- Regional API read/route/reverse passed; no physical map-render proof. Need real PMTiles multi-range and CORS preflight, WebView rendering diagnostics, GPS, scoped presence status and device acceptance.
- New replay runs exact latest complete pipeline offline, no APK, no deployment or financial writes. Next: adapt complete shell boot and native host to isolated HML, validate scoped session/presence, preserve approved screens and launcher, then signed HML build and actual device tests. No publication based only on build success.

## Superseding references: 24 November (the 23 November pair is historical only)

- Cliente Corridas.57 code 3057, build 45450518312, artifact 14946823968, source c96395de164e78109c0153d33b1276560a506771, SHA-256 d536f5cb8c81fd849b21859806acaf6f9b7995658515c6ad6cdbb5c44c3e0996. Installation reported; complete ride test not established. Corridas.48 code 3048 and .51 code 3051 are earlier visual checkpoints, not complete runtime approvals.
- Motorista QA307 code 335, build 45315338631, artifact 14884663276, source 328172f7a14101300de6adba8159436899c2ddd9, SHA-256 7f8fd06856c102830867074290a7b96cadf55a8739efbc9f9ff5a8469ff9e216. Identified as previously functional in project history; includes Entregador, which is not to be rebuilt or released by this migration. Later builds with altered home/map are not approved references.
- Actual ZIP contents inspected: Cliente modules/corridas and Motorista modules/motorista + modules/entregador. Both native hosts include official launcher PNG hash prefix 7872cb517b80; QA307 has nine Capacitor plugins, rejected HML driver only five listed. Restore original native host architecture, not just logo. Keep original deep links separate from HML; no production fallback, no finance edits.
- New reference replay uses these exact commits, fake compile-only credentials, blocked backend/map host resolution. Driver runs the original pipeline up to the Entregador boundary. No APK publication or live database operation. Full driver shell verification remains pending until isolated native host adaptation. Do not republish historical APK as HML.
