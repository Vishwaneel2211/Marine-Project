#!/usr/bin/env python3
"""
Draws assets/img/chart.svg: the depth chart behind the "six easy steps" section.

It makes a random sea floor, follows the lines of equal depth across it and adds
soundings (the small depth numbers sailors read on a chart).
Needs numpy. Run only to change the drawing:   python tools/make_chart.py
"""
import pathlib
import numpy as np

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/img/chart.svg"
W, H, STEP = 1600, 900, 10
rng = np.random.default_rng(11)

xs, ys = np.arange(0, W + STEP, STEP), np.arange(0, H + STEP, STEP)
X, Y = np.meshgrid(xs, ys)
# The sea floor falls away from the lower left to the upper right, with banks and holes on it
Z = 0.55 * X / W + 0.5 * (1 - Y / H)
for _ in range(26):
    cx, cy = rng.uniform(-100, W + 100), rng.uniform(-100, H + 100)
    sx, sy, a = rng.uniform(90, 260), rng.uniform(70, 190), rng.uniform(-0.2, 0.2)
    Z += a * np.exp(-((X - cx) / sx) ** 2 - ((Y - cy) / sy) ** 2)
Z = (Z - Z.min()) / (Z.max() - Z.min())


def contour(level):
    """Marching squares: short pieces keyed by the grid edge they cross, joined into lines."""
    links, pos = {}, {}

    def cross(a, b):
        key = (a, b) if a < b else (b, a)
        (j0, i0), (j1, i1) = key
        t = (level - Z[j0, i0]) / (Z[j1, i1] - Z[j0, i0])
        pos[key] = (xs[i0] + t * (xs[i1] - xs[i0]), ys[j0] + t * (ys[j1] - ys[j0]))
        return key

    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            ring = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
            hit = [cross(ring[k], ring[(k + 1) % 4]) for k in range(4)
                   if (Z[ring[k]] > level) != (Z[ring[(k + 1) % 4]] > level)]
            for k in range(0, len(hit), 2):
                links.setdefault(hit[k], []).append(hit[k + 1])
                links.setdefault(hit[k + 1], []).append(hit[k])
    left, lines = set(links), []
    # Open lines first (they start at the edge of the chart), then the closed ones
    for start in sorted(links, key=lambda k: len(links[k])):
        if start not in left:
            continue
        line, at = [start], start
        left.discard(start)
        while True:
            nxt = next((n for n in links[at] if n in left), None)
            if nxt is None:
                break
            line.append(nxt)
            left.discard(nxt)
            at = nxt
        lines.append(([pos[k] for k in line], len(links[start]) == 2))
    return lines


def path(points, closed):
    keep = points[::4] + ([] if closed else [points[-1]])
    if len(keep) < 4:
        return ""
    f = lambda p: f"{p[0]:.0f} {p[1]:.0f}"
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    if closed:
        ring = keep + [keep[0]]
        d = "M" + f(mid(keep[-1], keep[0]))
        return d + "".join(f"Q{f(a)} {f(mid(a, b))}" for a, b in zip(ring, ring[1:])) + "Z"
    return "M" + f(keep[0]) + "".join(f"Q{f(a)} {f(mid(a, b))}" for a, b in zip(keep[1:], keep[2:])) + "L" + f(keep[-1])


levels = np.linspace(0.06, 0.94, 17)
thin = "".join(path(*l) for n, v in enumerate(levels) if n % 4 for l in contour(v))
bold = "".join(path(*l) for n, v in enumerate(levels) if n % 4 == 0 for l in contour(v))

marks = []
for gy in range(60, H, 118):
    for gx in range(50, W, 132):
        x, y = gx + rng.uniform(-38, 38), gy + rng.uniform(-34, 34)
        depth = Z[min(int(y / STEP), len(ys) - 1), min(int(x / STEP), len(xs) - 1)]
        marks.append(f'<text x="{x:.0f}" y="{y:.0f}">{int(6 + depth * 88)}</text>')

OUT.write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">'
    f'<g fill="none" stroke="#95CBE3"><path stroke-opacity=".13" d="{thin}"/>'
    f'<path stroke-opacity=".3" d="{bold}"/></g>'
    f'<g fill="#95CBE3" fill-opacity=".24" font-family="Segoe UI,Arial,sans-serif" font-size="12" font-style="italic">{"".join(marks)}</g></svg>',
    encoding="utf-8")
print(f"{OUT.name}: {OUT.stat().st_size // 1024} KB")
