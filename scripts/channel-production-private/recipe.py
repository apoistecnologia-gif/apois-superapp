"""Read specific commands from the immutable official recipe. Never edit HML files."""
import hashlib
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PROFILE = '"$GITHUB_WORKSPACE/scripts/channel-production-private/profile.py"'
OLD = 'cartografia-hml.apoisbrasil.com.br'
NEW = 'cartografia.apoisbrasil.com.br'


def need(ok, label='RECIPE'):
    if not ok:
        raise ValueError(label)


def pinned(name, expected):
    p = ROOT / name
    need(p.is_file() and p.resolve(strict=True) == p, 'PATH')
    data = p.read_bytes()
    header = ('blob ' + str(len(data))).encode() + b'\0'
    need(hashlib.sha1(header + data).hexdigest() == expected, 'PIN')
    return data.decode()


def one(text, anchor, value):
    need(text.count(anchor) == 1, 'ANCHOR')
    return text.replace(anchor, value)


def cut(text, start, end, replacement=''):
    need(text.count(start) == text.count(end) == 1 and text.index(start) < text.index(end), 'BOUNDS')
    return text[:text.index(start)] + replacement + text[text.index(end):]


def commands(recipe, name):
    header = '      - name: ' + name + '\n'
    need(recipe.count(header) == 1, 'STEP')
    step = recipe.split(header, 1)[1].split('\n      - ', 1)[0]
    need(step.count('        run: |\n') == 1, 'RUN')
    lines = step.split('        run: |\n')[1].splitlines()
    need(all(not line.strip() or line.startswith(' ' * 10) for line in lines), 'INDENT')
    script = '\n'.join(line[10:] for line in lines).strip() + '\n'
    need(script.startswith('set -euo pipefail') and '$' + '{{' not in script, 'DIRECTIVE')
    return script


def stage(steps, dest):
    need(dest.is_absolute() and dest.parent == dest.parent.resolve(strict=True) and not dest.is_symlink())
    dest.mkdir(mode=0o700)
    for name, command in steps.items():
        subprocess.run(['bash', '-n'], input=command.encode(), check=True, stderr=subprocess.DEVNULL)
        with (dest / (name + '.sh')).open('x', encoding='utf-8') as out:
            out.write(command)
    print('BHO1115_PINNED_RECIPE_SYNTAX_OK', 'steps=' + str(len(steps)))


def main(build):
    need(len(sys.argv) == 2 and sys.argv[1] in ('qa', 'issue'), 'MODE')
    need(os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted' and os.environ.get('GITHUB_RUN_ATTEMPT') == '1', 'CONTEXT')
    mode = sys.argv[1]
    stage(build(mode), Path(os.environ['RUNNER_TEMP']) / ('profile-' + mode))
