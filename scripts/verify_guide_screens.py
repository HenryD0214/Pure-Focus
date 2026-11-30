#!/usr/bin/env python3
"""Playwright audit of every guide-page screenshot slot.

Checks that each image loads at its declared 1200x750 size, is not blank, has
usable alt text and a caption, that its card is laid out at the correct aspect
ratio, and that the pages have no horizontal overflow or console/network errors.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXE = (
    Path.home()
    / "Library/Caches/ms-playwright/chromium_headless_shell-1255"
    / "chrome-headless-shell-mac-arm64/chrome-headless-shell"
)
BASE = "http://127.0.0.1:8765"
PAGES = [
    "canvas-pomodoro-timer.html",
    "gamification.html",
    "google-calendar-pomodoro.html",
    "pomodoro-timer-calendar-sync.html",
    "student-assignment-timer.html",
]

results: list[tuple[str, bool, object]] = []
errors: list[str] = []


def check(name: str, ok: bool, detail: object = "") -> None:
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f" :: {detail}" if detail != "" else ""))


def watch(page, label: str) -> None:
    page.on("console", lambda m: errors.append(f"[{label}/console] {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"[{label}/pageerror] {e}"))
    page.on("requestfailed", lambda r: errors.append(f"[{label}/requestfailed] {r.url} :: {r.failure}"))


def audit(page, label: str) -> None:
    imgs = page.evaluate("""() => Array.from(document.querySelectorAll('figure.shot img')).map(img => {
      const r = img.getBoundingClientRect();
      let variance = null;
      if (img.complete && img.naturalWidth) {
        try {
          const c = document.createElement('canvas'); c.width = 60; c.height = 38;
          const x = c.getContext('2d'); x.drawImage(img, 0, 0, 60, 38);
          const d = x.getImageData(0, 0, 60, 38).data;
          let n = 0, sum = 0, sum2 = 0;
          for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i+1] + d[i+2]) / 3; n++; sum += v; sum2 += v*v; }
          variance = Math.round(sum2/n - (sum/n)*(sum/n));
        } catch (e) { variance = -1; }
      }
      return {
        src: img.getAttribute('src'), alt: img.getAttribute('alt') || '',
        complete: img.complete, nw: img.naturalWidth, nh: img.naturalHeight,
        shown: r.width > 0 && r.height > 0, w: Math.round(r.width), h: Math.round(r.height),
        figure: !!img.closest('figure'), caption: (img.closest('figure')?.querySelector('figcaption')?.textContent || '').trim(),
        variance
      };
    })""")
    print(f"\n{label}: {len(imgs)} screenshot slots")
    check(f"{label}: has slots", len(imgs) > 0, len(imgs))
    check(f"{label}: all images load at 1200x750", all(i["complete"] and i["nw"] == 1200 and i["nh"] == 750 for i in imgs),
          [i["src"] for i in imgs if not (i["complete"] and i["nw"] == 1200 and i["nh"] == 750)])
    check(f"{label}: all images non-blank", all((i["variance"] or 0) > 12 for i in imgs),
          [{"src": i["src"], "variance": i["variance"]} for i in imgs if (i["variance"] or 0) <= 12])
    check(f"{label}: all images visible", all(i["shown"] for i in imgs), [i["src"] for i in imgs if not i["shown"]])
    check(f"{label}: meaningful alt text", all(len(i["alt"]) >= 24 and i["alt"] != i["src"] for i in imgs),
          [i["src"] for i in imgs if len(i["alt"]) < 24])
    check(f"{label}: captions present", all(len(i["caption"]) >= 8 for i in imgs),
          [i["src"] for i in imgs if len(i["caption"]) < 8])
    ratios = [round(i["w"] / i["h"], 3) for i in imgs if i["h"]]
    check(f"{label}: 8/5 display ratio", all(abs(r - 1.6) < 0.03 for r in ratios), ratios)

    overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    check(f"{label}: no horizontal overflow", overflow <= 1, overflow)

    cta = page.evaluate("""() => ({
      app: document.querySelectorAll('a[href*="app.html"]').length,
      signup: Array.from(document.querySelectorAll('a,button')).filter(e => /sign up|get started|start focus|open the app/i.test(e.textContent)).length
    })""")
    check(f"{label}: has app/sign-up CTA", cta["app"] + cta["signup"] > 0, cta)


def main() -> int:
    if not EXE.exists():
        print(f"Playwright executable missing: {EXE}", file=sys.stderr)
        return 2
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=EXE)
        for page_name in PAGES:
            for width, height, tag in ((1440, 900, "desktop"), (390, 844, "mobile")):
                ctx = browser.new_context(viewport={"width": width, "height": height})
                page = ctx.new_page()
                watch(page, f"{page_name}:{tag}")
                page.goto(f"{BASE}/{page_name}", wait_until="domcontentloaded", timeout=20000)
                page.evaluate("() => document.querySelectorAll('figure.shot img').forEach(i => { i.loading = 'eager'; })")
                page.wait_for_function(
                    "() => Array.from(document.querySelectorAll('figure.shot img')).every(i => i.complete)",
                    timeout=15000,
                )
                page.wait_for_timeout(120)
                audit(page, f"{page_name}:{tag}")
                ctx.close()
        browser.close()

    failed = [n for n, ok, _ in results if not ok]
    print(f"\nERRORS ({len(errors)}):")
    for e in errors:
        print(" ", e)
    print(f"\nSUMMARY: {len(results) - len(failed)}/{len(results)} passed; {len(errors)} console/network errors")
    if failed:
        print("FAILED:", json.dumps(failed, indent=1))
    return 1 if failed or errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
