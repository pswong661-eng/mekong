import base64
import json
import re
import runpy
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = ROOT / 'desktop' / 'plugin.js'
NODE = shutil.which('node') or 'node'
THEMES = ('mekong-sunset', 'mekong-dawn')
ALLOWED_IMPORTS = {'@hermes/plugin-sdk', 'react', 'react/jsx-runtime'}

FORBIDDEN = [
    r'querySelector', r'querySelectorAll', r'getElementById', r'getElementsBy',
    r'MutationObserver', r'ResizeObserver', r'getBoundingClientRect', r'elementFromPoint',
    r'document\.documentElement', r'dataset\.hermesTheme', r'aria-label',
    r'isStreamingNow', r'EMPTY_MARK', r'ledgeOf',
    r'window\.addEventListener',
    r'document\.addEventListener\(\s*[\'"](?!visibilitychange)',
    r'\bfetch\(', r'XMLHttpRequest', r'WebSocket', r'\beval\(', r'new Function',
    r'localStorage', r'document\.cookie', r'appendChild', r'document\.body',
]


def code_only():
    return BUNDLE.read_text(encoding='utf-8').rpartition('\nconst ART=')[0]


def test_package():
    build = runpy.run_path(str(ROOT / 'build.py'))
    bundle = BUNDLE.read_text(encoding='utf-8')
    assert bundle == build['assemble'](), 'desktop/plugin.js is stale: run python3 build.py'
    manifest = (ROOT / 'plugin.yaml').read_text()
    assert 'name: mekong-naga' in manifest and 'requires_hermes: ">=1.0.4"' in manifest
    assert len(bundle.encode()) < 16 * 1024 * 1024
    art = json.loads(bundle.rpartition(build['SEPARATOR'])[2].rstrip()[:-1])
    assert sorted(art) == sorted(f'{t}:{m}' for t in THEMES for m in ('dark', 'light'))
    for uri in art.values():
        image = base64.b64decode(uri.removeprefix('data:image/webp;base64,'))
        assert image[:4] == b'RIFF' and image[8:12] == b'WEBP'
        assert int.from_bytes(image[4:8], 'little') + 8 == len(image)


def test_module_syntax():
    subprocess.run([NODE, '--input-type=module', '--check'], input=BUNDLE.read_bytes(), check=True, timeout=30)


def test_only_allowed_imports():
    code = code_only()
    imports = set(re.findall(r'^\s*(?:import|export)\b[^;\'"]*?from\s+[\'"]([^\'"]+)[\'"]', code, re.M))
    imports |= set(re.findall(r'^\s*import\s+[\'"]([^\'"]+)[\'"]', code, re.M))
    assert imports == ALLOWED_IMPORTS
    assert 'import(' not in code and 'require(' not in code


@pytest.mark.parametrize('pattern', FORBIDDEN)
def test_forbidden_pattern_absent(pattern):
    assert not re.search(pattern, code_only()), pattern


def test_data_slot_only_inside_css_template():
    code = code_only()
    start, end = code.index('/* @css-template-begin */'), code.index('/* @css-template-end */')
    assert 'data-slot' in code[start:end]
    outside = code[:start] + code[end:]
    assert 'data-slot' not in outside and 'data-chat-landing' not in outside


def test_two_themes_and_overlay():
    code = code_only()
    assert code.count('registerThemeModule(() =>') == 2
    for theme in THEMES:
        assert f"name: '{theme}'" in code, theme
    assert code.count('area: CHAT_OVERLAY_AREA') == 1
    assert 'area: THEMES_AREA' in code


def test_default_export_shape():
    code = code_only()
    assert "export default { id: PLUGIN, name: 'Mekong Naga', register }" in code
    assert 'export function register' not in code


def test_runtime_smoke():
    result = subprocess.run([NODE, str(ROOT / 'qa' / 'smoke.mjs')], capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stdout + result.stderr
    assert 'THEMES_AREA=2, CHAT_OVERLAY_AREA=1' in result.stdout and 'SMOKE OK' in result.stdout
