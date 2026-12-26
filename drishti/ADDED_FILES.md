# Files added or changed in this fork

Nothing from God's Eye View has been deleted. Everything new is listed here, by phase.

## Phase 0
- Added `drishti/docs/PHASE0_RESEARCH.md`, `drishti/DATA_SOURCES.md`

## Phase 1
- Changed `README.md` (top of the repository): added a short aushadhi-drishti section at the top. The original README text below it is unchanged.
- Added `.github/workflows/drishti-pages.yml` (build, browser check, GitHub Pages)
- Added `drishti/README.md`, `drishti/GUIDE.md`, `drishti/CHANGELOG.md`, `drishti/ADDED_FILES.md`, `drishti/LICENSE`
- Added `drishti/.gitignore`, `drishti/.env.example`
- Added `drishti/package.json`, `drishti/package-lock.json`, `drishti/vite.config.js`, `drishti/index.html`
- Added `drishti/src/main.js`, `map.js`, `ui.js`, `credits.js`, `cesiumBase.js`, `style.css`, `layers/index.js`
- Added `drishti/public/logo.svg`, `drishti/scripts/copy-cesium.mjs`
- Added `drishti/tests/browser_check.py`, `drishti/docs/images/phone-360.png`, `drishti/docs/images/desktop-1280.png`
- Settings (no files): switched off the original God's Eye View CI workflow in the Actions tab, turned on GitHub Pages (source: GitHub Actions)

## Phase 2
- Changed `.github/workflows/drishti-pages.yml`: runs the data tests and the data build before building the site
- Added `drishti/pipeline/` (`build.py`, `config.py`, `fetch.py`, `geo.py`, `geocode.py`, `requirements.txt`, `sources/*.py`, `seeds/*.csv`, `seeds/README.md`)
- Added `drishti/src/data.js`, `metrics.js`, `details.js`, `layers/districts.js`, `layers/points.js`, `layers/pincodes.js`
- Changed `drishti/src/main.js`, `layers/index.js`, `index.html` styles in `style.css`
- Added `drishti/tests/test_pipeline.py`, `tests/phase_checks.py`, `tests/fixtures/overpass_sample.json`
- Changed `drishti/README.md`, `GUIDE.md`, `DATA_SOURCES.md`, `CHANGELOG.md`, `.gitignore`, `tests/browser_check.py`
- Added screenshots in `drishti/docs/images/`

## Phase 3
- Added `drishti/pipeline/insights.py`, `drishti/src/insights.js`, `drishti/docs/gap-score.md`
- Changed `drishti/pipeline/build.py`, `src/details.js`, `src/layers/index.js`, `src/layers/districts.js`
- Changed `drishti/tests/test_pipeline.py`, `tests/phase_checks.py`, `README.md`, `CHANGELOG.md`, screenshots

## Phase 4
- Added `drishti/pipeline/medicines.py`, `pipeline/places.py`, `pipeline/sources/cdsco.py`, `sources/nppa.py`, `sources/anukalpa.py`
- Added `drishti/src/medicine.js`; changed `src/layers/index.js`, `index.html`, `pipeline/build.py`
- Added `drishti/tests/fixtures/make_fixtures.py`, `cdsco_sample.pdf`, `nppa_sample.pdf`, `alerts_sample.json`, `medicines_sample.json`; changed `tests/test_pipeline.py`, `tests/phase_checks.py`
- Added `drishti/docs/permission-requests.md`, `drishti/docs/KNOWN_GAPS.md`; changed `drishti/DATA_SOURCES.md`, `README.md`, `CHANGELOG.md`, `src/style.css`

## Phase 5
- Added `drishti/src/ask.js`, `src/askRules.js`, `tests/ask.test.mjs`
- Changed `drishti/src/main.js`, `src/ui.js`, `src/style.css`, `vite.config.js` (local-only AI helper), `.env.example`, `tests/phase_checks.py`, `docs/KNOWN_GAPS.md`, `README.md`, `GUIDE.md`, `CHANGELOG.md`, `.github/workflows/drishti-pages.yml` (runs the ask-rule tests)

## Phase 6
- Changed `.github/workflows/drishti-pages.yml`: weekly schedule, manual refresh option, data notes artifact
- Added `drishti/docs/design-opt-in-stock-sharing.md`
- Changed `drishti/README.md`, `GUIDE.md`, `CHANGELOG.md`, `package.json`

## Phase 7
- Added `drishti/pipeline/basemap.py`, `drishti/public/basemap/india-basemap.json`, `drishti/src/layers/basemap.js`, `drishti/pipeline/seeds/district_merges.csv`, `drishti/tests/fixtures/osm_sample.osm`, `osm_sample.osm.pbf`
- Changed `drishti/pipeline/build.py`, `config.py`, `fetch.py`, `geo.py`, `insights.py`, `medicines.py`, `sources/jak.py`, `sources/osm.py`, `sources/health.py`, `sources/population.py`, `requirements.txt`, `seeds/jak_district_counts.csv`, `seeds/district_aliases.csv`, `seeds/README.md`
- Changed `drishti/src/map.js`, `layers/index.js`, `layers/districts.js`, `layers/pincodes.js`, `layers/points.js`, `insights.js`, `details.js`, `metrics.js`, `ask.js`, `askRules.js`
- Changed `drishti/tests/test_pipeline.py`, `tests/ask.test.mjs`, `tests/phase_checks.py`, screenshots
- Changed `drishti/README.md`, `DATA_SOURCES.md`, `GUIDE.md`, `CHANGELOG.md`, `docs/KNOWN_GAPS.md`, `docs/gap-score.md`, `.gitignore`, `package.json`
- Changed `.github/workflows/drishti-pages.yml` (installs osmium-tool)

## Phase 7 fixes
- Changed `drishti/pipeline/sources/cdsco.py`, `pipeline/insights.py`, `tests/test_pipeline.py`, `docs/gap-score.md`, `CHANGELOG.md`, `ADDED_FILES.md`

## Phase 8
- Added `drishti/src/theme.js`, `drishti/public/fonts/` (Noto Sans map glyphs)
- Rewrote `drishti/index.html`, `src/style.css`, `src/main.js`, `src/map.js`, `src/layers/index.js`, `layers/basemap.js`, `layers/districts.js`, `layers/pincodes.js`, `layers/points.js`; changed `src/medicine.js`, `src/ui.js`, `pipeline/build.py` (district label points)
- Changed `drishti/package.json`, `package-lock.json`: added maplibre-gl, removed cesium and the copy step. `drishti/scripts/copy-cesium.mjs` and `drishti/src/cesiumBase.js` are kept but no longer used.
- Changed `drishti/tests/phase_checks.py`, docs and screenshots

## Phase 8 polish
- Changed `drishti/index.html` (Coming soon section), `src/style.css`, `src/theme.js`, `src/insights.js`, `src/medicine.js`, `src/map.js`, `src/layers/index.js`, `layers/districts.js`, `layers/pincodes.js`, `tests/phase_checks.py`, `CHANGELOG.md`, screenshots

## Phase 8 views
- Added `drishti/src/layers/states.js`; changed `pipeline/build.py` (writes `states.geojson`), `index.html`, `src/style.css`, `src/ui.js`, `src/metrics.js`, `src/layers/index.js`, `layers/districts.js`, `tests/phase_checks.py`, `CHANGELOG.md`

## Version 0.9
- Merged upstream God's Eye View (57 commits, outside `drishti/`; root README kept with our header)
- Added `drishti/docs/HOW_THE_CODE_WORKS.md`; changed `src/metrics.js`, `src/layers/index.js`, `layers/districts.js`, `layers/states.js`, `layers/pincodes.js`, `src/style.css`, `src/map.js`, `CHANGELOG.md`; marked `src/cesiumBase.js` and `scripts/copy-cesium.mjs` as not used

## Phase 9
- Added `drishti/pipeline/world.py`, `drishti/pipeline/seeds/world/` (New Zealand population seed), `drishti/src/world.js`
- Changed `drishti/src/main.js`, `src/layers/index.js` (country switch), `src/style.css`, `tests/phase_checks.py`, `.github/workflows/drishti-pages.yml` (runs world.py), README, DATA_SOURCES, CHANGELOG
- Phase 9 (Australia, Europe): changed `drishti/pipeline/world.py`, `src/world.js`, `src/main.js`, DATA_SOURCES, README, CHANGELOG

## Version 0.12
- Added `drishti/src/countries.js`, `drishti/public/basemap/world-land.json` (Natural Earth 110m land, public domain)
- Changed `src/map.js` (globe, MapLibre 5 CSP build), `src/theme.js`, `src/world.js` (Europe countries level), `src/layers/index.js`, `src/main.js`, `src/style.css`, `pipeline/world.py` (Europe countries), `tests`, `package.json`, `package-lock.json`, CHANGELOG

## Version 0.13
- Added `drishti/pipeline/hops.py` and its output `drishti/public/basemap/world-countries.json` (country outlines for clicking on the globe: Survey of India outline for India, Natural Earth for the rest)
- Changed `src/countries.js` (seamless flight, clickable countries), `src/main.js`, `src/map.js`, `src/world.js`, `src/layers/index.js`, `src/style.css`, `index.html`, `pipeline/world.py` (Singapore dashes), `tests/test_pipeline.py`, CHANGELOG

## Version 1.1
- Merged upstream God's Eye View (about 7,000 commits, outside `drishti/`; root README kept with our header; `ci.yml` and the root `package-lock.json` taken from upstream)
- Added `drishti/src/analysis.js` (geometry and numbers for the tools, shared with the MCP server), `drishti/src/tools.js` (Search, Nearby, Draw an area, Inspect view), `drishti/src/share.js` (share links), `drishti/public/llms.txt`, `drishti/mcp/` (MCP server, its README, test and package files), `drishti/tests/analysis.test.mjs`
- Changed `drishti/src/map.js` (MapLibre 6 module build), `src/main.js`, `src/ask.js` (search first), `src/askRules.js` (shared district spellings), `src/layers/index.js` (tool hooks), `src/style.css`, `index.html` (Tools section, tool bar), `pipeline/build.py` (writes `pincodes.json`), `tests/phase_checks.py` (tools check), `package.json`, `package-lock.json`, `.github/workflows/drishti-pages.yml` (Node 24, new tests), README, CHANGELOG, screenshots

## Version 1.2
- Added `drishti/src/catalog.json` (every country the map covers), `drishti/tests/test_world.py`
- Changed `drishti/pipeline/world.py` (standard countries: Natural Earth regions, Wikidata population, Geofabrik pharmacies), `pipeline/hops.py` and its output `public/basemap/world-countries.json`, `src/countries.js` (country search instead of tabs), `src/world.js`, `src/main.js`, `src/ask.js`, `src/style.css`, `tests/phase_checks.py`, `package.json`, `package-lock.json`, README, DATA_SOURCES, CHANGELOG, `public/llms.txt`, `docs/HOW_THE_CODE_WORKS.md`
- Added `.github/workflows/drishti-osm.yml` (weekly OpenStreetMap job for the standard countries); changed `.github/workflows/drishti-pages.yml` (reads its cache, rebuilds after it, shows progress)

## Version 1.2.1
- Added `drishti/pipeline/seeds/world/` population tables for 13 countries (`bd`, `lk`, `np`, `sa`, `qa`, `kw`, `om`, `bh`, `my`, `jp`, `gb`, `us`, `ca` `.csv`) and current regions for 4 (`bd`, `np`, `qa`, `bh` `_regions.geojson`, from geoBoundaries)
- Changed `drishti/pipeline/world.py` (official population tables instead of Wikidata; UK by region; no-ages scoring), `pipeline/fetch.py` (IPv4 first), `src/world.js` (credits the office), `src/catalog.json` (units), `tests/test_world.py`, `.github/workflows/drishti-osm.yml` (reachability check), `package.json`, README, DATA_SOURCES, CHANGELOG

## Version 1.2.2
- Added `drishti/pipeline/seeds/world/cn.csv` (China: population, ages and pharmacy counts by province)
- Changed `drishti/pipeline/world.py` (official pharmacy counts where there are no map dots), `src/catalog.json` (China), `src/world.js` (counts-only view and credits), `public/basemap/world-countries.json` (China outline on the globe), `tests/test_world.py`, `public/llms.txt`, `package.json`, CHANGELOG, DATA_SOURCES

## Version 1.2.3
- Changed `drishti/src/data.js` (shared downloads and a preload that starts them all at once), `src/main.js`, `src/countries.js` (prefetch on hover or tap, shorter flight, quicker arrival), `src/layers/basemap.js`, `src/map.js` (shorter zoom), `src/style.css` (shorter fades), `package.json`, CHANGELOG

## Version 1.3.0
- Added `drishti/src/scene.js` (one country on the globe: fades in, fades out, cleans up), `src/fly.js` (camera moves), `src/search.js` (the search box), `src/icons.js`, `pipeline/light.py` (numbers and borders in separate files)
- Rewrote `drishti/index.html`, `src/style.css`, `src/main.js`, `src/map.js`, `src/countries.js`, `src/ui.js`, `src/data.js`, `src/credits.js`
- Changed `src/world.js`, `src/tools.js`, `src/share.js`, `src/ask.js`, `src/medicine.js`, `src/insights.js`, `src/theme.js`, `src/catalog.json`, `src/layers/*.js`, `pipeline/build.py`, `pipeline/seeds/world/np.csv`, `tests/phase_checks.py`, `package.json`, README, CHANGELOG, DATA_SOURCES, `docs/HOW_THE_CODE_WORKS.md`, screenshots

## Version 1.4.0
- Added `drishti/src/trade.js` (World trade), `src/charts.js` (small charts), `pipeline/trade.py` (its data build), `pipeline/trademap.py` and `public/basemap/world-trade.json` (country shapes), `pipeline/seeds/trade/companies.csv` and `results.csv`, `tests/test_trade.py`
- Changed `index.html`, `src/main.js`, `src/search.js`, `src/countries.js`, `src/data.js`, `src/icons.js`, `src/style.css`, `src/world.js` (Europe's names), `pipeline/requirements.txt`, `tests/phase_checks.py`, `.github/workflows/drishti-pages.yml`, `public/llms.txt`, `package.json`, README, CHANGELOG, DATA_SOURCES, `docs/HOW_THE_CODE_WORKS.md`

## Version 1.4.1
- Added `drishti/pipeline/seeds/trade/medicines.json` and `filings.json` (checked copies)
- Changed `pipeline/trade.py`, `pipeline/fetch.py`, `src/trade.js`, `tests/test_trade.py`, `package.json`, CHANGELOG, DATA_SOURCES

## Version 1.5.0
- Changed `src/trade.js` (one dashboard), `src/style.css`, `index.html`, `src/main.js`, `src/fly.js`, `tests/phase_checks.py`, `public/llms.txt`, `docs/HOW_THE_CODE_WORKS.md`, `package.json`, CHANGELOG

## Version 2.0.0
- Added `drishti/pipeline/atlas.py` (every country by region: people, pharmacies, hospitals, clinics, and WHO figures), `.github/workflows/drishti-atlas.yml` (its monthly job), `tests/test_atlas.py`, `src/profile.js` (country figures), `src/compare.js` (two countries side by side), `src/hud.js` (the instruments), `public/manifest.webmanifest`, `public/sw.js`, `public/icon-192.png`, `public/icon-512.png` (installable app)
- Rewrote `src/theme.js` (views), `src/style.css` colours and lettering, `public/logo.svg`
- Changed `index.html`, `src/main.js`, `src/countries.js`, `src/world.js`, `src/trade.js`, `src/data.js`, `src/icons.js`, `pipeline/world.py`, `pipeline/requirements.txt`, `package.json` (JetBrains Mono, SIL Open Font License), `tests/phase_checks.py`, `.github/workflows/drishti-pages.yml`, `public/llms.txt`, README, CHANGELOG, DATA_SOURCES, `docs/HOW_THE_CODE_WORKS.md`
- The look (colours, corner marks, scope ring, view modes) follows God's Eye View by Bilawal Sidhu, MIT licence. Its name and logo are not used, and no file was copied.

## Version 2.0.1
- Changed `pipeline/atlas.py`, `tests/test_atlas.py`, `package.json`, CHANGELOG, DATA_SOURCES

## Version 2.1.0
- Added `drishti/pipeline/routes.py` (the likely way of every medicine flow), `src/flow.js` (the moving arrows), `tests/test_routes.py`
- Changed `src/trade.js`, `src/style.css`, `pipeline/trade.py`, `pipeline/requirements.txt` (searoute, Apache 2.0), `tests/phase_checks.py`, `package.json`, CHANGELOG, DATA_SOURCES, README, `docs/HOW_THE_CODE_WORKS.md`, `public/llms.txt`
