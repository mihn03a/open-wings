"""Face arhiva jocului pentru itch.io: itch/open-wings-web.zip.

Rulează din folderul jocului:  python itch/fa-arhiva.py
Arhiva conține index.html, config.public.js (cheia Cesium publică, restrânsă la adresele jocului),
airports-ro.js și folderul js/. Cheia ta privată din config.js NU intră în arhivă.
"""
import os
import sys
import zipfile

try:
    sys.stdout.reconfigure(encoding='utf-8')  # consola Windows
except Exception:
    pass

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(root)
files = ['index.html', 'config.public.js', 'airports-ro.js'] + ['js/' + f for f in sorted(os.listdir('js')) if f.endswith('.js')]
out = os.path.join('itch', 'open-wings-web.zip')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f, f)
print(f'Gata: {out} ({os.path.getsize(out) // 1024} KB, {len(files)} fișiere)')
