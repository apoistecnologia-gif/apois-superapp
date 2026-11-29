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
