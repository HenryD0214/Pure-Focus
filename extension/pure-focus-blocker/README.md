# Pure Focus Blocker

Blocks the sites on a person's Focus Guard distraction list while their Pure Focus timer runs.

- `bridge.js` runs on purefocus.me and relays messages between the page (`js/guard.js`, "extension bridge") and the background script.
- `sw.js` sets the blocking rules, moves open tabs to `blocked.html`, counts passes and why each was used (`state` message: `passes`, `taskPasses`, `driftPasses`), and tells the page when a listed site is in front (`{type:'front', key}`).
- `rules.js` is a copy of `js/guard-rules.js` plus an `export` line. Change both together.
- `manifest.json` is the Chrome manifest. `scripts/build_blocker.py` derives the Firefox and Safari ones and writes the three zips to `downloads/`.

To release: raise `version` in `manifest.json`, run `python3 scripts/build_blocker.py`, commit the zips, then upload each one to its store.
Store links live in `website-blocker.html`; the text there, the homepage FAQ and the "Browser extension" row in `js/guard.js` say which browsers are available.

To test the Safari version on a Mac without opening Safari: `swiftc -swift-version 5 extension/safari-test/main.swift -o blocker-test`, then `./blocker-test <unzipped extension folder>`. It runs the extension in WebKit against the live site.
