# CarbonMesh

## Can rival AI companies ease the strain on the power grid without stampeding it?

**2027 Presidential SI Challenge, High School Trailblazer Track**

Stuyvesant High School, New York, NY

| Team member | Grade |
|---|---|
| Andrew Chin | 12 |
| Tahmid Islam | <span class="todo">[grade]</span> |
| Alex Wang | <span class="todo">[grade]</span> |

**Team Leader:** <span class="todo">[name of the registered adult, and their school or community group]</span>

**Presentation video:** <span class="todo">[password-free link, four minutes at most]</span>

**Try the tool:** [carbonmesh.vercel.app](https://carbonmesh.vercel.app)

**Code and data:** [github.com/achxn28/presidential-si-challenge](https://github.com/achxn28/presidential-si-challenge)

<!-- page -->
# Summary

AI data centers are becoming one of the largest new loads on the American power grid. Berkeley Lab estimates that U.S. data centers used 176 TWh in 2023 and could use 325 to 580 TWh in 2028 [1]. Part of the answer may be flexibility, because some AI work, such as training a model, can wait a few hours or run in another state. If data centers keep that work out of strained hours, the grid can serve more of them.

The difficulty is that the companies are rivals. They all see the same public forecast, and none of them will tell the others its plans, so they can easily all pick the same "good" hour and turn it into a bad one.

**CarbonMesh** gives each company a way to predict the crowd without asking anyone. It learns from public demand data where rivals tend to go, and it learns from its own bills how to respond. We tested it in a simulation of 24 competing AI companies on nine real U.S. grids, using two years of federal hourly data. The companies trained on the first year, and every result below comes from the second.

- **Chasing the greenest grid backfires.** When every company does it, the grid is under 15% more strain than if nobody had shifted any work.
- **CarbonMesh cuts strain by 46%** and new demand peaks by 69%, compared with no shifting, at 30 GW of new AI load.
- **The same grid has room for more AI.** About 49 GW of AI using CarbonMesh causes no more strain than 30 GW that never shifts.
- **It keeps up as AI grows.** When AI load tripled during the test year, companies that kept learning paid 9% less than companies on a fixed rule.
- **It needs one rule from the grid.** Companies that learn alone still cause sudden jumps, so we recommend a limit on how fast they may change their load.

The working tool lets a grid planner see how much AI each grid can take, and lets a company plan a real job hour by hour. It is a simulation and does not control anything. No planner or company has tested it yet.

<span class="todo">[Team: one or two sentences on how this project changed your understanding of AI and its responsible use. The judges ask for this in the summary.]</span>

<!-- page -->
# The objective

## The problem

A power grid has to match supply and demand every second. The hardest hours are rare, such as a January freeze or an August evening, and grids are built to survive them, so new load that stays out of those hours is far easier to serve. Researchers at Duke University estimate that 76 GW of new load could fit on today's grid if it cut back for just 0.25% of its maximum uptime [2]. The federal AI Action Plan calls for "new and novel ways for large power consumers to manage their power consumption during critical grid periods" [3].

Most tools for this advise one company at a time. They read a public signal, such as where power is cleanest right now, and suggest moving work there. That advice stops working once everyone follows it.

Economists call this the **El Farol bar problem** [4]. A bar is only fun when it isn't crowded, and nobody can ask the others whether they are going. If they all predict a quiet night, they all show up.

Grid operators already worry about large loads acting together. On July 10, 2024, a line fault led about 1,500 MW of data center-type load to disconnect at nearly the same moment, which operators had not anticipated [5]. The cause was different from the one we study.

## Our question

**Can competing AI companies, who cannot see each other's plans, learn to relieve the grid without stampeding it?**

| We ask | We measure |
|---|---|
| Does copying one signal hurt the grid? | Strain, new peaks and swings |
| Can private learning replace shared plans? | Cost next to full sharing |
| Would a selfish company stay? | What it could save by leaving |
| Does it hold up as AI grows? | Results at 15 to 90 GW of AI |
| What could a grid operator do? | The effect of a ramp limit |

## Who it affects

Families and businesses pay for new power plants and lines when peaks grow. Grid operators have to keep the system balanced, and AI companies need grid connections. All of them gain if flexible load behaves predictably.

<!-- page -->
# The solution

## A country of rivals

The model has two layers. The lower one is public and holds nine real grid regions. The upper one is private and holds 24 companies, each with data centers in three to seven regions. The companies have no links to each other and only interact by using the same grids.

<!-- figure:network Three of the 24 companies. Blue lines show where each has data centers. Companies cannot see one another. -->

Each hour of the simulation follows the same steps:

1. New work arrives. Half must run now, a quarter can wait 4 to 24 hours, and a quarter can wait *and* move to the company's other sites.
2. Each company reads the public demand forecast and scores every region and hour it could use.
3. It spreads its flexible work over the good options, within the limits of its sites and deadlines.
4. The grid sets a price from the load that actually shows up, so when everyone arrives together, everyone pays more.

Demand, forecasts and power mix come from the U.S. Energy Information Administration's hourly grid monitor [6], July 2024 to June 2026. The 30 GW of new AI load comes from Berkeley Lab's projected growth to 2028 [1]. We invented the companies, because real ones do not publish these details.

## Predicting rivals without asking them

Two public facts give rivals away. If demand in a region keeps coming in above forecast at 3 a.m., somebody is showing up there at 3 a.m. And because rivals read the same forecast, a company can work out where it would go in their place. Our **crowd forecast** combines the two in a regression model with 12 public inputs, which corrects itself every day against the demand just published.

<!-- page -->
# The solution: learning a strategy

A company makes two choices each hour: **how sharply** to follow the forecast, from spreading work widely to sending it all to the best slot, and **how fast** to change its load. Together they give 12 possible settings. CarbonMesh uses **Q-learning**, which learns the value of each setting from experience, in a table of 36 situations by 12 settings that each company keeps to itself. We chose tables over a neural network because a person can read one.

Every company starts out sending everything to the best slot at full speed. Its only reward is its own bill, which covers energy at the real price, carbon, moving work, lateness, and a small charge for its own swings. Nothing rewards it for helping others.

**What made learning work.** Our first version barely beat random choice, because the weather moved each bill far more than any decision did. So we gave each company a way to ask what its bill would have been under every other setting. It replays each past hour twelve ways, using its own records and the published demand, so nobody has to experiment on a real grid, and it can keep learning for as long as it runs.

## The working tool

<!-- figure:maps The same hour of the January 2026 winter storm, from the live tool. When every company chases the greenest grid, the Northwest reaches 113% of its record demand. With CarbonMesh and a ramp limit it reaches 97%. Circles show AI load in GW. -->

- **Control room.** Replays a real week under any two strategies, on two maps. The maps stay gray while grids are healthy, so color always means strain.
- **Plan a job.** A company describes one job and gets a schedule by hour and grid, with what each alternative would really have cost that day.
- **Room for AI.** A grid planner sees how much AI each grid can take and which one runs out first.

Two more pages show one company's reasoning and all test results. We kept NetLogo's approach of simple agents with local information, in a faster Python model.

<!-- page -->
# What we found

These results use July 2025 to June 2026, a year the companies never trained on. All seven strategies faced the same weather and work, across eight random sets of 24 companies. A grid's "record" is its highest hourly demand in our two years of data, and "strain" is energy drawn above 90% of that record.

<!-- figure:bars A full unseen year with 30 GW of new AI load. Black lines are 95% intervals across company sets. "Shared plans" is an unrealistic reference in which every company reveals its schedule. -->

**Chasing the greenest grid strains it.** It cut carbon per MWh by 9%, against 1.8% for CarbonMesh, but strain ended up 15% higher than with no shifting, and AI load on one grid jumped by as much as 8.4 GW in an hour.

**Avoiding strain works, and CarbonMesh does it more calmly.** Sending everything to the least-strained grid cut new peaks from 17.6 to 5.5 GW, but the crowd still lurched between regions. CarbonMesh kept the benefit, cut the typical swing by a further 55% and cost 11% less.

**Rivals who share nothing nearly match rivals who share everything.** CarbonMesh cost $41.42 per MWh and shared plans $41.32. The best single rule for everybody, tuned by someone who could see every company, cost $41.99.

**Left alone, companies still jump at times.** CarbonMesh's worst swing was 5.8 GW in one hour. A ramp limit of 12% of capacity per hour, set by the grid operator, cut that to 2.0 GW and raised costs by 1.6%.

<!-- page -->
# What we found: a growing AI industry

<!-- figure:scale Left: the same strategy causes bigger swings as more companies copy it. Right: the dashed line is the strain from 30 GW that never shifts. -->

**The same grid has room for more AI.** With CarbonMesh, AI load could reach 49 GW before strain matched that of 30 GW with no shifting. The best fixed rule reaches 48 GW.

<!-- figure:change Left: average forecast error with 90 GW of AI. Right: monthly cost above shared plans as AI load triples during the unseen year. -->

**Learning pays off when the world changes.** We let AI load triple during the unseen year and retuned nothing. CarbonMesh cost $50.4 per MWh. The fixed rule cost $55.1, and the same companies with learning switched off cost $58.7. Even the best of 12 fixed settings, picked after the year was over, cost $51.8.

**A ramp limit helps most when AI is large.** At 90 GW it cut CarbonMesh's cost from $93.8 to $90.4, below a fixed rule retuned for that load ($94.2). One gentle rule that uses the crowd forecast cost less still ($87.2), but somebody would have to enforce it.

**Selfish companies have little reason to leave.** Under one gentle shared rule, a company that broke it saved 6.5% on average. Under CarbonMesh, the best switch saved 0.6%.

**The job planner helps.** Over 6,048 test jobs, its plans cost $37.9 per MWh, against $56.5 for running at once.

<!-- page -->
# Safety

CarbonMesh is an offline simulation. It controls no equipment, uses no personal data, and asks nothing of the people who open it. The main risks come from how its results are used.

| Risk | What we did |
|---|---|
| **Used to control real load too early** | It has no connection to any data center or grid. A real trial would need the grid operator's approval, limits on how fast load can change, and a fallback to normal operation. |
| **Critical work gets delayed** | Half of all work is marked "must run now" and is never moved. Late work is counted and reported, so skipping work cannot look like a saving. |
| **Overstated benefits** | We report ties and losses along with the wins, with intervals, on a year the companies never trained on. |
| **Hidden harm to some regions** | The tool shows all nine grids at every hour, not only a national average. |
| **Companies colluding or leaking data** | CarbonMesh predicts rivals from public data and needs no contact. Each company would learn from its own records, which never leave it. |
| **Errors in AI-assisted work** | Claude helped write the code and this draft. More than 60 automated tests check it, for example that no work is lost, no site exceeds its capacity and no decision uses the future. Every chart is drawn from stored results. <span class="todo">[Team: describe how you worked together to check the code, sources and safety]</span> |

## A risk we found in our own idea

A tool that helps one company can hurt everyone once it is popular. As CarbonMesh went from 0% to 100% of companies, strain and peaks kept falling, but the typical swing more than tripled, from 0.6 to 2.0 GW per hour. This is why we recommend a ramp limit, set and checked by the grid operator.

## How far to trust the results

**What holds up.** Without the crowd forecast, cost at 90 GW rises 14%, so prediction does most of the work. We also changed our assumptions about price and flexibility in four ways. CarbonMesh beat the fixed rule each time, by 0.3% to 2.6%, and chasing the greenest grid always cost more than not shifting.

**What this cannot show.** Limits on local power lines are missing, and hourly steps hide faster swings. The price curve is simplified and the companies are invented. The model can compare strategies, but it cannot predict blackouts avoided or money saved.

<!-- page -->
# Research supporting the novel approach

Others have moved computing work to help the grid and shown that many users chasing one signal can create a new peak. This table shows where our work differs.

| Prior work | What it shows | What it leaves open |
|---|---|---|
| Google [7] | A company can shift its own flexible work to cleaner hours | One company, planning centrally |
| Sukprasert [8] | Across 123 regions, simple policies capture most carbon savings | Effects of many users shifting together |
| Lin, Chien [9] | Large data centers adapting alone can harm the grid, and sharing plans helps | Rivals who will not share plans |
| Zhang [10] | Multi-agent learning can schedule AI training across locations | Agents that collaborate, not rivals |
| Carbon Aware SDK [11] | Any program can ask when and where power is cleanest | What happens when everyone asks |
| Hirth [12] | Electric cars chasing cheap hours create new peaks, unless prices react to the crowd | AI work, which can also change region |
| Jiang [13] | Average carbon signals are a poor guide when many users follow them | Learning, and full years of real demand |

## What we believe is new

We looked for work on AI data centers that combines three things and did not find it:

1. **Rivals instead of teammates.** Each company learns only from its own bill.
2. **Predicting rivals from public data,** in place of messages between companies.
3. **Testing a popular strategy at national scale,** on two years of real data from nine grids, including whether a selfish company would keep it.

We cannot prove that nobody has done this, and the methods themselves, such as Q-learning, are not new. <span class="todo">[Team: add any feedback from mentors on novelty]</span>

## What we tried that did not work

**Teaching data centers when to ask each other for updates.** This was our first idea. Then we worked out that one message uses about 2,000 times less energy than one AI prompt [14, 15], so there was almost nothing to save.

**Only remembering the crowd.** Our first CarbonMesh averaged past surprises. With 90 GW of AI it lost to a simple rule that somebody retuned, so we taught it to predict.

<!-- page -->
# Learning achievements

<span class="todo">[The team must write this section in its own words. The notes below are the judges' questions, not answers. Delete them when you are done.]</span>

**Andrew Chin** <span class="todo">[Your role. What you learned. The hardest problem you faced and how you dealt with it.]</span>

**Tahmid Islam** <span class="todo">[Same questions.]</span>

**Alex Wang** <span class="todo">[Same questions.]</span>

**As a team** <span class="todo">[What research did you do yourselves? How did you check what the AI tools gave you, and how accurate was it? How did your Team Leader guide you?]</span>

# Next steps

**With three more weeks,** we would rebuild the basic stampede in NetLogo, separately from our Python code, to see whether the same thing happens. We would also publish forecasts to the companies once a day, as real grids do, where our model lets them look 24 hours ahead at any hour.

**If the project advances,** the first job is to put it in front of its users. No grid planner or data center operator has tried the tool yet. We would ask planners to use Room for AI and data center staff to plan a job they really ran, and find out which assumption they would change first.

**To make it deployable,** the model needs power limits inside each region, measured data on how flexible real data centers are, and an estimate of the emissions a shift actually avoids in place of average carbon. A trial would then run beside a real scheduler, giving advice only, with a grid operator and at least two companies watching the results.

<!-- page -->
# References and acknowledgements

1. Lawrence Berkeley National Laboratory (2024). [2024 United States Data Center Energy Usage Report](https://eta-publications.lbl.gov/publications/2024-lbnl-data-center-energy-usage-report).
2. Norris, T., et al. (2025). [Rethinking Load Growth](https://nicholasinstitute.duke.edu/publications/rethinking-load-growth). Duke University.
3. The White House (2025). [America's AI Action Plan](https://www.whitehouse.gov/wp-content/uploads/2025/07/Americas-AI-Action-Plan.pdf).
4. Arthur, W. B. (1994). Inductive Reasoning and Bounded Rationality. *American Economic Review*, 84(2), 406–411.
5. NERC. [Incident Review: Considering Simultaneous Voltage-Sensitive Load Reductions](https://www.nerc.com/pa/rrm/ea/Documents/Incident_Review_Large_Load_Loss.pdf).
6. U.S. Energy Information Administration. [Hourly Electric Grid Monitor, Form EIA-930](https://www.eia.gov/electricity/gridmonitor/).
7. Radovanović, A., et al. (2023). [Carbon-Aware Computing for Datacenters](https://doi.org/10.1109/TPWRS.2022.3173250). *IEEE Transactions on Power Systems*, 38(2).
8. Sukprasert, T., et al. (2024). [On the Limitations of Carbon-Aware Temporal and Spatial Workload Shifting in the Cloud](https://arxiv.org/abs/2306.06502). *EuroSys*.
9. Lin, L., & Chien, A. A. (2023). [Adapting Datacenter Capacity for Greener Datacenters and Grid](https://arxiv.org/abs/2301.03148).
10. Zhang, S., et al. (2023). [Sustainable AIGC Workload Scheduling of Geo-Distributed Data Centers](https://doi.org/10.1109/GLOBECOM54140.2023.10437617). *IEEE GLOBECOM*.
11. Green Software Foundation. [Carbon Aware SDK](https://carbon-aware-sdk.greensoftware.foundation/docs/overview).
12. Hirth, L. (2026). [Smart Charging Without Rebound Peaks](https://arxiv.org/abs/2610.34133). Preprint.
13. Jiang, W., et al. (2025). [Can Carbon-Aware Electric Load Shifting Reduce Emissions?](https://arxiv.org/abs/2504.07248). Preprint.
14. Aslan, J., et al. (2018). [Electricity Intensity of Internet Data Transmission](https://doi.org/10.1111/jiec.12630). *Journal of Industrial Ecology*, 22(4).
15. Elsworth, C., et al. (2025). [Measuring the Environmental Impact of Delivering AI at Google Scale](https://arxiv.org/abs/2508.15734).

**Tools.** Python, NumPy, Polars, FastAPI, React, TypeScript and D3. Map shapes are from the U.S. Census Bureau. Type is set in Barlow.

**AI assistance.** ChatGPT helped with brainstorming, finding sources and early drafts. Claude (Anthropic) helped redesign the project, wrote much of the code, ran the experiments and drafted this proposal. <span class="todo">[Team: state what you reviewed, changed and verified yourselves]</span>

**Thanks.** <span class="todo">[Team Leader, and mentors only for help they actually gave]</span>
