#!/usr/bin/env python3
"""Set the app version everywhere: python3 tools/set_version.py v4.28"""
import re, sys, pathlib
v = sys.argv[1]; root = pathlib.Path(__file__).resolve().parent.parent
def sub(f, pat, rep):
    p = root / f; s = p.read_text(); n = re.sub(pat, rep, s); p.write_text(n); print(f, 'ok' if n != s else 'unchanged')
sub('js/core.js', r"APP_VERSION = '[^']*'", f"APP_VERSION = '{v}'")
sub('sw.js', r"pelagiqa-v[\d.]+", f"pelagiqa-{v}")
sub('index.html', r"\?v=[^\"']+", f"?v={v}")
sub('index.html', r"<title>[^<]*</title>", f"<title>pelagiQA {v}</title>")
