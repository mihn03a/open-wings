"""Face arhiva jocului pentru itch.io: itch/open-wings-web.zip.

Rulează din folderul jocului:  python itch/fa-arhiva.py
Arhiva conține index.html, config.js (cu cheia ta Cesium), airports-ro.js și folderul js/.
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
if not os.path.exists('config.js'):
    sys.exit('Lipsește config.js: copiază config.example.js cu numele config.js și pune cheia Cesium în el.')
files = ['index.html', 'config.public.js', 'config.js', 'airports-ro.js'] + ['js/' + f for f in sorted(os.listdir('js')) if f.endswith('.js')]
out = os.path.join('itch', 'open-wings-web.zip')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f, f)
print(f'Gata: {out} ({os.path.getsize(out) // 1024} KB, {len(files)} fișiere)')
