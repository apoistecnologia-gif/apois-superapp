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

    def test_catalog(self):
        source = ("new URL('/maps/v2/search',ORIGIN);readCatalog(data,limit);"
                  "headers:{authorization:'Bearer '+initial.token},signal:controller.signal")
        result = p.negotiate_catalog(source)
        self.assertEqual(result.replace(",accept:'application/vnd.apois.address-v1+json, application/json'", ''), source)
        for invalid in [source*2, result, source.replace('readCatalog','old'), source.replace('v2','v1')]:
            with self.assertRaises(ValueError):
                p.negotiate_catalog(invalid)

    def test_bundle(self):
        for role in p.PKG:
            value = (' '.join([p.ORIGIN, p.AUTH, 'data-apois-regional-provider', '/maps/v1/nordeste.pmtiles',
                               '/maps/v1/route', 'Bearer ', 'Continuar com Google', '/maps/v2/search',
                               '/maps/v2/street-search', '/maps/v3/reverse', 'request-ride',
                               'passenger-pricing-estimate', 'PushNotifications'])).encode()
            if role == 'passenger':
                with self.assertRaises(ValueError):
                    p.check_bundle(role, [value])
                value += b' application/vnd.apois.address-v1+json'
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

    def test_recipe_separation(self):
        import hashlib
        issued = (recipe.ROOT / 'release/history/passenger-production-12311.json').read_bytes()
        self.assertEqual(hashlib.sha256(issued).hexdigest(), '77ef2062873c980fd9198a3ec5f6d437cbac1e7764a094526a1ab47fe2301729')
        archived = (recipe.ROOT / 'release/history/passenger-production-12310.json').read_bytes()
        self.assertEqual(hashlib.sha1(b'blob %d\0' % len(archived) + archived).hexdigest(), '9ba36fd37a4aa7623b49a43db29e5d2c384eb90b')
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
            self.assertTrue(':app:processReleaseGoogleServices' in text, 'FIREBASE_REQUIRED')
            # Parse only. Never invoke any command from the issue recipe.
            issue = module.build('issue')
            self.assertIn('launcher.py', '\n'.join(issue.values()))
            self.assertNotIn("n.endswith('/ic_launcher.png')", '\n'.join(issue.values()))
            recipe.stage(issue, Path(tmp) / 'issue')
            self.assertTrue('openssl cms' in '\n'.join(issue.values()), 'MISSING_PRIVATE_HANDOFF')
            if role == 'passenger':
                for build in (qa, issue):
                    source = build['compose']
                    self.assertLess(source.index('passenger-ride86.mjs'), source.index('ride-chat86.mjs'))
                    self.assertLess(source.index('ride-chat86.mjs'), source.index('passenger-pix88.mjs'))
                    self.assertLess(source.index('passenger-pix88.mjs'), source.index('passenger-profile89.mjs'))
                    self.assertLess(source.index('passenger-profile89.mjs'), source.index('passenger-recovery90.mjs'))
                    self.assertLess(source.index('passenger-recovery90.mjs'), source.index('bun run typecheck'))
                    for marker in ('data-apois-recovery90', 'apois-recovery-code', 'apois-confirm-password'):
                        self.assertIn(marker, source)
                    for marker in ('data-apois-tabs89', 'data-apois-profile89', 'data-apois-payments89', 'BHO1189_RETIRED_PRESENTATION'):
                        self.assertIn(marker, source)
                    self.assertLess(source.index('install-passenger-email-return-bridge.mjs'), source.index('corridas-opening.mjs'))
                    self.assertIn('superapp/shell/dist apply', source)
                    self.assertIn('superapp/shell/android/app/src/main/assets/public verify', build['native'])
                    self.assertIn('BHO1159_SEARCH_50_OK_NO_APK', build['compose'])
                    self.assertIn('searchMemory.consumeReview(next)', build['compose'])
                    self.assertIn('data-apois-outside-coverage', build['compose'])
                    self.assertLess(build['compose'].index('BHO1158_DESTINATION_SCOPE_COMPOSED'),
                                    build['compose'].index('bun run typecheck'))
                    self.assertIn('alternateSpelling(region987,context)', build['compose'])
                self.assertEqual(qa['private'], issue['private'])
                self.assertNotIn('id="apois-corridas-welcome-enter"', issue['verify'])
                self.assertIn('"$TEMP_APK_ASSETS/assets/public" verify', issue['verify'])
                self.assertIn('data-apois-client-login-stable-v2', issue['verify'])
                for script in (qa['compose'], issue['compose'], issue['encrypt']):
                    self.assertIn("'Definir localização no mapa'.encode()", script)
                    self.assertIn('data-apois-map-picker-visible', script)
                    self.assertNotIn("'Selecionar no mapa'.encode()", script)
                block = qa['compose'].rsplit("python3 -I -B - <<'PY'\n", 1)[1].removesuffix('PY\n')
                compile(block, 'bundle-qa', 'exec')
                self.assertIn(block[block.index('    for marker in ('):block.index('else:\n')], issue['encrypt'])

    @unittest.skipUnless(sys.argv[1] == 'passenger', 'Passenger only')
    def test_private_claim(self):
        import hashlib
        import passenger_request as pr
        # The terminal attempt must remain auditable after the slot is retired.
        archived = (recipe.ROOT / 'release/history/passenger-production-12309.json').read_bytes()
        self.assertEqual(hashlib.sha1(b'blob %d\0' % len(archived) + archived).hexdigest(),
                         '2698c5a0a6a7a00732f60ba5a5a6e6e2186fb345')
        prior = pr.parse(archived)
        pr.commit_request(prior)
        self.assertEqual(prior['version_code'], 12309)
        req = {'schema':1,'channel':'production-private','role':'passenger','source_commit':pr.BASE,
               'recipe_commit':'a'*40,'nonce':'b'*32,'version_name':'1.0.0','version_code':12268}
        req['request_id'] = 'passenger-prod-' + hashlib.sha256(pr.wire(req)).hexdigest()
        pr.commit_request(pr.parse(pr.wire(req)))
        for k, v in [('schema',True),('channel','hml'),('source_commit','c'*40),('recipe_commit','d'*40),
                     ('nonce','x'*32),('role','driver'),('version_name','1.0.0-qa'),('version_code',12267),
                     ('version_code',12269),('request_id','passenger-prod-'+'d'*64),('extra','bad')]:
            with self.assertRaises(ValueError):
                pr.commit_request({**req,k:v})
        with self.assertRaises(ValueError):
            pr.parse(pr.wire(req).rstrip())
        with self.assertRaises(ValueError):
            pr.parse(b'{"a":0,"a":0}\n')

    def test_approval_requires_owner_and_signature(self):
        import copy
        import passenger_request as pr
        sha = 'a'*40
        parent = ['b'*40, 'c'*40]
        data = {'': {'id':pr.BID,'full_name':pr.PRIVATE,'private':True,
                     'owner':{'id':pr.OWNER,'login':'owner','type':'User'}},
                '/commits/' + sha: {'sha':sha,'author':{'id':pr.OWNER,'login':'owner'},
                    'committer':{'login':'web-flow','id':19864447},
                    'parents':[{'sha':x} for x in parent], 'files':[],
                    'commit':{'committer':{'email':'noreply@github.com'},'tree':{'sha':sha},
                              'verification':{'verified':True,'reason':'valid','signature':'synthetic',
                                              'verified_at':'test',
                                              'payload':'tree '+sha+'\nparent '+parent[0]+'\nparent '+parent[1]+'\nauthor example\ncommitter GitHub <noreply@github.com>\n'}}}}
        pr.signed_merge(data,sha)
        import io
        import urllib.error
        class Limited(dict):
            def get(self, key):
                if key.endswith('/pulls?per_page=100'):
                    raise urllib.error.HTTPError('https://example.invalid', self.code, 'Denied',
                                                 {'X-RateLimit-Remaining':self.remaining},
                                                 io.BytesIO(json.dumps({'message':self.message}).encode()))
                if key == '/activity?ref=refs%2Fheads%2Fhml%2Fbho953-address-presentation-20261217&per_page=20':
                    if self.deny_activity:
                        raise urllib.error.HTTPError('https://example.invalid', 403, 'Denied', {}, io.BytesIO(b'{}'))
                    return self.activity
                return super().get(key)
        api = Limited(data)
        api.message = 'Resource not accessible by personal access token'
        api.remaining = '7'; api.code = 403
        # Neither a verified signature nor a self-declared author permits standalone issuance.
        ref = 'refs/heads/' + pr.PRIVATE_BRANCH
        event = {'activity_type':'pr_merge','ref':ref,'after':sha,'before':parent[0],'actor':{'id':pr.OWNER}}
        api.deny_activity = False
        other = {**event, 'after':parent[0], 'before':'d'*40}
        malformed = [[], {}, [{'after':sha}], [None], [event] * 21, [event,event], [other,event],
                     [{**event, 'activity_type':'push'}], [{**event, 'activity_type':'force_push'}],
                     [{**event, 'after':'d'*40}], [{**event, 'before':parent[1]}], [{**event, 'ref':'refs/heads/main'}],
                     [{**event, 'actor':{'id':0}}], [{**event, 'actor':{'id':str(pr.OWNER)}}], [{**event, 'actor':None}]]
        for key in event:
            malformed.append([{k:v for k,v in event.items() if k != key}])
        for rejected in malformed:
            api.activity = rejected
            with self.assertRaises(ValueError):
                pr.review(api, sha)
        api.activity = [event,other]
        self.assertEqual(pr.review(api, sha), [])
        api.deny_activity = True
        # Neither missing actor read permission nor a signed Git merge alone is an approval.
        with self.assertRaises(urllib.error.HTTPError):
            pr.review(api, sha)
        api.deny_activity = False
        for field, bad in [('code', 401), ('code', 404), ('code', 429), ('code', 503),
                           ('remaining', '0'), ('message', 'unverified')]:
            before = getattr(api, field)
            setattr(api, field, bad)
            with self.assertRaises(ValueError):
                pr.review(api, sha)
            setattr(api, field, before)
        for name in ('actor','signature','parents','tree','repo','committer'):
            changed = copy.deepcopy(data)
            item = changed['/commits/' + sha]
            if name == 'actor': item['author']['id'] = 0
            if name == 'signature': item['commit']['verification']['verified'] = False
            if name == 'parents': item['parents'].pop()
            if name == 'tree': item['commit']['tree']['sha'] = 'e'*40
            if name == 'repo': changed['']['private'] = False
            if name == 'committer': item['committer']['id'] = 0
            with self.assertRaises(ValueError):
                pr.signed_merge(changed,sha)


if __name__ == '__main__':
    if len(sys.argv) != 2 or sys.argv[1] not in p.PKG:
        raise SystemExit('ROLE')
    result = unittest.TextTestRunner(stream=sys.stderr).run(unittest.defaultTestLoader.loadTestsFromTestCase(ProfileTest))
    if not result.wasSuccessful():
        raise SystemExit(1)
    print('BHO1115_OFFLINE_CHECKS_OK_SYNTHETIC')
