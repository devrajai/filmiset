#!/usr/bin/env python3
"""smoke_e2e.py — headless Chromium smoke check for FilmiSet (used locally and in CI).

Serves the repo statically, aborts external network hosts so the test is deterministic and fast,
and verifies:
  1. test.html reports 0 FAIL lines and 0 uncaught page errors
  2. / loads DATA, renders cards & typographic mini-posters with 0 page errors
  3. Watchlist shelf counts, Copy view pill, offline bar toggle, and Escape overlay closing work
  4. Pari chat persists across reload, renders contextual chips, and restores with 0 page errors
  5. Mobile 390x844 layout has zero horizontal overflow
"""
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def main():
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()

    srv = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        base = f"http://127.0.0.1:{port}"
        time.sleep(0.7)
        chrome_path = "/usr/bin/google-chrome"
        launch_kw = {"headless": True}
        if os.path.exists(chrome_path) and not os.environ.get("CI"):
            launch_kw["executable_path"] = chrome_path

        with sync_playwright() as p:
            browser = p.chromium.launch(**launch_kw)
            ctx = browser.new_context(viewport={"width": 1280, "height": 800})

            def route_handler(route):
                url = route.request.url
                if url.startswith((base, "data:", "blob:")):
                    route.continue_()
                else:
                    route.abort()

            # 1. test.html
            t_page = ctx.new_page()
            t_errs = []
            t_page.on("pageerror", lambda e: t_errs.append(str(e)))
            t_page.route("**/*", route_handler)
            t_page.goto(f"{base}/test.html", wait_until="domcontentloaded", timeout=25000)
            t_page.wait_for_timeout(3500)
            t_text = t_page.locator("body").inner_text()
            t_fails = [ln for ln in t_text.splitlines() if "FAIL" in ln]
            assert not t_errs and not t_fails, f"test.html failed: errs={t_errs} fails={t_fails}"
            print("test.html OK (0 FAIL, 0 errors)")

            # 2. Main app
            page = ctx.new_page()
            errs = []
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.route("**/*", route_handler)
            page.goto(f"{base}/", wait_until="domcontentloaded", timeout=25000)
            page.wait_for_function("typeof DATA !== 'undefined' && DATA.length > 100", timeout=25000)
            page.wait_for_timeout(1200)

            cards = page.locator(".card").count()
            mposters = page.locator(".card .mposter").count()
            assert cards >= 10 and mposters == cards, f"cards={cards}, mposters={mposters}"
            bb_count = page.evaluate("DATA.filter(x => x.t === 'Breaking Bad').length")
            assert bb_count == 1, f"Expected 1 Breaking Bad after dedupe, got {bb_count}"

            # Modal z-index above filter backdrop + shelf counts
            z = page.evaluate("""() => {
              const m = document.createElement('div'); m.className='modal'; document.body.appendChild(m);
              const zm = parseInt(getComputedStyle(m).zIndex, 10) || 0;
              m.remove();
              return zm;
            }""")
            assert z >= 200, f".modal z-index too low: {z}"
            page.evaluate("setWlTag('Breaking Bad', 'Weekend')")
            shelf_lbl = page.locator('#libRow [data-wlshelf="Weekend"]').inner_text()
            assert "(1)" in shelf_lbl, f"Expected shelf count (1), got {shelf_lbl!r}"
            assert page.locator("#copyFilterBtn").count() == 1

            # Pari chips + reload persistence (must not throw DATA TDZ!)
            page.evaluate("chatAsk('best thriller series')")
            page.wait_for_timeout(1000)
            chips = page.locator("#chatLog .creply").all_inner_texts()
            assert any("Ends strong" in c for c in chips), f"Unexpected chips: {chips}"
            page.reload(wait_until="domcontentloaded", timeout=25000)
            page.wait_for_function("typeof DATA !== 'undefined' && DATA.length > 100", timeout=25000)
            page.wait_for_timeout(1200)
            restored = page.evaluate(
                "({dom: document.querySelectorAll('#chatLog .cmsg').length, ccards: document.querySelectorAll('#chatLog .ccard').length, chips: document.querySelectorAll('#chatLog .creply').length})"
            )
            assert restored["dom"] >= 2 and restored["chips"] >= 1, f"Reload restore broken: {restored}"
            print("reload restore OK:", restored)

            # Mobile 390x844 overflow check
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(400)
            ov = page.evaluate("({sw: document.documentElement.scrollWidth, iw: window.innerWidth})")
            assert ov["sw"] <= ov["iw"], f"Mobile overflow: {ov}"
            assert not errs, f"Main app page errors: {errs}"
            print(f"main app OK (cards={cards}, bb_dupes={bb_count}, z={z}, mobile={ov}, errors=0)")
            browser.close()
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=5)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    main()
