// Starts the MCP server on the local data build and calls each tool once:
//   DRISHTI_DATA=../public/data node --test test.mjs   (run python pipeline/build.py first)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const data = process.env.DRISHTI_DATA || new URL('../public/data/', import.meta.url).pathname;

test('every tool answers from the data', async () => {
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [new URL('./server.mjs', import.meta.url).pathname], env: { ...process.env, DRISHTI_DATA: data } }));
  const call = async (name, args = {}) => JSON.parse((await client.callTool({ name, arguments: args })).content[0].text);
  const names = (await client.listTools()).tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['area_summary', 'data_sources', 'find_place', 'india_overview', 'nearby', 'rank_districts']);
  const o = await call('india_overview');
  assert.ok(o.india.districts > 700);
  const pin = await call('find_place', { query: '392001' });
  assert.equal(pin.district.name, 'Bharuch');
  const d = await call('find_place', { query: 'Bharuch' });
  assert.equal(d.matches[0].pop2011, 1551019);
  const r = await call('rank_districts', { measure: 'kendras_per_lakh', order: 'asc', state: 'Gujarat', limit: 3 });
  assert.equal(r.districts[0].name, 'Dohad');
  const n = await call('nearby', { lat: 21.7, lon: 72.99, radius_km: 10 });
  assert.ok(n.kinds.gov.count > 0);
  const a = await call('area_summary', { corners: [[72.9, 21.6], [73.1, 21.6], [73.1, 21.8], [72.9, 21.8]] });
  assert.equal(a.districts[0].name, 'Bharuch');
  await client.close();
});
