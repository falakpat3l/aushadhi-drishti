"""Polite downloads with a local cache.

- Every request names this project in its User-Agent.
- Sites other than GitHub are checked against their robots.txt first.
- Downloads are cached in pipeline/.cache, so a rebuild does not fetch again
  unless --refresh is passed.
- A failed download is tried again a few times. If it still fails and an older
  copy is cached, the older copy is used, so one site being down does not stop
  the weekly refresh.
"""
import hashlib
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from pathlib import Path

from config import CACHE, USER_AGENT

# Try IPv4 addresses first. GitHub's runners have no IPv6 route, and a site that
# answers DNS with its IPv6 address first can then fail with "Network is
# unreachable" (this is what stopped the first Geofabrik downloads).
_getaddrinfo = socket.getaddrinfo


def _ipv4_first(*args, **kwargs):
    return sorted(_getaddrinfo(*args, **kwargs), key=lambda a: a[0] != socket.AF_INET)


socket.getaddrinfo = _ipv4_first

TRIES = 3
RETRY_WAIT = 20  # seconds; doubles after each failed try

_robots = {}
_last_call = {}


class Blocked(Exception):
    """The site's robots.txt does not allow this fetch."""


def allowed_by_robots(url, agent=USER_AGENT):
    host = urllib.parse.urlsplit(url).netloc
    if host.endswith("github.com") or host.endswith("githubusercontent.com"):
        return True
    if host not in _robots:
        rp = urllib.robotparser.RobotFileParser()
        rp.set_url(f"https://{host}/robots.txt")
        try:
            req = urllib.request.Request(f"https://{host}/robots.txt", headers={"User-Agent": agent})
            with urllib.request.urlopen(req, timeout=30) as r:
                rp.parse(r.read().decode("utf-8", "replace").splitlines())
        except Exception:
            rp.parse([])  # no robots.txt: allowed
        _robots[host] = rp
    return _robots[host].can_fetch(agent, url)


def _wait_turn(host, min_gap):
    """Keep at least min_gap seconds between calls to one host."""
    gap = time.time() - _last_call.get(host, 0)
    if gap < min_gap:
        time.sleep(min_gap - gap)
    _last_call[host] = time.time()


def download(url, name=None, refresh=False, offline=False, min_gap=1.0, data=None, timeout=300, folder=None, headers=None):
    """Return the local path of url, downloading it if needed.
    `folder` puts the file somewhere other than the cache (for very big files)."""
    where = Path(folder) if folder else CACHE
    where.mkdir(parents=True, exist_ok=True)
    key = name or hashlib.sha1((url + (data or "")).encode()).hexdigest()[:16]
    path = where / key
    if path.exists() and not refresh:
        return path
    if offline:
        raise FileNotFoundError(f"offline and not cached: {url}")
    if not allowed_by_robots(url, (headers or {}).get("User-Agent", USER_AGENT)):
        raise Blocked(url)
    host = urllib.parse.urlsplit(url).netloc
    body = data.encode() if data else None
    req = urllib.request.Request(url, data=body, headers={"User-Agent": USER_AGENT, **(headers or {})})
    tmp = path.with_suffix(".part")
    wait = RETRY_WAIT
    for attempt in range(1, TRIES + 1):
        _wait_turn(host, min_gap)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r, open(tmp, "wb") as f:
                while chunk := r.read(1 << 20):
                    f.write(chunk)
            tmp.replace(path)
            return path
        except Exception as exc:
            tmp.unlink(missing_ok=True)
            # A 4xx answer (other than 429, too many requests) will not change on a retry.
            final = isinstance(exc, urllib.error.HTTPError) and 400 <= exc.code < 500 and exc.code != 429
            if final or attempt == TRIES:
                if path.exists():
                    print(f"[warn] {url}: {type(exc).__name__}, using the copy from {fetched_at(path)}")
                    return path
                raise
            print(f"[retry] {url}: {type(exc).__name__}, try {attempt + 1} of {TRIES} in {wait} s")
            time.sleep(wait)
            wait *= 2


def fetched_at(path: Path):
    return time.strftime("%Y-%m-%d", time.gmtime(path.stat().st_mtime))
