#!/usr/bin/env python3
"""Package extension/pure-focus-blocker for Chrome, Firefox and Safari into downloads/.

manifest.json in the source folder is the Chrome one; the other two differ only as below.
Run after any change to the extension, and raise "version" in manifest.json for each store update.
"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'extension' / 'pure-focus-blocker'
OUT = ROOT / 'downloads'
FILES = ['sw.js', 'rules.js', 'bridge.js', 'blocked.html', 'blocked.css', 'blocked.js', 'popup.html', 'popup.css', 'popup.js',
         'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png']


def manifest(browser):
    m = json.loads((SRC / 'manifest.json').read_text())
    if browser == 'chrome':
        return m
    del m['minimum_chrome_version']
    m['background'] = {'scripts': ['sw.js'], 'type': 'module'}   # neither runs Chrome's service worker key the same way
    if browser == 'firefox':
        m['browser_specific_settings'] = {'gecko': {
            'id': 'blocker@purefocus.me', 'strict_min_version': '142.0',
            'data_collection_permissions': {'required': ['none']}}}
    else:
        m['browser_specific_settings'] = {'safari': {'strict_min_version': '16.4'}}
        m['optional_host_permissions'] = ['*://*/*']   # asked for per listed site, from the popup
    return m


def main():
    OUT.mkdir(exist_ok=True)
    for browser in ('chrome', 'firefox', 'safari'):
        path = OUT / f'pure-focus-blocker-{browser}.zip'
        with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
            def add(name, data):
                info = zipfile.ZipInfo(name, (2027, 1, 1, 0, 0, 0))   # fixed time: same input, same zip
                info.external_attr = 0o644 << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, data)
            add('manifest.json', json.dumps(manifest(browser), indent=2) + '\n')
            for f in FILES:
                add(f, (SRC / f).read_bytes())
        print(path.relative_to(ROOT), path.stat().st_size)


if __name__ == '__main__':
    main()
