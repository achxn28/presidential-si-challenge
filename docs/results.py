"""Rewrite the result tables in DESIGN.md and README.md from results/*.json.

    .venv/bin/python docs/results.py

Tables sit between <!-- results --> markers, so no number in them is typed by hand.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NAME = {
    "none": "No shifting", "greenest": "Greenest grid", "calmest": "Least-strained grid",
    "fixed": "Best fixed rule", "retuned": "Fixed rule, retuned at each level",
    "learned": "CarbonMesh", "limited": "CarbonMesh + ramp limit", "shared": "Shared plans",
}


ORDER = ["none", "greenest", "calmest", "fixed", "learned", "limited", "shared"]


def load(name: str) -> dict:
    return json.loads((ROOT / "results" / f"{name}.json").read_text())


def span(v: dict, digits: int) -> str:
    return f"{v['mean']:.{digits}f} ({v['low']:.{digits}f} to {v['high']:.{digits}f})"


def table(head: list[str], rows: list[list[str]]) -> str:
    line = lambda cells: "| " + " | ".join(cells) + " |"
    return "\n".join([line(head), "|" + "---|" * len(head), *map(line, rows)])


def compare() -> str:
    data = load("compare")["policies"]
    columns = [("strain_gwh", 0), ("added_peak_gw", 2), ("typical_swing_gw", 2),
               ("worst_swing_gw", 2), ("co2_kg_per_mwh", 1), ("bill_per_mwh", 2)]
    return "**E1. Full held-out year, 30 GW, 8 fleets**\n\n" + table(
        ["Policy", "Strain, GWh", "Added peak, GW", "Typical swing", "Worst swing",
         "CO₂, kg/MWh", "Bill"],
        [[NAME[k], *(span(data[k][m], d) for m, d in columns)] for k in ORDER])


def growth() -> str:
    data = load("growth")
    order = ["none", "calmest", "fixed", "retuned", "learned", "limited", "shared"]
    cell = lambda k, g: (f"{data['cases'][f'{k}|{g}']['added_peak_gw']['mean']:.1f}, "
                         f"${data['cases'][f'{k}|{g}']['bill_per_mwh']['mean']:.1f}")
    room = data["room"]
    return (
        "**E3. Growth, 12 held-out weeks, 4 fleets: added peak in GW, then bill**\n\n"
        + table(["New AI", *(NAME[k] for k in order)],
                [[f"{g} GW", *(cell(k, g) for k in order)] for g in data["levels"]])
        + "\n\n**Room for AI: the load that causes as much trouble as 30 GW with no shifting, GW**\n\n"
        + table(["Policy", "Same strain", "Same added peak"],
                [[NAME[k], span(room["strain_gwh"][k], 1), span(room["added_peak_gw"][k], 1)]
                 for k in ["none", "greenest", *order[1:]]])
    )


def keeping_up() -> str:
    data = load("keeping_up")
    name = NAME | {"asleep": "CarbonMesh, all learning off",
                   "hindsight": f"Best of 12 fixed settings, chosen afterwards "
                                f"({data['hindsight_setting']})"}
    months = [0, 6, 11]
    return ("**E3b. AI load grows from 30 to 90 GW during the held-out year, 4 fleets: bill**\n\n"
            + table(["Policy", "Whole year", *(f"Month at {data['gw'][m]:.0f} GW" for m in months)],
                    [[name[k], span(v["bill_per_mwh"], 1),
                      *(f"{data['monthly'][k][m]:.1f}" for m in months)]
                     for k, v in data["cases"].items()]))


def forecast() -> str:
    data = load("forecast")
    name = {"public": "Public forecast", "remembered": "Plus the usual surprise",
            "predicted": "Crowd forecast"}
    return "**E4. Average forecast miss per grid over the next 24 hours, GW**\n\n" + table(
        ["Forecast", *(f"{g} GW of AI" for g in data["levels"])],
        [[name[k], *(span(v[str(g)]["average"], 2) for g in data["levels"])]
         for k, v in data["methods"].items()])


def parts() -> str:
    data = load("parts")
    name = {
        "full": "Full CarbonMesh", "remember_crowd": "Usual surprise only, no prediction",
        "ignore_crowd": "Public forecast only", "blind_to_crowd": "Cannot see the crowd feature",
        "blind_to_temptation": "Cannot see the gain feature",
        "blind_to_time": "Cannot see time of day",
        "one_rule": "Crowd forecast, one tuned rule for everybody",
    }
    cell = lambda k, g: (span(data["cases"][f"{k}|{g}"]["bill_per_mwh"], 2)
                         if f"{k}|{g}" in data["cases"] else "not run")
    return "**E5. Removing parts, 12 held-out weeks, 4 fleets: bill**\n\n" + table(
        ["Version", "30 GW", "90 GW"], [[n, cell(k, 30), cell(k, 90)] for k, n in name.items()])


def assumptions() -> str:
    data = load("assumptions")
    order = ["none", "greenest", "calmest", "fixed", "learned"]
    return "**E6. Different assumptions: bill**\n\n" + table(
        ["World", *(NAME[k] for k in order)],
        [[w.replace("_", " "), *(f"{data['cases'][f'{k}|{w}']['bill_per_mwh']['mean']:.2f}"
                                for k in order)] for w in data["worlds"]])


def limit() -> str:
    data = load("limit")
    rows = []
    for gw in (30, 90):
        for x in data["levels"]:
            v = data["cases"][f"{x}|{gw}"]
            rows.append([f"{gw} GW", "none" if x == 1 else f"{100 * x:.0f}%",
                         span(v["typical_swing_gw"], 2), span(v["worst_swing_gw"], 2),
                         span(v["strain_gwh"], 0), span(v["bill_per_mwh"], 2)])
    return "**E7. Ramp limit, companies retrained at each level**\n\n" + table(
        ["New AI", "Limit per hour", "Typical swing", "Worst swing", "Strain, GWh", "Bill"], rows)


def quitting() -> str:
    data = load("quitting")
    return "**E8. Breaking away: best saving for one company, 10 companies**\n\n" + table(
        ["Everyone else uses", "Average saving"],
        [["A gentle rule (sharpness 1.5, pace 8%)", span(data["gentle_rule"], 1) + "%"],
         ["What they learned", span(data["learned"], 1) + "%"]])


def planning() -> str:
    data = load("planning")
    name = {"all": "All jobs", "training": "Train a model", "nightly": "Nightly batch",
            "urgent": "Urgent job"}
    return ("**E9. The job planner, judged by what really happened: dollars per MWh**\n\n" + table(
        ["Job", "Times planned", "Run now at home", "Greenest hours", "CarbonMesh",
         "Cheaper than running now", "Dearer than running now"],
        [[name[k], str(v["jobs"]), *(f"{v[p]['cost']:.1f}" for p in ("now", "greenest", "learned")),
          f"{v['now']['learned_cheaper_percent']:.0f}%", f"{v['now']['learned_dearer_percent']:.0f}%"]
         for k, v in data.items()]))


def short() -> str:
    data = load("compare")["policies"]
    label = NAME | {"greenest": "Everyone chases the greenest grid",
                    "calmest": "Everyone chases the least-strained grid",
                    "fixed": "Best fixed rule, tuned centrally", "learned": "**CarbonMesh**", "limited": "**CarbonMesh + ramp limit**",
                    "shared": "Shared plans (unrealistic reference)"}
    columns = [("strain_gwh", 0.001, 1), ("added_peak_gw", 1, 1), ("typical_swing_gw", 1, 1),
               ("worst_swing_gw", 1, 1), ("co2_kg_per_mwh", 1, 0), ("bill_per_mwh", 1, 1)]
    return table(
        ["Strategy", "Grid strain, TWh", "New peak, GW", "Typical swing, GW/h",
         "Worst swing, GW/h", "Carbon, kg/MWh", "Bill, $/MWh"],
        [[label[k], *(f"{v[m]['mean'] * s:.{d}f}" for m, s, d in columns)]
         for k, v in ((k, data[k]) for k in ORDER)])


TABLES = {f.__name__: f for f in (compare, growth, keeping_up, forecast, parts, assumptions,
                                  limit, quitting, planning, short)}


def main() -> None:
    for path in (ROOT / "docs/DESIGN.md", ROOT / "README.md"):
        text = re.sub(
            r"<!-- results:(\w+) -->.*?<!-- end -->",
            lambda m: f"<!-- results:{m[1]} -->\n{TABLES[m[1]]()}\n<!-- end -->",
            path.read_text(), flags=re.DOTALL)
        path.write_text(text)


if __name__ == "__main__":
    main()
