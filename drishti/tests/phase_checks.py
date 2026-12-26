"""Extra checks that run inside tests/browser_check.py, one per phase."""


def district_detail(page, name):
    """Phase 2: the test district opens with the right official numbers."""
    assert "in india" in page.inner_text("#ranking").lower(), "All-India ranking missing"
    ok = page.evaluate("(n) => window.__ad.layers.showDistrict(n)", "Bharuch")
    assert ok, "Bharuch not found on the map"
    page.wait_for_timeout(1500)
    text = page.inner_text("#detail")
    assert "15,51,019" in text, "Bharuch population missing"
    assert "gujarat" in page.inner_text("#detail-section").lower(), "state name missing from district details"
    assert "in gujarat" in page.inner_text("#ranking").lower(), "state ranking missing after opening a district"
    assert "14" in text, "Bharuch Kendra count missing"
    assert "Gap score" in text and "rank" in text, "Phase 3: gap score missing"
    assert page.inner_text("#ranking").count("\n") >= 3, "Phase 3: ranking list missing"
    page.screenshot(path=f"docs/images/{name}-bharuch.png")


def layer_switches(page, name):
    """Phase 2: pick a state, then every enabled layer switch can be turned on without errors."""
    page.evaluate("() => window.__ad.layers.pickState(null)")
    page.wait_for_timeout(800)
    page.click("button[data-level=state]")
    page.wait_for_timeout(800)
    assert "states most in need" in page.inner_text("#ranking").lower(), "state-level view missing"
    page.click("button[data-level=district]")
    page.evaluate("() => window.__ad.layers.pickState('gujarat')")
    page.wait_for_timeout(2500)
    assert page.eval_on_selector("#state-pick", "el => el.value") == "gujarat", "state picker did not change"
    assert "in gujarat" in page.inner_text("#ranking").lower(), "state ranking missing"
    assert page.eval_on_selector("#metric", "el => el.value") == "gap_score_state", "state gap score not shown"
    for box in page.query_selector_all("label:not([hidden]) > input[data-layer]"):
        if not box.is_checked():
            box.check()
    page.wait_for_timeout(2500)
    page.screenshot(path=f"docs/images/{name}-layers.png")


def medicine_panel(page, name):
    """Phase 4: alerts timeline, alert dots and the medicine check, on sample data."""
    from pathlib import Path
    fx = Path(__file__).resolve().parent / "fixtures"
    p2 = page.context.browser.new_page(viewport=page.viewport_size)
    errors = []
    p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    p2.route("**/*", lambda route: _stub(route, fx))
    p2.goto(page.url, wait_until="networkidle")
    p2.wait_for_function("window.__ad && window.__ad.ready", timeout=30000)
    p2.evaluate("window.__ad.ui.open()")
    p2.wait_for_timeout(400)
    p2.evaluate("document.getElementById('medicine-section').open = true")
    assert p2.query_selector_all(".timeline span"), "Phase 4: timeline bars missing"
    p2.check("input[data-layer=alerts]")
    p2.click(".timeline span >> nth=1")
    assert "Showing" in p2.inner_text("#alert-timeline"), "Phase 4: month filter did not apply"
    p2.fill("#med-input", "Dolo 650")
    p2.click("#med-form button")
    p2.wait_for_function("document.querySelector('#med-result').innerText.includes('Paracetamol')", timeout=20000)
    text = p2.inner_text("#med-result")
    assert "Rs 1.97" in text, "Phase 4: ceiling price not shown"
    assert "quality alert sample" in text and "mentions Paracetamol" in text, "Phase 4: alert count missing"
    assert "CDSCO list" in text, "Phase 4: link to the official CDSCO list missing"
    p2.screenshot(path=f"docs/images/{name}-medicines.png", full_page=False)
    p2.close()
    assert not errors, "; ".join(errors)


def _stub(route, fx):
    url = route.request.url
    if url.endswith("/data/alerts.json"):
        return route.fulfill(status=200, content_type="application/json", body=(fx / "alerts_sample.json").read_text())
    if url.endswith("/data/medicines.json"):
        return route.fulfill(status=200, content_type="application/json", body=(fx / "medicines_sample.json").read_text())
    from browser_check import stub_outside
    return stub_outside(route)


def ask_box(page, name):
    """Phase 5: the example question gets a ranked answer from local data."""
    page.fill("#ask-input", "districts in Gujarat with the fewest generic stores per person")
    page.press("#ask-input", "Enter")
    page.wait_for_function("document.querySelector('#answer').innerText.includes('lowest')", timeout=15000)
    first = page.inner_text("#answer ol li")
    assert "Dohad" in first, f"Phase 5: expected Dohad first, got {first!r}"
    assert page.eval_on_selector("#metric", "el => el.value") == "kendras_per_lakh", "Phase 5: map colour did not switch"
    page.fill("#ask-input", "blah blah")
    page.press("#ask-input", "Enter")
    page.wait_for_function("document.querySelector('#answer').innerText.includes('Try one of these')", timeout=15000)
    page.screenshot(path=f"docs/images/{name}-ask.png")


def world_view(page, name):
    """Phase 9: another country opens with its regions, ranking and switch."""
    p2 = page.context.browser.new_page(viewport=page.viewport_size)
    errors = []
    p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    from browser_check import stub_outside
    p2.route("**/*", stub_outside)
    p2.goto(page.url.split("?")[0] + "?country=nz", wait_until="networkidle")
    p2.wait_for_function("window.__ad && window.__ad.ready", timeout=30000)
    assert p2.evaluate("document.body.dataset.country") == "nz", "country not marked as open"
    assert "new zealand" in p2.inner_text("#crumbs").lower(), "country title missing"
    assert p2.inner_text("#ranking").count("\n") >= 3, "country ranking missing"
    p2.screenshot(path=f"docs/images/{name}-nz.png")
    # The search finds another country and offers it.
    p2.fill("#ask-input", "sri")
    p2.wait_for_selector("#search-list li[role=option]", timeout=5000)
    assert "sri lanka" in p2.inner_text("#search-list").lower(), "country search did not find Sri Lanka"
    p2.screenshot(path=f"docs/images/{name}-country-search.png")
    p2.keyboard.press("Escape")
    p2.close()
    assert not errors, "; ".join(errors)


def tools_check(page, name):
    """Phase 10: search, Nearby, Draw an area, Inspect view and share links (ideas from God's Eye View)."""
    page.evaluate("() => window.__ad.layers.pickState(null)")
    page.wait_for_timeout(600)
    # Search: a pincode flies there and opens its card.
    page.fill("#ask-input", "392001")
    page.press("#ask-input", "Enter")
    page.wait_for_function("document.querySelector('#detail-title').textContent.includes('392001')", timeout=20000)
    assert "Bharuch" in page.inner_text("#detail"), "pincode card should name Bharuch district"
    page.wait_for_function("location.search.includes('pin=392001')", timeout=5000)
    # Search: a place name.
    page.fill("#ask-input", "Ahmedabad")
    page.press("#ask-input", "Enter")
    page.wait_for_function("document.querySelector('#detail-title').textContent.includes('Ahmadabad')", timeout=15000)
    # Nearby: tap the map with the tool on.
    page.click("button[data-tool=nearby]")
    assert page.is_visible("#tool-bar"), "Nearby bar missing"
    r = page.evaluate("() => window.__ad.tools.runNearby([72.99, 21.70], 10).then(x => x.kinds.gov.count)")
    page.wait_for_function("document.querySelector('#detail-title').textContent.includes('Within 10 km')", timeout=15000)
    assert r > 0, "Nearby found no government health centres around Bharuch"
    page.wait_for_function("location.search.includes('near=72.99,21.7,10')", timeout=5000)
    page.click("#tool-bar button[data-act=done]")
    page.screenshot(path=f"docs/images/{name}-nearby.png")
    # Draw an area: a box around Bharuch city.
    a = page.evaluate("() => window.__ad.tools.drawArea([[72.9, 21.6], [73.1, 21.6], [73.1, 21.8], [72.9, 21.8]])")
    assert a["population_2011_est"] > 50000, f"area population too small: {a}"
    assert a["districts"][0]["name"] == "Bharuch", f"area should be mostly Bharuch: {a['districts'][:2]}"
    assert "your area" in page.inner_text("#detail-section").lower(), "area card missing"
    page.wait_for_function("location.search.includes('area=')", timeout=5000)
    page.screenshot(path=f"docs/images/{name}-area.png")
    # Inspect view.
    page.click("button[data-tool=inspect]")
    assert "in view" in page.inner_text("#detail-section").lower(), "Inspect card missing"
    # A shared link opens the same view.
    link = page.url
    p2 = page.context.browser.new_page(viewport=page.viewport_size)
    errors = []
    p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    from browser_check import stub_outside
    p2.route("**/*", stub_outside)
    p2.goto(link, wait_until="networkidle")
    p2.wait_for_function("window.__ad && window.__ad.ready", timeout=30000)
    p2.wait_for_timeout(1500)
    assert p2.eval_on_selector("#state-pick", "el => el.value") == "gujarat", "shared link did not open Gujarat"
    assert p2.evaluate("() => (window.__ad.tools.shape || []).length") == 4, "shared link did not redraw the area"
    p2.close()
    assert not errors, "; ".join(errors)


def one_globe(page, name):
    """Version 1.3: countries open on the same globe, with no page load, and clean up after themselves."""
    p2 = page.context.browser.new_page(viewport=page.viewport_size)
    errors = []
    p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    from browser_check import stub_outside
    p2.route("**/*", stub_outside)
    p2.goto(page.url.split("?")[0], wait_until="networkidle")
    ready = "window.__ad && window.__ad.ready"
    p2.wait_for_function(ready, timeout=30000)
    p2.evaluate("window.__mark = 'same page'")
    layers = "() => window.__ad.map.getStyle().layers.map(l => l.id).sort().join()"
    before = p2.evaluate(layers)
    p2.fill("#ask-input", "new zealand")
    p2.press("#ask-input", "Enter")
    p2.wait_for_function("document.body.dataset.country === 'nz' && " + ready, timeout=20000)
    assert "new zealand" in p2.inner_text("#crumbs h1").lower(), "the title did not change"
    assert "country=nz" in p2.url, "the address did not change"
    ids = p2.evaluate(layers)
    assert "w-fill" in ids and "districts-fill" not in ids, f"India was not cleared away: {ids}"
    # Changing your mind quickly: only the last pick opens.
    p2.evaluate("() => { window.__ad.show('au'); window.__ad.show(''); window.__ad.show('nz'); window.__ad.show('au'); }")
    p2.wait_for_function(ready, timeout=20000)
    assert "australia" in p2.inner_text("#crumbs h1").lower(), "the last country picked should be the one that opens"
    # The back button returns to India on the same page, with everything working.
    p2.evaluate("window.__ad.show('')")
    p2.wait_for_function(ready, timeout=20000)
    assert p2.evaluate(layers) == before, "coming back to India should give the same layers as the first visit"
    p2.go_back()
    p2.wait_for_function("document.body.dataset.country === 'au' && " + ready, timeout=20000)
    assert p2.evaluate("window.__mark") == "same page", "a country change reloaded the page"
    p2.close()
    assert not errors, "; ".join(errors)



def trade_view(page, name):
    """Version 1.5: World trade is one dashboard on the same globe: every part is there, cards open, and the way back is clean."""
    p2 = page.context.browser.new_page(viewport=page.viewport_size)
    errors = []
    p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    from browser_check import stub_outside
    p2.route("**/*", stub_outside)
    p2.goto(page.url.split("?")[0], wait_until="networkidle")
    ready = "window.__ad && window.__ad.ready"
    p2.wait_for_function(ready, timeout=30000)
    layers = "() => window.__ad.map.getStyle().layers.map(l => l.id).sort().join()"
    before = p2.evaluate(layers)
    p2.click("#trade-open")
    p2.wait_for_function("document.body.dataset.country === 'trade' && " + ready, timeout=20000)
    assert "world trade" in p2.inner_text("#crumbs h1").lower(), "World trade did not open"
    have = p2.evaluate("() => Object.entries(window.__ad.trade.data).filter(([, v]) => v).map(([k]) => k)")
    p2.wait_for_timeout(2500)
    p2.screenshot(path=f"docs/images/{name}-trade.png")
    parts = {"routes": "ships", "ports": "ships", "firms": "firms", "meds": "meds", "pairs": "meds", "bank": "bank"}
    big = page.viewport_size["width"] >= 1240
    assert p2.evaluate("document.body.classList.contains('board')") == big, "the full board belongs on big screens only"
    for sec, part in parts.items():
        box = p2.query_selector(f".tile[data-sec={sec}]")
        assert box and box.is_visible(), f"{sec} is not on the page"
        right = box.bounding_box()
        assert right["x"] + right["width"] <= page.viewport_size["width"] + 1, f"{sec} runs off the screen"
        rows = len(box.query_selector_all("button[data-pick]"))
        assert rows >= 5 if part in have else "could not be read" in box.inner_text(), f"{sec}: list missing"
        if part in have:
            box.query_selector("button[data-pick]").evaluate("b => b.click()")
            p2.wait_for_selector("#detail-section:not([hidden])", timeout=5000)
            text = p2.inner_text("#detail")
            assert text and "undefined" not in text and "NaN" not in text, f"{sec}: a figure is broken"
            assert "pick=" in p2.url, f"{sec}: the open card is not in the address"
    # Switches hide and show what is on the globe; the measure recolours it.
    vis = "() => window.__ad.map.getLayoutProperty('t-ports', 'visibility')"
    p2.evaluate("document.querySelector('[data-show=ports]').click()")
    assert p2.evaluate(vis) == "none", "the Ports switch did nothing"
    p2.evaluate("document.querySelector('[data-show=ports]').click()")
    assert p2.evaluate(vis) == "visible", "Ports did not come back"
    if "bank" in have:
        p2.evaluate("() => { const s = document.querySelector('[data-measure=bank]'); s.value = 'air'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
        assert "air cargo" in p2.inner_text("#legend").lower(), "the map did not take the new measure"
    if "routes" in have:  # medicine moves along its way, and ports, passages and countries show their own
        p2.evaluate("document.querySelector('.tile[data-sec=pairs] [data-pick]').click()")
        p2.wait_for_timeout(1800)
        assert "likely way" in p2.inner_text("#detail").lower() and "pick=flow:" in p2.url, "a medicine flow does not open"
        state = "() => window.__ad.trade.flow.state()"
        one, _, two = p2.evaluate(state), p2.wait_for_timeout(700), p2.evaluate(state)
        assert one["routes"] == 1 and two["arrows"] >= 1, f"the arrows of one flow are missing: {two}"
        assert two["clock"] > one["clock"], "the arrows stand still"
        p2.evaluate("document.querySelector('.tile[data-sec=routes] [data-pick]').click()")
        p2.evaluate("document.querySelector('[data-show=flows]').click()")
        p2.wait_for_timeout(500)
        assert not p2.evaluate(state)["running"], "switched off, the arrows still use power"
        p2.evaluate("document.querySelector('[data-show=flows]').click()")
    if have:  # a shared link opens the same card
        link, title = p2.url, p2.inner_text("#detail-title")
        p2.goto(link, wait_until="networkidle")
        p2.wait_for_function(ready, timeout=30000)
        assert p2.inner_text("#detail-title") == title, "a shared link did not open the same card"
        p2.fill("#ask-input", "india")
        assert "india: trade" in p2.inner_text("#search-list").lower(), "search does not find a country's trade"
        p2.keyboard.press("Escape")
    p2.evaluate("document.querySelector('#trade-open').click()")
    p2.wait_for_function("document.body.dataset.country === 'in' && " + ready, timeout=20000)
    assert p2.evaluate(layers) == before, "World trade was not cleared away"
    assert not p2.is_visible("#board") and not p2.query_selector(".headline"), "the board stayed behind"
    p2.close()
    assert not errors, "; ".join(errors)


def every_country(page, name):
    """Version 2.0: the cockpit, any country with its profile, Compare, the views and the installable app."""
    p2 = page.context.browser.new_page(viewport=page.viewport_size)
    errors = []
    p2.on("pageerror", lambda e: errors.append(str(e)))
    p2.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    from browser_check import stub_outside
    p2.route("**/*", stub_outside)
    ready = "window.__ad && window.__ad.ready"
    p2.goto(page.url.split("?")[0], wait_until="networkidle")
    p2.wait_for_function(ready, timeout=30000)
    p2.wait_for_function("getComputedStyle(document.getElementById('boot')).visibility === 'hidden'", timeout=10000)
    assert p2.inner_text("#hud-lat")[-1] in "NS" and "KM" in p2.inner_text("#hud-alt").upper(), "the instruments show nothing"
    # The views change the look and Normal brings it back.
    for view in ("nvg", "light", "dark"):
        p2.click("#theme-toggle")
        p2.click(f"#view-menu [data-view-mode={view}]")
        assert p2.evaluate("document.documentElement.dataset.view") == view, f"the {view} view did not open"
        p2.wait_for_timeout(300)
    manifest = p2.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r => r.json())")
    assert manifest["icons"] and manifest["display"] == "standalone", "the app cannot be installed"
    atlas = p2.evaluate("fetch('data/atlas.json').then(r => r.ok ? r.json() : null).catch(() => null)") if __import__("pathlib").Path("dist/data/atlas.json").exists() else None
    if atlas:  # the worldwide job has run at least once
        code = next(c["code"] for c in atlas["countries"] if c["iso3"] == "FRA")
        p2.goto(page.url.split("?")[0] + f"?country={code}", wait_until="networkidle")
        p2.wait_for_function(f"document.body.dataset.country === '{code}' && " + ready, timeout=30000)
        assert "france" in p2.inner_text("#crumbs h1").lower(), "France did not open"
        p2.wait_for_selector("#profile table.facts", timeout=10000)
        text = p2.inner_text("#profile")
        assert "Pharmacists" in text and "undefined" not in text and "NaN" not in text, "the country profile is broken"
        p2.evaluate("document.querySelector('[data-dots=hospitals]').click()")
        p2.wait_for_function("window.__ad.map.getLayoutProperty('w-dots-hospitals', 'visibility') === 'visible'", timeout=10000)
        p2.wait_for_timeout(1500)
        p2.screenshot(path=f"docs/images/{name}-france.png")
        p2.evaluate("document.querySelector('[data-compare]').click()")
        p2.wait_for_selector(".duel", timeout=10000)
        assert len(p2.query_selector_all(".duel th")) >= 10, "Compare has too few figures"
        assert "compare=FRA," in p2.url, "the comparison is not in the address"
        p2.screenshot(path=f"docs/images/{name}-compare.png")
        p2.keyboard.press("Escape")
        p2.wait_for_timeout(300)
        assert "compare=" not in p2.url, "closing Compare left it in the address"
    assert p2.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "the page scrolls sideways"
    p2.close()
    assert not errors, "; ".join(errors)


STEPS = [("district detail", district_detail), ("layer switches", layer_switches), ("medicine panel", medicine_panel), ("ask box", ask_box), ("world view", world_view), ("tools", tools_check), ("one globe", one_globe), ("world trade", trade_view), ("every country", every_country)]
