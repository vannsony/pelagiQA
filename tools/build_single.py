"""Build DENIS QA as ONE self-contained HTML file (styles, scripts, logo and icons inline)."""
import re, base64, json, os, sys
APP = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/app'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/DENIS_QA.html'
html = open(f'{APP}/index.html', encoding='utf-8').read()
css = open(f'{APP}/app.css', encoding='utf-8').read()
css = re.sub(r'@font-face\s*\{[^}]*\}', '', css)  # system font is used (same look as the container app)
def data_uri(path):
    b = open(f'{APP}/{path}', 'rb').read()
    return 'data:image/png;base64,' + base64.b64encode(b).decode()
assets = {}
for root, _, files in os.walk(f'{APP}/assets'):
    for f in files:
        if f.endswith('.png') and not f.startswith('icon-') and f != 'apple-touch-icon.png':
            rel = os.path.relpath(os.path.join(root, f), APP).replace(os.sep, '/')
            assets[rel] = data_uri(rel)
icon = data_uri('assets/icons/icon-192.png')
scripts = re.findall(r'<script src="([^"]+)"></script>', html)
js = []
for s in scripts:
    code = open(f'{APP}/{s.split("?")[0]}', encoding='utf-8').read()
    assert '</script' not in code.lower(), s
    js.append(f'<script>/* {s} */\n{code}\n</script>')
head_extra = f'<style id="appcss">{css}</style>\n<link rel="icon" type="image/png" href="{icon}">\n<link rel="apple-touch-icon" href="{icon}">'
html = re.sub(r'<link rel="manifest"[^>]*>\n?', '', html)
html = re.sub(r'<link rel="icon"[^>]*>\n?', '', html)
html = re.sub(r'<link rel="apple-touch-icon"[^>]*>\n?', '', html)
html = re.sub(r'<link rel="stylesheet" href="app\.css[^"]*">', lambda m: head_extra, html)
html = html.replace('src="assets/logo.png"', f'src="{assets["assets/logo.png"]}"')
boot = f'<script>window.__BUNDLE=true;window.ASSETS={json.dumps(assets)};</script>'
first = True
for s, block in zip(scripts, js):
    tag = f'<script src="{s}"></script>'
    html = html.replace(tag, (boot + '\n' if first else '') + block); first = False
html = html.replace('<title>DENIS QA</title>', '<title>DENIS QA</title>\n<!-- DENIS QA — single-file build. Open in a browser or place in an Android WebView (assets/index.html). Data is stored on the device (IndexedDB). -->')
open(OUT, 'w', encoding='utf-8').write(html)
print(OUT, round(len(html) / 1024), 'KB,', len(assets), 'images,', len(scripts), 'scripts')
