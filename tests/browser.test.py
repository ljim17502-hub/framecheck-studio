"""Real Chromium smoke test with a local server and synthetic media only."""
from contextlib import contextmanager
from pathlib import Path
import csv
import os
import re
import subprocess
import sys
import time

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PORT = int(os.environ.get("FRAMECHECK_BROWSER_PORT", "8770"))
BASE = f"http://127.0.0.1:{PORT}"


@contextmanager
def local_server():
    with subprocess.Popen(
        [sys.executable, str(ROOT / "serve.py"), "--port", str(PORT)],
        cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
    ) as child:
        try:
            assert BASE in child.stdout.readline(), "local server did not start"
            yield
        finally:
            child.terminate()


def until(page, expression, timeout=12):
    """Poll from Playwright, since the app CSP prohibits dynamic evaluation."""
    limit = time.monotonic() + timeout
    while time.monotonic() < limit:
        if page.evaluate(expression):
            return
        page.wait_for_timeout(50)
    raise AssertionError(expression)


def upload(page, videos=False, subs=True, paths=None):
    page.locator("#importBtn").click()
    if videos:
        sources = paths or [ROOT / "demo/original.mp4", ROOT / "demo/enhanced.mp4"]
        for suffix, src in zip(("A", "B"), sources):
            page.locator(f"#video{suffix}").set_input_files(src)
    if subs:
        for suffix, name in zip(("A", "B"), ("original", "enhanced")):
            page.locator(f"#srt{suffix}").set_input_files(ROOT / f"demo/{name}.srt")
        page.locator("#importForm button[type=submit]").click()


with local_server(), sync_playwright() as playwright:
    executable = os.environ.get("CHROMIUM_PATH")
    one_process = ["--single-process"] if os.environ.get("FRAMECHECK_SINGLE_PROCESS") else []
    launch = {"executable_path": executable} if executable else {}
    browser = playwright.chromium.launch(args=one_process, **launch)
    context = browser.new_context(viewport={"width": 1440, "height": 980}, accept_downloads=True)
    page = context.new_page()
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: requests.append(request.url))
    page.goto(BASE)
    expect(page.locator("#countDiff")).to_have_text("2")
    expect(page.locator("#countAll")).to_have_text("4")
    until(page, "() => [...document.querySelectorAll('video')].every(v => v.readyState >= 2)")
    if screenshot := os.environ.get("FRAMECHECK_DESKTOP_PREVIEW"):
        page.screenshot(path=screenshot, full_page=True)

    page.locator("#helpNav").focus()
    page.keyboard.press("Enter")
    expect(page.get_by_role("dialog", name="快速上手")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#helpNav")).to_be_focused()
    page.locator("#mute").click()
    expect(page.locator("#mute use")).to_have_attribute("href", "icons.svg#volume-x")
    page.locator("#mute").click()
    expect(page.locator("#mute use")).to_have_attribute("href", "icons.svg#volume-2")

    page.locator(".stamp").first.click()
    until(page, "() => [...document.querySelectorAll('video')].every(v => Math.abs(v.currentTime - 3.45) < .2)")
    page.locator("#play").click()
    expect(page.locator("#play use")).to_have_attribute("href", "icons.svg#pause")
    until(page, """() => {
        const [a, b] = document.querySelectorAll('video');
        return !a.paused && !b.paused && a.currentTime > 3.7 && Math.abs(a.currentTime - b.currentTime) < .22;
    }""")
    page.locator("#play").click()
    until(page, "() => [...document.querySelectorAll('video')].every(v => v.paused)")
    page.get_by_role("button", name="确认差异", exact=True).first.click()
    expect(page.locator("#countDone")).to_have_text("1")
    with page.expect_download() as info:
        page.locator("#exportBtn").click()
    assert info.value.suggested_filename.endswith(".csv")
    with open(info.value.path(), encoding="utf-8-sig") as stream:
        report = list(csv.reader(stream))
    assert any(row[5] == "confirmed" for row in report[1:]), report

    upload(page)
    expect(page.locator("#pairBadge")).to_have_text("文本比对")
    expect(page.locator("#countDone")).to_have_text("0")
    expect(page.locator("#countDiff")).to_have_text("2")
    upload(page, videos=True)
    until(page, "() => [...document.querySelectorAll('video')].every(v => v.src.startsWith('blob:') && v.readyState >= 1)")
    page.locator(".stamp").last.click()
    until(page, "() => [...document.querySelectorAll('video')].every(v => Math.abs(v.currentTime - 6.55) < .2)")

    # Failed decoding must not replace the current video or confirmed review.
    page.get_by_role("button", name="确认差异", exact=True).first.click()
    expect(page.locator("#countDone")).to_have_text("1")
    sources = page.locator("video").evaluate_all("(videos) => videos.map(v => v.src)")

    def import_srt_pair(encoding, a="中", b="文"):
        if not page.locator("#importDialog").is_visible():
            upload(page, subs=False)
        for suffix, name, cue in zip(("A", "B"), ("before.srt", "after.srt"), (a, b)):
            srt = f"1\n00:00:01,000 --> 00:00:02,000\n{cue}\n"
            page.locator(f"#srt{suffix}").set_input_files({
                "name": name, "mimeType": "text/plain", "buffer": srt.encode(encoding),
            })
        page.locator("#importForm button[type=submit]").click()

    import_srt_pair("gbk")
    expect(page.locator("#importError")).to_contain_text("UTF-8")
    expect(page.locator("#importError")).to_contain_text(re.compile(r"(before|after)\.srt"))
    expect(page.locator("#importDialog")).to_be_visible()
    expect(page.locator("#countDone")).to_have_text("1")
    expect(page.locator("#countDiff")).to_have_text("2")
    assert page.locator("video").evaluate_all("(videos) => videos.map(v => v.src)") == sources

    # Retry without reopening the dialog. BOM and literal U+FFFD are valid UTF-8.
    import_srt_pair("utf-8-sig")
    expect(page.locator("#importDialog")).not_to_be_visible()
    expect(page.locator("#countAll")).to_have_text("1")
    expect(page.locator("#countDiff")).to_have_text("1")
    import_srt_pair("utf-8", "\ufffd", "文")
    expect(page.locator("#importDialog")).not_to_be_visible()
    expect(page.locator("#countAll")).to_have_text("1")
    expect(page.locator("#countDiff")).to_have_text("1")

    if original := os.environ.get("FRAMECHECK_OCR_VIDEO_A"):
        enhanced = os.environ["FRAMECHECK_OCR_VIDEO_B"]
        upload(page, videos=True, subs=False, paths=[original, enhanced])
        page.locator("#language").select_option("eng")
        expect(page.locator("#ocrBtn")).to_be_enabled()
        page.locator("#ocrBtn").click()
        expect(page.locator("#status")).to_have_text(re.compile("^OCR 比对完成"), timeout=60_000)
        expect(page.locator("#queueList")).to_contain_text("TRAIN DEPARTS")
        expect(page.locator("#queueList")).to_contain_text("TRAIN ARRIVES")

    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#demoBtn").click()
    expect(page.locator("#countDiff")).to_have_text("2")
    until(page, "() => [...document.querySelectorAll('video')].every(v => v.readyState >= 2 && v.currentTime > 3.2)")
    assert page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth")
    if screenshot := os.environ.get("FRAMECHECK_MOBILE_PREVIEW"):
        page.screenshot(path=screenshot, full_page=True)
    assert not errors, errors
    assert all(url.startswith((BASE + "/", "blob:", "data:")) for url in requests), requests
    browser.close()
    print("Chromium desktop + 390px responsive: demo, dual playback/seek, keyboard, SRT imports, review, CSV passed.")
    if original:
        print("English synthetic burn-in: real local OCR via video UI passed.")
