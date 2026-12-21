"""Pure tests and syntax checks only. No repository credential, APK, or network request."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parent))
import profile as p
import gateway
import recipe


class ProfileTest(unittest.TestCase):
    def fixture(self, role):
        return {'project_info': {'project_id': p.PROJECT, 'project_number': '1234567'},
                'client': [{'client_info': {'android_client_info': {'package_name': p.PKG[role]},
                                            'mobilesdk_app_id': '1:1234567:android:0123456789abcdef'},
                            'api_key': [{'current_key': 'not-a-real-api-key-for-fixture'}]}]}

    def test_firebase(self):
        for role in p.PKG:
            data = self.fixture(role)
            value = json.dumps(data)
            p.firebase(role, value)
            for wrong in (value.replace(p.PROJECT, 'another-project'), value.replace(p.PKG[role], 'example.invalid'),
                          value.replace('1:1234567:', '1:0000000:'), value.replace('android:', 'ios:'),
                          json.dumps({**data, 'client': data['client'] * 2}), json.dumps({**data, 'private_key': ''}),
                          value.replace('not-a-real-api-key-for-fixture', ''), '{}'):
                with self.assertRaises((ValueError, KeyError)):
                    p.firebase(role, wrong)
            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                (root / 'google-services.json').write_text(value)
                folder = root / 'build/generated/res/google-services/release/values'
                folder.mkdir(parents=True)
                values = folder / 'values.xml'
                xml = ('<resources><string name="google_app_id">1:1234567:android:0123456789abcdef</string>'
                       '<string name="gcm_defaultSenderId">1234567</string>'
                       '<string name="google_api_key">not-a-real-api-key-for-fixture</string>'
                       '<string name="project_id">' + p.PROJECT + '</string></resources>')
                values.write_text(xml)
                p.resources(role, root)
                values.write_text(xml.replace('1234567', '1234999'))
                with self.assertRaises(ValueError):
                    p.resources(role, root)

    def test_bundle(self):
        for role in p.PKG:
            value = (' '.join([p.ORIGIN, p.AUTH, 'data-apois-regional-provider', '/maps/v1/nordeste.pmtiles',
                               '/maps/v1/route', 'Bearer ', 'Continuar com Google', '/maps/v2/search',
                               '/maps/v2/street-search', '/maps/v3/reverse', 'request-ride',
                               'passenger-pricing-estimate', 'PushNotifications'])).encode()
            p.check_bundle(role, [value])
            for bad in [p.OLD, p.LEGACY[0], 'x' * 20 + '.supabase.co', p.ORIGIN + '.invalid',
                        'http://' + p.HOST, '/functions/v1/apois-cartography-access', 'AIza' + 'x'*35,
                        'sb_publishable_OFFLINE_BASELINE_QA_DO_NOT_DISTRIBUTE']:
                with self.assertRaises(ValueError):
                    p.check_bundle(role, [value, bad.encode()])
            with self.assertRaises(ValueError):
                p.check_bundle(role, [value.replace(b'Bearer ', b'')])
            with self.assertRaises(ValueError):
                p.check_bundle(role, [value.replace(p.ORIGIN.encode(), b'')])

    def test_https_gate(self):
        meta = {'x-apois-map-profile': gateway.PROFILE}
        cors = {**meta, 'access-control-allow-origin': gateway.APP,
                'access-control-allow-headers': 'authorization, Range'}
        gateway.check(401, meta, 401)
        gateway.check(204, cors, 204, preflight=True)
        for status, headers, expected in [(200, meta, 401), (302, meta, 401), (401, {}, 401),
                                           (401, {**meta, 'location': 'elsewhere'}, 401), (403, cors, 403)]:
            with self.assertRaises(ValueError):
                gateway.check(status, headers, expected)
        with self.assertRaises(ValueError):
            gateway.check(204, {**cors, 'access-control-allow-origin': '*'}, 204, preflight=True)

    def test_launcher(self):
        import launcher
        import io
        import zipfile
        header = 'resource 0x7f010000 mipmap/ic_launcher\n'
        rows = ['  (' + den + '-v4) (file) res/' + str(i) + '.png type=PNG\n'
                for i, den in enumerate(launcher.DENSITIES)]
        with zipfile.ZipFile(io.BytesIO(), 'w') as z:
            for i in range(5):
                z.writestr('res/' + str(i) + '.png', b'\x89PNG\r\n\x1a\n' + bytes(64))
            launcher.verify(header + ''.join(rows), z)
            for bad in (header + ''.join(rows[1:]), header + ''.join(rows + rows),
                        header.replace('ic_launcher', 'other') + ''.join(rows),
                        header + ''.join(rows).replace('1.png', '0.png')):
                with self.assertRaises(ValueError):
                    launcher.verify(bad, z)

    def test_assigned_chat_replaces_both_phone_rows(self):
        import driver
        # Exercise the exact embedded check from the QA assembly. No shell commands run.
        original = ('assert "data-apois-contextual-passenger-contact" in trip and "passenger?.phone" in trip\n'
                    'assert "confirmMotoristaAction" in pickup')
        active = '''<div data-apois-driver-tools86="true">
{!ratingRide && active && (active.status === "motorista_a_caminho" || active.status === "motorista_chegou" || active.status === "em_viagem") && (
<div data-apois-driver-chat86="true" data-apois-contextual-passenger-contact={active.id}>
<RideChat86 key={active.id} rideId={active.id}/></div>
<SafetyCard key={active.id} role="driver" compactNavigation rideId={active.id}/>'''
        code = compile(driver.contact_guard(original), 'contact-guard', 'exec')
        def verify(s=active, pickup='', trip=''):
            exec(code, {'s': s, 'pickup': 'confirmMotoristaAction onConfirm={onStartPin}' + pickup,
                        'trip': 'onConfirm={handleComplete}' + trip})
        verify()
        for invalid in (active.replace('rideId={active.id}', 'rideId={incoming.id}', 1),
                        active.replace('<SafetyCard', '<Missing'), active.replace('motorista_chegou', 'cancelada'),
                        active + '<RideChat86 rideId={active.id}/>'):
            with self.assertRaises((ValueError, AssertionError)):
                verify(invalid)
        with self.assertRaises(AssertionError):
            verify(trip='passenger?.phone')
        with self.assertRaises(AssertionError):
            verify(pickup='Ver perfil')

    def test_driver_menu_js_contract(self):
        import driver
        from unittest.mock import patch

        # Exercise the generated guard with real directory traversal, not the shell.
        script = driver.build('qa')['assemble']
        web = script.split("<<'BHO1193WEB'\n")[1].split('\nBHO1193WEB\n')[0]
        verify = compile(web, 'driver-menu-web', 'exec')
        drawer = b'jsx(A,{"data-apois-driver-menu93":"true", "data-driver-logout93":!0})'
        summary = b"jsx(B,{'data-driver-today93':true})"
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'modules/motorista'
            assets = root / 'assets'
            assets.mkdir(parents=True)
            other = root.parent / 'entregador'
            other.mkdir()
            (other / 'app.js').write_bytes(drawer + summary + b'Trocar perfil de parceiro')
            (assets / 'style.css').write_bytes(drawer + summary)
            (assets / 'app.js.map').write_bytes(drawer + summary)
            (assets / 'menu.js').write_bytes(drawer)
            with patch.object(sys, 'argv', ['-', str(recipe.HERE), str(root)]):
                with self.assertRaisesRegex(SystemExit, 'MISSING_MENU_JS'):
                    exec(verify, {})
                (assets / 'summary.js').write_bytes(summary)
                exec(verify, {})
                for marker in (b'data-apois-driver-menu93', b'data-driver-logout93'):
                    (assets / 'menu.js').write_bytes(drawer.replace(marker, b'absent') + b'[' + marker + b']')
                    with self.assertRaisesRegex(SystemExit, 'MISSING_MENU_JS'):
                        exec(verify, {})
                (assets / 'menu.js').write_bytes(drawer)
                (assets / 'another.js').write_bytes(b'"Fique offline ou use TROCAR PERFIL DE PARCEIRO"')
                with self.assertRaisesRegex(SystemExit, 'RETIRED_DRIVER_SWITCH'):
                    exec(verify, {})

    def test_driver_menu_qa307_rejects_wrong_stage_or_pin(self):
        import driver
        import os
        from unittest.mock import patch

        code = compile(driver.MENU_SHELL, 'driver-menu-shell', 'exec')
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {'RUNNER_TEMP': tmp}):
            stage = Path(tmp).resolve() / 'apois-qa307-official'
            shell = stage / 'superapp/partner-shell'
            shell.mkdir(parents=True)
            old = shell / 'build.mjs'
            imitation = b"requireMarker(driverBundle, 'Fique offline ou use Trocar perfil de parceiro', 'incorrect');"
            old.write_bytes(imitation)
            with self.assertRaisesRegex(SystemExit, 'BHO1193_SHELL_STAGE'):
                exec(code, {})
            with patch.object(Path, 'cwd', return_value=stage):
                with self.assertRaisesRegex(SystemExit, 'BHO1193_SHELL_SOURCE'):
                    exec(code, {})
            self.assertEqual(old.read_bytes(), imitation)
            self.assertFalse((shell / 'build.menu93.mjs').exists())

    def test_driver_menu_source_contract(self):
        import driver
        # Run only the menu-related portion of the immutable BHO381 source check.
        source = driver.build('qa')['assemble'].split("<<'BHO381PY'\n")[1].split('\nBHO381PY\n')[0]
        code = compile(source[source.index("assert menu.count('data-apois-driver-menu-group-bho381')"):],
                       'driver-menu-source', 'exec')
        menu = '''<Sheet onOpenChange={onOpenChange}><MovviLogo/><div data-apois-driver-menu93>
            <Link data-apois-driver-sidebar-profile-v3><DriverIdentity93 score={driverMenuRating(profile)}/></Link>
            <nav>Operação Conta e aplicativo Segurança e suporte Ganhos
            openOperationalTool("calls") openOperationalTool("status")</nav>
            {homeControls}<DriverToday93/><button data-driver-logout93/>
            useMenuLogout93(onLogout)'''
        menu += ' data-apois-driver-menu-group-bho381' * 3
        menu += ' '.join('to: "/motorista/' + path + '"' for path in
                         ('app', 'corridas', 'ganhos', 'notificacoes', 'perfil', 'seguranca', 'status', 'suporte', 'configuracoes'))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            helper = root / 'src/components/DriverMenu93.tsx'
            helper.parent.mkdir(parents=True)
            helper.write_bytes((recipe.HERE / helper.name).read_bytes())
            (root / 'src/driver-menu93.css').write_bytes((recipe.HERE / 'driver-menu93.css').read_bytes())
            (root / 'src/mobile.tsx').write_text('import "./driver-menu93.css";')

            def verify(value=menu, route=''):
                exec(code, {'menu': value, 'route': route, 'root': root, 'css': 'APOIS_DRIVER_MENU_BHO381'})

            verify()
            for bad in ('Trocar perfil de parceiro', 'driver_set_presence', 'stopNativeDriverLocation', 'handleSwitchPartnerProfile'):
                with self.assertRaises(AssertionError):
                    verify(menu + bad)
            for required in ('<MovviLogo', 'data-apois-driver-menu-group-bho381', 'openOperationalTool("status")',
                             'openOperationalTool("calls")', 'driverMenuRating(profile)', 'useMenuLogout93(',
                             '{homeControls}', '/motorista/suporte', '<DriverIdentity93', '<DriverToday93', 'data-driver-logout93'):
                with self.assertRaises(AssertionError):
                    verify(menu.replace(required, '', 1))
            with self.assertRaises(AssertionError):
                verify(route='Fique offline ou use Trocar perfil de parceiro')
            helper.write_bytes(helper.read_bytes().replace(b'src={account.photo}', b''))
            with self.assertRaisesRegex(AssertionError, 'MENU_HELPER'):
                verify()

    def test_recipe_separation(self):
        import hashlib
        issued = (recipe.ROOT / 'release/history/driver-production-14051.json').read_bytes()
        self.assertEqual(hashlib.sha256(issued).hexdigest(), '10f90cbd2b902e766fea6d2a206a6b925230b01db255f16f53f4b17697f7e027')
        archived = (recipe.ROOT / 'release/history/driver-production-14049.json').read_bytes()
        self.assertEqual(hashlib.sha1(b'blob %d\0' % len(archived) + archived).hexdigest(), 'd6fd7dc61ff04f89450ec3160b2a5fa54181412d')
        archived = (recipe.ROOT / 'release/history/driver-production-14050.json').read_bytes()
        self.assertEqual(hashlib.sha1(b'blob %d\0' % len(archived) + archived).hexdigest(), 'ae24507751b1dcb033481e9d5c40a9aacbb23d13')
        role = sys.argv[1]
        module = __import__(role)
        with tempfile.TemporaryDirectory() as tmp:
            qa = module.build('qa')
            recipe.stage(qa, Path(tmp) / 'qa')
            text = '\n'.join(qa.values())
            for bad in (':app:assembleRelease', ':app:packageRelease', 'openssl cms', 'sign --ks',
                        'verify_allocation.py\n', 'QA_CERT_EXPECTED_SHA256', 'upload-artifact@'):
                self.assertTrue(bad not in text, 'CRITICAL_QA_CAPABILITY')
            self.assertTrue(':app:compileReleaseJavaWithJavac' in text, 'COMPILE_REQUIRED')
            self.assertTrue('resources driver' in text and ':app:processReleaseGoogleServices' not in text, 'FIREBASE_RESOURCE_VERIFICATION')
            self.assertTrue('if gradle -I "$GITHUB_WORKSPACE/scripts/driver-release-bho1093.init.gradle" ' in text)
            self.assertTrue('if gradle -I "$GITHUB_WORKSPACE/build-center/scripts/android-unsigned-driver.candidate.init.gradle" ' not in text)
            # Parse only. Never invoke any command from the issue recipe.
            issue = module.build('issue')
            self.assertIn('launcher.py', '\n'.join(issue.values()))
            self.assertNotIn("n.endswith('/ic_launcher.png')", '\n'.join(issue.values()))
            recipe.stage(issue, Path(tmp) / 'issue')
            if role == 'driver':
                self.assertLess(qa['assemble'].index('driver-gps.test.mjs'), qa['assemble'].index('driver-gps.mjs'))
                self.assertNotIn('driver-gps.test.mjs', issue['assemble'])
                checks = ('driver-menu93-data.test.mjs', 'driver-menu93-source.test.mjs')
                canonical = 'menu_root93="$(realpath -e -- "$MOTORISTA")"'
                self.assertNotIn('menu_root93', issue['assemble'])
                self.assertEqual(qa['assemble'].count(canonical), 1)
                for check in checks:
                    self.assertTrue((recipe.HERE / check).is_file())
                    self.assertEqual(qa['assemble'].count(check + '" "$menu_root93" >&3'), 1)
                    self.assertNotIn(check, '\n'.join(issue.values()))
                order = ('driver-pix88.mjs', 'driver-menu93.mjs', canonical, *checks, 's = s[:at] + guard + add + s[at:]')
                indices = [qa['assemble'].index(step) for step in order]
                self.assertEqual(indices, sorted(indices))
                self.assertIn("anchor = 'bun run typecheck\\n", qa['assemble'])
                self.assertIn('at = s.rindex(anchor)', qa['assemble'])
                for build in (qa, issue):
                    self.assertEqual(build['assemble'].count('driver-gps.mjs'), 1)
                    for overlay in ('driver-early-finish', 'driver-map-space', 'driver-navigation-voice', 'driver-camera86', 'driver-flow86', 'driver-pix88', 'driver-menu93'):
                        script = 'scripts/channel-production-private/' + overlay + '.mjs'
                        self.assertTrue((recipe.ROOT / script).is_file())
                        self.assertEqual(build['assemble'].count(script + '" "$MOTORISTA" >&3'), 1)
                        self.assertLess(build['assemble'].index('driver-gps.mjs'), build['assemble'].index(script))
                        self.assertLess(build['assemble'].index(script), build['assemble'].index('s = s[:at] + guard + add + s[at:]'))
                    self.assertIn('s = s[:at] + guard + add + s[at:]', build['assemble'])
                    assembly = build['assemble']
                    steps = ('driver-navigation-voice.mjs', 'driver-camera86.mjs', 'driver-flow86.mjs',
                             'ride-chat86.mjs', 'driver-pix88.mjs', 'driver-menu93.mjs', 's = s[:at] + guard + add + s[at:]',
                             'BHO1193_MENU_HELPER', 'phase=shell-build', 'BHO1193SHELL',
                             'node superapp/partner-shell/build.menu93.mjs', 'phase=shell-restore',
                             'BHO1193WEB', 'driver_shell86.py" --web',
                             'superapp/partner-shell/dist apply', 'phase=capacitor-sync', 'android/app/src/main/assets/public verify')
                    positions = [assembly.index(step) for step in steps]
                    self.assertEqual(positions, sorted(positions))
                    self.assertIn('BHO1186_RETIRED_FOOTER', assembly)
                    self.assertEqual(assembly.count(module.MENU_SHELL), 1)
                    self.assertNotIn('node superapp/partner-shell/build.mjs\n', assembly)
                    self.assertNotIn('"passenger?.phone" in trip', assembly)
                    self.assertIn('superapp/partner-shell/dist/modules/motorista <<\'BHO1193WEB\'', assembly)
                    self.assertIn('BHO825_HEADER_ACTIONS', assembly)
                    self.assertIn('BHO381_COMPILED_MENU_MARKERS_OK', assembly)
                    self.assertEqual(assembly.count('BHO1193_DRIVER_MENU_JS_OK'), 1 if build is qa else 2)
                self.assertIn("module='assets/public/modules/motorista/'", issue['assemble'])
                self.assertIn("if n.startswith(module) and n.endswith('.js')]\n    menu_chunks = files", issue['assemble'])
                self.assertNotIn('menu_chunks = files', qa['assemble'])
                self.assertIn('driver_shell86.py" verify', issue['assemble'])
                self.assertEqual(issue['assemble'].count('gradle -I "$GITHUB_WORKSPACE/build-center/scripts/android-unsigned-driver.candidate.init.gradle" '), 2)
                self.assertTrue('prepare-pay630-official-hml.mjs' not in text and 'pay609-private' not in text)
                self.assertTrue('PAY630_WEB_FINANCIAL_MARKER_REJECTED' in text and 'PAY630_APK_FINANCIAL_MARKER_REJECTED' in issue['assemble'])
                self.assertTrue('VITE_APOIS_MONTHLY_PAY_ENABLED' in text and 'test ! -e "$MOTORISTA/src/components/monthly-pay"' in text)
            self.assertTrue('openssl cms' in '\n'.join(issue.values()), 'MISSING_PRIVATE_HANDOFF')


if __name__ == '__main__':
    if len(sys.argv) != 2 or sys.argv[1] not in p.PKG:
        raise SystemExit('ROLE')
    result = unittest.TextTestRunner(stream=sys.stderr).run(unittest.defaultTestLoader.loadTestsFromTestCase(ProfileTest))
    if not result.wasSuccessful():
        raise SystemExit(1)
    print('BHO1115_OFFLINE_CHECKS_OK_SYNTHETIC')
