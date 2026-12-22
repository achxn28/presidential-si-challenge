# CarbonMesh design document

**Status:** written before the implementation, then corrected to match it. Section 13 lists every place the design changed and why. Measured results are in section 9.

**Question.** Can competing AI operators, who cannot see each other's plans, learn to relieve the power grid without stampeding it?

---

## 1. Why the idea changed

The December 21 draft proposed that data centers learn *when to ask each other for fresh information*, because asking costs energy. We checked that premise with arithmetic before building on it, and it does not hold.

| Claim in the old draft | What the numbers say |
|---|---|
| Refreshing peer state has a meaningful energy cost | A 2 KB exchange at 0.06 kWh/GB [1] is about 0.0001 Wh. One median AI prompt is about 0.24 Wh [2]. The message is roughly 2,000 times smaller. |
| Waiting for a reply hurts deadlines | A round trip takes well under a second. The draft's deadlines were 5 to 30 seconds or longer. |
| A learned policy is needed to decide when to ask | If asking is nearly free, the best policy is "always ask". Nothing is left to learn. |
| Scheduling saves energy | With identical hardware, the draft's own equations give the same compute energy wherever a job runs. Shifting changes *when and where* power is drawn, not how much. |

What survives is the part the draft treated as an implementation detail: **decentralization**. Information between data centers is not expensive. It is *unavailable*, because the data centers belong to rival companies that will not publish their workloads. That is a real barrier, and it leads to a real problem.

### 1.1 The problem: everyone follows the same signal

Flexible computing is one of the most promising ways to connect AI load to the grid. Duke University researchers estimate that 76 GW of new load could fit on today's U.S. grid if it cut back for just 0.25% of its maximum uptime [3]. The federal AI Action Plan asks for "new and novel ways for large power consumers to manage their power consumption during critical grid periods" [4].

The tools for this already exist. Software such as the Carbon Aware SDK [5] tells a program where and when electricity is greenest. Each tool assumes it is the only one listening. If every operator reads the same public signal and reacts the same way, they all move to the same region in the same hour.

This is Brian Arthur's **El Farol bar problem** [6]: the bar is only fun if it is not crowded, everyone decides at once, and nobody can ask the others. If everyone predicts a quiet night, everyone goes. The same effect is known in home energy research as a "rebound peak", for example when electric cars all charge in the cheapest hour [11].

### 1.2 Evidence that the problem is real, gathered before designing around it

We ran a throwaway prototype on real EIA grid data, with 24 operators and 30 GW of new AI load. Values are totals across nine grids. The prototype was simpler than the final engine, so **these are not the project's results** (see section 9). They are kept here because they shaped the design.

| January 2026 (winter storm) | Added peak | Strain | Worst hourly swing | CO₂ |
|---|---|---|---|---|
| Nobody shifts | 3.4 GW | 314 GWh | 0.24 GW/h | 0.36 t/MWh |
| Everyone chases the **greenest** grid | 4.4 GW | 585 GWh | 6.6 GW/h | 0.34 t/MWh |
| Everyone chases the **least strained** grid | 2.0 GW | 191 GWh | 6.5 GW/h | 0.34 t/MWh |
| Operators share their plans (not realistic) | 1.7 GW | 129 GWh | 3.8 GW/h | 0.35 t/MWh |

Three lessons shaped the design:

1. **Chasing green at scale backfires.** A 5% carbon cut came with 86% more strain than doing nothing.
2. **Chasing low strain helps, but the herd is still violent.** Our first guess, that any signal-following creates new peaks, was wrong. Peaks fall. The damage appears as *swings*.
3. **Sharing plans would settle much of it.** The distance between row 3 and row 4 is what a learned, non-communicating policy can try to recover.

---

## 2. Goals and non-goals

**Goals**

- G1. Measure what happens to nine real U.S. grids as more operators follow the same signal.
- G2. Train operators that use only their own state and public data, and test whether they approach the shared-plans reference.
- G3. Make the result visible to a non-expert in under a minute, on a map, with real dates.
- G4. Make every number reproducible from one command and a fixed seed.

**Non-goals**

- Not a power-flow model. There are no transmission lines, voltages or sub-hourly dynamics.
- Not a market model. We use a stylized scarcity price, not real bids.
- Not a controller for real data centers.
- Not a claim that reinforcement learning always wins. Simple rules are first-class competitors here.

---

## 3. System overview

```mermaid
flowchart LR
  subgraph Public["Public data"]
    EIA["EIA-930 hourly grid data<br/>demand, day-ahead forecast,<br/>generation by fuel"]
  end
  subgraph Py["sim/ (Python)"]
    DATA["data.py<br/>clean, align, compress"]
    FLEET["fleet.py<br/>operators, sites, work"]
    ENGINE["engine.py<br/>hour-by-hour simulation"]
    POL["policies.py<br/>decision rules"]
    LEARN["learn.py<br/>Q-learning"]
    EXP["experiments.py<br/>held-out evaluation"]
    API["api.py<br/>FastAPI"]
  end
  subgraph Web["web/ (TypeScript, React)"]
    CTRL["Control room<br/>side-by-side map"]
    FIND["Findings<br/>charts"]
    AGENT["Inside an operator<br/>learned policy"]
  end
  EIA --> DATA --> ENGINE
  FLEET --> ENGINE
  POL <--> ENGINE
  LEARN <--> ENGINE
  ENGINE --> EXP --> API
  ENGINE --> API
  API -->|live runs| CTRL
  API --> FIND
  API --> AGENT
  EXP -.->|exported files, no server needed| Web
```

The browser never simulates anything. It draws *traces* produced by one engine, so the number on the map and the number in the paper cannot disagree. Traces arrive either live from the API or from files exported ahead of time, which lets the site be hosted for judges with no server.

### 3.1 Repository tree

```text
README.md                 start here
proposal-draft.md / .pdf  competition proposal
docs/DESIGN.md            this document
data/
  raw/                    EIA downloads (not in git, about 190 MB)
  processed/grid.npz      cleaned two-year dataset used by everything
sim/
  carbonmesh/
    data.py               EIA-930 -> grid.npz
    grid.py               regions, records, scarcity price, scenarios
    fleet.py              operators, sites, workload mix
    engine.py             the simulation loop
    policies.py           the decision rules being compared
    learn.py              Q-learning state, actions, training
    metrics.py            peak, strain, swing, carbon, lateness
    experiments.py        held-out evaluation, sweeps, ablations
    payload.py            everything the web app receives, built once
    export.py             writes payloads as files, for hosting without a server
    api.py                serves the same payloads over HTTP
  tests/                  conservation, capacity, privacy, no peeking, learning, API
results/                  measured results (JSON) and trained policy
web/
  src/views/              the three pages: control room, findings, inside a company
  src/charts/             map, timeline, scoreboard, one-grid week, line and bar charts
  src/ui/                 controls and page parts shared by every view
  src/lib/                data loading, playback clock, colors, geography, link state
  src/styles/             one stylesheet per view, plus shared base and chart styles
  public/data/            exported traces for serverless hosting
```

---

## 4. The network

### 4.1 Two layers

```mermaid
flowchart TB
  subgraph L1["Operator layer: private, no links between operators"]
    A["Operator A<br/>queue, sites, Q-table"]
    B["Operator B<br/>queue, sites, Q-table"]
    C["Operator C ... N"]
  end
  subgraph L2["Grid layer: public, nine regions"]
    R1["California"]
    R2["Texas"]
    R3["Mid-Atlantic"]
    R4["..."]
  end
  A -->|runs work| R1
  A -->|runs work| R2
  B -->|runs work| R2
  B -->|runs work| R3
  C -->|runs work| R3
  C -->|runs work| R4
  R1 -.->|"forecast, actual demand, carbon"| A
  R2 -.-> A
  R2 -.-> B
  R3 -.-> B
```

The missing edge is the point: **there is no arrow between operators**. They affect each other only through the grid. An operator's choices raise demand in a region, which raises the price everyone there pays, which later appears in public data.

### 4.2 Regions (grid layer)

| Key | Grid operator | Where |
|---|---|---|
| CISO | California ISO | California |
| BPAT | Bonneville Power | Pacific Northwest |
| ERCO | ERCOT | Texas |
| SWPP | Southwest Power Pool | Central Plains |
| MISO | Midcontinent ISO | Upper Midwest to Louisiana |
| PJM | PJM | Mid-Atlantic and Ohio Valley |
| SOCO | Southern Company | Georgia and Alabama |
| NYIS | New York ISO | New York |
| ISNE | ISO New England | New England |

Data: EIA-930, July 1 2024 to June 30 2026, hourly. Year one is for training and tuning. **Year two is held out** and used only for reported results.

### 4.3 Operators (agents)

Each operator owns sites in three to seven regions, sized by a power law so that a few are very large. It has a fixed capacity at each site and three kinds of work:

| Kind | Example | Can wait? | Can move? | Default share |
|---|---|---|---|---|
| Firm | answering a live prompt | no | no | 50% |
| Pausable | model training | 4 to 24 h | no | 25% |
| Portable | batch inference, data processing | 4 to 24 h | yes, among its own sites | 25% |

Work is a continuous quantity (GWh), not individual jobs. At the gigawatt scale we study, one hour holds millions of jobs, and a fluid model conserves energy exactly and is easy to audit.

**What an operator can see:** its own queues and sites; each region's day-ahead demand forecast; each region's actual demand up to the previous hour; yesterday's carbon intensity. **What it can never see:** any other operator's queue, sites or plan. A test enforces this (section 10).

---

## 5. One simulated hour

```mermaid
sequenceDiagram
  participant W as New work
  participant O as Each operator
  participant G as Grid regions
  participant P as Public record
  P->>O: forecasts, last hour's actual demand, carbon
  W->>O: firm, pausable and portable work arrives
  O->>O: serve firm work first
  O->>O: score every (region, hour) slot before each deadline
  O->>O: spread flexible work over good slots
  O->>G: run this hour's share, within site limits
  G->>G: total load = everyone else + all operators
  G->>O: price from actual, not forecast, load
  G->>P: publish actual demand
  O->>O: learning operators update their Q-table
```

### 5.1 Scoring a slot

For operator *n*, work that started in region *o*, candidate region *r* and hour offset τ:

```text
load_hat[r, τ]  = forecast[r, t+τ] + crowd[r, hour of day]
cost[o, r, τ]   = price(load_hat / record[r]) + carbon_price * carbon[r] + move_cost (if r ≠ o)
weight[o, r, τ] = capacity[n, r] * exp(-sharpness * (cost - best cost) / 30)
```

Work with *h* hours left is spread over all slots with τ < h in proportion to weight. Only the τ = 0 part runs; the rest is re-planned next hour. As *sharpness* grows this becomes "send everything to the single best slot", which is the stampede. At zero it spreads evenly and ignores the grid.

### 5.2 Crowd memory: reading rivals from public data

Operators cannot ask what rivals did, but rivals leave a footprint. When a region's actual demand comes in above its forecast, night after night at 3 a.m., someone is showing up at 3 a.m. Each operator keeps a running average of that gap for every region and hour of day:

```text
crowd[r, h] <- 0.7 * crowd[r, h] + 0.3 * (actual[r] - forecast[r])
```

This replaces the old draft's "ask a peer" action. It uses only published data, so it needs no agreement between companies. It also absorbs ordinary forecast bias, so an ablation is required to show what it contributes.

### 5.3 Scarcity price

```text
price(s) = 30 * (1 + 12 * max(0, s - 0.75)^2 / 0.25^2)    dollars per MWh, s = load / record load
```

About $30 when a grid is relaxed, $160 at 90% of record and $390 at record. This is a stylized curve with the right shape, **not** a market price. Sensitivity runs vary its steepness.

### 5.4 Limits and deadlines

Firm work always runs. Flexible work fits in what is left of each site. Work reaching its last hour is placed anywhere the operator has room. Work that still does not fit is recorded as late and stays in the queue, so skipping work can never look like savings.

---

## 6. Policies compared

| Policy | Rule | Stands for |
|---|---|---|
| **No shifting** | run everything on arrival, at home | today's default |
| **Greenest grid** | send flexible work to the lowest-carbon slot | carbon-aware tools |
| **Least-strained grid** | send flexible work to the lowest-price slot | price response |
| **Best fixed rule** | one sharpness and pace for everyone, tuned on year one | the strongest simple competitor |
| **CarbonMesh** | each operator learns its own sharpness and pace, and may vary them by situation | our proposal |
| **Shared plans** | iterate until every operator has reacted to everyone's plan | unrealistic reference |

"Best fixed rule" matters most. Prior work found that simple scheduling policies often capture most of the available carbon savings [7]. If learning cannot beat one well-chosen setting, we will say so.

---

## 7. Learning

**Method:** independent tabular Q-learning, one table per operator. We chose tables over neural networks because three students and a judge can read one. Every learned decision is a row that can be printed.

**State (36 combinations):**

| Feature | Bins | Meaning |
|---|---|---|
| Temptation | 3 | how much cheaper the best slot is than running at home now |
| Crowd | 3 | how far that region recently ran above forecast |
| Time of day | 4 | night, morning, afternoon, evening |

**Actions (12):** sharpness {0.5, 1.5, 5, 60} × pace {8%, 25%, 100%}. Pace limits how much of a site's capacity an operator may add or drop per hour.

**Reward (private, no altruism):** minus the operator's own bill for flexible work: energy at the actual price, carbon, moving, late work, and a charge for its own swings. If a crowd forms, everyone in it pays more, so avoiding crowds is in each operator's interest. Queued work is valued at the recent average price through potential-based shaping, so postponing work is not mistaken for saving.

**What-if replays instead of exploration.** Ordinary Q-learning tries random actions and learns from the bill. That failed here: weather moves a bill far more than any single choice does. Instead, each operator privately replays every training hour twelve ways, once per action. Each replay has its own queue, sees the same weather, and is billed at the price that would have resulted if only that operator had acted differently. This needs only the operator's own records and published demand. It also means nobody experiments on a real grid.

```mermaid
flowchart LR
  H["One real hour<br/>public demand and forecast"] --> R["What the operator did"]
  H --> W["12 private replays<br/>one per action, own queues"]
  R -->|"rivals' effect on price"| B["Bill for each replay"]
  W --> B
  B --> Q["Update that operator's<br/>Q-table only"]
  Q -->|next hour| R
```

A situation seen only a few times leans on that action's overall average, so rare cells do not hold lucky values. Every operator starts as a stampeder (sharpest action, full pace) and has to learn its way out.

**Protocol:** train on year one, freeze the tables, evaluate on year two. Eight random sets of 24 operators are used. Each set is trained separately, then tested on the unseen year.

---

## 8. Measurements

| Metric | Definition | Why it matters |
|---|---|---|
| **Added peak** (GW) | how far each region's new maximum exceeds its record, summed | roughly the new capacity that would be needed |
| **Strain** (GWh) | energy drawn above 90% of record | exposure to emergency conditions |
| **Worst swing** (GW/h) | largest one-hour change in AI load in any region | operators must balance this in real time |
| **Typical swing** (GW/h) | mean absolute hourly change, summed over regions | everyday churn |
| **CO₂** (kt and kg/MWh) | AI load × average grid carbon intensity | climate effect |
| **Late work** (%) | flexible energy past its deadline | the price users pay |

"Record" is each region's highest hourly demand in the two-year dataset. It is a proxy for demonstrated capability, not an engineering limit.

Average carbon intensity is an accounting measure. It does not say how many emissions a shift actually avoids, which would need marginal rates.

## 9. Experiments

| ID | Command | Question | Varies |
|---|---|---|---|
| E1 | `compare` | Which policy is best over a full unseen year? | six policies × 8 fleets |
| E2 | `adoption` | What happens as more operators use the same rule? | adoption 0 to 100% |
| E3 | `growth`, `retune` | Does it get worse as AI grows? Does learning beat a rule retuned for each level? | 15 to 90 GW |
| E4 | `parts` | Which parts of CarbonMesh matter? | remove crowd memory or one state feature |
| E5 | `assumptions` | Do conclusions survive our assumptions? | scarcity curve, flexible share |
| E6 | `charge` | Can a grid operator calm the learners? | swing charge 0 to $100 per MW |
| E7 | `quitting` | Does breaking away pay? | one operator tries all 12 actions, rivals fixed |

Run with `python -m carbonmesh.experiments <command>`. `tune` picks the best fixed rule using year one only.

Policies are compared on the *same* fleets and hours, with 95% bootstrap intervals over fleets. E1 covers the whole held-out year. The others use twelve held-out weeks, four each from summer, winter and spring. The 30 GW default comes from Berkeley Lab: the midpoint of 325 to 580 TWh in 2028, minus 176 TWh in 2023 [8], is 276 TWh a year, or about 31 GW of continuous new load.

### 9.1 Results

Generated from `results/*.json`. Values are means with 95% intervals over company sets. Bills are dollars per MWh of flexible work.

**E1. Full held-out year, 30 GW, 8 fleets**

| Policy | Strain, GWh | Added peak, GW | Typical swing | Worst swing | CO₂, kg/MWh | Bill |
|---|---|---|---|---|---|---|
| No shifting | 9559 (9559 to 9559) | 17.63 (17.63 to 17.63) | 0.60 (0.60 to 0.60) | 0.24 (0.24 to 0.24) | 316.0 (316.0 to 316.0) | 53.87 (53.87 to 53.87) |
| Greenest grid | 10951 (10797 to 11090) | 17.57 (17.41 to 17.75) | 4.77 (4.71 to 4.83) | 8.44 (8.42 to 8.46) | 287.9 (286.5 to 289.6) | 75.89 (75.18 to 76.54) |
| Least-strained grid | 5349 (5331 to 5367) | 5.51 (5.46 to 5.58) | 3.42 (3.40 to 3.45) | 7.70 (7.66 to 7.76) | 299.9 (299.2 to 300.7) | 46.73 (46.39 to 47.05) |
| Best fixed rule | 5177 (5169 to 5187) | 5.34 (5.29 to 5.40) | 1.77 (1.72 to 1.82) | 3.43 (3.40 to 3.45) | 309.7 (309.5 to 310.0) | 41.99 (41.92 to 42.05) |
| CarbonMesh | 5174 (5167 to 5183) | 5.34 (5.32 to 5.36) | 1.62 (1.57 to 1.67) | 5.33 (5.22 to 5.46) | 310.2 (309.9 to 310.6) | 42.03 (41.94 to 42.12) |
| Shared plans | 5170 (5161 to 5181) | 5.35 (5.32 to 5.38) | 1.38 (1.36 to 1.41) | 2.97 (2.95 to 2.98) | 308.8 (308.6 to 309.1) | 41.32 (41.26 to 41.38) |

Without any new AI load, the same year has 1,923 GWh of strain and no added peak.

**What the companies learned.** 77% of all learned cells hold one action: sharpness 5, full pace. The learners found *how hard* to follow the forecast. They did not find useful differences between situations.

**E3. Growth, 12 held-out weeks, 4 fleets: added peak in GW, then bill**

| New AI | No shifting | Least-strained | Fixed rule tuned at 30 GW | Fixed rule retuned | CarbonMesh |
|---|---|---|---|---|---|
| 15 GW | 4.2, $55.8 | 1.4, $45.5 | 1.4, $42.2 |  | 1.4, $42.8 |
| 30 GW | 16.6, $66.9 | 4.4, $51.7 | 4.3, $45.6 |  | 4.3, $45.7 |
| 45 GW | 31.8, $83.8 | 14.1, $60.9 | 10.9, $52.4 |  | 10.9, $51.3 |
| 60 GW | 47.0, $108.2 | 28.3, $74.3 | 21.5, $64.3 | 19.7, $60.9 | 21.9, $61.1 |
| 75 GW | 62.3, $141.2 | 46.1, $98.8 | 37.0, $84.0 |  | 34.6, $76.0 |
| 90 GW | 77.8, $183.6 | 65.3, $132.7 | 54.3, $112.6 | 38.6, $94.2 | 47.6, $98.0 |

The fixed rule tuned at 30 GW goes stale: at 90 GW it costs 15% more than CarbonMesh, whose companies retrain. That comparison flatters learning, so we also retuned the fixed rule at 60 and 90 GW on year one. The retuned rule ties CarbonMesh on cost at 60 GW and beats it at 90 GW, with a 4% lower bill and 9 GW less added peak. Private learning is good enough at 30 GW. The value of coordination grows with scale.

**E4. Removing parts, 12 held-out weeks, 4 fleets**

| Version | Bill | Typical swing |
|---|---|---|
| Full CarbonMesh | 45.67 (45.50 to 45.86) | 1.98 (1.93 to 2.04) |
| No crowd memory | 46.80 (46.57 to 46.97) | 2.24 (2.15 to 2.31) |
| Cannot see the crowd feature | 45.75 (45.63 to 45.88) | 2.08 (2.00 to 2.16) |
| Cannot see the gain feature | 45.69 (45.57 to 45.85) | 2.10 (2.04 to 2.16) |
| Cannot see time of day | 45.55 (45.51 to 45.60) | 1.93 (1.90 to 1.97) |

Crowd memory helps a little. The situation features do not.

**E5. Different assumptions: bill**

| World | No shifting | Greenest | Least-strained | Fixed rule | CarbonMesh |
|---|---|---|---|---|---|
| default | 66.87 | 90.06 | 51.71 | 45.62 | 45.67 |
| gentle scarcity | 51.79 | 68.41 | 46.93 | 42.40 | 42.67 |
| harsh scarcity | 97.01 | 133.36 | 60.89 | 51.82 | 51.69 |
| less flexible | 66.87 | 88.66 | 50.15 | 44.71 | 44.98 |
| more flexible | 66.87 | 91.36 | 53.09 | 46.29 | 46.45 |

The ranking holds in every world. Chasing the greenest grid always costs more than not shifting. CarbonMesh always beats chasing the least-strained grid and stays within 1% of the fixed rule, which was not retuned for each world.

**E6. Swing charge, learners retrained at each level**

| Charge per MW | Typical swing | Worst swing | Strain, GWh |
|---|---|---|---|
| $0 | 2.90 (2.80 to 3.00) | 6.06 (5.56 to 6.87) | 2779 (2771 to 2787) |
| $10 | 1.98 (1.93 to 2.04) | 5.27 (5.14 to 5.44) | 2755 (2752 to 2759) |
| $30 | 1.70 (1.65 to 1.73) | 5.10 (4.98 to 5.22) | 2765 (2764 to 2766) |
| $100 | 1.39 (1.36 to 1.41) | 4.54 (4.40 to 4.76) | 2817 (2811 to 2822) |

**E7. Breaking away.** Five companies in each of two fleets tried every action for twelve weeks while rivals stayed put. Under a shared gentle rule (sharpness 1.5, pace 8%), the best deviation cut a company's bill by 6.5 (5.8 to 7.2)%. With learned settings it cut the bill by 1.0 (0.4 to 1.6)%, so they are close to, but not exactly at, a point where nobody gains by changing.

## 10. Verification

Automated tests must show that:

1. energy is conserved: arrivals = run + still queued, to rounding error;
2. no site exceeds capacity and no work runs outside an operator's own regions;
3. the same seed gives identical results;
4. **changing one operator's private queue does not change any other operator's decision that hour**;
5. no decision uses a future actual value;
6. metrics match small cases worked out by hand;
7. operators that start as stampeders end training with lower bills and smaller swings on weeks they never saw;
8. a higher swing charge produces calmer learned behavior.

These are in `sim/tests/`. The API has its own tests, including that a request cannot name an arbitrary file.

---

## 11. Technology choices

### 11.1 NetLogo or something else?

NetLogo is not required, so we compared options on what this model needs.

| Need | NetLogo desktop | NetLogo Web | Python + web interface |
|---|---|---|---|
| Teaches agent-based thinking | excellent | excellent | good |
| Two years × 24 operators × 9 regions × 24 hours of slots, repeated for training | slow, needs the Python extension | not practical | seconds per simulated year |
| Q-learning | awkward | awkward | natural |
| Judge opens it from a link | no, needs an install | yes, limited visuals | yes |
| Real U.S. map, side-by-side runs | difficult | difficult | designed for it |
| Automated tests | limited | limited | standard |

**Decision: Python for the model, a custom web interface for the visuals.** We keep the NetLogo *way of thinking*: simple agents, local information, emergent behavior. Running NetLogo with Python behind it would mean maintaining two copies of the state, and the RL step would cross that boundary every tick. A small NetLogo version of the core stampede would still be a worthwhile independent replication later.

### 11.2 Stack

| Layer | Choice | Reason |
|---|---|---|
| Simulation | Python 3.12, NumPy | array math over all operators at once |
| Data cleaning | Polars | fast on 1 million rows |
| Backend | FastAPI | typed requests, automatic API docs |
| Interface | React, TypeScript, Vite | common, well documented, easy for the team to extend |
| Map | D3 geo, Census shapes, Canvas for moving work | real geography, smooth animation |
| Tests | pytest | standard |

No database. Results are JSON files in git, so every published number has a history.

### 11.3 Backend interface

| Method and path | Returns |
|---|---|
| `GET /api/meta` | regions, policies, scenarios, defaults and limits |
| `POST /api/runs` | runs a scenario with chosen settings and returns its trace |
| `GET /api/results/{name}` | stored experiment results |
| `GET /api/policy` | the learned tables of three operators |
| `GET /api/health` | status |

Runs are deterministic, so identical requests are served from a cache.

---

## 12. Interface design

**Who it is for:** a judge with four minutes, then a grid planner who wants to test an assumption.

**Principle: color means trouble.** Real control rooms moved away from bright displays toward gray screens where color appears only when something is abnormal, a practice codified in the ISA-101 standard. We follow it. The map is gray while grids are healthy. Amber and red appear only as a grid nears its record. Blue is reserved for AI work and CarbonMesh. A viewer should be able to find the problem with no legend.

**Views**

1. **Control room.** Two maps of the same real week, same hour, different policy. Regions fill with strain and blue dots show work moving. A headline states the result in words. Under the maps, one scoreboard compares both policies on four measures, and a timeline shows when the worst grid was strained under each. All of that fits on a laptop screen. Below it, one chart shows a single grid's demand against its record under both policies, and a strip shows all nine grids. Phones show one map at a time with a switch.
2. **Findings.** The experiments as charts, each titled with what it shows, with uncertainty and a data table.
3. **Inside a company.** What one operator sees, what it cannot see, what it does now, and what each other setting would have done to its bill.

**Rules:** nothing essential on hover only; every animation can be paused and respects reduced-motion settings; strain is also written as a number; works on a phone; every chart states its data period.

---

## 13. Decision log

| # | Decision | Reason |
|---|---|---|
| 1 | Drop "learn when to ask peers" | information cost is negligible (section 1) |
| 2 | Study rivals who cannot share, instead of cooperating nodes | this is the real barrier |
| 3 | Lead with grid reliability, keep carbon as a measured outcome | matches the evidence and the national need |
| 4 | Drop the claim that following a signal always raises peaks | the prototype contradicted it |
| 5 | One-hour steps | EIA data is hourly; finer steps would be invented detail |
| 6 | Python and web instead of NetLogo | section 11.1 |
| 7 | Tables instead of neural networks | can be read and explained |
| 8 | What-if replays instead of random exploration | weather noise hid the effect of single actions |
| 9 | Remove the backlog feature (108 states to 36) | it left many cells almost unvisited and did not lower bills |
| 10 | Remove the claim that operators learn *when* to hold back | the learned tables are nearly constant (section 9) |
| 11 | Add E6 and E7 | private bills barely price swings, and a strategy is only useful if selfish operators keep it |
| 12 | Tune the fixed rule by cost on year one, not by hand | the first hand-picked setting was a weaker competitor |
| 13 | Add `retune` after E3 looked like a win for learning | the fixed rule had been left at its 30 GW setting, which was not a fair test |

## 14. Known limits

- Regions are treated as single pools. Real constraints are often local.
- Hourly steps hide the fastest swings, which are the ones grid engineers worry about most. Our swing numbers are therefore conservative in time resolution.
- Operators, sites and workload mix are synthetic. No company publishes them.
- EIA demand already contains today's data centers. We add new load on top.
- Forecasts are treated as available 24 hours ahead at every hour. Real grids publish them once a day, so operators here see some hours a little early.
- "Record" uses both years of data. In a real deployment the held-out year's record would not be known in advance.
- Each grid's forecast is assumed to include AI load at its long-run average. Operators know that regional average, but not who is behind it.
- "Shared plans" is an iterative heuristic, not a proven optimum. It is a strong reference, not an upper bound.
- The crowd signal would be weaker in reality, because ordinary forecast error hides small footprints.

## 15. References

1. Aslan, J. et al. (2018). Electricity Intensity of Internet Data Transmission. *Journal of Industrial Ecology*. https://doi.org/10.1111/jiec.12630 (2015 estimate, halving about every two years)
2. Elsworth, C. et al. (2025). Measuring the environmental impact of delivering AI at Google Scale. https://arxiv.org/abs/2508.15734
3. Norris, T. et al. (2025). Rethinking Load Growth. Duke University. https://nicholasinstitute.duke.edu/publications/rethinking-load-growth
4. The White House (2025). America's AI Action Plan. https://www.whitehouse.gov/wp-content/uploads/2025/07/Americas-AI-Action-Plan.pdf
5. Green Software Foundation. Carbon Aware SDK. https://carbon-aware-sdk.greensoftware.foundation/docs/overview
6. Arthur, W. B. (1994). Inductive Reasoning and Bounded Rationality. *American Economic Review*, 84(2), 406–411.
7. Sukprasert, T. et al. (2024). On the Limitations of Carbon-Aware Temporal and Spatial Workload Shifting in the Cloud. *EuroSys*. https://arxiv.org/abs/2306.06502
8. Lawrence Berkeley National Laboratory (2024). 2024 United States Data Center Energy Usage Report. https://eta-publications.lbl.gov/publications/2024-lbnl-data-center-energy-usage-report
9. Lin, L., & Chien, A. A. (2023). Adapting Datacenter Capacity for Greener Datacenters and Grid. https://arxiv.org/abs/2301.03148 (shows large single adaptations can harm the grid)
10. U.S. EIA. Hourly Electric Grid Monitor (EIA-930). https://www.eia.gov/electricity/gridmonitor/
11. Hirth, L. (2026). Smart charging without rebound peaks. https://arxiv.org/abs/2610.34133 (the same herding effect in electric cars, and how price feedback limits it)
12. Jiang, W. et al. (2025). Can Carbon-Aware Electric Load Shifting Reduce Emissions? https://arxiv.org/abs/2504.07248 (many carbon-following users inside a market model)
