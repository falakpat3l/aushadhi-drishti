# Changelog

## 2.1.0
Medicine on the move.
- World trade now shows medicine moving: arrows travel from the country that sells to the country that buys, over land or from port to port along the sea lanes, orange as they leave and pale blue as they arrive. Bigger arrows mean more money.
- Tap a port, a strait or a canal and only the medicine passing through it stays, with one colour for each direction and an estimate of how much a year. Tap a country for its sales and purchases, or a flow in the list to follow it stop by stop.
- The way of each flow is an estimate, and says so: the usual shortest way by land or sea between main ports. Trade figures do not say how much went by air. The flows shown cover about four fifths of the world's medicine trade.
- The arrows are drawn on their own layer, so the globe stays as smooth as before. They stand still for people who ask their device for less motion, and stop when Medicine flows is switched off.

## 2.0.1
- Pharmacy counts from open maps are closer to the official ones: weaker listings are left out, and in Europe drugstores no longer count as pharmacies.

## 2.0.0
Every country, and the cockpit look.
- About 200 more countries and territories open on their own map, by state, province or district: people, the share aged 65 and over, pharmacies, hospitals and clinics. Regional population is a WorldPop estimate for 2025, scaled to the United Nations total for the country, and is labelled as an estimate. Countries that already used their own official population tables keep them.
- A profile for every country: pharmacists, doctors, nurses, hospital beds, health cover, health spending and life expectancy from the World Health Organization, next to medicine trade, ports and logistics, with the country's place in the world on each.
- Compare: any two countries side by side on every figure both have. A comparison can be shared as a link.
- A new look after God's Eye View, the project this one started from: a black cockpit with cyan instruments, a turning scope ring, corner marks, live position, height, heading and time. The eye button changes the view: Normal, Night vision, Thermal, Old screen, Black and white, Daylight.
- The app can be installed on a phone or computer, and what you have opened once opens again without a connection.
- World trade: a Health care list joins the board, and big yearly changes at ports now carry a caution where the count itself seems to have changed in 2026.
- Honest about thin data: where open maps show far fewer pharmacies than there must be, the page says so and gives no ranking. Listings of one shop under two names count once.
- Also lighter: the dots of a country download only when they are switched on.

## 1.5.0
World trade is now one dashboard instead of five views.
- Everything is on the globe at once: sea routes, ports, medicine flows and company head offices, over countries coloured by medicine trade or logistics. Buttons along the top hide or show each one.
- Around it on a computer: the headline numbers, what stands out in plain words, all 28 sea routes, 40 company results, the busiest ports, medicine trade by country, the biggest medicine flows, supply strain and logistics. On a phone they follow each other in one scroll.
- Tapping anything opens its card without leaving the page.

## 1.4.1
- World trade: shipping, medicine trade and the US companies now load. In 1.4.0 one shipping request was wrongly put, and two sites refused GitHub's machines.
- Medicine trade now comes straight from UN Comtrade, which already has 2025. A checked copy of the medicine trade and company filings is kept in the project for weeks when a source does not answer.

## 1.4.0
World trade: what moves around the medicine, on the same globe.
- A new World trade button opens five views. Overview is one dashboard for everything. Shipping shows ships a day through 28 key sea routes since 2019 and the busiest ports. Medicines shows who sells medicine to whom. Companies shows the latest quarter for 40 medicine makers, distributors and shipping companies, India's largest included. Logistics compares countries by World Bank score, containers, air cargo and port calls.
- Tap any route, port, company or country for its card, with a chart you can read point by point. Every figure names its period and source. Links to a view or a card can be shared.
- Built from public data only, refreshed every Monday: IMF PortWatch, New York Fed, UN Comtrade, SEC filings, US Treasury rates and the World Bank. If a source is down, the last good copy stays with its date, or the section says it is missing.
- The search box finds routes, ports and companies while World trade is open.
- Fixed: Europe's map named its regions while colouring its countries. The names now match what is coloured.

## 1.3.0
One globe, and a new look.
- Countries now open on the same globe with no page load. The camera makes one continuous flight, the old country fades out as you leave, and the new one fades in on the way down. The back button and changing your mind mid-flight both work.
- Lighter to draw: border shapes are read in the background so the globe does not stutter, the India page needs about 120 KB before its numbers show instead of about 1 MB, dots and state shapes load only when switched on, and nothing blurs or resizes while the globe moves.
- New layout: the globe fills the screen. One search box finds countries, states, districts and pincodes and takes questions. The place, its key numbers, the colour key and the ranking sit in one panel, which is a sheet you can drag on phones. Tools are buttons along the top.
- The globe has a soft glow, a night sky in the dark theme, a longer glide after a flick, and a button to see it whole.
- Fixed: countries still coming soon could be tapped on the globe and failed to open; neighbours were named twice; rough outlines showed over district borders up close.
- The credits stay on the map as one line, with every source one tap away.
- Corrected the source note for Nepal: its census figures were read from Wikipedia's copy of the official table, not from the official site itself.

## 1.2.3
- Faster: every data file a page needs now starts downloading at once, while the map engine starts, instead of one after another. India's map is ready in about half the time (in tests, 1.7 s instead of 3 s on a computer and 1.6 s instead of 4.6 s on a slow phone).
- Faster country switch: the files for a country start downloading as soon as you point at it or tap it, the flight is shorter, and the new country zooms in as soon as its data is drawn instead of waiting for the whole background map. A switch now takes about 3.5 s instead of 6 s in tests, less on a real phone or computer.

## 1.2.2
- China: 31 provinces, coloured by people per licensed pharmacy and the share aged 65 and over. Population and ages from the National Bureau of Statistics (Census 2020); pharmacy counts from the National Medical Products Administration (683,666 licensed pharmacies at the end of 2024). No pharmacy dots, since OpenStreetMap barely covers China. Drawn to India's official border. Hong Kong, Macao and Taiwan are not in these national tables.
- The data build can now use an official pharmacy count by region where there are no reliable map locations.

## 1.2.1
- Population for the new countries now comes from each country's own statistics office, not Wikidata (whose query service does not allow automated fetches in its robots.txt, so 1.2.0 could not read it): US Census Bureau (2025), Statistics Canada (October 2026), Statistics Bureau of Japan (Census 2020), UK Office for National Statistics (mid-2025, England's 9 regions plus Scotland, Wales and Northern Ireland), Department of Statistics Malaysia (2023), Sri Lanka Department of Census and Statistics (Census 2024), Nepal National Statistics Office (Census 2021), Bangladesh Bureau of Statistics (Census 2022), Saudi GASTAT (Census 2022), Qatar PSA (Census 2020), Kuwait CSB and PACI (Census 2021), Oman NCSI (2023) and Bahrain iGA (Census 2020). Each table sits in `pipeline/seeds/world/` with its source on the first line, and the map credits it. The tables were checked against published national totals, except Malaysia's, where none was at hand; Kuwait leaves out 4,578 people with no governorate stated, and Bangladesh adds up to one more from rounding.
- Bangladesh, Nepal, Qatar and Bahrain use their current regions (8 divisions, 7 provinces, 8 municipalities, 4 governorates) from geoBoundaries, since Natural Earth still has the older ones.
- The United Arab Emirates stays as coming soon: no official population by emirate is published for all seven.
- The OpenStreetMap downloads now try IPv4 first; the first weekly run failed with "Network is unreachable" on every Geofabrik file. The job also checks it can reach Geofabrik before starting.
- A country with no ages by region is scored on people per pharmacy alone (1.2.0 could count a blank share aged 65 and over).

## 1.2.0
- 14 more countries, built the same way each week: Bangladesh, Sri Lanka, Nepal, the United Arab Emirates, Saudi Arabia, Qatar, Kuwait, Oman, Bahrain, Malaysia, Japan, the United Kingdom, the United States and Canada. Regions from Natural Earth (cut to India's official view of borders), population from Wikidata, pharmacies from OpenStreetMap (Geofabrik). Scored on people per pharmacy. A country whose population cannot be read that week is listed as coming soon instead of shown half empty.
- A country search replaces the country tabs: type a name ("sri", "uae", "uk"), pick from the list grouped by region, or tap India or a recent country under the box. The box at the top of the page also opens a country by name.
- All countries live in one list, `src/catalog.json`, shared by the map and the data build; the clickable outlines on the globe cover the new countries.
- The big OpenStreetMap downloads for these countries (about 20 GB) run in their own weekly job, `drishti osm` (Sunday night), which keeps only the pharmacies and starts a site rebuild when done. The site build itself stays at about 15 minutes and now shows its progress as it runs.

## 1.1.0
Ideas from the latest God's Eye View, made for the pharmacy map:
- Search: the box at the top now also takes a pincode, a district or state name, or coordinates ("21.70, 72.99" or a geo: link) and flies there. No geocoder and no key; questions still go to Ask the map.
- Share links: the address bar always holds the current view (state, district, pincode, Show by, Colour by, layers, Nearby, drawn area, map position), so a copied link reopens the same picture. A Copy link button sits in the new Tools section.
- Nearby: tap a spot, or use your location (it stays in the browser), to see government health centres, pharmacies and hospitals within 1 to 25 km, the nearest of each, the closest pincodes and the district's Kendra count.
- Draw an area: tap corners to draw any shape and see its area, people, Kendras, people per Kendra, health centres, dots inside and the districts it covers.
- Inspect view: with nothing selected, a summary of what is on screen, with the districts most and least in need.
- AI agent access: `llms.txt` on the site, and an MCP server (`drishti/mcp/`) so Claude, ChatGPT and other agents can query the same data with the same code.
- The data build also writes `data/pincodes.json`, a light index of every pincode's centre and totals.
- Latest tools: MapLibre GL 6 and Vite 8; builds run on Node 24.
- Synced with about 7,000 new God's Eye View commits from upstream (outside `drishti/`).

## 1.0.1
- Weekly refresh is sturdier: a failed download is tried again up to three times, and if a site is still down the build uses its last good copy instead of stopping.
- Builds run on Ubuntu 24.04 (pinned), since GitHub moved its default runner to Ubuntu 26.04 in November 2026.

## 1.0.0
- First major release: all of India with the official map, Singapore, New Zealand, Australia and Europe on one rotatable globe, a seamless country switch and clickable countries. Everything since 0.6.0 is listed below.

## 0.13.0
- Seamless country switch: the data fades off the globe, the globe turns to the next country, and the new page picks up from the same picture with no flash, then zooms in.
- Click or tap a country on the globe to open it. Each country has a marked dot and name; outlines light up on hover. Clicking a European country opens Europe on that country.
- The country tabs now sit at the top of the menu and stay put while switching; the highlight no longer slides in on every page load.
- Singapore: census tables write zero as a dash; these now read as 0, so population and access scores load.

## 0.12.0
- Singapore: data.gov.sg allows only a few requests a minute; the build now reuses the week's copy, spaces its requests and retries when told to wait.
- A round globe when zoomed out (MapLibre 5): drag to turn it, the rest of the world in grey.
- Country tabs with a sliding highlight replace the country list; switching countries flies across the globe.
- Europe: countries act like India's states. Show by Countries or Regions, or pick a country to see its regions.
- Softer colours: teal-green for well served, sand in the middle, coral red for underserved; calmer greys for land and sea.

## 0.11.0
- Singapore population now falls back to the Census 2020 table on data.gov.sg when SingStat's site turns the build away.
- Areas with people but no pharmacy on record now count as the least served, instead of having no score.
- Australia: 8 states and territories, ABS estimated resident population and ages, OpenStreetMap pharmacies.
- Europe: NUTS 2 regions (2024), Eurostat population and share aged 65+, and people per pharmacist by country.

## 0.10.0 (Phase 9)
- Country switch: India, Singapore, New Zealand. Other countries show regions coloured by an access score (people per pharmacy 60%, share aged 65 and over 40%), pharmacy dots, a ranking and details.
- Singapore: 55 planning areas, HSA retail pharmacies, SingStat residents (June 2026). New Zealand: 16 regions, Census 2023 population, OpenStreetMap pharmacies.

## 0.9.0
- Title card on the map, in the style of a news chart: where you are, a plain headline, one line of context. Each legend ends with its source.
- Fixed: the legend could show district colours while states or pincodes were on screen. Pincodes now have their own legend.
- Phones: smaller title card and bottom sheet, so more of the map shows.
- New `docs/HOW_THE_CODE_WORKS.md`: a plain tour of the code.
- Synced with 57 new God's Eye View commits from upstream (outside `drishti/`).

## 0.8.2
- Show by States, Districts or Pincodes. States get the same measures added up from their districts and a gap score among states.
- Menu button (three lines) instead of the word Panel; the panel is open by default.
- Top and bottom bars use the opposite shade (dark in light mode, light in dark mode) for contrast; teal and saffron accents.
- Legend reads Well served, Underserved, No data.

## 0.8.1
- Calmer panel: only switches that work right now are shown; everything not available yet is listed once under "Coming soon" at the bottom.
- Colours mean the same everywhere: green is better, red is worse, grey is no data. The legend says so.
- More space and rounded corners; the panel floats over the map on laptops and is a rounded bottom sheet on phones.

## 0.8.0 (Phase 8)
- Flat map of India with MapLibre GL instead of the CesiumJS globe: sharp on Retina and phone screens, pinch, trackpad, scroll and double-tap zoom; north stays up.
- Tap a state on the map to open it (same as picking it from the list); inside a state, tap a district for its details. A path at the top left (India / state / district) goes back.
- New look in the style of falakpatel.com: serif text, link blue, thin rules, light and dark mode (remembered on the device), monospace labels and numbers from God's Eye View.
- Map labels drawn sharp with Noto Sans; district names appear when you zoom in.

## 0.7.1
- CDSCO alerts reader fixed: the live page writes its links with single quotes, which the reader missed.
- OpenStreetMap pharmacies are shown but no longer scored: about 9,000 are mapped for all of India, too few to compare districts fairly.

## 0.7.0 (Phase 7)
- All of India: 776 districts, all 767 rows of the official Kendra table (17,990 Kendras), 2011 population for every district (new districts rebuilt from sub-districts), health centres, pincodes.
- The map of India as the Survey of India draws it, including all of Jammu and Kashmir, Ladakh and Arunachal Pradesh. Street-map tiles removed.
- State picker: rankings, dots and pincode areas per state. Gap score both across India and within the state.
- OpenStreetMap pharmacies and hospitals now come from Geofabrik's weekly India extract (Overpass turned our job away).
- Ask the map understands state names and "in India".
- CDSCO reader now reports what the alerts page returned when it finds no lists.

## 0.6.0 (Phase 6)
- Weekly refresh: the Pages workflow re-fetches every source on Mondays and redeploys. A manual "refresh" button is in the Actions tab.
- Design document for an opt-in stock-sharing layer (not built).

## 0.5.0 (Phase 5)
- "Ask the map" box: plain questions (rank districts, one district, compare, pincodes, medicine price) answered from local data by rules.
- Optional AI only when running locally with a key in `.env` (Ollama, free and local, or Gemini free tier). The live site never uses AI.

## 0.4.0 (Phase 4)
- CDSCO drug quality alerts as counts only (CDSCO's terms do not allow copying its lists): per month, per district of the maker's printed address, and per generic name, each linked to the official list. Spurious samples counted only at the reporting state. Map layer with a month timeline.
- NPPA ceiling price parser and medicine check: brand (from anukalpa) to generic, price cap and how many alert samples mention it.
- Drafted permission requests to CDSCO and to the Jan Aushadhi programme (PMBI).

## 0.3.0 (Phase 3)
- Per district: people per Kendra, Kendras per 1 lakh people, medicine outlets per 10,000 people, government health centres per Kendra.
- Gap score (0 to 100) showing where a new Jan Aushadhi or generic store would help most, explained in `docs/gap-score.md`. Map opens coloured by it, with a top-5 list.
- Each district lists up to five pincodes with health centres but no Kendra or mapped pharmacy.

## 0.2.0 (Phase 2)
- Data build (`pipeline/`): Gujarat districts (LGD), 2011 population rebuilt for today's districts, Jan Aushadhi Kendra counts (31 Dec 2025), government health centres (NIC), OpenStreetMap pharmacies and hospitals, pincode totals.
- Map layers: district colours with a choice of measure, pincode totals, dots for health centres, OSM pharmacies and hospitals, and Kendras when a store list is available.
- Click a district, pincode or dot for details. Bharuch checked: 15,51,019 people (2011), 14 Kendras.
- Offline data tests; the browser check now opens Bharuch and turns on every layer.

## 0.1.0 (Phase 1)
- Forked God's Eye View, kept its LICENSE and credit. Original files unchanged.
- New static app in `drishti/`: CesiumJS globe centred on India, no API keys, OpenStreetMap tiles.
- Phone layout (bottom sheet) and desktop layout (side panel). Credits line always visible.
- Headless browser check at 360 px and 1280 px. GitHub Pages workflow.

## 0.0.1 (Phase 0)
- Research report and first list of data sources.
