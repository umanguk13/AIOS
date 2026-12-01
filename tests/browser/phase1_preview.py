"""Live guest-mode browser acceptance. Requires Playwright, Chrome and the running local stack."""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def validate():
    base = "http://127.0.0.1:4200"
    out = Path(__file__).resolve().parents[2] / "docs" / "implementation" / "phase-1-screenshots"
    out.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
        errors, http_errors, console, dropped = [], [], [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: http_errors.append((r.status, r.url.split("?")[0])) if r.status >= 400 else None)
        page.on("console", lambda msg: console.append(msg.text) if msg.type == "error" else None)
        page.on("requestfailed", lambda r: dropped.append((r.url, r.failure)))
        main = page.locator("main")
        button = lambda name: main.get_by_role("button", name=name, exact=True)
        label = lambda name: main.get_by_label(name, exact=True)
        screenshot = lambda name: page.screenshot(path=out / f"{name}.png")
        page.goto(base + "/dashboard")
        expect(main.locator(".signal-copy strong")).to_have_text("Ready")
        screenshot("dashboard")
        label("What would you like to work on?").fill("Plan my day")
        main.locator(".prompt-pad a").click()
        expect(label("Message")).to_have_value("Plan my day")
        main.get_by_text("Add text from a file", exact=True).click()
        label("Include text file").set_input_files({"name": "notes.txt", "mimeType": "text/plain", "buffer": b"Review notes"})
        expect(label("Message")).to_have_value("Plan my day\n\nnotes.txt:\nReview notes")
        button("Send").click()
        expect(main.get_by_role("alert")).to_be_visible()
        screenshot("assistant")

        for route, heading in [
            ("conversations", "Conversations"), ("projects", "Projects"), ("memories", "Memory"),
            ("knowledge", "Knowledge Studio"), ("agents", "Agents"), ("skills", "Skills & Tools"),
            ("tasks", "Tasks"), ("workflows", "Workflows"), ("computer", "Browser & Computer"),
            ("integrations", "Integrations"), ("settings", "Settings"), ("security", "Security & Privacy"),
            ("assistant", "Assistant"), ("dashboard", "Welcome, Studio tester."),
        ]:
            page.locator(f'nav.main-nav a[href$="/{route}"]').click()
            expect(main.locator("h1")).to_have_text(heading)
            if route == "dashboard":
                expect(main.locator(".signal-copy strong")).to_have_text("Ready")
            if route in {"conversations", "projects", "memories", "knowledge", "tasks"}:
                expect(main.get_by_role("alert")).to_be_visible()
            if route == "knowledge":
                main.get_by_text("Create a source", exact=True).click()
                label("Source name").fill("Guest test source")
                button("Create source").click()
                expect(main.get_by_role("alert")).to_be_visible()
                screenshot("knowledge")
            elif route == "tasks":
                button("New task").click()
                label("Task title").fill("Guest test task")
                button("Create task").click()
                expect(main.get_by_role("alert")).to_be_visible()
            elif route == "workflows":
                label("Name").fill("Tidy notes")
                button("Add step").click()
                label("Next step").select_option(label="Remove duplicate lines")
                button("Add step").click()
                button("Create workflow").click()
                label("Input text").fill("line\n line ")
                button("Run workflow").click()
                expect(main.locator("pre")).to_have_text("line")
                expect(main.get_by_text("Completed", exact=False)).to_be_visible()
                screenshot("workflow")
            elif route == "integrations":
                button("Inspect registered adapters").click()
                expect(main.get_by_text("An authorized session is required to inspect adapters.")).to_be_visible()
            elif route == "settings":
                label("Display name").fill("Studio tester")
                button("Save profile").click()
                button("Dark").click()
                expect(page.locator("html")).to_have_attribute("data-theme", "dark")
                button("Light").click()

        page.keyboard.press("Control+k")
        page.get_by_label("Find a workspace").fill("privacy")
        expect(page.locator("dialog nav a")).to_have_count(1)
        page.locator("dialog nav a").click()
        expect(main.locator("h1")).to_have_text("Security & Privacy")
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(base + "/dashboard")
        expect(main.locator(".signal-copy strong")).to_have_text("Ready")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        screenshot("mobile-dashboard")
        page.get_by_label("Toggle navigation").click()
        page.locator('nav.main-nav a[href$="/skills"]').click()
        expect(main.locator("h1")).to_have_text("Skills & Tools")
        print("HTTP errors:", http_errors, "Console:", console, "Page errors:", errors, "Transport failures:", dropped)
        assert not errors and not dropped and all(code == 401 for code, _ in http_errors)
        assert all("401" in msg for msg in console)
        browser.close()


if __name__ == "__main__":
    validate()
