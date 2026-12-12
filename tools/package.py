# Makes the ZIP to upload to the Chrome Web Store, and a folder with everything
# else the store listing needs. Only the extension's own files go in the ZIP:
# not the tests, tools, docs or git files.
#
#   python tools/package.py "<folder to put it in>"

import json, pathlib, shutil, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
INCLUDE = ['manifest.json', '_locales', 'icons', 'signs', 'src', 'CREDITS.md', 'LICENSE', 'privacy-policy.md']

out = pathlib.Path(sys.argv[1])
version = json.loads((ROOT / 'manifest.json').read_text(encoding='utf8'))['version']
out.mkdir(parents=True, exist_ok=True)
archive = out / f'sign-feed-{version}.zip'
count = 0
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zip:
    for name in INCLUDE:
        path = ROOT / name
        files = [path] if path.is_file() else sorted(p for p in path.rglob('*') if p.is_file())
        for file in files:
            # Forward slashes, which the store needs.
            zip.write(file, file.relative_to(ROOT).as_posix())
            count += 1

listing = out / 'store listing'
if listing.exists():
    shutil.rmtree(listing)
(listing / 'screenshots').mkdir(parents=True)
for name in ['signing-avatar.png', 'english-post.png', 'korean-post.png', 'video-transcript.png']:
    if (ROOT / 'docs' / 'screenshots' / name).exists():
        shutil.copy(ROOT / 'docs' / 'screenshots' / name, listing / 'screenshots' / name)
if (ROOT / 'docs' / 'screenshots' / 'promo-tile.png').exists():
    shutil.copy(ROOT / 'docs' / 'screenshots' / 'promo-tile.png', listing / 'promo-tile.png')
shutil.copy(ROOT / 'icons' / '128.png', listing / 'icon-128.png')
shutil.copy(ROOT / 'docs' / 'web-store-listing.md', listing / 'web-store-listing.md')
shutil.copy(ROOT / 'privacy-policy.md', listing / 'privacy-policy.md')
print(f'{archive} ({count} files, {archive.stat().st_size / 1e6:.1f} MB)')
