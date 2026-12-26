"""Assemble desktop/plugin.js from src/ and embed the WebP temple backdrops."""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ART_DIR = ROOT / 'art' if (ROOT / 'art').is_dir() else ROOT.parent / 'art'
BUNDLE = ROOT / 'desktop' / 'plugin.js'
THEMES = ('mekong-sunset', 'mekong-dawn')
SEPARATOR = '\nconst ART='
PREFIX = 'data:image/webp;base64,'


def art_table():
    art = {}
    for theme in THEMES:
        key = 'sunset' if theme == 'mekong-sunset' else 'dawn'
        for mode in ('light', 'dark'):
            data = (ART_DIR / f'{key}-{mode}.webp').read_bytes()
            if data[:4] != b'RIFF' or data[8:12] != b'WEBP':
                raise ValueError(f'Not a WebP file: {key}-{mode}.webp')
            art[f'{theme}:{mode}'] = PREFIX + base64.b64encode(data).decode('ascii')
    return json.dumps(art, separators=(',', ':')) + ';\n'


def assemble():
    modules = [ROOT / 'src' / 'plugin.js', ROOT / 'src' / 'engine.js']
    modules += [ROOT / 'src' / 'themes' / f'{theme}.js' for theme in THEMES]
    modules.append(ROOT / 'src' / 'assets.js')
    code = '\n'.join(path.read_text(encoding='utf-8') for path in modules)
    return code + SEPARATOR + art_table()


if __name__ == '__main__':
    BUNDLE.parent.mkdir(exist_ok=True)
    BUNDLE.write_text(assemble(), encoding='utf-8', newline='\n')
    print(f'wrote {BUNDLE} ({BUNDLE.stat().st_size} bytes)')
