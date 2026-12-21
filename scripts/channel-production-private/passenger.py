"""Private Passenger channel: compose the official shell, keeping original HML intact."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from recipe import NEW, OLD, PROFILE, commands, cut, main, one, pinned

PIN = 'df52841a51f70bfcd3e3f0cc08aed8e2723e20ee'
GUARD = 'scripts/qa/verify-passenger-release-bho1094.py'
CERT = '3f7e522f8aacc663843714225077087c5ffd6c1c81a81866383ef8a12fde4609'


def build(mode):
    wf = pinned('.github/workflows/cartography-original-passenger-android.yml', PIN)
    pinned(GUARD, 'de5232e3316c9ee6bb062469940fc5020b3e85f2')
    read = lambda k: commands(wf, k)
    compose = read('Apply tested cartography-only overlays to the exact generated original modules')
    compose = one(compose, OLD + ' maps.googleapis.com', OLD + ' ' + NEW + ' maps.googleapis.com')
    compose = one(compose, '\nbun run typecheck\n', '\npython3 -I -B ' + PROFILE + ''' source passenger "$PWD"
node "$GITHUB_WORKSPACE/scripts/channel-production-private/passenger-ride86.mjs" "$PWD"
node "$GITHUB_WORKSPACE/scripts/channel-production-private/ride-chat86.mjs" passenger "$PWD"
node "$GITHUB_WORKSPACE/scripts/channel-production-private/passenger-pix88.mjs" "$PWD"
node "$GITHUB_WORKSPACE/scripts/channel-production-private/passenger-profile89.mjs" "$PWD"
node "$GITHUB_WORKSPACE/scripts/channel-production-private/passenger-recovery90.mjs" "$PWD"
bun run typecheck
''')
    compose = one(compose, 'VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED=0 ', 'VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED=1 ')
    compose = one(compose, "grep -R -Fq '" + OLD + "' 'dist/assets'", "grep -R -Fq '" + NEW + "' 'dist/assets'")
    # BHO993 still validates the original source/project and tracker binding. Validate the final production profile independently.
    compose = one(compose, '--bundle superapp/shell/dist/modules/corridas --original', '--original')
    compose = one(compose, 'echo OFFICIAL_ORIGINAL_SHELL_CARTOGRAPHY_VERIFIED', 'python3 -I -B ' + PROFILE + ' bundle passenger superapp/shell/dist/modules/corridas')
    opening = 'node "$GITHUB_WORKSPACE/scripts/channel-production-private/corridas-opening.mjs" passenger '
    reference = ' "$RUNNER_TEMP/passenger-shell-original"\n'
    compose += '''mkdir -m 700 "$RUNNER_TEMP/passenger-shell-original"
cp superapp/shell/dist/index.html "$RUNNER_TEMP/passenger-shell-original/index.html"
grep -RFq 'apois_ride_chat_v1' superapp/shell/dist/modules/corridas/assets
grep -RFq 'data-apois-ride-chat86' superapp/shell/dist/modules/corridas/assets
grep -RFq 'apois_ride_pix_enabled_v1' superapp/shell/dist/modules/corridas/assets
grep -RFq 'apois_ride_pix_v1' superapp/shell/dist/modules/corridas/assets
grep -RFq 'request-ride-pix' superapp/shell/dist/modules/corridas/assets
grep -RFq 'passenger-pricing-estimate-pix' superapp/shell/dist/modules/corridas/assets
grep -RFq 'data-apois-passenger-pix88' superapp/shell/dist/modules/corridas/assets
for ui in data-apois-tabs89 data-apois-profile89 data-apois-payments89 data-apois-recovery90 apois-recovery-code apois-confirm-password; do
  grep -RFq "$ui" superapp/shell/dist/modules/corridas/assets
done
if grep -REq 'Minha Carteira|Saldo da carteira|Carteira APOIS|Regularize sua carteira' superapp/shell/dist/modules/corridas/assets; then
  echo BHO1189_RETIRED_PRESENTATION >&2
  exit 1
fi
cmp "$GITHUB_WORKSPACE/scripts/channel-production-private/vendor/qrcode-generator-2.0.4.LICENSE.txt" superapp/shell/dist/modules/corridas/qrcode-generator-2.0.4.LICENSE.txt
''' + opening + 'superapp/shell/dist apply' + reference + opening + 'superapp/shell/dist verify' + reference
    # Share the pinned final JS contract with the unsigned web QA. BHO987
    # changed the visible label; keep the independent map-picker selector.
    encrypt = read('Inspect final package and encrypt for private delivery')
    encrypt = one(encrypt, "b'" + OLD + "'", "b'" + NEW + "'")
    encrypt = one(encrypt, "'Selecionar no mapa'.encode()", "'Definir localização no mapa'.encode()")
    start = encrypt.index('    for marker in (')
    end = encrypt.index('    assert len([n for n in names', start)
    compose += """python3 -I -B - <<'PY'
from pathlib import Path
root = Path('superapp/shell/dist/modules/corridas')
if root.is_dir():
    files = [p.read_bytes() for p in root.rglob('*.js')]
""" + encrypt[start:end] + "else:\n    raise SystemExit('BHO1152_MISSING_BUNDLE')\nprint('BHO1152_JS_CONTRACT_OK')\nPY\n"
    native = read('Create Android project for release variant (no packaging)').replace('/release-check/scripts/qa/', '/scripts/qa/')
    native = cut(native, '# BHO1101: absent Firebase', 'guard="$GITHUB_WORKSPACE/', '''test -s superapp/shell/android/app/google-services.json
''')
    native = one(native, 'node scripts/configure-superapp-android.mjs', 'python3 -I -B '+PROFILE+' mobile passenger\nnode scripts/validate-rides-push-firebase.mjs >/dev/null 2>&1\nnode scripts/configure-superapp-android.mjs >/dev/null 2>&1')
    native += opening + 'superapp/shell/android/app/src/main/assets/public verify' + reference
    compile_native = read('Preflight release Java and merged manifest without signing or packaging').replace('/release-check/scripts/qa/', '/scripts/qa/')
    compile_native = one(compile_native, './gradlew :app:processReleaseMainManifest', './gradlew :app:processReleaseGoogleServices :app:processReleaseMainManifest')
    compile_native += 'python3 -I -B ' + PROFILE + ' resources passenger superapp/shell/android/app\necho BHO1116_PASSENGER_PRECHECK_OK_NO_APK\n'
    steps = {'sources': read('Checkout protected APOIS sources'), 'pins': read('Verify source pins'),
             'private': read('Stage approved private Passenger source overlays'),
             'baseline': read('Build Corridas + direct Cliente shell, exclude Entregas'),
             'compose': compose, 'native': native, 'compile': compile_native}
    if mode == 'qa':
        return steps
    stamp = '''set -euo pipefail
python3 -I -B "$GITHUB_WORKSPACE/scripts/channel-production-private/passenger_request.py" stamp
'''
    package = read('Build the single unsigned Passenger release after approved preflight').replace('/release-check/scripts/qa/', '/scripts/qa/')
    sign = read('Use the pinned original Passenger identity only for this verified release')
    sign = one(sign, 'test "$ACTUAL_FINGERPRINT" = "$REQUIRED_FINGERPRINT"', 'test "$REQUIRED_FINGERPRINT" = '+CERT+' && test "$ACTUAL_FINGERPRINT" = "$REQUIRED_FINGERPRINT"')
    verify = read('Verify signed release identity, manifest and payload').replace('/release-check/scripts/qa/', '/scripts/qa/')
    # Replace only the retired welcome/car/entry checks, preserving login, OAuth,
    # viewport, assets and the production-only module allowlist.
    for marker in ('data-apois-client-welcome-v1', 'data-apois-approved-branded-car-v2',
                   'data-apois-enter-safe-area-v2', 'id="apois-corridas-welcome-enter"'):
        line, = [line for line in verify.splitlines() if marker in line and '$TEMP_APK_ASSETS/assets/public/index.html' in line]
        verify = one(verify, line + '\n', '')
    login = "grep -R -Fq 'data-apois-client-login-stable-v2'"
    verify = one(verify, login, opening + '"$TEMP_APK_ASSETS/assets/public" verify' + reference + login)
    verify = one(verify, '"$((12000 + GITHUB_RUN_NUMBER))" "1.0.11-corridas.${GITHUB_RUN_NUMBER}"', '"$PRIVATE_VERSION_CODE" "$PRIVATE_VERSION_NAME"')
    encrypt = one(encrypt, 'umask 077\n', 'python3 -I -B '+PROFILE+' apk passenger "$apk"\numask 077\n')
    encrypt = one(encrypt, 'mkdir -p "$tmp/package"', 'openssl x509 -in "$tmp/recipient.pem" -checkend 86400 -noout\nmkdir -p "$tmp/package"')
    encrypt = cut(encrypt, "printf '%s\\n' 'ORIGINAL_BASELINE=", 'tar -cf ', r'''printf '%s\n' 'CHANNEL=production-private' 'FIREBASE_PROJECT=movvi-4d041' 'DEVICE_TEST_REQUIRED=true' 'NO_PUBLIC_DISTRIBUTION=true' 'MAP_GATEWAY=cartografia.apoisbrasil.com.br' > TEST-SCOPE.txt
printf 'REQUEST=%s\nRECIPE=%s\nVERSION_CODE=%s\nVERSION_NAME=%s\n' "$PRIVATE_REQUEST" "$PRIVATE_RECIPE" "$PRIVATE_VERSION_CODE" "$PRIVATE_VERSION_NAME" >> TEST-SCOPE.txt
''')
    encrypt = encrypt.replace('cartography-encrypted', 'passenger-production-private-encrypted')
    encrypt = one(encrypt, "    assert len([n for n in names if n.endswith('/ic_launcher.png')])>=5", '')
    encrypt = one(encrypt, 'test -s "$apk"\n', 'test -s "$apk"\npython3 -I -B "$GITHUB_WORKSPACE/scripts/channel-production-private/launcher.py" "$apk"\n')
    steps.update(stamp=stamp, package=package, sign=sign, verify=verify,
                 smoke=read('Verify native Android startup on isolated offline emulator'), encrypt=encrypt)
    return steps


if __name__ == '__main__':
    try:
        main(build)
    except Exception:
        raise SystemExit('BHO1116_PASSENGER_RECIPE_REJECTED') from None
