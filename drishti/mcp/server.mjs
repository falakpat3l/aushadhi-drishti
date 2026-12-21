#!/usr/bin/env node
// aushadhi-drishti MCP server: lets AI agents (Claude, ChatGPT, Gemini and other
// MCP clients) ask the same open data the map shows. It reads the public data
// files of the live map, or a local build, and answers with the same code the
// map uses (src/analysis.js), so the numbers match what people see.
//
// Run:   node drishti/mcp/server.mjs   (after npm install in drishti/mcp)
// Data:  DRISHTI_DATA=<folder or URL>     (default: the live map's data)
// Only public, aggregate data. Information only, not for treatment decisions.
import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readPlace, nearby, areaSummary, polygonFrom, pincodeRows, bboxOf, circle } from '../src/analysis.js';
import { rank, measureLabel } from '../src/askRules.js';

const SITE = 'https://falakpatel.com/aushadhi-drishti/';
const BASE = (process.env.DRISHTI_DATA || `${SITE}data/`).replace(/\/?$/, '/');
const cache = new Map();

export function load(path) {
  if (!cache.has(path)) {
    const p = /^https?:/.test(BASE)
      ? fetch(BASE + path, { headers: { 'User-Agent': 'aushadhi-drishti-mcp' } }).then((r) => {
          if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
          return r.json();
        })
      : readFile(new URL(path, `file://${BASE.startsWith('/') ? '' : `${process.cwd()}/`}${BASE}`)).then((b) => JSON.parse(b));
    cache.set(path, p.catch((e) => (cache.delete(path), Promise.reject(e))));
  }
  return cache.get(path);
}

const meta = () => load('meta.json');
const districtFeatures = async () => (await load('districts.geojson')).features;
const pins = async () => pincodeRows(await load('pincodes.json').catch(() => ({ rows: [] })));
async function pointsFor(box) {
  const m = await meta();
  const hit = m.states.filter((s) => s.bbox[0] <= box[2] && box[0] <= s.bbox[2] && s.bbox[1] <= box[3] && box[1] <= s.bbox[3] && Object.values(s.counts).some((c) => c > 0));
  return (await Promise.all(hit.map((s) => load(`states/${s.slug}/points.json`).catch(() => null)))).filter(Boolean);
}

// The district numbers worth sending (no shapes).
const KEEP = ['lgd', 'name', 'state', 'pop2011', 'jak_official', 'jak_as_on', 'kendras_per_lakh', 'people_per_kendra', 'osm_pharmacy', 'osm_hospital',
  'outlets_per_10k', 'phc', 'chc', 'hospital_gov', 'subcentre', 'centres_per_kendra', 'gap_score', 'gap_rank', 'gap_score_state', 'gap_rank_state', 'pincode_hints', 'notes'];
const slimDistrict = (p) => ({ ...Object.fromEntries(KEEP.filter((k) => p[k] != null).map((k) => [k, p[k]])), map: `${SITE}?state=${p.slug}&district=${p.lgd}` });
const json = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 1) }] });
const NOTE = 'Public data only: Kendra counts (PMBJP/PIB), Census 2011 population, NIC health centres, OpenStreetMap. OpenStreetMap misses many shops, so its counts are a floor. Information only, not for treatment decisions.';

const MEASURES = ['gap_score', 'kendras_per_lakh', 'jak_official', 'people_per_kendra', 'outlets_per_10k', 'osm_pharmacy', 'centres_per_kendra', 'gov_centres', 'pop2011'];

export function buildServer() {
  const server = new McpServer({ name: 'aushadhi-drishti', version: '1.0.0' }, {
    instructions: `Open data on access to medicines in India by state, district and pincode: Jan Aushadhi Kendras (government generic medicine stores), population, government health centres and mapped pharmacies, plus a gap score (0 well served, 100 most in need of a new generic store). ${NOTE}`,
  });

  server.registerTool('india_overview', {
    title: 'India overview',
    description: 'Totals for India and every state or union territory: districts, population (2011), Jan Aushadhi Kendras, and when the data was built.',
    inputSchema: {},
  }, async () => {
    const m = await meta();
    return json({ built: m.built, india: m.india, states: m.states.map((s) => ({ name: s.name, slug: s.slug, districts: s.districts, pop2011: s.pop2011, kendras: s.jak, people_per_kendra: s.jak ? Math.round(s.pop2011 / s.jak) : null, map: `${SITE}?state=${s.slug}` })), note: NOTE });
  });

  server.registerTool('find_place', {
    title: 'Find a place',
    description: 'Look up a pincode, a district, a state or "lat, lon" coordinates in India and return its numbers. Use this first to turn a name into data.',
    inputSchema: { query: z.string().describe('For example "392001", "Bharuch", "Gujarat" or "21.70, 72.99"') },
  }, async ({ query }) => {
    const [m, feats] = await Promise.all([meta(), districtFeatures()]);
    const place = readPlace(query, { districts: feats.map((f) => f.properties), states: m.states });
    if (!place) return json({ found: false, hint: 'Try a 6-digit pincode, an official district or state name, or "lat, lon".' });
    if (place.kind === 'state') {
      const s = m.states.find((x) => x.slug === place.slug);
      const ds = feats.map((f) => f.properties).filter((p) => p.state === s.name);
      return json({ kind: 'state', ...s, most_in_need: rank(ds, 'gap_score', 'desc', 5, s.name), map: `${SITE}?state=${s.slug}`, note: NOTE });
    }
    if (place.kind === 'district') {
      const all = [place.lgd, ...place.others].map((lgd) => feats.find((f) => f.properties.lgd === lgd).properties);
      return json({ kind: 'district', matches: all.map(slimDistrict), note: NOTE });
    }
    if (place.kind === 'pincode') {
      const p = (await pins()).find((x) => x.pincode === place.pincode);
      if (!p) return json({ found: false, hint: `Pincode ${place.pincode} is not in the boundaries this map uses.` });
      const d = feats.find((f) => f.properties.lgd === p.district_lgd);
      return json({ kind: 'pincode', ...p, district: d ? slimDistrict(d.properties) : null, map: `${SITE}?state=${p.state}&pin=${p.pincode}`, note: NOTE });
    }
    const r = nearby([place.lon, place.lat], 5, { features: feats });
    return json({ kind: 'point', lat: place.lat, lon: place.lon, district: r.district ? slimDistrict(r.district) : null, map: `${SITE}?near=${place.lon},${place.lat},5` });
  });

  server.registerTool('rank_districts', {
    title: 'Rank districts',
    description: 'Districts in India, or in one state, ranked by a measure. gap_score: 0 well served, 100 most in need of a new generic medicine store.',
    inputSchema: {
      measure: z.enum(MEASURES).default('gap_score'),
      order: z.enum(['desc', 'asc']).default('desc').describe('desc = highest first'),
      state: z.string().optional().describe('Official state or UT name, e.g. "Gujarat"'),
      limit: z.number().int().min(1).max(50).default(10),
    },
  }, async ({ measure, order, state, limit }) => {
    const feats = await districtFeatures();
    const all = feats.map((f) => f.properties);
    const st = state ? all.find((d) => d.state.toLowerCase() === state.toLowerCase())?.state : null;
    if (state && !st) return json({ error: `No state called ${state}. Call india_overview for the names.` });
    return json({ measure, label: measureLabel(measure), state: st || 'India', districts: rank(all, measure, order, limit, st), note: NOTE });
  });

  server.registerTool('nearby', {
    title: 'What is near a point',
    description: 'Government health centres, pharmacies and hospitals within a radius of a point, with the nearest of each, the district it is in, and the pincodes around it.',
    inputSchema: { lat: z.number().min(5).max(38), lon: z.number().min(67).max(98), radius_km: z.number().min(0.5).max(50).default(5) },
  }, async ({ lat, lon, radius_km }) => {
    const pt = [lon, lat];
    const [feats, pinList, points] = await Promise.all([districtFeatures(), pins(), pointsFor(bboxOf(circle(pt, radius_km)))]);
    const r = nearby(pt, radius_km, { features: feats, pins: pinList, points });
    return json({ ...r, district: r.district ? slimDistrict(r.district) : null, map: `${SITE}?near=${lon},${lat},${radius_km}`, note: NOTE });
  });

  server.registerTool('area_summary', {
    title: 'Totals for an area',
    description: 'People, Jan Aushadhi Kendras, health centres and pharmacies inside a polygon. District numbers are shared out by area, so they are estimates; points are counted exactly.',
    inputSchema: { corners: z.array(z.tuple([z.number(), z.number()])).min(3).max(200).describe('[[lon, lat], ...] corners of the area, in order') },
  }, async ({ corners }) => {
    const shape = polygonFrom(corners);
    const [feats, pinList, points] = await Promise.all([districtFeatures(), pins(), pointsFor(bboxOf(shape))]);
    const r = areaSummary(shape, { features: feats, pins: pinList, points });
    return json({ ...r, map: `${SITE}?area=${corners.map((c) => c.join(',')).join(';')}`, note: NOTE });
  });

  server.registerTool('data_sources', {
    title: 'Data sources',
    description: 'Which open sources went into the current build, whether each worked, and when.',
    inputSchema: {},
  }, async () => {
    const m = await meta();
    return json({ built: m.built, sources: m.sources, details: 'https://github.com/falakpat3l/aushadhi-drishti/blob/main/drishti/DATA_SOURCES.md' });
  });

  return server;
}

// Start on stdio when run directly.
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('server.mjs') || process.argv[1]?.endsWith('aushadhi-drishti-mcp')) {
  const server = buildServer();
  await server.connect(new StdioServerTransport());
}
