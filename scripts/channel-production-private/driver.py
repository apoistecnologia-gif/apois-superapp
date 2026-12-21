"""Re-use BHO279/BHO324 checked inputs; separate preflight from the issue-only tail."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from recipe import NEW, OLD, PROFILE, commands, cut, main, need, one, pinned

PIN = '4b0b8342f9539f2f71902f6d5976e7d04c61ae70'
ASSETS = 'a852e26213734d7633d4451abf497729bff87f1b'
ALLOC = '100297d48263c2d519c665a967e19c2924cbfa2e'
PROOF = 'official-driver-production-private-allocation.json'
PREFIX = 'apois-driver-production-private-'
RECEIPT = 'official-driver-production-private-unsigned'


def contact_guard(script):
    # The phone row was replaced by a single contextual action *inside the map*.
    # The two HUDs must keep the ride actions, not repeat the passenger details.
    old = 'assert "data-apois-contextual-passenger-contact" in trip and "passenger?.phone" in trip'
    check = '''assert 'onConfirm={handleComplete}' in trip
rail=s.index('data-apois-driver-tools86="true"')
scope=s.index('{!ratingRide && active && (active.status === "motorista_a_caminho" || active.status === "motorista_chegou" || active.status === "em_viagem") && (',rail)
contact=s.index('data-apois-driver-chat86="true" data-apois-contextual-passenger-contact={active.id}',scope)
chat=s.index('<RideChat86 key={active.id} rideId={active.id}/>',contact)
sos=s.index('<SafetyCard key={active.id} role="driver" compactNavigation rideId={active.id}',chat)
assert rail<scope<contact<chat<sos and sos-rail<950
assert s.count('<RideChat86 ')==1 and s.count('data-apois-contextual-passenger-contact')==1'''
    script = one(script, old, check)
    anchor = 'assert "confirmMotoristaAction" in pickup'
    return one(script, anchor, anchor + '''
assert 'onConfirm={onStartPin}' in pickup
for footer in (pickup,trip):
    for retired in ('passenger?.phone','data-apois-contextual-passenger-contact','onClick={onOpenProfile}',
                    'Ligar para o passageiro','Siga para o embarque','Ver perfil','data-apois-driver-navigation-safety'):
        assert retired not in footer, 'BHO1186_RETIRED_FOOTER' ''')


def ingredients(recipe, issue):
    code = commands(recipe, 'Retrieve allowlisted private inputs through read-only REST')
    old_alloc = "    'verify-official-driver-allocation-bho279.py':'9a61512466ec970a26cfb77ad566896240824ec1',\n"
    code = one(code, old_alloc, "    'verify_allocation.py':'" + ALLOC + "',\n" if issue else '')
    code = one(code, "'verify-final-driver-corrections-bho349.candidate.py':'7f13977050a6de0e473bdc8dad171833b0984e3e'",
               "'assets.py':'" + ASSETS + "'")
    code = cut(code, '    selected_pin = ', '    if not item or ', '''    is_profile = name in ('assets.py', 'verify_allocation.py')
    selected_pin = 'PIN_HERE' if is_profile else newer_pin if name == 'android-unsigned-driver.candidate.init.gradle' else pin
    path = 'driver-private-production-v1/' + name if is_profile else name
    item = content if name == 'source-lock.json' else get('/contents/scripts/'+path+'?ref='+selected_pin,'PINNED_FILE')
'''.replace('PIN_HERE', PIN))
    code = cut(code, '# Verify the official immutable claim', '# Same reviewed input functions',
               'python3 -I -B build-center/scripts/verify_allocation.py\n' if issue else '')
    need(('verify_allocation.py\n' in code) == issue)
    return code


def web_overlay(*, issue):
    # Executed at the very end of the generated web recipe after its two-pass integrity checks.
    overlay = r'''phase=private-map-source
python3 -I -B - "$stage/.apois-qa307-vps-web.sh" <<'BHO1115WEB'
from pathlib import Path
import sys
p = Path(sys.argv[1])
s = p.read_text()
anchor = 'bun run typecheck\necho BHO300_STEP_WEB_BUILD\nnpm run build:motorista\n'
old = 'grep -R -Fq "cartografia-hml.apoisbrasil.com.br" dist/client/assets'
if s.count(anchor) != 2 or s.count(old) != 1 or s.index(old) < s.rindex(anchor):
    raise SystemExit('BHO1115_WEB_ORDER')
at = s.rindex(anchor)
add = 'python3 -I -B "$GITHUB_WORKSPACE/scripts/channel-production-private/profile.py" source driver "$MOTORISTA" >&3\n'
# GPS_BEFORE_FINAL_PASS
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-gps.mjs" "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-early-finish.mjs" "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-map-space.mjs" "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-navigation-voice.mjs" "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-camera86.mjs" "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-flow86.mjs" "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/ride-chat86.mjs" driver "$MOTORISTA" >&3\n'
add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-pix88.mjs" "$MOTORISTA" >&3\n'
guard = 'test "$VITE_APOIS_MONTHLY_PAY_ENABLED" = false\ntest ! -e "$MOTORISTA/src/components/monthly-pay"\ntest "$(git hash-object "$MOTORISTA/src/routes/motorista.assinatura.tsx")" = 49d55dcbbc06f263990f361d8aea707e60ff5d55\n'
s = s[:at] + guard + add + s[at:]
p.write_text(s.replace(old, old.replace('cartografia-hml.', 'cartografia.')))
BHO1115WEB
'''
    # This fixture needs the generated sources, before driver-gps.mjs transforms them.
    gps_check = r'''add += 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/driver-gps.test.mjs" "$MOTORISTA" >&3\n' '''
    return one(overlay, '# GPS_BEFORE_FINAL_PASS', '' if issue else gps_check.strip())


def build(mode):
    issue = mode == 'issue'
    wf = pinned('.github/workflows/driver-authorized-encrypted-bho279.yml', 'abab81d3c08e452e47b0950a637c94d445d8ce42')
    code = pinned('scripts/assemble-refined-driver-bho324.candidate.sh', 'a5dc6e3dbc7f9216c62d2ea5ec0184b2912a0730')
    if issue:
        code = one(code, 'official-driver-allocation.json', PROOF)
        code = one(code, "    assert len([n for n in names if n.endswith('/ic_launcher.png')])>=5", '')
        code = one(code, 'phase=final-apk-contract\n', 'phase=launcher-resources\npython3 -I -B "$GITHUB_WORKSPACE/scripts/channel-production-private/launcher.py" "$apk" >&3\nphase=final-apk-contract\n')
        code = one(code, 'official-driver-hml-allocation-verified', 'official-driver-production-private-allocation-verified')
        code = one(code, '14035<a["version_code"]', '14048<a["version_code"]')
        code = one(code, "b'" + OLD + "'", "b'" + NEW + "'")
        code = one(code, 'phase=encrypted-handoff\n', 'phase=private-apk\npython3 -I -B ' + PROFILE + ' apk driver "$apk" >&3\nphase=encrypted-handoff\n')
        code = one(code, 'official-driver-hml-unsigned', RECEIPT)
        code = one(code, 'apois-driver-hml-encrypted', PREFIX + 'encrypted')
    else:
        # No allocation, claim, keystore, package or private delivery command in QA.
        code = cut(code, '# Only an official, read-only verified receipt', 'case "${CORRIDAS_VITE_SUPABASE_PUBLISHABLE_KEY',
                   '''test -z "${APOIS_DRIVER_REQUEST:-}"
test -z "${APOIS_DRIVER_JOURNAL_SHA256:-}"
export PARTNER_VERSION_CODE=1 PARTNER_VERSION_NAME=0.0.0-qa
''')
        at = 'phase=authorized-final-assembly\n'
        need(code.count(at) == 1)
        code = code[:code.index(at)] + 'echo BHO1115_DRIVER_PRECHECK_OK_NO_APK >&3\n'
        need(not any(x in code for x in (':app:assemble', ':app:package', 'openssl cms', 'official-driver-allocation', 'driver.cms')))
    # PAY630 is an HML-only optional copier with an HML-only authenticated journal guard.
    # Keep its gate unchanged and omit its unreferenced files altogether in this independent channel.
    # Preserve the original subscription route byte-for-byte and keep both final negative asset scans.
    code = cut(code, 'python3 -I -B - "$stage/.apois-qa307-vps-web.sh" <<\'PAY609PY\'', '# Reuse only the exact tested transformation')
    overlays = commands(wf, 'Stage only pinned reviewed Motorista contract files')
    start = "    pay_dest=pathlib.Path(os.environ['RUNNER_TEMP'])/'pay609-private'"
    stop = "    print('PAY630_RUNNER_PINNED_INPUTS_OK_12',flush=True)"
    need(overlays.count(start) == overlays.count(stop) == 1)
    overlays = overlays[:overlays.index(start)] + overlays[overlays.index(stop) + len(stop):]
    need('pay609/' not in overlays and 'pay630/' not in overlays)
    code = one(code, OLD + ' maps.googleapis.com', OLD + ' ' + NEW + ' maps.googleapis.com')
    code = one(code, 'unset BHO219_STAGE\n', 'unset BHO219_STAGE\n' + web_overlay(issue=issue))
    code = contact_guard(code)
    code = one(code, 'phase=shell-validation\n', 'phase=shell-validation\npython3 -I -B ' + PROFILE + ' bundle driver superapp/partner-shell/dist/modules/motorista >&3\n')
    # Restore first; the original shell remains the immutable reference. Recompute
    # the only two authorized HTML deltas after sync and at final verification.
    opening = 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/corridas-opening.mjs" driver '
    reference = ' "$RUNNER_TEMP/partner-original-private/shell" >&3\n'
    marker = 'echo EXACT_ORIGINAL_NON_DRIVER_WEB_ASSETS_REUSED\n'
    code = one(code, marker, marker + opening + 'superapp/partner-shell/dist apply' + reference +
               opening + 'superapp/partner-shell/dist verify' + reference +
               'node scripts/qa/verify-partner-static-assets-v1.mjs superapp/partner-shell/dist\n')
    code = one(code, 'phase=native-config\n', 'phase=native-config\n' + opening +
               'superapp/partner-shell/android/app/src/main/assets/public verify' + reference)
    # Keep both BHO318 blob checks. Only its two retired telephone markers and
    # the two boot pages change; the other module and origin remain byte-pinned.
    prior = 'python3 -B "$GITHUB_WORKSPACE/scripts/verify-refined-private-shell-bho318.candidate.py" '
    current = 'python3 -I -B "$GITHUB_WORKSPACE/scripts/channel-production-private/driver_shell86.py" '
    code = one(code, prior + '--web ', current + '--web ')
    if issue:
        code = one(code, prior + 'verify ', current + 'verify ')
    code = one(code, '--compile-enabled\n', '--disabled\npython3 -I -B ' + PROFILE + ' native driver superapp/partner-shell/android >&3\n')
    # BHO1093 admits exactly its six compile tasks. Release Google Services is a resource dependency.
    # The BHO208 version gate is mandatory only for a real allocation, never a synthetic QA fixture.
    if not issue:
        code = one(code, 'if gradle -I "$GITHUB_WORKSPACE/build-center/scripts/android-unsigned-driver.candidate.init.gradle" ', 'if gradle ')
        need('if gradle -I "$GITHUB_WORKSPACE/scripts/driver-release-bho1093.init.gradle" ' in code)
    need((':app:processReleaseManifest :app:compileReleaseJavaWithJavac ' in code) and ':app:processReleaseGoogleServices' not in code)
    code = one(code, 'phase=native-asset-validation\n', 'phase=native-asset-validation\npython3 -I -B ' + PROFILE + ' resources driver "$APOIS_DRIVER_ANDROID_ROOT/app" >&3\n')
    need(code.count('7f13977050a6de0e473bdc8dad171833b0984e3e') == (2 if issue else 1))
    code = code.replace('7f13977050a6de0e473bdc8dad171833b0984e3e', ASSETS).replace('verify-final-driver-corrections-bho349.candidate.py', 'assets.py')
    return {
        'ingredients': ingredients(wf, issue),
        'overlays': overlays,
        'sources': commands(wf, 'Checkout exact public sources'),
        'assemble': code,
    }


if __name__ == '__main__':
    try:
        main(build)
    except Exception:
        raise SystemExit('BHO1115_DRIVER_RECIPE_REJECTED') from None
