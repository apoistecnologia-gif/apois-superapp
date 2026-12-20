"""Require five distinct packaged launcher PNGs referenced by Android, not ZIP basenames."""
from pathlib import Path
import os
import re
import subprocess
import sys
import zipfile

DENSITIES = ('mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi')


def paths(table):
    active = False
    found = {}
    for line in table.splitlines():
        item = re.match(r'^\s*resource 0x[0-9a-fA-F]+ (\S+)', line)
        if item:
            active = item[1].split(':')[-1] == 'mipmap/ic_launcher'
        elif active:
            match = re.match(r'^\s*\(([^)]+)\)\s+\(file\)\s+(res/[A-Za-z0-9_./-]+[.]png)(?:\s|$)', line)
            if match:
                density = match[1].split('-')[0]
                if density in DENSITIES:
                    if density in found or '..' in match[2]:
                        raise ValueError('ambiguous icon')
                    found[density] = match[2]
    if set(found) != set(DENSITIES) or len(set(found.values())) != 5:
        raise ValueError('missing density')
    return found


def verify(table, archive):
    for name in paths(table).values():
        info = archive.getinfo(name)
        if not 32 < info.file_size <= 4 * 1024 * 1024:
            raise ValueError('icon size')
        with archive.open(info) as f:
            if f.read(8) != b'\x89PNG\r\n\x1a\n':
                raise ValueError('icon format')


if __name__ == '__main__':
    try:
        sdk = Path(os.environ['ANDROID_SDK_ROOT']) / 'build-tools/36.0.0/aapt2'
        apk = Path(sys.argv[1]).resolve(strict=True)
        table = subprocess.check_output([sdk, 'dump', 'resources', apk], timeout=90,
                                        stderr=subprocess.DEVNULL).decode('utf8')
        with zipfile.ZipFile(apk) as z:
            verify(table, z)
        print('BHO1152_LAUNCHER_FIVE_DENSITIES_VERIFIED')
    except Exception:
        raise SystemExit('BHO1152_LAUNCHER_RESOURCE_REJECTED') from None
