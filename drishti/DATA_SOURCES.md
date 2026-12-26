# Data sources

Every source used by aushadhi-drishti is listed here.

- **Last fetched:** each build writes the date it fetched every source, and any problem, to `data/meta.json` on the live site: https://falakpat3l.github.io/aushadhi-drishti/data/meta.json
- **Rule for all rows:** no personal data is stored or shown. Names and phone numbers of people are never kept.

## In use

| Source | URL | Licence / terms | Coverage | Last update at source | How fetched | Since |
|---|---|---|---|---|---|---|
| District boundaries (Local Government Directory, LGD) | https://github.com/yashveeeeeeer/india-geodata (release `admin/districts`, file `LGD_Districts.parquet`) | Republished as CC0 by india-geodata; original data by LGD, Ministry of Panchayati Raj | All India: 785 districts in the file, drawn as the Survey of India does (all of Jammu and Kashmir, Ladakh and Arunachal Pradesh). Nine Rajasthan districts merged back in Dec 2024 are drawn inside their parents, giving 776 | File dated 2024 | Downloaded by the build from GitHub, cached | Phase 2 (all India: Phase 7) |
| Population, Census 2011, by sub-district | Same repository, release `census/2011`, file `SubDistricts_2011.parquet` | CC0 (republished); original data by the Census of India | All India, 2011 | 2011 | Downloaded by the build. Each 2011 sub-district is placed in today's district by its shape; split sub-districts are shared by area (marked "partly estimated") | Phase 2 |
| Pincode areas | Same repository, release `postal/boundaries`, file `Datagov_Pincode_Boundaries.parquet` | CC0 (republished); original from data.gov.in (GODL-India) | All India: 19,312 pincode areas, served one state at a time | File dated 2024 | Downloaded by the build | Phase 2 |
| Government health centres (PHC, CHC, sub-centres, hospitals) | Same repository, release `healthcare/facilities`, file `INDIA_HEALTH_FACILITIES_NIC.geojson`; original: NIC HealthGIS https://healthgis.in | India Open Government Licence (GODL-India) | 25 states and UTs (148,000 centres incl. sub-centres). None in the file for Arunachal Pradesh, Chandigarh, Delhi, Himachal Pradesh, Jammu and Kashmir, Ladakh, Manipur, Meghalaya, Mizoram, Nagaland, Sikkim | 2023 to 2026 | Downloaded by the build. Name and type of each centre kept | Phase 2 |
| Jan Aushadhi Kendras, district counts | https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/feb/doc202626781301.pdf (annexure to a Rajya Sabha answer) | Official public document; cited | All India by district (17,990 Kendras, 767 districts) | As on 31 Dec 2025 | Seed table `pipeline/seeds/jak_district_counts.csv` (all 767 rows) read from the PDF and checked against its total; the build re-reads the PDF and replaces the table only if its rows add up to the stated total | Phase 2 |
| Pharmacies and hospitals in OpenStreetMap | https://download.geofabrik.de/asia/india.html (Geofabrik's free India extract) | ODbL 1.0; "© OpenStreetMap contributors"; share-alike on our derived files | All India; volunteer mapped, incomplete | Daily at source | Downloaded once a week (Monday refresh), cut down with the free osmium-tool, then the big file is deleted. Kept: position, kind, OSM id; hospital names. Pharmacy names are not kept. (Overpass was dropped: its robots rules turn away automated jobs) | Phase 7 |
| Geocoder (only for store addresses without a usable pincode) | https://nominatim.openstreetmap.org | Nominatim usage policy: at most 1 request a second, app named in every request, results cached | n/a | Live | Cached between runs, single thread | Phase 2 |
| CDSCO not-of-standard-quality and spurious drug alerts (monthly lists, up to July 2025) | https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/ | Government website. Its copyright policy says its content may not be reproduced, in part or in full, without permission. So the site publishes **counts only** (per month, per district or reporting state, per generic name), never product, batch, maker or result text, and every count links to the official CDSCO list | All India, monthly; last 36 months kept | Monthly | Alerts page read weekly; each monthly PDF downloaded once (2 seconds apart), read to count rows, and kept only in the private build cache | Phase 4 |
| Brand to generic mapping | https://github.com/falakpat3l/anukalpa (`docs/data/IN.json`) | India list: C-DAC / NRCeS Drug Information Service Bundle, CC BY 4.0, plus brands.csv by Falak Patel | About 93,000 Indian brands | When anukalpa is rebuilt | Downloaded weekly from GitHub; copied to the site for the medicine search | Phase 4 |
| India's outline (background map) | Survey of India boundary, via https://github.com/datameet/maps and india-geodata (`data/survey-of-india/india-boundary`) | CC BY 4.0 | India as the Government of India shows it | 2024 | `pipeline/basemap.py`, output committed in `public/basemap/` | Phase 7 |
| Neighbouring countries, city names | Natural Earth, India point of view (`ne_10m_admin_0_countries_ind`, `ne_50m_populated_places_simple`), via https://github.com/nvkelso/natural-earth-vector | Public domain | Region around India; India's Survey of India outline is cut out of every neighbour | v5.1 | `pipeline/basemap.py` | Phase 7 |
| Map engine: MapLibre GL JS 6 | https://maplibre.org | BSD-3-Clause. No API key | n/a | n/a | npm package | Phase 8 (CesiumJS before) |
| Map label font: Noto Sans (Regular, Medium, Italic glyphs) | https://github.com/protomaps/basemaps-assets | SIL Open Font License | Latin letters | n/a | Copied into `public/fonts/` | Phase 8 |
| Font: JetBrains Mono | https://fontsource.org | SIL Open Font License | n/a | n/a | npm package, served from the site itself. Other text uses the device font | Phase 1 |
| Map code base | https://github.com/bilawalsidhu/gods-eye-view | MIT (code only). Its bundled data is not used by this app | n/a | n/a | GitHub fork; original files kept unchanged outside `drishti/` | Phase 1 |

## Other countries (Phase 9)

| Source | URL | Licence / terms | Coverage | How fetched |
|---|---|---|---|---|
| Singapore planning areas (URA Master Plan 2019) | https://data.gov.sg/datasets/d_4765db0e87b9c86336792efe8a1f7a66/view | Singapore Open Data Licence v1.0 | 55 planning areas | data.gov.sg download link, weekly |
| Singapore retail pharmacies (HSA) | https://data.gov.sg/datasets/d_bb92615f43de22933e4479558b1f6c36/view | Singapore Open Data Licence v1.0 | About 250 retail pharmacies (company names only; the licensed-pharmacy list with pharmacist names is not used) | weekly |
| Singapore residents by planning area and age (June 2026) | https://www.singstat.gov.sg/find-data/explore-data-themes/population/geographic-distribution/latest-news-data | SingStat terms: free reuse with source | All planning areas | CSV in a zip, weekly |
| New Zealand population by region and age (Census 2023) | https://figure.nz/table/MMRyjOwoiupNd0JF (Stats NZ data) | CC BY 4.0 | 16 regions | CSV, weekly; seed table if it fails |
| New Zealand regions | Natural Earth admin-1 (`ne_10m_admin_1_states_provinces`) | Public domain | 16 regions | GitHub |
| New Zealand pharmacies | https://download.geofabrik.de/australia-oceania/new-zealand.html | ODbL 1.0 | Volunteer mapped, a floor | Monday refresh, osmium |
| Australia population by state and age | https://data.api.abs.gov.au (dataflow ERP_Q) | CC BY 4.0 (ABS) | 8 states and territories, latest quarter | ABS Data API, CSV, weekly |
| Australia states | Natural Earth admin-1 | Public domain | States and territories | GitHub |
| Australia pharmacies | https://download.geofabrik.de/australia-oceania/australia.html | ODbL 1.0 | Volunteer mapped, a floor | Monday refresh, osmium |
| Europe regions (NUTS 2, 2024) | https://gisco-services.ec.europa.eu/distribution/v2/nuts/ | Free reuse with credit: "© EuroGeographics for the administrative boundaries" | EU, EFTA and candidate countries (mainland and islands; overseas regions left out) | GeoJSON, weekly |
| Europe population and people aged 65+ by NUTS 2 | Eurostat `demo_r_pjanaggr3` | Eurostat reuse policy (free, with credit) | 1 January, latest year | SDMX-CSV, weekly |
| Europe pharmacists | Eurostat `hlth_rs_prs1` (inhabitants per pharmacist, practising where available) | Eurostat reuse policy | By country only | SDMX-CSV, weekly |

## Other countries (Phase 11, the "standard" countries in `src/catalog.json`)

Bangladesh, Sri Lanka, Nepal, United Arab Emirates, Saudi Arabia, Qatar, Kuwait, Oman, Bahrain, Malaysia, Japan, United Kingdom, United States (48 states and DC) and Canada.

| Source | URL | Licence / terms | Coverage | How fetched |
|---|---|---|---|---|
| Regions | Natural Earth admin-1 (`ne_10m_admin_1_states_provinces`), via https://github.com/nvkelso/natural-earth-vector | Public domain | First-level regions; each is cut to the country's outline in Natural Earth's India point of view, so no region crosses India's official border | GitHub |
| Population by region | Each country's own statistics office: US Census Bureau (Vintage 2025 state estimates), Statistics Canada (table 17-10-0009-01), Statistics Bureau of Japan (Census 2020), UK ONS (mid-2025, via Nomis), DOSM Malaysia (data.gov.my, 2023), DCS Sri Lanka (Census 2024), Nepal NSO (Census 2021, read from Wikipedia's copy of the official table), BBS Bangladesh (Census 2022, adjusted), Saudi GASTAT (Census 2022), Qatar PSA (Census 2020), Kuwait CSB and PACI (Census 2021), Oman NCSI (2023), Bahrain iGA (Census 2020). The Gulf tables were read as reproduced by the Gulf Labour Markets and Migration programme (gulfmigration.grc.net), which republishes the offices' own tables | Official statistics, cited | One table per country in `pipeline/seeds/world/<code>.csv`, its source on the first line, checked against the published national total (except Malaysia). Updated by hand when the office publishes a new release (yearly, or after a census) | Read once from the office's site or open data service; kept in the repo. The UAE has no table yet (no official figures for all seven emirates) and is listed as coming soon |
| China: population, ages, pharmacies | National Bureau of Statistics of China, Seventh National Population Census communiques No. 3 and No. 5 (stats.gov.cn); National Medical Products Administration, Drug Regulation Statistics 2024, Table 13 (nmpa.gov.cn) | Official statistics, cited | 31 provinces; population and share aged 65+ at 1 November 2020; licensed retail pharmacies (chain stores plus single stores) at the end of 2024 | Kept in `pipeline/seeds/world/cn.csv`; checked against the census total and the NMPA national total (683,666). No OpenStreetMap dots for China |
| Current regions (Bangladesh, Nepal, Qatar, Bahrain) | geoBoundaries gbOpen ADM1, https://www.geoboundaries.org | CC BY 4.0 | Regions created after Natural Earth was drawn; cut to the same India point of view outline | Kept in the repo as `pipeline/seeds/world/<code>_regions.geojson` (simplified) |
| Pharmacies | Geofabrik extracts of OpenStreetMap, https://download.geofabrik.de (the Gulf states share one extract; the US uses its five regional extracts) | ODbL 1.0 | Volunteer mapped, a floor | Weekly job `drishti osm` (Sunday night, `.github/workflows/drishti-osm.yml`), osmium; positions only. The site build reads the saved lists |

## Every other country (from version 2.0.0)

| Source | URL | Licence / terms | Coverage | How fetched |
|---|---|---|---|---|
| Population and ages, 1 km grid | https://www.worldpop.org (release R2025A, 2025: all people, and six age groups from 65 up) | CC BY 4.0 | Whole world. Modelled estimates, not a census | Monthly job `drishti atlas`; added up by region, then scaled so each country matches the UN total. Seven very small places differ too much from the UN figure to be scaled and keep WorldPop's own |
| Country totals | https://data.worldbank.org/indicator/SP.POP.TOTL (from UN World Population Prospects) | CC BY 4.0 | All countries | Same job |
| Pharmacies, hospitals, clinics | https://overturemaps.org (Places, latest monthly release) | CDLA Permissive 2.0 and similar open licences; credit Overture Maps Foundation | Whole world, very uneven: good in Europe, the Americas and Japan, thin in much of Africa and Asia | Same job. Kept: position, kind, name. Only listings Overture is at least 60% sure of. Listings of the same shop within 150 m count once. In Europe drugstores are left out, since they do not sell medicines the way pharmacies do. A large hospital can have several listings |
| States, provinces, districts | Natural Earth `ne_10m_admin_1_states_provinces` | Public domain | Whole world; some recent boundary reforms are not in it | Same job. India's Survey of India outline is cut out of every neighbour |
| Health workers, beds, cover, spending, life expectancy | https://www.who.int/data/gho (Global Health Observatory, OData service) | WHO terms: free to reuse for public health with credit | About 190 countries; the latest year each has reported | Weekly site build, kept for 30 days |

## World trade (from version 1.4.0)

| What | Source | Licence / terms | Used for | How it is read |
|---|---|---|---|---|
| Ships through 28 sea routes and at ports | IMF PortWatch, https://portwatch.imf.org | IMF terms for data: free to use, copy and publish with credit to the IMF, and changes must be stated. Commercial reuse needs permission (copyright@imf.org) | Ships a day, by month and in the last four weeks against the same weeks a year before; port calls | Weekly, from PortWatch's public data service, asking for averages and totals (a few small requests, no bulk copy). Counts come from ships' own position signals, so ships that switch them off are missed; tonnes are PortWatch estimates |
| Global Supply Chain Pressure Index | Federal Reserve Bank of New York, https://www.newyorkfed.org/research/policy/gscpi | New York Fed terms of use: may be copied and distributed with the source named; not an official estimate | One line since 2019 (0 is normal) | Weekly check of the published file; updated monthly |
| Medicine trade between countries | UN Comtrade, https://comtradeplus.un.org | UN Comtrade terms: free visualisation applications may show the data with the source named ("Source: UN Comtrade"); a copy of the full database may not be passed on | Product group HS 30 (medicines, vaccines, blood products, dressings), as each country reports it, for the last three full years. Sellers use export reports, buyers use import reports, so the two never match exactly. Bulk drug ingredients (HS 29) are not in this group | Once a month from the free public service (about 100 small requests, 5 seconds apart). A checked copy is kept in `pipeline/seeds/trade/medicines.json` for when the service does not answer |
| Company results (US filers) | US Securities and Exchange Commission, EDGAR company facts, https://data.sec.gov | Free to access and reuse | Sales, net profit and research spending by quarter | Weekly, one request per company, with a contact in the request as the SEC asks. The last quarter of a year is the year minus nine months. The SEC refused GitHub's machines on 25 December 2026, so a checked copy is kept in `pipeline/seeds/trade/filings.json` and used, with its date, whenever that happens |
| Company results (others) | Each company's own report or release; for the six Indian companies, news reports of the results, because the filings could not be read automatically | Facts, cited with a link in each row | Latest quarter and the same quarter a year before | By hand, `pipeline/seeds/trade/results.csv`, read 25 December 2026. To be updated each quarter |
| Exchange rates | US Treasury, Reporting Rates of Exchange | US government data, public domain | Turning other currencies into dollars at the quarter's end | Weekly |
| Logistics score, containers, air cargo | World Bank, World Development Indicators (LP.LPI.OVRL.XQ, IS.SHP.GOOD.TU, IS.AIR.GOOD.MT.K1) | CC BY 4.0 | Comparing countries | Weekly; the latest year for each country is shown (the score is from 2022 for most) |
| Country shapes | Survey of India for India, Natural Earth (India point of view) for the rest | CC BY 4.0; public domain | The World trade map | `pipeline/trademap.py`, kept in the repo |
| Sea lanes, for the likely way of each medicine flow | https://github.com/genthalili/searoute-py | Apache 2.0; the lane network goes back to Oak Ridge National Laboratory and Eurostat | Whole world. An estimate: the usual shortest way between main container ports, not tracked shipments; the share that flew is not known | Python package, no download at build time |

## Planned

| Source | URL | Licence / terms | Note |
|---|---|---|---|
| Jan Aushadhi store list (store code, address, pincode) | https://janaushadhi.gov.in | Its copyright policy asks for permission by email before its material is reproduced. The list also holds owner names, which are personal data and would never be kept | Waiting for permission; request drafted in `docs/permission-requests.md`. Until then only official district counts are used |
| CDSCO public NSQ portal (alerts from Aug 2025 on) | https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug | Same CDSCO copyright policy as above | Monthly lists moved here in Aug 2025 (330 rows shown for one month in Oct 2026). The site has no download or open data feed, so it is not read automatically. Only counts would ever be used; permission request drafted in `docs/permission-requests.md` |
| NPPA ceiling prices | https://www.nppaindia.nic.in | Price orders are published in the Gazette of India; Indian copyright law (Copyright Act 1957, section 52(1)(q)) allows reproducing Gazette matter. Cite S.O. number and date (latest yearly revision: S.O. 1581(E), 25 Mar 2026, in force 1 Apr 2026) | Parser ready (`pipeline/sources/nppa.py`). The NPPA site could not be reached from our test machines in Oct 2026, so the consolidated list URL is still to be confirmed |

## Not used, and why

| Source | Reason |
|---|---|
| CEPII BACI (medicine trade) | Openly licensed, but the site refuses automated downloads from GitHub, so UN Comtrade is used directly |
| Gujarat XLN licence portal (xln.gujarat.gov.in) | Blocks automated access in its robots rules; no public list found. Licensed outlets in Gujarat can only be described with published state totals |
| Google Maps and Google geocoding | Terms do not allow storing or reusing the data |
| Pharmarack, AIOCD AWACS | Private, paid data |
| DVDMS / e-Aushadhi dashboard | Login only, for government officials |
| TeleGeography cables and other God's Eye View bundled data | Not used by this app (still present, unchanged, in the original folders); cable data is non-commercial |

## Known limits

- **New districts without boundaries:** Vav-Tharad (Gujarat), Maihar, Mauganj, Pandhurna (Madhya Pradesh). Their Kendras are counted in the parent district, and the map says so.
- **No street-map tiles:** the common free tiles draw India's borders the international way, so the background map is drawn from the Survey of India outline instead.
- **Population is from 2011.** Census 2027 counts people in February 2027; the numbers will be swapped when published.
- **OpenStreetMap** misses many shops, so pharmacy counts from it are a floor, not a full count.
- **Not legal advice.** The licence notes above are our reading of each site's published terms. Ask the source when in doubt.
