#!/usr/bin/env python3
"""Read only: validate the AGP release manifest or the final aapt xmltree."""
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

PACKAGE = 'br.com.apois.parceiro'
ANDROID = '{http://schemas.android.com/apk/res/android}'
FLAGS = ('debuggable', 'testOnly')
LIMIT = 4 * 1024 * 1024


def require(value):
    if not value:
        raise ValueError('invalid release manifest')


def merged(blob, code, version):
    root = ET.fromstring(blob)
    require(root.tag == 'manifest' and root.get('package') == PACKAGE)
    require(root.get(ANDROID + 'versionCode') == code and root.get(ANDROID + 'versionName') == version)
    app, = root.findall('application')
    for field in FLAGS:
        require(app.get(ANDROID + field) in (None, 'false'))


def binary_tree(blob):
    # aapt (SDK 36) uses typed Android booleans. Reject unknown encodings,
    # duplicate flags and misplaced attributes instead of inferring a safe value.
    stack = []
    roots = apps = 0
    seen = set()
    package_seen = False
    for line in blob.splitlines():
        if line.lstrip().startswith('E: '):
            match = re.fullmatch(r'( *)E: ([\w.:-]+)(?: \(line=\d+\))?\s*', line)
            require(match)
            depth = len(match[1])
            while stack and stack[-1][0] >= depth:
                stack.pop()
            tag = match[2]
            if not stack:
                require(tag == 'manifest')
                roots += 1
            if tag == 'application':
                require([x[1] for x in stack] == ['manifest'])
                apps += 1
            stack.append((depth, tag))
            continue
        attr = re.match(r'^( *)A: (\S+?)(?:\((0x[0-9a-fA-F]+)\))?=(.*)$', line)
        if not attr:
            require(not line.lstrip().startswith('A:'))
            continue
        require(stack and len(attr[1]) > stack[-1][0])
        lineage = [x[1] for x in stack]
        key = attr[2]
        if key == 'package' and lineage == ['manifest']:
            require(not package_seen and re.fullmatch(r'"br\.com\.apois\.parceiro"(?: \(Raw: "br\.com\.apois\.parceiro"\))?', attr[4]))
            package_seen = True
        elif key.split(':')[-1] in FLAGS or attr[3] in ('0x0101000f', '0x01010272'):
            flag = key.removeprefix('android:')
            require(key == 'android:' + flag and flag in FLAGS and lineage == ['manifest', 'application'] and flag not in seen)
            require(re.fullmatch(r'\(type 0x12\)0x0+(?: \(Raw: "false"\))?', attr[4]))
            seen.add(flag)
    require(roots == apps == 1 and package_seen)


def self_test():
    version = '0.0.0-qa'
    xml = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="br.com.apois.parceiro" android:versionCode="1" android:versionName="0.0.0-qa"><application{} /></manifest>'
    tree = 'N: android=http://schemas.android.com/apk/res/android\n  E: manifest (line=2)\n    A: package="br.com.apois.parceiro" (Raw: "br.com.apois.parceiro")\n    E: application (line=7)\n'
    def rejected(fn, *args):
        try:
            fn(*args)
        except (ValueError, ET.ParseError):
            return
        raise ValueError('negative control passed')
    merged(xml.format(''), '1', version)
    binary_tree(tree)
    for flag, aid in zip(FLAGS, ('0x0101000f', '0x01010272')):
        merged(xml.format(f' android:{flag}="false"'), '1', version)
        for value in ('true', '1', '@bool/referenced', ''):
            rejected(merged, xml.format(f' android:{flag}="{value}"'), '1', version)
        attr = f'      A: android:{flag}({aid})='
        binary_tree(tree + attr + '(type 0x12)0x0\n')
        for value in ('(type 0x12)0xffffffff', '(type 0x12)0x1', '(type 0x1)0x0', ''):
            rejected(binary_tree, tree + attr + value)
        rejected(binary_tree, tree + (attr + '(type 0x12)0x0\n') * 2)
        rejected(binary_tree, tree + attr.replace('android:', 'other:') + '(type 0x12)0x0')
        rejected(binary_tree, tree + '      E: activity (line=9)\n  ' + attr + '(type 0x12)0x0')
    rejected(merged, xml.format(''), '2', version)
    rejected(merged, xml.format(''), '1', 'other')
    rejected(merged, xml.format('').replace('<application', '<wrong'), '1', version)
    rejected(binary_tree, '')
    rejected(binary_tree, tree + tree)
    rejected(binary_tree, tree.replace(PACKAGE, 'example.invalid'))
    rejected(binary_tree, tree.replace('E: application', 'E: activity'))
    print('BHO1093_DRIVER_RELEASE_MANIFEST_SELF_TEST_OK')


def main(args):
    if args == ['--self-test']:
        return self_test()
    if len(args) == 4 and args[0] == 'merged':
        root = pathlib.Path(args[1]).resolve(strict=True)
        matches = [p for p in (root / 'intermediates').rglob('AndroidManifest.xml')
                   if 'release' in p.relative_to(root).parts and p.parent.parent.name == 'release'
                   and p.parent.name in ('processReleaseMainManifest', 'processReleaseManifest')]
        require(any(p.parent.name == 'processReleaseManifest' for p in matches))
        for p in matches:
            require(p.is_file() and p.resolve() == p and 0 < p.stat().st_size <= LIMIT)
            merged(p.read_bytes(), args[2], args[3])
        print('BHO1093_DRIVER_RELEASE_MERGED_MANIFEST_OK_NO_APK')
    elif len(args) == 2 and args[0] == 'xmltree':
        p = pathlib.Path(args[1])
        require(p.is_file() and not p.is_symlink() and 0 < p.stat().st_size <= LIMIT)
        binary_tree(p.read_text(encoding='utf-8'))
        print('BHO1093_DRIVER_FINAL_RELEASE_MANIFEST_OK')
    else:
        raise ValueError('unexpected arguments')


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except (OSError, ValueError, ET.ParseError):
        raise SystemExit('BHO1093_DRIVER_RELEASE_MANIFEST_REJECTED') from None
