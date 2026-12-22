# CarbonMesh design document

**Status:** written before the implementation, then corrected to match it. Section 13 lists every place the design changed and why. Measured results are in section 9. Version 2 (December 22, 2026) added the crowd forecast, learning that never stops, the ramp limit and the job planner.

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
- G4. Give each kind of user something to do: a company can plan one job, and a grid planner can see how much AI a region has room for.
- G5. Make every number reproducible from one command and a fixed seed.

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
    CROWD["crowd.py<br/>predicts rivals from public data"]
    ENGINE["engine.py<br/>hour-by-hour simulation"]
    POL["policies.py<br/>decision rules"]
    LEARN["learn.py<br/>Q-learning"]
    EXP["experiments.py<br/>held-out evaluation"]
    PLAN["planner.py<br/>advice for one job"]
    API["api.py<br/>FastAPI"]
  end
  subgraph Web["web/ (TypeScript, React)"]
    CTRL["Control room<br/>side-by-side map"]
    JOB["Plan a job<br/>for a company"]
    ROOM["Room for AI<br/>for a grid planner"]
    AGENT["Inside a company<br/>learned policy"]
    FIND["Findings<br/>charts"]
  end
  EIA --> DATA --> ENGINE
  FLEET --> ENGINE
  POL <--> ENGINE
  LEARN <--> ENGINE
  CROWD <--> ENGINE
  ENGINE --> EXP
  ENGINE --> PLAN --> API
  ENGINE --> API
  API -->|custom settings| CTRL
  API -->|any job| JOB
  EXP -.->|exported files, no server needed| Web
```

The browser never simulates anything. It draws *traces* produced by one engine, so the number on the map and the number in the paper cannot disagree. Everything a visitor sees first comes from files exported ahead of time, so pages open at once and still work if the server is down. The API answers anything that was not recorded, such as other slider settings and other jobs.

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
    crowd.py              the crowd forecast: predicts rivals from public data
    policies.py           the decision rules being compared
    learn.py              Q-learning state, actions, training, learning on the job
    planner.py            advice for one job, checked against what happened
    metrics.py            peak, strain, swing, carbon, lateness
    experiments.py        held-out evaluation, sweeps, ablations
    payload.py            everything the web app receives, built once
    export.py             writes payloads as files, for hosting without a server
    api.py                serves the same payloads over HTTP
  tests/                  conservation, capacity, privacy, no peeking, crowd forecast, planner, API
api/index.py              entry point for the hosted backend
vercel.json               builds the site and the backend into one deployment
results/                  measured results (JSON) and trained policy
web/
  src/views/              the five pages: control room, plan a job, room for AI, inside a company, findings
  src/charts/             map, timeline, scoreboard, one-grid week, crowd forecast, job schedule, line and bar charts
  src/ui/                 controls and page parts shared by every view
  src/lib/                data loading, playback clock, colors, geography, link state
  src/styles/             one stylesheet per view, plus shared base and chart styles
  public/data/            recorded runs, plans and results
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

**What an operator can see:** its own queues and sites; each region's day-ahead demand forecast; each region's actual demand up to the previous hour; yesterday's carbon intensity; how much data center capacity each region has in total. **What it can never see:** any other operator's queue, sites or plan. A test enforces this (section 10).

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
load_hat[r, τ]  = forecast[r, t+τ] + crowd[r, τ]
cost[o, r, τ]   = price(load_hat / record[r]) + carbon_price * carbon[r] + move_cost (if r ≠ o)
weight[o, r, τ] = capacity[n, r] * exp(-sharpness * (cost - best cost) / 30)
```

Work with *h* hours left is spread over all slots with τ < h in proportion to weight. Only the τ = 0 part runs; the rest is re-planned next hour. As *sharpness* grows this becomes "send everything to the single best slot", which is the stampede. At zero it spreads evenly and ignores the grid.

### 5.2 The crowd forecast: predicting rivals from public data

Operators cannot ask what rivals plan, but two public facts give rivals away.

1. **They leave a footprint.** When a region keeps coming in above its forecast at 3 a.m., someone is showing up at 3 a.m. The *usual surprise* is a running average of that gap for every region and hour of day.
2. **They read the same forecast.** An operator can score tomorrow's slots the way any rival would, and expect a crowd wherever the public forecast looks best.

The crowd forecast combines both. For every region and each of the next 24 hours it predicts

```text
crowd[r, τ] = usual[r, hour] + clip(weights[r] · inputs[r, τ], ± data center capacity in r)
```

The twelve inputs are a constant, the usual surprise, the latest surprise (plain and fading with τ), and eight measures of how attractive the slot looks to anybody reading the public forecast. Those eight cover two levels of sharpness, two scopes (compared with the whole country, or with other hours in the same region), and the forecast with and without the usual surprise added.

The weights come from ridge regression, refit every 24 hours on every guess made so far. Older evidence fades with a half-life of 60 days. With no evidence the forecast equals the usual surprise, and a penalty pulls it back toward that whenever evidence is thin. It uses published numbers only, so any operator can compute it alone and all of them get the same answer. It also absorbs ordinary forecast error, so E4 and E5 measure what it adds.

### 5.3 Scarcity price

```text
price(s) = 30 * (1 + 12 * max(0, s - 0.75)^2 / 0.25^2)    dollars per MWh, s = load / record load
```

About $30 when a grid is relaxed, $160 at 90% of record and $390 at record. This is a stylized curve with the right shape, **not** a market price. Sensitivity runs vary its steepness.

### 5.4 Limits and deadlines

Firm work always runs. Flexible work fits in what is left of each site. Work reaching its last hour is placed anywhere the operator has room. Work that still does not fit is recorded as late and stays in the queue, so skipping work can never look like savings.

### 5.5 The ramp limit

A grid operator can cap how much of a site's capacity planned work may add or drop per hour. We use 12%, chosen on year one from four levels. It is easy to check from a meter and needs no one's plans. Firm work and work about to miss its deadline are exempt, so total load can still move faster than the limit.

---

## 6. Policies compared

| Policy | Rule | Stands for |
|---|---|---|
| **No shifting** | run everything on arrival, at home | today's default |
| **Greenest grid** | send flexible work to the lowest-carbon slot | carbon-aware tools |
| **Least-strained grid** | send flexible work to the lowest-price slot | price response |
| **Best fixed rule** | one sharpness and pace for everyone, tuned on year one | the strongest simple competitor |
| **CarbonMesh** | each operator uses the crowd forecast, and learns its own sharpness and pace, which may vary by situation | our proposal |
| **CarbonMesh + ramp limit** | the same, retrained under one grid rule (section 5.5) | our proposal, with a grid operator taking part |
| **Shared plans** | iterate until every operator has reacted to everyone's plan | unrealistic reference |

"Best fixed rule" matters most. Prior work found that simple scheduling policies often capture most of the available carbon savings [7]. If learning cannot beat one well-chosen setting, we will say so.

---

## 7. Learning

**Method:** independent tabular Q-learning, one table per operator. We chose tables over neural networks because three students and a judge can read one. Every learned decision is a row that can be printed.

**State (36 combinations):**

| Feature | Bins | Meaning |
|---|---|---|
| Temptation | 3 | how much cheaper the best slot is than running at home now |
| Crowd | 3 | how large a crowd the crowd forecast expects in the best slot |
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

**Learning on the job.** The what-if replays need only an operator's own records and published demand, so they can go on after training. In E3b the tables and the crowd forecast keep updating while AI load triples during the unseen year.

**Protocol:** train on year one, freeze the Q-tables, evaluate on year two. The crowd forecast keeps refitting, always on hours that have already passed. In E3b the tables keep learning too. Eight random sets of 24 operators are used. Each set is trained separately, then tested on the unseen year.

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
| E1 | `compare` | Which policy is best over a full unseen year? | seven policies × 8 fleets |
| E2 | `adoption` | What happens as more operators use the same rule? | adoption 0 to 100% |
| E3 | `growth` | How much AI fits before the grid is as strained as it is with 30 GW unshifted? | 15 to 90 GW, companies retrained and the fixed rule retuned at each level |
| E3b | `keeping_up` | Who copes when AI load triples and nobody retunes anything? | learning on or off, all 12 fixed settings |
| E4 | `forecast` | Does the crowd forecast beat simpler guesses? | public forecast, usual surprise, crowd forecast |
| E5 | `parts` | Which parts of CarbonMesh matter? | remove the prediction, one state feature, or private learning |
| E6 | `assumptions` | Do conclusions survive our assumptions? | scarcity curve, flexible share |
| E7 | `limit` | What could a grid operator do? | ramp limit from none to 5% of capacity per hour |
| E8 | `quitting` | Does breaking away pay? | one operator tries all 12 actions, rivals fixed |
| E9 | `planning` | Is the job planner's advice good? | three jobs, planned every 8 hours in 24 unseen weeks |

Run with `python -m carbonmesh.experiments <command>`. `tune` picks the best fixed rule using year one only.

Policies are compared on the *same* fleets and hours, with 95% bootstrap intervals over fleets. E1 covers the whole held-out year. The others use twelve held-out weeks, four each from summer, winter and spring. The 30 GW default comes from Berkeley Lab: the midpoint of 325 to 580 TWh in 2028, minus 176 TWh in 2023 [8], is 276 TWh a year, or about 31 GW of continuous new load.

### 9.1 Results

Tables are written by `docs/results.py` from `results/*.json`. Values are means with 95% intervals over company sets. Bills are dollars per MWh of flexible work.

<!-- results:compare -->
**E1. Full held-out year, 30 GW, 8 fleets**

| Policy | Strain, GWh | Added peak, GW | Typical swing | Worst swing | CO₂, kg/MWh | Bill |
|---|---|---|---|---|---|---|
| No shifting | 9559 (9559 to 9559) | 17.63 (17.63 to 17.63) | 0.60 (0.60 to 0.60) | 0.24 (0.24 to 0.24) | 316.0 (316.0 to 316.0) | 53.87 (53.87 to 53.87) |
| Greenest grid | 10951 (10797 to 11090) | 17.57 (17.41 to 17.75) | 4.77 (4.71 to 4.83) | 8.44 (8.42 to 8.46) | 287.9 (286.5 to 289.6) | 75.89 (75.18 to 76.54) |
| Least-strained grid | 5349 (5331 to 5367) | 5.51 (5.46 to 5.58) | 3.42 (3.40 to 3.45) | 7.70 (7.66 to 7.76) | 299.9 (299.2 to 300.7) | 46.73 (46.39 to 47.05) |
| Best fixed rule | 5177 (5169 to 5187) | 5.34 (5.29 to 5.40) | 1.77 (1.72 to 1.82) | 3.43 (3.40 to 3.45) | 309.7 (309.5 to 310.0) | 41.99 (41.92 to 42.05) |
| CarbonMesh | 5166 (5156 to 5178) | 5.42 (5.40 to 5.45) | 1.55 (1.51 to 1.58) | 5.81 (5.60 to 6.03) | 310.3 (310.0 to 310.7) | 41.42 (41.37 to 41.47) |
| CarbonMesh + ramp limit | 5198 (5192 to 5205) | 5.49 (5.47 to 5.52) | 1.46 (1.42 to 1.50) | 1.97 (1.92 to 2.00) | 311.4 (310.9 to 311.8) | 42.09 (41.99 to 42.20) |
| Shared plans | 5170 (5161 to 5181) | 5.35 (5.32 to 5.38) | 1.38 (1.36 to 1.41) | 2.97 (2.95 to 2.98) | 308.8 (308.6 to 309.1) | 41.32 (41.26 to 41.38) |
<!-- end -->

On strain, peaks and carbon, the fixed rule, both versions of CarbonMesh and shared plans are within a few percent of one another. They differ in swings and in cost. CarbonMesh alone is 1.3% cheaper than the best fixed rule and has the larger worst swing. With the ramp limit it costs about the same as the fixed rule (0.2% more) and has the smallest worst swing of any strategy that shifts work.

<!-- results:growth -->
**E3. Growth, 12 held-out weeks, 4 fleets: added peak in GW, then bill**

| New AI | No shifting | Least-strained grid | Best fixed rule | Fixed rule, retuned at each level | CarbonMesh | CarbonMesh + ramp limit | Shared plans |
|---|---|---|---|---|---|---|---|
| 15 GW | 4.2, $55.8 | 1.4, $45.5 | 1.4, $42.2 | 1.4, $42.1 | 1.4, $42.4 | 1.4, $43.9 | 1.4, $42.0 |
| 30 GW | 16.6, $66.9 | 4.4, $51.7 | 4.3, $45.6 | 4.3, $45.6 | 4.3, $45.0 | 4.4, $45.8 | 4.2, $44.8 |
| 45 GW | 31.8, $83.8 | 14.1, $60.9 | 10.9, $52.4 | 10.8, $51.7 | 11.7, $50.2 | 10.7, $50.7 | 9.7, $50.0 |
| 60 GW | 47.0, $108.2 | 28.3, $74.3 | 21.5, $64.3 | 19.7, $60.9 | 22.8, $59.5 | 20.4, $58.7 | 19.7, $58.7 |
| 75 GW | 62.3, $141.2 | 46.1, $98.8 | 37.0, $84.0 | 32.1, $74.7 | 32.7, $73.6 | 30.0, $71.7 | 33.7, $72.9 |
| 90 GW | 77.8, $183.6 | 65.3, $132.7 | 54.3, $112.6 | 38.6, $94.2 | 44.6, $93.8 | 40.8, $90.4 | 46.7, $94.2 |

**Room for AI: the load that causes as much trouble as 30 GW with no shifting, GW**

| Policy | Same strain | Same added peak |
|---|---|---|
| No shifting | 30.0 (30.0 to 30.0) | 30.0 (30.0 to 30.0) |
| Greenest grid | 28.2 (27.9 to 28.7) | 29.2 (29.0 to 29.4) |
| Least-strained grid | 46.5 (46.4 to 46.7) | 47.6 (46.7 to 48.6) |
| Best fixed rule | 48.4 (48.3 to 48.4) | 53.1 (51.9 to 54.0) |
| Fixed rule, retuned at each level | 48.7 (48.6 to 48.7) | 54.7 (54.4 to 55.0) |
| CarbonMesh | 49.2 (48.8 to 49.3) | 51.7 (50.0 to 52.8) |
| CarbonMesh + ramp limit | 48.8 (48.7 to 48.9) | 54.1 (52.9 to 54.9) |
| Shared plans | 49.0 (49.0 to 49.0) | 55.3 (54.6 to 56.0) |
<!-- end -->

CarbonMesh has a lower bill than the retuned fixed rule from 30 GW up, but from 45 GW up it adds a larger peak. The ramp limit costs about 2% more at 30 GW and saves money from 60 GW up, when companies moving at full pace start to hurt each other.

"Room for AI" uses straight-line interpolation between the tested levels. The strain measure barely separates the good policies (48.4 to 49.2 GW). The peak measure separates them more, and there CarbonMesh alone comes behind both fixed rules.

<!-- results:keeping_up -->
**E3b. AI load grows from 30 to 90 GW during the held-out year, 4 fleets: bill**

| Policy | Whole year | Month at 31 GW | Month at 53 GW | Month at 83 GW |
|---|---|---|---|---|
| CarbonMesh | 50.4 (50.4 to 50.5) | 52.0 | 45.8 | 55.4 |
| CarbonMesh + ramp limit | 50.2 (50.1 to 50.4) | 52.2 | 45.1 | 55.4 |
| CarbonMesh, all learning off | 58.7 (58.3 to 59.2) | 52.0 | 48.8 | 75.5 |
| Shared plans | 49.0 (49.0 to 49.1) | 51.5 | 43.8 | 54.8 |
| No shifting | 83.3 (83.3 to 83.3) | 104.6 | 60.1 | 123.3 |
| Greenest grid | 193.3 (191.8 to 195.1) | 126.1 | 152.3 | 314.9 |
| Least-strained grid | 64.6 (64.5 to 64.8) | 59.7 | 57.1 | 75.8 |
| Best fixed rule | 55.1 (55.0 to 55.3) | 51.6 | 49.3 | 64.2 |
| Best of 12 fixed settings, chosen afterwards (1.5,0.08) | 51.8 (51.6 to 51.9) | 58.6 | 45.6 | 58.7 |
<!-- end -->

This is the strongest case for learning. The start-of-year fixed rule falls behind as load grows, and so do the same trained companies once their learning is frozen. The best fixed setting chosen with hindsight still costs more over the year than companies that kept learning. The frozen companies show that the benefit comes from continuing to learn, since their starting tables are identical. The ramp limit makes almost no difference to the bill here, but it cuts the worst swing from 13.9 to 8.2 GW.

<!-- results:forecast -->
**E4. Average forecast miss per grid over the next 24 hours, GW**

| Forecast | 30 GW of AI | 90 GW of AI |
|---|---|---|
| Public forecast | 1.94 (1.92 to 1.95) | 3.01 (2.98 to 3.06) |
| Plus the usual surprise | 1.02 (1.02 to 1.02) | 1.53 (1.51 to 1.57) |
| Crowd forecast | 0.92 (0.92 to 0.93) | 1.40 (1.37 to 1.44) |
<!-- end -->

Most of the gain comes from remembering the usual surprise for each region and hour. Regression on public inputs removes a further 9% of the miss. The surprise includes ordinary forecast error by the grid operator as well as rivals, so not all of this is crowd prediction.

<!-- results:parts -->
**E5. Removing parts, 12 held-out weeks, 4 fleets: bill**

| Version | 30 GW | 90 GW |
|---|---|---|
| Full CarbonMesh | 45.05 (44.92 to 45.17) | 93.77 (92.54 to 95.48) |
| Usual surprise only, no prediction | 45.58 (45.47 to 45.77) | 98.32 (97.42 to 99.18) |
| Public forecast only | 47.11 (46.76 to 47.40) | 107.01 (105.18 to 109.81) |
| Cannot see the crowd feature | 45.18 (45.08 to 45.30) | not run |
| Cannot see the gain feature | 45.00 (44.88 to 45.15) | not run |
| Cannot see time of day | 45.08 (45.01 to 45.15) | not run |
| Crowd forecast, one tuned rule for everybody | 44.73 (44.67 to 44.81) | 87.25 (86.92 to 87.48) |
<!-- end -->

The crowd forecast is the part that matters. Without it the bill rises 5% at 30 GW and 14% at 90 GW. The three state features make almost no difference at 30 GW, so a simpler learner would do as well there.

The last row keeps the forecast and replaces private learning with one setting for everybody, tuned on year one. It is cheaper at both levels, by 0.7% and 7%, with a far smaller worst swing. That is the price of leaving each company to look after itself: at 90 GW each one moves faster than is good for the group. A ramp limit recovers about half of the gap (90.4).

<!-- results:assumptions -->
**E6. Different assumptions: bill**

| World | No shifting | Greenest grid | Least-strained grid | Best fixed rule | CarbonMesh |
|---|---|---|---|---|---|
| default | 66.87 | 90.06 | 51.71 | 45.62 | 45.05 |
| gentle scarcity | 51.79 | 68.41 | 46.93 | 42.40 | 42.20 |
| harsh scarcity | 97.01 | 133.36 | 60.89 | 51.82 | 50.48 |
| less flexible | 66.87 | 88.66 | 50.15 | 44.71 | 44.56 |
| more flexible | 66.87 | 91.36 | 53.09 | 46.29 | 45.82 |
<!-- end -->

The order of the policies is the same in all five worlds. CarbonMesh costs 0.3% to 2.6% less than the best fixed rule each time, and the margin grows with the penalty for crowding. The companies retrained in each world, while the fixed rule kept the setting tuned in the default one. The fixed rule keeps the smaller worst swing in every world. Chasing the greenest grid costs more than not shifting in all five.

<!-- results:limit -->
**E7. Ramp limit, companies retrained at each level**

| New AI | Limit per hour | Typical swing | Worst swing | Strain, GWh | Bill |
|---|---|---|---|---|---|
| 30 GW | none | 2.06 (1.98 to 2.12) | 5.98 (5.60 to 6.32) | 2761 (2757 to 2765) | 45.05 (44.92 to 45.17) |
| 30 GW | 12% | 1.72 (1.69 to 1.74) | 2.00 (1.93 to 2.04) | 2775 (2771 to 2780) | 45.77 (45.62 to 45.93) |
| 30 GW | 8% | 1.50 (1.47 to 1.52) | 1.58 (1.56 to 1.59) | 2885 (2874 to 2893) | 47.21 (46.96 to 47.42) |
| 30 GW | 5% | 1.11 (1.09 to 1.13) | 1.24 (1.22 to 1.26) | 3167 (3148 to 3187) | 50.26 (50.20 to 50.33) |
| 90 GW | none | 7.52 (7.17 to 8.01) | 13.50 (11.74 to 15.16) | 13060 (12924 to 13195) | 93.77 (92.54 to 95.48) |
| 90 GW | 12% | 5.86 (5.70 to 6.01) | 6.36 (5.96 to 6.64) | 13170 (13118 to 13221) | 90.45 (89.92 to 90.98) |
| 90 GW | 8% | 5.21 (5.12 to 5.31) | 5.29 (5.08 to 5.52) | 13613 (13552 to 13673) | 91.41 (90.89 to 91.98) |
| 90 GW | 5% | 4.15 (4.06 to 4.24) | 4.86 (4.28 to 5.79) | 14452 (14395 to 14556) | 93.84 (93.26 to 94.66) |
<!-- end -->

A limit of 12% of capacity per hour was the cheapest on year one at 90 GW, and it is what the tool calls "CarbonMesh + limit". It cuts the worst swing by two thirds at 30 GW and by half at 90 GW. At 30 GW the companies pay 1.6% more for that, and at 90 GW they pay 3.5% less. Tighter limits calm swings further, but they leave too little room to avoid bad hours, so strain rises.

<!-- results:quitting -->
**E8. Breaking away: best saving for one company, 10 companies**

| Everyone else uses | Average saving |
|---|---|
| A gentle rule (sharpness 1.5, pace 8%) | 6.5 (5.7 to 7.2)% |
| What they learned | 0.6 (0.4 to 0.9)% |
<!-- end -->

A gentle rule that everybody follows is unstable, because a company that breaks it saves 6.5% on average. Once companies have learned for themselves, the best switch to any other single setting saves 0.6%. Ten companies in two fleets were tested, with rivals held fixed, so this shows little reason to leave and is not a proof of equilibrium.

<!-- results:planning -->
**E9. The job planner, judged by what really happened: dollars per MWh**

| Job | Times planned | Run now at home | Greenest hours | CarbonMesh | Cheaper than running now | Dearer than running now |
|---|---|---|---|---|---|---|
| All jobs | 6048 | 56.5 | 59.0 | 37.9 | 44% | 5% |
| Train a model | 2016 | 67.1 | 76.0 | 39.0 | 41% | 3% |
| Nightly batch | 2016 | 44.3 | 41.0 | 37.7 | 18% | 1% |
| Urgent job | 2016 | 58.1 | 59.9 | 37.2 | 72% | 11% |
<!-- end -->

The planner pays off in expensive hours. When nothing is to be gained it says to run the job at once, which is why "cheaper" and "dearer" do not add up to 100%. Before that check existed, 54% of its plans came out slightly dearer than running at once. We found the problem in this test, then designed the check using training-year weeks and reran the test once. Costs are judged with rivals' schedules held as they happened, so a planned job does not change what others do.

## 10. Verification

Automated tests must show that:

1. energy is conserved: arrivals = run + still queued, to rounding error;
2. no site exceeds capacity and no work runs outside an operator's own regions;
3. the same seed gives identical results;
4. **changing one operator's private queue does not change any other operator's decision that hour**;
5. no decision uses a future actual value;
6. metrics match small cases worked out by hand;
7. operators that start as stampeders end training with lower bills and smaller swings on weeks they never saw;
8. the crowd forecast beats both the public forecast and plain memory on unseen weeks, never uses the future, and stays within what data centers can draw;
9. planned jobs do all their work within every limit, and no plan depends on what happens next;
10. load growth keeps queued work, and a ramp limit slows planned changes.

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
| `GET /api/runs` | one simulated week for a strategy, AI load, share of companies taking part and share of work that can wait |
| `POST /api/plans` | when and where one job should run, three ways, with the forecast cost and the real cost of each |
| `GET /api/meta` | regions, strategies, weeks, example jobs and limits |
| `GET /api/results/{name}` | stored experiment results |
| `GET /api/policy` | the learned tables of three operators |
| `GET /api/health` | status |

Interactive documentation is at `/api/docs`.

**Design rules.** Every answer depends only on the request, so the server keeps no state and runs can be cached at the network edge. Every input has a type, a range and a description, and unknown fields are refused. Nothing a visitor types is stored. A job that cannot finish in time gets an explanation, not a number.

### 11.4 The job planner

The planner stands at one hour of a replayed week and sees what a company would have seen then: the public forecast, yesterday's power mix and the crowd forecast. It borrows the learned strategy of the trained company closest in size, and spreads the job over slots by the same scoring as section 5.1, within the job's own power limit and deadline. If that is not expected to cost less than running at home at once, the advice is to run at once. We added this check after E9 showed the planner moving work for nothing on calm days, and confirmed it on the training year. Two simple alternatives are planned beside it, running at home at once and chasing the greenest hours. All three are then billed at the load that really followed. A test changes the future and checks that no plan moves.

### 11.5 Hosting

`vercel.json` builds the site and `api/index.py` into one Vercel project, so the page and the backend share an address. The backend needs only NumPy and FastAPI plus the files in `data/processed` and `results`.

---

## 12. Interface design

**Who it is for:** a grid planner deciding how much AI a region can take, a company deciding where to run a job, and a judge with four minutes.

**Principle: color means trouble.** Real control rooms moved away from bright displays toward gray screens where color appears only when something is abnormal, a practice codified in the ISA-101 standard. We follow it. The map is gray while grids are healthy. Amber and red appear only as a grid nears its record. Blue is reserved for AI work and CarbonMesh. A viewer should be able to find the problem with no legend.

**Views**

1. **Control room.** Two maps of the same real week, same hour, different policy. Regions fill with strain and blue dots show work moving. A headline states the result in words. Under the maps, one scoreboard compares both policies on four measures, and a timeline shows when the worst grid was strained under each. All of that fits on a laptop screen. Below it, one chart shows a single grid's demand against its record under both policies, and a strip shows all nine grids. Phones show one map at a time with a switch.
2. **Plan a job.** For a company. Describe one job and get a schedule in words, as a chart of every hour and grid, and as a file. A table compares it with two simple alternatives, using what really happened that day.
3. **Room for AI.** For a grid planner. How much AI each strategy lets the same grid absorb, which grids would need new supply first, and what a ramp limit would do.
4. **Inside a company.** What one operator sees, what it cannot see, how good its guess about the crowd is, what it does now, and what each other setting would have done to its bill.
5. **Findings.** The experiments as charts, each titled with what it shows, with uncertainty and a data table.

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
| 13 | Retune the fixed rule at every load level in E3 | left at its 30 GW setting it was an unfair competitor |
| 14 | Predict the crowd instead of only remembering it | version 1 lost to a retuned rule at 90 GW because averages lag behind a crowd that moves |
| 15 | Limit only the crowd forecast's correction, not the whole forecast | clipping the whole surprise also cut off ordinary forecast error and made it worse than plain memory at 30 GW |
| 16 | Keep learning after training, and test it on growing load | a fixed world gives learning no advantage over careful tuning, and AI load is not fixed |
| 17 | Replace the swing charge with a ramp limit | a limit is easier to write into a connection agreement and to check than a new charge |
| 18 | Give the backend a job planner | a replay alone gave visitors nothing to use |

## 14. Known limits

- Regions are treated as single pools. Real constraints are often local.
- Hourly steps hide the fastest swings, which are the ones grid engineers worry about most. Our swing numbers are therefore conservative in time resolution.
- Operators, sites and workload mix are synthetic. No company publishes them.
- EIA demand already contains today's data centers. We add new load on top.
- Forecasts are treated as available 24 hours ahead at every hour. Real grids publish them once a day, so operators here see some hours a little early.
- "Record" uses both years of data. In a real deployment the held-out year's record would not be known in advance.
- Each grid's forecast is assumed to include AI load at its long-run average. Operators know that regional average, but not who is behind it.
- "Shared plans" is an iterative heuristic, not a proven optimum. It is a strong reference, not an upper bound.
- The crowd forecast assumes the total data center capacity in each region is known, and that rivals react to the public forecast. Rivals who also predict each other are covered, because all 24 do so here. Rivals with private forecasts are not.
- In Plan a job, the job is too small to change what rivals do, so their load is replayed unchanged.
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
