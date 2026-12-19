"""Guard the generated APK variant. No network, signing keys or packaging commands."""
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

PKG = 'br.com.apois.app'
ANDROID = '{http://schemas.android.com/apk/res/android}'
MARK = '// APOIS_BHO1094_UNSIGNED_RELEASE'
BLOCK = MARK + '''
android {
    buildTypes {
        release {
            debuggable false
            jniDebuggable false
            signingConfig null
        }
    }
}
'''

def need(ok):
    if not ok:
        raise ValueError('release contract')

def manifest(raw):
    root = ET.fromstring(raw)
    apps = root.findall('application')
    need(root.tag == 'manifest' and root.get('package') == PKG and len(apps) == 1)
    for name in ('debuggable', 'testOnly', 'usesCleartextTraffic'):
        need(apps[0].get(ANDROID + name) in (None, 'false'))
    need(not root.findall('instrumentation'))

def config(raw):
    obj = json.loads(raw)
    need(isinstance(obj, dict) and obj.get('appId') == PKG)
    a, server = obj.get('android', {}), obj.get('server', {})
    need(isinstance(a, dict) and isinstance(server, dict) and 'url' not in server)
    for table, key in ((a, 'webContentsDebuggingEnabled'), (a, 'allowMixedContent'), (server, 'cleartext')):
        need(table.get(key, False) is False)
    need(server.get('androidScheme', 'https') == 'https')

def selftest():
    xml = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="br.com.apois.app"><application{}/></manifest>'
    manifest(xml.format('')); manifest(xml.format(' android:debuggable="false"'))
    base = dict(appId=PKG, android={'allowMixedContent': False}, server={'androidScheme':'https'}); config(json.dumps(base))
    bad = [xml.format(' android:'+field+'="'+value+'"') for field in ('debuggable','testOnly','usesCleartextTraffic') for value in ('true','@bool/flag')]
    bad += [xml.format('').replace(PKG, 'org.example.test'), xml.format('').replace('</manifest>','<application/></manifest>'), xml.format('').replace('</manifest>','<instrumentation/></manifest>')]
    pairs = [(manifest, x) for x in bad] + [(config, json.dumps({**base, **x})) for x in ({'appId':'org.example.test'}, {'android':{'webContentsDebuggingEnabled':True}}, {'android':{'allowMixedContent':True}}, {'server':{'cleartext':True}}, {'server':{'androidScheme':'http'}}, {'server':{'url':'https://localhost'}})]
    for check, raw in pairs:
        try: check(raw)
        except ValueError: continue
        raise ValueError('negative did not fail')
    print('BHO1094_RELEASE_GUARD_OK positives=3 negatives='+str(len(pairs)))

def localfile(p):
    need(p.is_file() and p.absolute() == p.resolve(strict=True))
    return p

def main():
    if sys.argv[1:] == ['--self-test']: selftest(); return
    if sys.argv[1:] == ['--decoded-manifest']:
        raw = sys.stdin.buffer.read(2**20+1); need(0 < len(raw) <= 2**20); manifest(raw); return
    if sys.argv[1:] == ['--capacitor']:
        raw = sys.stdin.buffer.read(65537); need(0 < len(raw) <= 65536); config(raw); return
    need(len(sys.argv) == 2 and sys.argv[1] in ('--prepare', '--merged'))
    base = Path('superapp/shell/android/app').absolute()
    need(base.resolve(strict=True) == base)
    if sys.argv[1] == '--prepare':
        p = localfile(base/'build.gradle'); raw = p.read_text()
        need(len(raw)<100000 and PKG in raw and 'com.android.application' in raw and 'buildTypes' in raw and 'release {' in raw and MARK not in raw and 'APOIS_QA_STABLE_DEBUG_SIGNING_V1' not in raw)
        cfg = localfile(base/'src/main/assets/capacitor.config.json'); config(cfg.read_bytes())
        with p.open('a', encoding='utf-8') as f: f.write('\n'+BLOCK)
        print('BHO1094_RELEASE_VARIANT_CONFIGURED'); return
    matches = list((base/'build/intermediates/merged_manifest/release').glob('processReleaseMainManifest/AndroidManifest.xml'))
    need(len(matches)==1); manifest(localfile(matches[0]).read_bytes())
    need(not any((base/'build/outputs').rglob('*.apk')) and not any((base/'build/outputs').rglob('*.aab')))
    print('BHO1094_RELEASE_MANIFEST_NO_APK_AAB')

if __name__ == '__main__':
    try: main()
    except (OSError, ValueError, TypeError, ET.ParseError): raise SystemExit('BHO1094_RELEASE_GUARD_REJECTED') from None
