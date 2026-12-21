"""Production-private only. Rewrite generated source, never rewrite the compiled assets."""
import base64
import json
import os
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

HOST = 'cartografia.apoisbrasil.com.br'
OLD = 'cartografia-hml.apoisbrasil.com.br'
ORIGIN = 'https://' + HOST
AUTH = 'https://tbbzkrfupmqdywnzgnms.supabase.co'
PROJECT = 'movvi-4d041'
PKG = {'passenger': 'br.com.apois.app', 'driver': 'br.com.apois.parceiro'}
MODULE = {'passenger': 'corridas', 'driver': 'motorista'}
LEGACY = ('vqtucstyduxrqjgyigfk', 'ekddifjpbieuainvjlbl', 'zjphbuvcapwyuynadgdt', 'ptgkwyyolrdgnqketkjj')
TEXT = {'.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.html', '.css', '.json', '.mts'}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def regular(path):
    require(path.is_file() and path.resolve(strict=True) == path.absolute() and path.stat().st_nlink == 1, 'FILE')
    return path


def files(folder):
    require(folder.is_dir() and folder.absolute() == folder.resolve(strict=True), 'DIR')
    def failed(_):
        raise ValueError('UNREADABLE')
    for base, subs, names in os.walk(folder, onerror=failed, followlinks=False):
        require(all(not (Path(base) / name).is_symlink() for name in subs), 'DIR_LINK')
        for name in names:
            yield regular(Path(base) / name)


def negotiate_catalog(original):
    # The release composes a pinned migration tree, not the repository's working copy.
    header = "headers:{authorization:'Bearer '+initial.token},signal:controller.signal"
    accept = 'application/vnd.apois.address-v1+json, application/json'
    require(original.count(header) == 1 and accept not in original and
            "new URL('/maps/v2/search',ORIGIN)" in original and 'readCatalog(data,limit)' in original,
            'SEARCH_CONTRACT')
    return original.replace(header, header.replace('},signal:', ",accept:'" + accept + "'},signal:"))


def source(role, root):
    leaf = 'corridas' if role == 'passenger' else 'partner-motorista'
    require(root.name == leaf and root.parent.name == '.work' and root.absolute() == root.resolve(strict=True), 'WORKSPACE')
    src = root / 'src'
    session = src / 'lib/cartography-session.ts'
    token = regular(session).read_text()
    require(token.count('export const MAPS_ORIGIN="https://' + OLD + '";') == 1, 'SESSION_MAP')
    for marker in ('ORIGINAL_SUPABASE="' + AUTH + '"', 'c.iss===ORIGINAL_SUPABASE+"/auth/v1"',
                   'c.sub===s.user.id', 'c.role==="authenticated"', 'uuid(c.session_id)',
                   'c.exp>Date.now()/1000', 'c.is_anonymous!==true'):
        require(marker in token, 'SESSION_GUARD')
    ranges = regular(src / 'lib/hml-regional-assets.ts').read_text()
    for marker in ('MAPS_ORIGIN', '/maps/v1/nordeste.pmtiles', 'Authorization: "Bearer " + before.access_token',
                   'redirect: "error"', 'credentials: "omit"', 'response.redirected', 'response.url !== MAPS_ORIGIN + path'):
        require(marker in ranges, 'PROTECTED_RANGE')
    if role == 'passenger':
        push = regular(src / 'services/push/push-service.ts').read_text()
        require(push.count('await PushNotifications.register();') == 1 and
                'VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED' in push and
                os.environ['VITE_APOIS_SUPERAPP_RIDES_PUSH_ENABLED'] == '1', 'PUSH_SOURCE')
    changes = {}
    for path in files(src):
        if path.suffix.lower() not in TEXT:
            continue
        original = path.read_text()
        if OLD not in original:
            continue
        updated = original.replace('https://' + OLD, ORIGIN)
        if role == 'passenger' and path == src / 'services/places/osm-v2-search-client.mjs':
            updated = negotiate_catalog(updated)
        require(OLD not in updated and updated.count(ORIGIN) == original.count(OLD), 'AMBIGUOUS_MAP_LITERAL')
        require(not re.search(re.escape(ORIGIN) + r'[a-z0-9.@_:-]', updated, re.I), 'MAP_LITERAL_SUFFIX')
        changes[path] = updated
    require(session in changes and 0 < len(changes) <= 40, 'SOURCE_SCOPE')
    if role == 'passenger':
        require(src / 'services/places/osm-v2-search-client.mjs' in changes, 'MISSING_SEARCH_CLIENT')
    for path, updated in changes.items():
        path.write_text(updated)
    print('BHO1113_MAP_SOURCE_OK', role, 'files=' + str(len(changes)))


def native(root):
    require(root.name == 'android' and root.parent.name == 'partner-shell', 'NATIVE_SCOPE')
    main = regular(root / 'app/src/main/java/br/com/apois/parceiro/MainActivity.java').read_text()
    require('APOIS_HML_NAVIGATION_ENABLED = false;' in main, 'NATIVE_PILOT')
    lab = root / 'navigation-probe/src'
    for kind, name in [('main', 'GuardedVpsSessionTransport'), ('main', 'GuardedVpsRouteResolver'),
                       ('test', 'GuardedVpsSessionTransportTest')]:
        path = regular(lab / kind / 'java/br/com/apois/navigation/lab' / (name + '.kt'))
        data = path.read_text()
        require(data.count(OLD) == 1, 'NATIVE_MAP_ANCHOR')
        path.write_text(data.replace(OLD, HOST))
    for path in files(lab / 'main/java'):
        if path.suffix in ('.kt', '.java'):
            require(OLD not in path.read_text(), 'NATIVE_MAP_REMAINS')
    print('BHO1113_NAVIGATION_DISABLED')


def check_bundle(role, chunks):
    needed = {ORIGIN, AUTH, 'data-apois-regional-provider', '/maps/v1/nordeste.pmtiles',
              '/maps/v1/route', 'Bearer ', 'Continuar com Google'}
    denied = [OLD, 'cartografia-hml', 'corridas-hml.', 'apois-mobile-hml-', 'request-ride-quote-hml',
              'OFFLINE_BASELINE_QA_NOT_A_GOOGLE_KEY', 'sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE',
              '/functions/v1/apois-cartography-access', 'router.project-osrm.org', *LEGACY]
    if role == 'driver':
        denied.append('/functions/v1/public-ride-tracker')
    else:
        needed.update(('/maps/v2/search', '/maps/v2/street-search', '/maps/v3/reverse',
                       'application/vnd.apois.address-v1+json',
                       'request-ride', 'passenger-pricing-estimate', 'PushNotifications'))
    refs = set()
    count = 0
    for raw in chunks:
        count += 1
        data = raw.decode('utf-8').replace(r'\/', '/')
        refs.update(re.findall(r'(?<![a-z0-9.-])([a-z0-9]{20}\.supabase\.co)(?![a-z0-9.-])', data.lower()))
        require(not any(bad.lower() in data.lower() for bad in denied), 'DENIED_ENDPOINT')
        require(not re.search(r'(?<![a-z0-9+.-])http://cartografia\.|cartografia\.apoisbrasil\.com\.br[.\w@:-]', data, re.I), 'MAP_DESTINATION')
        # Never reject Google login or native Firebase resource IDs just because of their names.
        require(not re.search(r'AIza[\w-]{35}|https?://(?:maps|routes|places)\.googleapis\.com/[^\s"\x27]*[?&]key=[\w-]{10,}', data, re.I), 'MAP_KEY')
        needed = {marker for marker in needed if marker not in data}
    require(refs == {AUTH[8:]}, 'MIXED_BACKENDS')
    require(not needed, 'MISSING_RUNTIME')
    require(count > 0, 'NO_BUNDLE')
    return count


def bundle(role, folder):
    require(folder.name == MODULE[role] and regular(folder / 'index.html'), 'WRONG_MODULE')
    count = check_bundle(role, (p.read_bytes() for p in files(folder) if p.suffix.lower() in TEXT))
    print('BHO1113_PRODUCTION_PRIVATE_WEB_VERIFIED', role, 'files=' + str(count))


def apk(role, path):
    prefix = 'assets/public/modules/' + MODULE[role] + '/'
    with zipfile.ZipFile(regular(path)) as z:
        names = z.namelist()
        require(len(set(names)) == len(names) and prefix + 'index.html' in names, 'APK_MODULE')
        require(not any(Path(n).name == 'google-services.json' for n in names), 'APK_RAW_FCM')
        for n in names:
            if re.fullmatch(r'classes[0-9]*\.dex', n):
                require(OLD.encode() not in z.read(n), 'NATIVE_HML')
        check_bundle(role, (z.read(n) for n in names if n.startswith(prefix) and Path(n).suffix.lower() in TEXT))
    print('BHO1113_APK_PROFILE_OK', role)


def unique(entries):
    obj = dict(entries)
    require(len(obj) == len(entries), 'DUPLICATE_FIELD')
    return obj


def firebase(role, raw):
    obj = json.loads(raw, object_pairs_hook=unique)
    require(isinstance(obj, dict) and 'private_key' not in obj and 'type' not in obj, 'FCM_TYPE')
    info = obj['project_info']
    sender = info['project_number']
    require(info['project_id'] == PROJECT and re.fullmatch(r'[1-9][0-9]{4,19}', sender), 'FCM_PROJECT')
    clients = [client for client in obj['client'] if
               client.get('client_info', {}).get('android_client_info', {}).get('package_name') == PKG[role]]
    require(len(clients) == 1, 'FCM_PACKAGE')
    client = clients[0]
    app_id = client['client_info']['mobilesdk_app_id']
    require(re.fullmatch('1:' + sender + r':android:[0-9a-f]{8,64}', app_id), 'FCM_SENDER')
    keys = [item.get('current_key') for item in client.get('api_key', [])]
    require(len(keys) > 0 and all(isinstance(v, str) and re.fullmatch(r'[\w-]{20,100}', v) for v in keys), 'FCM_CLIENT')
    return sender, app_id, keys


def mobile(role):
    key = 'FIREBASE_' + ('SUPERAPP' if role == 'passenger' else 'PARTNER') + '_GOOGLE_SERVICES_JSON_BASE64'
    data = os.environ.pop(key, '').strip()
    require(data and len(data) <= 65536, 'FCM_REQUIRED')
    if role == 'driver' and data.startswith('"'):
        data = json.loads(data)
    if role == 'passenger' or not data.startswith('{'):
        data = base64.b64decode(''.join(data.split()), validate=True)
    firebase(role, data)
    print('BHO1114_FIREBASE_ANDROID_INPUT_OK', role, 'NOT_DELIVERY_PROOF')


def resources(role, app):
    sender, app_id, keys = firebase(role, regular(app / 'google-services.json').read_bytes())
    outputs = []
    for path in (app / 'build/generated/res').rglob('values.xml'):
        if 'release' not in str(path.relative_to(app / 'build/generated/res')).lower():
            continue
        resources = ET.fromstring(regular(path).read_bytes())
        values = {node.get('name'):node.text for node in resources.findall('string')}
        if 'google_app_id' in values:
            outputs.append(values)
    require(len(outputs) == 1, 'FCM_VARIANT')
    values = outputs[0]
    require(values.get('google_app_id') == app_id and values.get('project_id') == PROJECT and
            values.get('gcm_defaultSenderId') == sender and values.get('google_api_key') in keys, 'FCM_RESOURCES')



def main():
    cmd, role, *args = sys.argv[1:]
    require(role in PKG and len(args) == (0 if cmd == 'mobile' else 1), 'ARGS')
    if cmd == 'native':
        require(role == 'driver', 'NATIVE')
        native(Path(args[0]))
    elif cmd == 'mobile':
        mobile(role)
    else:
        {'source': source, 'bundle': bundle, 'resources': resources, 'apk': apk}[cmd](role, Path(args[0]))
        if cmd == 'resources':
            print('BHO1114_FIREBASE_RESOURCES_OK', role, 'NOT_DELIVERY_PROOF')


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        reason = str(exc) if type(exc) is ValueError and re.fullmatch('[A-Z_]+', str(exc)) else 'INPUT'
        raise SystemExit('BHO1113_PROFILE_REJECTED_' + reason) from None
