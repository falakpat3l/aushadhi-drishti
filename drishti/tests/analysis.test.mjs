// Tests for src/analysis.js (Search, Nearby, Inspect, Draw an area): node --test tests/analysis.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { km, inside, areaKm2, polygonFrom, readPlace, nearby, areaSummary, viewSummary, circle } from '../src/analysis.js';

const square = polygonFrom([[72, 21], [73, 21], [73, 22], [72, 22]]);
const feat = (lgd, name, ring, props = {}) => ({
  type: 'Feature',
  properties: { lgd, name, state: 'Gujarat', pop2011: 1000000, jak_official: 10, phc: 5, chc: 2, hospital_gov: 1, gap_score: 50, label: ring[0], ...props },
  geometry: polygonFrom(ring),
});
const west = feat(1, 'West', [[72, 21], [72.5, 21], [72.5, 22], [72, 22]], { gap_score: 80, label: [72.25, 21.5] });
const east = feat(2, 'East', [[72.5, 21], [73, 21], [73, 22], [72.5, 22]], { gap_score: 20, label: [72.75, 21.5] });

test('distance and area', () => {
  assert.ok(Math.abs(km([72.8311, 21.1702], [72.9933, 21.7051]) - 61.9) < 1.5); // Surat to Bharuch
  const a = areaKm2(square);
  assert.ok(a > 11000 && a < 12500, `area ${a}`);
  assert.ok(inside([72.5, 21.5], square));
  assert.ok(!inside([74, 21.5], square));
  assert.ok(Math.abs(areaKm2(circle([72.5, 21.5], 10)) - Math.PI * 100) < 5);
});

test('search reads coordinates, pincodes, states and districts', () => {
  const ctx = { districts: [{ lgd: 7, name: 'Bharuch', state: 'Gujarat' }, { lgd: 8, name: 'Ahmadabad', state: 'Gujarat' }], states: [{ name: 'Gujarat', slug: 'gujarat' }] };
  assert.deepEqual(readPlace('21.7051, 72.9959', ctx).kind, 'point');
  assert.equal(readPlace('geo:21.7,72.99', ctx).lat, 21.7);
  assert.equal(readPlace('392001', ctx).pincode, '392001');
  assert.equal(readPlace('Gujarat', ctx).slug, 'gujarat');
  assert.equal(readPlace('bharuch district', ctx).lgd, 7);
  assert.equal(readPlace('Ahmedabad', ctx).lgd, 8);
  assert.equal(readPlace('which districts need a store', ctx), null);
});

test('nearby counts and finds the nearest', () => {
  const points = [{ fields: { gov: ['lon', 'lat', 'type', 'name'] }, gov: [[72.51, 21.5, 'PHC', 'Near'], [72.9, 21.9, 'CHC', 'Far']] }];
  const pins = [{ pincode: '392001', office: 'Bharuch HO', lon: 72.51, lat: 21.5 }];
  const r = nearby([72.49, 21.5], 5, { points, pins, features: [west, east] });
  assert.equal(r.kinds.gov.count, 1);
  assert.equal(r.kinds.gov.nearest.name, 'Near');
  assert.equal(r.pincode_count, 1);
  assert.equal(r.district.name, 'West');
  const far = nearby([72.5, 21.5], 1, { points });
  assert.equal(far.kinds.gov.count, 0);
  assert.equal(far.kinds.gov.nearest.name, 'Near'); // still says where the nearest one is
});

test('area summary shares district numbers by area', () => {
  const half = polygonFrom([[72, 21], [72.5, 21], [72.5, 22], [72, 22]]);
  const r = areaSummary(half, { features: [west, east], points: [], pins: [] });
  assert.ok(Math.abs(r.population_2011_est - 1000000) < 30000, `pop ${r.population_2011_est}`);
  assert.equal(r.districts[0].name, 'West');
  const whole = areaSummary(square, { features: [west, east] });
  assert.ok(Math.abs(whole.population_2011_est - 2000000) < 40000);
  assert.ok(Math.abs(whole.kendras_est - 20) <= 1);
});

test('view summary', () => {
  const v = viewSummary([72, 21, 72.6, 22], [west, east]);
  assert.equal(v.districts, 1);
  assert.equal(v.most_in_need[0].name, 'West');
});
