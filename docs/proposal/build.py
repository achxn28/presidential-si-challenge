"""Build proposal-draft.pdf from proposal-draft.md.

    .venv/bin/python docs/proposal/build.py

Charts are drawn from results/*.json, so the PDF cannot drift from the experiments. Printing uses
an installed Google Chrome. Competition limits are checked at the end: at most 10 pages after the
title page, no text under 12 points, and less than 30 MB.
"""

import itertools
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import markdown
from pypdf import PdfReader

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FONTS = ROOT / "web/node_modules/@fontsource"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
# The same colors as web/src/lib/look.ts.
AI, INK, QUIET, LINE = "#1f5fbf", "#1d2428", "#566065", "#cfd4d1"
COLOR = {"none": "#8b9496", "greenest": "#2f8a4c", "calmest": "#a8528f", "fixed": "#5b666a",
         "learned": AI, "limited": "#6a9be0", "shared": INK, "public": "#8b9496", "remembered": "#5b666a",
         "predicted": AI, "asleep": "#8b9496"}
NAME = {"none": "No shifting", "greenest": "Greenest grid", "calmest": "Least-strained",
        "fixed": "Best fixed rule", "learned": "CarbonMesh",
        "limited": "+ ramp limit", "shared": "Shared plans"}
END_NAME = NAME | {"public": "Public", "remembered": "Usual surprise",
                   "predicted": "Crowd forecast", "asleep": "Learning off"}


def results(name: str) -> dict:
    return json.loads((ROOT / "results" / f"{name}.json").read_text())


def text(x, y, content, anchor="start", weight=400, fill=INK, size=16) -> str:
    # One drawing unit prints as 0.75 pt, so 16 units is 12 pt.
    return (f'<text x="{x:.1f}" y="{y:.1f}" text-anchor="{anchor}" font-weight="{weight}" '
            f'fill="{fill}" font-size="{size}">{content}</text>')


def svg(width, height, parts) -> str:
    return (f'<svg viewBox="0 0 {width} {height}" width="{width}" height="{height}">'
            f'{"".join(parts)}</svg>')


def bars() -> str:
    data = results("compare")["policies"]
    panels = [("Grid strain, TWh in a year", "strain_gwh", 0.001, 1),
              ("New peak, GW above records", "added_peak_gw", 1, 1),
              ("Typical swing, GW per hour", "typical_swing_gw", 1, 1),
              ("Carbon, kg per MWh", "co2_kg_per_mwh", 1, 0)]
    out = []
    for i, (title, metric, scale, digits) in enumerate(panels):
        x0, y0 = (i % 2) * 330, (i // 2) * 184
        out.append(text(x0, y0 + 15, title, weight=600))
        most = max(data[k][metric]["high"] for k in NAME)
        for j, k in enumerate(NAME):
            v, y = data[k][metric], y0 + 24 + 21.5 * j
            width = 140 * v["mean"] / most
            low, high = (x0 + 118 + 140 * v[e] / most for e in ("low", "high"))
            out += [
                text(x0, y + 14, NAME[k]),
                (f'<rect x="{x0 + 118}" y="{y + 2}" width="{width:.1f}" height="14" '
                f'fill="{COLOR[k]}"/>'),
                f'<path d="M{low:.1f} {y + 9}H{high:.1f}" stroke="{INK}" stroke-width="1.6"/>',
                text(x0 + 306, y + 14, f'{v["mean"] * scale:.{digits}f}', "end", 500),
            ]
    return svg(636, 362, out)


def lines(series, title, x_title, x_label, x0=0, ticks=4, mark=None) -> list[str]:
    """One small line chart. `series` maps a key to {x: value}, `mark` is (level, label)."""
    levels = list(next(iter(series.values())))
    top = max([v for s in series.values() for v in s.values()] + ([mark[0]] if mark else []))
    step = next(s for s in (0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200) if top / s <= ticks + 1)
    left, right, upper, lower = x0 + 32, x0 + 190, 30, 148

    def sx(v):
        return left + (right - left) * (v - levels[0]) / (levels[-1] - levels[0])

    def sy(v):
        return lower - (lower - upper) * v / top

    out = [text(x0, 15, title, weight=600)]
    for i in range(int(top / step) + 1):
        y = sy(i * step)
        out += [f'<path d="M{left} {y:.1f}H{right}" stroke="{LINE}" stroke-width="0.8"/>',
                text(left - 6, y + 5, f"{i * step:g}", "end", fill=QUIET)]
    for x in (levels[0], levels[-1]):
        out.append(text(sx(x), lower + 19, x_label(x), "middle", fill=QUIET))
    out.append(text((left + right) / 2, lower + 37, x_title, "middle", fill=QUIET))
    if mark:
        out.append(f'<path d="M{left} {sy(mark[0]):.1f}H{right}" stroke="{INK}" '
                   'stroke-width="1.4" stroke-dasharray="5 4"/>')
    ends = [[sy(mark[0]), "mark", sy(mark[0])]] if mark else []
    for r, values in series.items():
        points = [(sx(x), sy(v)) for x, v in values.items()]
        out.append(f'<path d="M{"L".join(f"{x:.1f} {y:.1f}" for x, y in points)}" fill="none" '
                   f'stroke="{COLOR[r]}" stroke-width="2.4"/>')
        if len(points) < 10:
            out += [f'<circle cx="{x:.1f}" cy="{y:.1f}" r="3.2" fill="{COLOR[r]}"/>'
                    for x, y in points]
        ends.append([points[-1][1], r, points[-1][1]])
    ends.sort()
    for a, b in itertools.pairwise(ends):
        b[0] = max(b[0], a[0] + 18)
    over = max(0, ends[-1][0] - lower - 4)
    for i in range(len(ends) - 1, -1, -1):  # push labels back up if they ran off the chart
        ends[i][0] = min(ends[i][0], lower + 4 - 18 * (len(ends) - 1 - i)) if over else ends[i][0]
    for y, r, actual in ends:
        name, color = (mark[1], INK) if r == "mark" else (END_NAME[r], COLOR[r])
        out += [(f'<path d="M{right + 5} {actual:.1f}L{right + 13} {y:.1f}" stroke="{color}" '
                 'stroke-width="1.5"/>'), text(right + 16, y + 5, name)]
    return out


def sweep(name, rules, metric, scale=1) -> dict:
    data = results(name)
    return {r: {x: scale * data["cases"][f"{r}|{x:g}"][metric]["mean"] for x in data["levels"]}
            for r in rules}


def scale() -> str:
    adoption = lines(sweep("adoption", ["greenest", "calmest", "learned"], "typical_swing_gw"),
                     "Typical swing, GW per hour", "Companies that shift", lambda v: f"{v:.0%}")
    strain = sweep("growth", ["none", "calmest", "learned"], "strain_gwh", 0.001)
    growth = lines(strain, "Grid strain, TWh in 12 weeks", "New AI load, GW",
                   lambda v: f"{v:g}", x0=324, mark=(strain["none"][30], "30 GW level"))
    return svg(634, 190, adoption + growth)


def change() -> str:
    miss = {k: dict(enumerate(v["90"]["by_lead"]))
            for k, v in results("forecast")["methods"].items()}
    data = results("keeping_up")
    # The distance from shared plans takes out the seasons, which move every line the same way.
    cost = {k: {g: v - best for g, v, best in
                zip(data["gw"], data["monthly"][k], data["monthly"]["shared"], strict=True)}
            for k in ("fixed", "asleep", "learned")}
    return svg(634, 190, lines(miss, "Forecast miss per grid, GW", "Hours ahead", str)
               + lines(cost, "Extra cost as AI grows, $ per MWh", "New AI load, GW",
                       lambda v: f"{v:.0f}", x0=324))


def network() -> str:
    out = []
    grids = [("California", 60), ("Texas", 212), ("Midwest", 364), ("Mid-Atlantic", 516)]
    firms = [("Company A", 110, (0, 1)), ("Company B", 288, (1, 2, 3)), ("Company C", 466, (2, 3))]
    for _, x, sites in firms:
        for s in sites:
            gx = grids[s][1]
            out.append(f'<path d="M{x + 30} 62C{x + 30} 95 {gx + 30} 92 {gx + 30} 124" '
                       f'fill="none" stroke="{AI}" stroke-width="2.5"/>')
    for a, b in ((110, 288), (288, 466)):
        mid = (a + b) / 2 + 30
        out += [(f'<path d="M{a + 95} 40H{b - 35}" stroke="{QUIET}" stroke-width="1.5" '
                'stroke-dasharray="4 4"/>'),
                f'<path d="M{mid - 7} 33l14 14m0-14l-14 14" stroke="#b3261e" stroke-width="2.5"/>']
    for name, x, _ in firms:
        out += [(f'<rect x="{x - 35}" y="18" width="130" height="44" fill="#fff" stroke="{INK}" '
                'stroke-width="1.6"/>'), text(x + 30, 45, name, "middle", 600)]
    for name, x in grids:
        out += [f'<rect x="{x - 32}" y="124" width="124" height="40" fill="#d3d8d5"/>',
                text(x + 30, 149, name, "middle", 500)]
    out.append(f'<path d="M28 178H608" stroke="{INK}" stroke-width="1.5"/>')
    out.append(text(318, 200, "Published for everyone: demand forecast, actual demand, power mix",
                    "middle"))
    return svg(636, 210, out)


FIGURES = {"bars": bars, "scale": scale, "change": change, "network": network,
           "maps": lambda: '<div class="maps"><strong>Everyone chases the greenest grid</strong>'
                           '<strong>CarbonMesh with a ramp limit</strong>' + "".join(
                               f'<img src="{(HERE / f"map-{side}.png").as_uri()}" alt="">'
                               for side in ("left", "right")) + "</div>"}


def html() -> str:
    source = (ROOT / "proposal-draft.md").read_text()
    source = re.sub(r"<!-- figure:(\w+) (.*?) -->",
                    lambda m: f"<figure>{FIGURES[m[1]]()}<figcaption>{m[2]}</figcaption></figure>",
                    source)
    pages = [markdown.markdown(p, extensions=["tables", "md_in_html"])
             for p in source.split("<!-- page -->")]
    face = "".join(
        f'@font-face{{font-family:"{family}";font-weight:{w};src:url("{url}")}}'
        for family, slug, weights in (("Barlow", "barlow", (400, 500, 600)),
                                      ("Barlow Condensed", "barlow-condensed", (600,)))
        for w in weights
        for url in [(FONTS / slug / "files" / f"{slug}-latin-{w}-normal.woff2").as_uri()]
    )
    body = "".join(f'<section class="{"title" if i == 0 else ""}">{p}</section>'
                   for i, p in enumerate(pages))
    return (f"<!doctype html><html lang=en><meta charset=utf-8><title>CarbonMesh proposal</title>"
            f"<style>{face}{(HERE / 'print.css').read_text()}</style>{body}")


def check(path: Path) -> None:
    pages = PdfReader(path).pages
    small = set()

    def look(content, _cm, tm, _font, size):
        # Rendered size = font size x text matrix x page matrix.
        points = abs(size * tm[3] * _cm[3])
        if content.strip() and points < 11.9:
            small.add((round(points, 1), content.strip()[:30]))

    for page in pages:
        page.extract_text(visitor_text=look)
    size = path.stat().st_size / 1e6
    print(f"{len(pages) - 1} pages after the title page, {size:.1f} MB, small text: {small or 'none'}")
    if len(pages) > 11 or size > 30 or small:
        sys.exit("The PDF breaks a competition limit.")


def main() -> None:
    out = ROOT / "proposal-draft.pdf"
    with tempfile.TemporaryDirectory() as folder:
        page = Path(folder) / "proposal.html"
        page.write_text(html())
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", f"--user-data-dir={folder}/chrome",
             "--no-pdf-header-footer", "--allow-file-access-from-files",
             f"--print-to-pdf={out}", page.as_uri()],
            check=True, capture_output=True, timeout=60,
        )
    check(out)


if __name__ == "__main__":
    main()
