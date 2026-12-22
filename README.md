# CarbonMesh

**Can rival AI companies, who cannot see each other's plans, ease the strain on the power grid without stampeding it?**

CarbonMesh is a simulation of 24 competing AI companies on nine real U.S. power grids, and a tool built on top of it. Each company has some work that can wait or move. It predicts where its rivals will go from public data alone, and learns from its own bills how to respond.

| Page | Who it is for | What it answers |
|---|---|---|
| Control room | everyone | What does each strategy do to the grid in a real week? |
| Plan a job | an AI company | When and where should this job run? |
| Room for AI | a grid planner | How much AI can this grid take, and where would it fail first? |
| Inside a company | anyone who asks "how does it decide?" | What did it know, what did it guess, what did it do? |
| Findings | a skeptic | What was tested, and what did not work? |

**Try it at [carbonmesh.vercel.app](https://carbonmesh.vercel.app).**

Built for the 2027 Presidential SI Challenge, High School Trailblazer Track, by Andrew Chin, Tahmid Islam and Alex Wang.

![Left: everyone chases the greenest grid and the Northwest passes its record demand. Right: CarbonMesh in the same hour.](docs/screenshot.png)

## Run it

You need Python 3.12, Node 22 or newer, [uv](https://docs.astral.sh/uv/) and [pnpm](https://pnpm.io).

Set up once:

```bash
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -e "sim[dev,docs]" && pnpm --dir web install
```

Start the backend:

```bash
.venv/bin/uvicorn carbonmesh.api:app --port 8000
```

In a second terminal, start the interface, then open http://localhost:5173:

```bash
pnpm --dir web dev
```

Pages open from recorded results, so the interface also works with no backend. The backend runs everything that was not recorded, which means other slider positions and other jobs. Its documentation is at http://localhost:8000/api/docs.

## Put it online

The site and the backend are one [Vercel](https://vercel.com) project, set up by [vercel.json](vercel.json). Deploy both from the project folder:

```bash
vercel --prod --scope novus-projects-7a09b77c
```

The first time, it asks which project to use. Choose the existing one, `carbonmesh`, and keep the settings it finds. After that, run the same command whenever something changes, because the site does not follow GitHub. For automatic updates, the owner of this repository has to import it at [vercel.com/new](https://vercel.com/new). Vercel does not let a collaborator connect someone else's personal repository.

## What we found

Results are from July 2025 to June 2026, a year the companies never trained on, with 30 GW of new AI load.

<!-- results:short -->
<!-- end -->

A grid's record is its highest hourly demand in the two years of data. Strain is energy drawn above 90% of that record. Typical swing is the average hourly change in AI load added up over all nine grids, and worst swing is the largest change on any one grid.

- Chasing the greenest grid strains it more than doing nothing.
- CarbonMesh comes within 2% of the cost of a version where companies share all their plans.
- It ties the best fixed rule on cost, with no central tuner, but has a larger worst swing.
- At 90 GW of new AI, a fixed rule retuned for that level beats it.

Limits are listed in [the design document](docs/DESIGN.md#14-known-limits). This is a simulation with invented companies, not a forecast or a controller.

## Where things are

| Path | What it holds |
|---|---|
| [proposal-draft.md](proposal-draft.md), [PDF](proposal-draft.pdf) | The competition proposal |
| [docs/DESIGN.md](docs/DESIGN.md) | The full design: network, hour-by-hour rules, learning, decisions |
| [docs/VIDEO.md](docs/VIDEO.md) | Shot list for the four-minute video |
| [sim/carbonmesh](sim/carbonmesh) | Simulator, learning, experiments and backend |
| [sim/tests](sim/tests) | Automated tests |
| [web/src](web/src) | The interface: `views` are the three pages, `charts` the pictures, `ui` the controls, `lib` data and state |
| [results](results) | Every measured result, and the trained tables |

## Reproduce the results

Run the tests:

```bash
cd sim && ../.venv/bin/pytest -n 6
```

Retrain and rerun every experiment. Delete `results/agents` first to retrain from nothing. It takes roughly half an hour on a ten-core laptop:

```bash
cd sim && ../.venv/bin/python -m carbonmesh.experiments all
```

Refresh the recorded runs, then the proposal PDF (this needs Google Chrome):

```bash
cd sim && ../.venv/bin/python -m carbonmesh.export
```

```bash
.venv/bin/python docs/proposal/build.py
```

The cleaned grid data is in the repository. To rebuild it, download the EIA-930 balance files named in [data.py](sim/carbonmesh/data.py) into `data/raw` and run `python -m carbonmesh.data`.

## Data

U.S. Energy Information Administration, [Hourly Electric Grid Monitor (Form EIA-930)](https://www.eia.gov/electricity/gridmonitor/). Map shapes are from the U.S. Census Bureau.
