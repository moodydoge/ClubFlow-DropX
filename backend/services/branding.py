"""Trusted local brand assets and palette; no project or Agent dependencies."""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BRAND_DIR = ROOT / 'assets' / 'brand'
PALETTE = json.loads((BRAND_DIR / 'palette.json').read_text(encoding='utf-8'))
SLOGAN = 'One Person. Every Role. One Flow.'
CHINESE_NAME = '校园活动智能运营平台'
POSITIONING = 'EventFlow——校园活动智能运营平台'


def logo_image(variant='primary', *, css_class='cf-logo'):
    if variant not in ('primary', 'dark', 'icon', 'monochrome'):
        raise ValueError('Unknown brand asset variant.')
    data = (BRAND_DIR / f'logo-{variant}.svg').read_bytes()
    uri = 'data:image/svg+xml;base64,' + base64.b64encode(data).decode('ascii')
    # Class and variant are internal constants, never activity or uploaded document text.
    return f'<img class="{css_class}" src="{uri}" alt="EventFlow 标识" />'


def palette_css():
    mapping = {'bg':'background', 'surface':'white', 'ink':'dark', 'muted':'muted_text',
               'accent':'cyan', 'hover':'hover', 'edge':'edge', 'line':'border',
               'readable':'readable_cyan', 'sidebar':'sidebar', 'secondary':'secondary_gray'}
    declarations = [f'--cf-{name}:{PALETTE[value]}' for name, value in mapping.items()]
    background = PALETTE['background'].lstrip('#')
    declarations.append('--cf-bg-rgb:' + ','.join(str(int(background[i:i+2],16)) for i in (0,2,4)))
    return ':root{' + ';'.join(declarations) + '}'
