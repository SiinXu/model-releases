#!/usr/bin/env python3
"""Playwright acceptance: card click, modal, overflow, console, screenshots."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://model-releases.sinxu-xsy.workers.dev/en/"
SHOT = Path("/workspace/model-releases-shots")
SHOT.mkdir(parents=True, exist_ok=True)

def launch(p):
    return p.chromium.launch(headless=True, channel="chrome", args=["--no-sandbox", "--disable-gpu"])

def collect_console(page):
    logs = []
    page.on("console", lambda m: logs.append((m.type, m.text)))
    page.on("pageerror", lambda e: logs.append(("error", str(e))))
    return logs

def overflow(page):
    return page.evaluate(
        """() => {
          const cw = document.documentElement.clientWidth;
          const sw = document.documentElement.scrollWidth;
          return { client: cw, scroll: sw, overflow: sw > cw + 1 };
        }"""
    )

def click_card_body(page):
    card = page.locator("article.card, article.tile").first
    card.wait_for(state="visible", timeout=15000)
    # click the body, not only the title
    body = card.locator(".tile-body, .card-body, h3").first
    if body.count():
        body.click(force=True)
    else:
        card.click(force=True)
    page.locator("#dialog.is-open, .dialog.is-open").wait_for(timeout=8000)
    return True

def main():
    problems = []
    with sync_playwright() as p:
        browser = launch(p)

        # Desktop light
        page = browser.new_page(viewport={"width": 1440, "height": 900}, color_scheme="light")
        logs = collect_console(page)
        page.goto(BASE, wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(800)
        ov = overflow(page)
        if ov["overflow"]:
            problems.append(f"desktop overflow {ov}")
        page.screenshot(path=str(SHOT / "desktop-light-final.png"), full_page=False)
        click_card_body(page)
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOT / "desktop-light-modal.png"), full_page=False)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        # dark
        btn = page.locator("#theme-btn")
        btn.click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOT / "desktop-dark-final.png"), full_page=False)
        click_card_body(page)
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOT / "desktop-dark-modal.png"), full_page=False)
        page.keyboard.press("Escape")
        serious = [x for x in logs if x[0] in ("error", "assert") or (x[0] == "warning" and "cors" in x[1].lower())]
        # ignore benign
        errors = [x for x in logs if x[0] == "error"]
        if errors:
            problems.append(f"desktop console errors: {errors[:5]}")
        page.close()

        # Mobile 390 light + dark + modal + overflow
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="light")
        logs = collect_console(page)
        page.goto(BASE, wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(800)
        ov = overflow(page)
        if ov["overflow"]:
            problems.append(f"mobile overflow {ov}")
        page.screenshot(path=str(SHOT / "mobile-light-final.png"), full_page=False)
        click_card_body(page)
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOT / "mobile-light-modal.png"), full_page=False)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        page.locator("#theme-btn").click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOT / "mobile-dark-final.png"), full_page=False)
        click_card_body(page)
        page.wait_for_timeout(400)
        page.screenshot(path=str(SHOT / "mobile-dark-modal.png"), full_page=False)
        errors = [x for x in logs if x[0] == "error"]
        if errors:
            problems.append(f"mobile console errors: {errors[:5]}")
        page.close()
        browser.close()

    print("SCREENSHOTS")
    for pth in sorted(SHOT.glob("*final.png")) + sorted(SHOT.glob("*modal.png")):
        print(" ", pth)
    if problems:
        print("PROBLEMS")
        for p in problems:
            print(" -", p)
        sys.exit(1)
    print("OK")

if __name__ == "__main__":
    main()
