// Moving arrows: medicine on its way from seller to buyer. The arrows are
// drawn on their own clear sheet over the globe, so the map itself stays
// still and only has to be drawn again when you move it.
import { calm, isPhone } from './fly.js';

const RAD = Math.PI / 180;
const vec = ([x, y]) => [Math.sin(x * RAD) * Math.cos(y * RAD), Math.sin(y * RAD), Math.cos(x * RAD) * Math.cos(y * RAD)]; // the way MapLibre's globe turns
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const mix = (a, b, f) => unit([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
const gap = (a, b) => 2 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));

// Corners rounded off and long stretches split up, so a path bends with the globe.
export function smooth(points) {
  let p = points.map(vec).filter((v, i, all) => !i || gap(v, all[i - 1]) > 1e-5);
  for (let round = 0; round < 2 && p.length > 2; round += 1) {
    const next = [p[0]];
    for (let i = 0; i < p.length - 1; i += 1) {
      const wide = gap(p[i], p[i + 1]);
      const cut = Math.min(0.25, 0.05 / Math.max(wide, 1e-6)); // round corners, but not whole oceans
      if (i) next.push(mix(p[i], p[i + 1], cut));
      if (i < p.length - 2) next.push(mix(p[i], p[i + 1], 1 - cut));
    }
    next.push(p.at(-1));
    p = next;
  }
  const out = [p[0]];
  for (let i = 1; i < p.length; i += 1) {
    const n = Math.ceil(gap(p[i - 1], p[i]) / 0.045);
    for (let s = 1; s <= n; s += 1) out.push(mix(p[i - 1], p[i], s / n));
  }
  return out;
}
// The same path as longitude and latitude, for the still line under the arrows.
export function lngLat(path) {
  let last = null;
  return path.map((v) => {
    let x = Math.atan2(v[0], v[2]) / RAD;
    if (last != null) x += 360 * Math.round((last - x) / 360); // do not jump at the date line
    last = x;
    return [Math.round(x * 1000) / 1000, Math.round((Math.asin(v[1]) / RAD) * 1000) / 1000];
  });
}

const VERTEX = `#version 300 es
uniform mat4 u_globe; uniform vec4 u_edge; uniform vec2 u_size; uniform float u_dpr;
in vec2 a_corner; in vec3 a_at; in vec3 a_next; in vec4 a_look;
out vec2 v_uv; out float v_way; out float v_alpha;
void main() {
  vec4 p = u_globe * vec4(a_at, 1.0), q = u_globe * vec4(a_next, 1.0);
  vec2 dir = (q.xy / q.w - p.xy / p.w) * u_size;
  float len = length(dir);
  dir = len > 0.0001 ? dir / len : vec2(1.0, 0.0);
  vec2 right = vec2(dir.y, -dir.x);
  vec2 px = (dir * a_corner.x + right * a_corner.y) * a_look.y * u_dpr + right * a_look.z * u_dpr;
  gl_Position = vec4(p.xy / p.w + px / u_size * 2.0, 0.0, 1.0);
  v_uv = a_corner; v_way = a_look.x;
  // Fades out just before the far side of the globe, instead of popping.
  v_alpha = a_look.w * smoothstep(0.0, 0.06, dot(a_at, u_edge.xyz) + u_edge.w);
  if (v_alpha <= 0.0) gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 u_from; uniform vec3 u_to; uniform vec3 u_rim;
in vec2 v_uv; in float v_way; in float v_alpha; out vec4 color;
void main() {
  float x = v_uv.x, y = abs(v_uv.y);
  // A pointed head with a notch at the back, and a tail that fades away.
  float head = max(y - (1.0 - x) * 0.42, -(x + 0.62 - y * 0.55)) ;
  float tail = max(max(y - 0.13, x + 0.2), -(x + 2.4));
  float soft = fwidth(v_uv.y) * 1.1 + 0.01;
  float h = 1.0 - smoothstep(-soft, soft, head);
  float t = (1.0 - smoothstep(-soft, soft, tail)) * smoothstep(-2.4, -0.2, x) * 0.75;
  float rim = (1.0 - smoothstep(0.0, 0.2, head)) * 0.65;
  vec3 tone = mix(u_from, u_to, smoothstep(0.12, 0.88, v_way));
  float a = max(h, t);
  float all = max(a, rim * (1.0 - a));
  color = vec4(mix(u_rim, tone, a / max(all, 0.001)), 1.0) * all * v_alpha;
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// map: the globe. id: a name for its (empty) layer, which hands over the camera.
export function createFlow(map, id) {
  const sheet = document.createElement('canvas');
  sheet.className = 'flow-sheet';
  sheet.setAttribute('aria-hidden', 'true');
  map.getCanvasContainer().append(sheet);
  const gl = sheet.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  let camera = null, routes = [], tone = null, on = true, gone = false, clock = 0, last = 0, frame = 0;
  let room = new Float32Array(0);
  if (!gl) {
    sheet.remove(); // very old device: the still lines remain
    return { set() {}, colors() {}, show() {}, state: () => ({ arrows: 0 }), layer: null };
  }
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Arrows: ${gl.getProgramInfoLog(program)}`);
  const where = Object.fromEntries(['u_globe', 'u_edge', 'u_size', 'u_dpr', 'u_from', 'u_to', 'u_rim'].map((n) => [n, gl.getUniformLocation(program, n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-2.5, -1, 1.15, -1, -2.5, 1, 1.15, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a_corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const moving = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, moving);
  [['a_at', 3, 0], ['a_next', 3, 12], ['a_look', 4, 24]].forEach(([n, size, from]) => {
    const a = gl.getAttribLocation(program, n);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, size, gl.FLOAT, false, 40, from);
    gl.vertexAttribDivisor(a, 1);
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let count = 0;
  function draw(now) {
    if (gone || !camera) return;
    const step = Math.min(0.1, (now - last) / 1000);
    last = now;
    const real = map.getCanvas();
    if (sheet.width !== real.width || sheet.height !== real.height) {
      sheet.width = real.width;
      sheet.height = real.height;
      sheet.style.width = real.style.width;
      sheet.style.height = real.style.height;
    }
    gl.viewport(0, 0, sheet.width, sheet.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    count = 0;
    if (!on || !routes.length || !tone) return;
    const zoom = map.getZoom();
    const radius = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos(map.getCenter().lat * RAD); // of the globe, in pixels
    if (!calm()) clock += (step * 26) / radius; // the same pace on screen at any height
    const spread = 2 ** Math.max(0, zoom - 5.5) / radius;
    const edge = camera.clippingPlane;
    const scale = Math.max(0.62, Math.min(1, radius / 620)); // finer arrows on a small globe
    let need = 0;
    for (const r of routes) need += Math.max(1, Math.round(r.long / (r.space * spread)));
    if (room.length < need * 10) room = new Float32Array(need * 14);
    let n = 0;
    for (const r of routes) {
      const many = Math.max(1, Math.round(r.long / (r.space * spread)));
      const every = r.long / many;
      let k = 0;
      for (let i = 0; i < many; i += 1) {
        const s = ((clock + r.start) % every) + i * every;
        while (k < r.sum.length - 2 && r.sum[k + 1] < s) k += 1;
        const f = (s - r.sum[k]) / (r.sum[k + 1] - r.sum[k] || 1);
        const a = r.path[k], b = r.path[k + 1];
        const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f;
        if (x * edge[0] + y * edge[1] + z * edge[2] + edge[3] <= 0) continue; // on the far side
        const way = s / r.long;
        const near = Math.min(1, (Math.min(s, r.long - s) * radius) / 14); // grows on leaving, shrinks on arriving
        room.set([x, y, z, x + (b[0] - a[0]) * 0.2, y + (b[1] - a[1]) * 0.2, z + (b[2] - a[2]) * 0.2, r.tint ?? way, r.size * scale * (0.4 + 0.6 * near), r.side * scale, near], n * 10);
        n += 1;
      }
    }
    count = n;
    if (!n) return;
    gl.useProgram(program);
    gl.uniformMatrix4fv(where.u_globe, false, camera.mainMatrix);
    gl.uniform4fv(where.u_edge, edge);
    gl.uniform2f(where.u_size, sheet.width / 2, sheet.height / 2);
    gl.uniform1f(where.u_dpr, sheet.width / (parseFloat(real.style.width) || sheet.width));
    gl.uniform3fv(where.u_from, tone.from);
    gl.uniform3fv(where.u_to, tone.to);
    gl.uniform3fv(where.u_rim, tone.rim);
    gl.bufferData(gl.ARRAY_BUFFER, room.subarray(0, n * 10), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  const pace = isPhone() ? 32 : 15; // phones draw 30 times a second, to spare the battery
  function loop(now) {
    if (gone) return;
    frame = on && routes.length && !calm() ? requestAnimationFrame(loop) : 0;
    if (!map.isMoving() && now - last >= pace) draw(now);
  }
  const wake = () => {
    if (!frame && !gone) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  };
  map.signal.addEventListener('abort', () => {
    gone = true;
    cancelAnimationFrame(frame);
    sheet.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  });
  return {
    // The map calls this whenever it draws itself: arrows and globe stay together.
    layer: { id, type: 'custom', render: (_gl, args) => {
      const d = args.defaultProjectionData;
      camera = { mainMatrix: Float32Array.from(d.mainMatrix), clippingPlane: Array.from(d.clippingPlane) };
      if (map.isMoving() || !frame) draw(performance.now());
    } },
    // list: [{ path, value (0 to 1), tint (0 leaving, 1 arriving, null to change on the way), space }]
    set(list) {
      routes = list.map((r, i) => {
        const sum = [0];
        for (let k = 1; k < r.path.length; k += 1) sum.push(sum[k - 1] + gap(r.path[k - 1], r.path[k]));
        return { ...r, sum, long: sum.at(-1), size: (r.many ? 3.3 : 4) + (r.many ? 4.8 : 4.5) * Math.sqrt(r.value), side: list.length > 1 ? 2.5 + (i % 4) * 2.2 : 0, start: ((i * 0.618) % 1) * 0.4 };
      }).filter((r) => r.long > 0.002);
      wake();
      map.triggerRepaint();
    },
    colors(from, to, rim) {
      tone = { from: rgb(from), to: rgb(to), rim: rgb(rim) };
      wake();
      map.triggerRepaint();
    },
    show(yes) {
      on = yes;
      wake();
      map.triggerRepaint();
    },
    state: () => ({ arrows: count, routes: routes.length, clock, running: !!frame }),
  };
}
