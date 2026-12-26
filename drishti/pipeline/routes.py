"""The likely way of every big medicine flow: over land, or from port to port by sea.

UN Comtrade says which country sold how much medicine to which, not which way
it went or how much of it flew. So this is an estimate, and the site says so:
neighbours trade over land; everyone else goes from a main port of the seller,
along the usual shortest sea way, to a main port of the buyer.

Used by trade.py. Sea lanes: searoute (Apache 2.0), a network that goes back to
Oak Ridge National Laboratory and Eurostat. Ports and passages: IMF PortWatch.
"""
import heapq
import math

import shapely
from shapely.geometry import LineString, shape
from shapely.ops import unary_union

LAND_KM = 3500       # further than this, even neighbours on one landmass go by sea
WATER = 0.35         # so do countries with more water than this between them
PORTS_EACH = 5       # main container ports looked at for each country
INLAND = 2.2         # a kilometre inland counts this many times: ships are cheaper
# How close a way has to come to a passage to count as going through it, in km.
REACH = {"Cape of Good Hope": 500, "Magellan Strait": 200, "Luzon Strait": 190, "Taiwan Strait": 130, "Mindoro Strait": 130, "Korea Strait": 130, "Yucatan Channel": 130, "Torres Strait": 130}
CLOSED = {"northwest"}


def km(a, b):
    x1, y1, x2, y2 = map(math.radians, (*a[:2], *b[:2]))
    h = math.sin((y2 - y1) / 2) ** 2 + math.cos(y1) * math.cos(y2) * math.sin((x2 - x1) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def great_circle(a, b, n):
    v = [(math.cos(math.radians(y)) * math.cos(math.radians(x)), math.cos(math.radians(y)) * math.sin(math.radians(x)), math.sin(math.radians(y))) for x, y in (a, b)]
    w = math.acos(max(-1, min(1, sum(p * q for p, q in zip(*v))))) or 1e-9
    out = []
    for i in range(n + 1):
        f, g = math.sin((1 - i / n) * w) / math.sin(w), math.sin(i / n * w) / math.sin(w)
        x, y, z = (f * p + g * q for p, q in zip(*v))
        out.append((math.degrees(math.atan2(y, x)), math.degrees(math.asin(max(-1, min(1, z))))))
    return out


class Land:
    """Which countries share a landmass, and how much water lies between two points."""

    def __init__(self, features):
        geoms = {f["properties"]["id"]: shape(f["geometry"]).buffer(0) for f in features}
        self.at = {f["properties"]["id"]: tuple(f["properties"]["at"]) for f in features}
        whole = unary_union([g.buffer(0.12) for g in geoms.values()])
        self.masses = list(getattr(whole, "geoms", [whole]))
        self.whole = whole
        shapely.prepare(self.whole)
        # The Panama and Suez canals do not cut a landmass; the sea between them does.
        self.mass = {iso: max(range(len(self.masses)), key=lambda i: self.masses[i].intersection(max(getattr(g, "geoms", [g]), key=lambda p: p.area)).area) for iso, g in geoms.items()}

    def over_land(self, a, b):
        p, q = self.at[a], self.at[b]
        if self.mass[a] != self.mass[b] or km(p, q) > LAND_KM:
            return False
        line = great_circle(p, q, 40)
        wet = sum(not self.whole.contains(shapely.Point(x)) for x in line)
        return wet / len(line) <= WATER


class Sea:
    """Shortest ways over the network of sea lanes."""

    def __init__(self):
        import searoute
        graph = searoute.setup_M(backend="networkx")
        self.nodes = [tuple(n[:2]) for n in graph.nodes]
        number = {n: i for i, n in enumerate(graph.nodes)}
        self.next = [[] for _ in self.nodes]
        for a, b, d in graph.edges(data=True):
            if d.get("passage") in CLOSED:
                continue
            i, j = number[a], number[b]
            w = km(self.nodes[i], self.nodes[j])
            self.next[i].append((j, w))
            self.next[j].append((i, w))
        self.from_port = {}

    def near(self, at):
        return min(range(len(self.nodes)), key=lambda i: km(self.nodes[i], at) if self.next[i] else 1e9)

    def tree(self, start):
        """Distance from one node to all others, and the step before each."""
        if start not in self.from_port:
            best, back, todo = {start: 0.0}, {}, [(0.0, start)]
            while todo:
                d, i = heapq.heappop(todo)
                if d > best[i]:
                    continue
                for j, w in self.next[i]:
                    if d + w < best.get(j, 1e18):
                        best[j], back[j] = d + w, i
                        heapq.heappush(todo, (d + w, j))
            self.from_port[start] = best, back
        return self.from_port[start]


def gateways(ports, land):
    """The main container ports of every country; one without a coast uses its neighbours' nearest ones."""
    by = {}
    for name, iso, x, y, _calls, _ago, boxes, *_ in ports:
        by.setdefault(iso, []).append((boxes, name, (x, y)))
    out = {}
    for iso, rows in by.items():
        rows.sort(reverse=True)
        out[iso] = [(n, at) for b, n, at in rows[:PORTS_EACH] if b >= max(8, rows[0][0] * 0.2)] or [(rows[0][1], rows[0][2])]
    big = [(n, at, iso) for iso, rows in by.items() for b, n, at in rows if b >= 40]
    for iso in land.at:
        if iso not in out:
            same = sorted((km(at, land.at[iso]), n, at) for n, at, other in big if land.mass.get(other) == land.mass[iso])
            if same and same[0][0] < 2500:
                out[iso] = [(n, at) for _, n, at in same[:4]]
    return out


def best_way(a, b, gates, land, sea, spot):
    """The pair of ports with the shortest way in all. Returns (port, port, [node numbers])."""
    best = None
    for pn, pat in gates[a]:
        dist, back = sea.tree(spot[pn, pat])
        for qn, qat in gates[b]:
            if (pn, pat) == (qn, qat) or spot[qn, qat] not in dist:
                continue
            cost = dist[spot[qn, qat]] + INLAND * (km(land.at[a], pat) + km(land.at[b], qat))
            if best is None or cost < best[0]:
                best = (cost, (pn, pat), (qn, qat), back)
    if not best:
        return None
    _, p, q, back = best
    way = [spot[q]]
    while way[-1] in back and way[-1] != spot[p]:
        way.append(back[way[-1]])
    return p, q, way[::-1]


def pieces(ways, nodes):
    """Splits the ways into stretches between forks, each kept once. Returns ([[lon, lat]...], [[signed numbers]])."""
    links = {}
    for way in ways:
        for i, j in zip(way, way[1:]):
            links.setdefault(i, set()).add(j)
            links.setdefault(j, set()).add(i)
    ends = {n for way in ways if way for n in (way[0], way[-1])} | {n for n, to in links.items() if len(to) != 2}
    number, lines, routes = {}, [], []
    for way in ways:
        out, part = [], way[:1]
        for n in way[1:]:
            part.append(n)
            if n in ends:
                key = tuple(part)
                if key[::-1] in number:
                    out.append(-number[key[::-1]] - 1)
                else:
                    if key not in number:
                        number[key] = len(lines)
                        lines.append(key)
                    out.append(number[key] + 1)
                part = [n]
        routes.append(out)
    shapes = []
    for key in lines:
        pts = []
        for n in key:  # do not jump at the date line
            x, y = nodes[n]
            if pts:
                x += 360 * round((pts[-1][0] - x) / 360)
            pts.append((x, y))
        line = LineString(pts).simplify(0.12) if len(pts) > 2 else LineString(pts)
        shapes.append([[round(x, 2), round(y, 2)] for x, y in line.coords])
    return shapes, routes


def through(way, nodes, passages):
    """The passages a way goes through, in order."""
    out = []
    for p in passages:
        reach = REACH.get(p["name"], 75)
        best = None
        for k, (i, j) in enumerate(zip(way, way[1:])):
            a, b = nodes[i], nodes[j]
            if abs(a[0] - b[0]) > 180:
                continue
            d = km(a, b)
            for s in range(0, max(1, int(d // 25)) + 1):  # look every 25 km
                f = s / max(1, int(d // 25))
                gap = km((a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])), p["at"])
                if gap <= reach and (best is None or gap < best[0]):
                    best = (gap, k)
        if best:
            out.append((best[1], p["id"]))
    return [i for _, i in sorted(out)]


def known_pairs(meds):
    """{(seller, buyer): million dollars}: the seller's own figure where there is one, else the buyer's."""
    pairs = {}
    for iso, c in meds["countries"].items():
        for other, v in c["from"]:
            pairs[other, iso] = v
    for iso, c in meds["countries"].items():
        for other, v in c["to"]:
            pairs[iso, other] = v
    for a, b, v in meds["flows"]:
        pairs.setdefault((a, b), v)
    return pairs


def build(meds, ships, features):
    """Everything the site needs to draw and explain the flows."""
    land, sea = Land(features), Sea()
    gates = gateways(ships["ports"], land)
    spot = {(n, at): None for rows in gates.values() for n, at in rows}
    for key in spot:
        spot[key] = sea.near(key[1])
    rows, ways = [], []
    for (a, b), v in sorted(known_pairs(meds).items(), key=lambda t: -t[1]):
        if a not in land.at or b not in land.at or v < 1:
            continue
        if land.over_land(a, b):
            rows.append([a, b, v, None, None, []])
            ways.append([])
        elif a in gates and b in gates and (found := best_way(a, b, gates, land, sea, spot)):
            (pn, pat), (qn, qat), way = found
            rows.append([a, b, v, [pn, *pat], [qn, *qat], through(way, sea.nodes, ships["passages"])])
            ways.append(way)
    lines, routes = pieces(ways, sea.nodes)
    ports, passes = {}, {}
    for n, (a, b, v, p, q, via) in enumerate(rows):
        for port, side in ((p, 0), (q, 1)):
            if port:
                ports.setdefault(port[0], [port[1], port[2], 0, 0])[2 + side] += v
        for i in via:
            passes[i] = passes.get(i, 0) + v
    names = sorted(ports, key=lambda n: -sum(ports[n][2:]))
    at = {n: i for i, n in enumerate(names)}
    return {
        "world": meds["world"][-1], "year": meds["years"][-1], "known": round(sum(r[2] for r in rows)),
        "ports": [[n, *ports[n][:2], round(ports[n][2]), round(ports[n][3])] for n in names],
        "passages": {i: round(v) for i, v in sorted(passes.items(), key=lambda t: -t[1])},
        "lines": lines,
        # seller, buyer, million dollars, port out, port in, passages, stretches (minus: the other way round)
        "routes": [[a, b, v, at[p[0]] if p else None, at[q[0]] if q else None, via, way] for (a, b, v, p, q, via), way in zip(rows, routes)],
    }
