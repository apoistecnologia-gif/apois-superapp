"""Read-only staging of the six reviewed, offline Build Center guard modules."""
import base64
import hashlib
import json
import os
from pathlib import Path
import sys
import urllib.request

REPO = 'apoistecnologia-gif/apois-build-center'
PIN = '1931c3c2fcacc0e80332687a402eb8bf53600670'
FILES = {
    'verify_allocation.py': '100297d48263c2d519c665a967e19c2924cbfa2e',
    'assets.py': 'a852e26213734d7633d4451abf497729bff87f1b',
    'manifest.py': '85fafc3bbc58e8df80f47f268f5e6d0e762acd64',
    'envelope.py': '6d23c296b15ebe6766e06037b7ac745684d28751',
    'receive.py': '9ddd7b0557eb30c0ec9d4ae02e9de65266396cce',
    'test_private.py': 'e114458d9290efaa20fba391d3a5e5907271000a',
}


class Closed(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def main():
    opener = urllib.request.build_opener(Closed())
    token = os.environ.pop('QA_READ')
    def get(path):
        req = urllib.request.Request('https://api.github.com/repos/' + REPO + path,
                                     headers={'Authorization': 'Bearer ' + token,
                                              'Accept': 'application/vnd.github+json',
                                              'X-GitHub-Api-Version': '2022-11-28'})
        with opener.open(req, timeout=30) as result:
            return json.loads(result.read(1024 * 1024))
    meta = get('')
    if meta['id'] != 1487144629 or meta['full_name'] != REPO or meta['private'] is not True:
        raise ValueError()
    dest = Path(os.environ['RUNNER_TEMP']) / 'driver-profile-tests'
    dest.mkdir(mode=0o700)
    for name, digest in FILES.items():
        item = get('/contents/scripts/driver-private-production-v1/' + name + '?ref=' + PIN)
        raw = base64.b64decode(''.join(item['content'].split()), validate=True)
        actual = hashlib.sha1(('blob ' + str(len(raw))).encode() + b'\0' + raw).hexdigest()
        if (item['type'] != 'file' or item['encoding'] != 'base64' or actual != digest or
                item['sha'] != digest or len(raw) != item['size'] or len(raw) > 512 * 1024):
            raise ValueError()
        with (dest / name).open('xb') as out:
            out.write(raw)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        sys.exit('BHO1115_DRIVER_OFFLINE_STAGING_REJECTED')
