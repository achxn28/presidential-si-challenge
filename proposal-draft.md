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

**CarbonMesh** asks whether rival companies can learn, separately, to use their flexibility without crowding each other. We built a simulation of 24 competing AI companies on nine real U.S. grids, using two years of federal hourly data. Each company improves its own strategy with Q-learning, using only its own records and public data.

We trained on the first year and tested on the second. With 30 GW of new AI load:

- **Chasing the greenest grid backfires.** When every company does it, the grid is under 15% *more* strain than if nobody had shifted any work.
- **CarbonMesh cuts strain by 46% and new demand peaks by 70%**, compared with no shifting.
- **It comes close to cooperation.** Its cost is within 2% of a version where all companies share their plans.
- **It does not beat a well-tuned fixed rule.** The two tie on cost, and the fixed rule has a smaller worst swing. With three times as much AI, the fixed rule wins if someone retunes it. CarbonMesh needs nobody to do that tuning or enforce the result.

You can try all of this in the working tool, which replays a real winter storm on two maps side by side. It is meant for grid planners and for the companies that would have to act. It is a simulation and does not control anything, and no planner or company has tested it yet.

<span class="todo">[Team: one or two sentences on how this project changed your understanding of AI and its responsible use. The judges ask for this in the summary.]</span>

<!-- page -->
# The objective

## The problem

A power grid has to match supply and demand every second. The hardest hours are rare, such as a January freeze or an August evening, and grids are built to survive them, so new load that stays out of those hours is far easier to serve. Researchers at Duke University estimate that 76 GW of new load could fit on today's grid if it cut back for just 0.25% of its maximum uptime [2]. The federal AI Action Plan calls for "new and novel ways for large power consumers to manage their power consumption during critical grid periods" [3].

Most tools for this advise one company at a time. They read a public signal, such as where power is cleanest right now, and suggest moving work there. That advice stops working once everyone follows it.

Economists call this the **El Farol bar problem** [4]. A bar is only fun when it isn't crowded, everyone decides at the same time whether to go, and nobody can ask the others. If they all predict a quiet night, they all show up.

Large loads that act together already worry grid operators. On July 10, 2024, a line fault in the Eastern grid led about 1,500 MW of data center-type load to disconnect at nearly the same moment, which operators had not anticipated [5]. The cause was different from the one we study, but it shows what many data centers doing the same thing at once can do to a grid.

## Our question

**Can competing AI companies, who cannot see each other's plans, learn to relieve the grid without stampeding it?**

| We ask | We measure |
|---|---|
| Does copying the same signal hurt the grid? | Strain, new peaks and hour-to-hour swings |
| Can private learning replace shared plans? | Distance from a full-information reference |
| Would a selfish company stick with it? | What it could save by breaking away |
| What could a grid operator do? | The effect of charging for sudden swings |

## Who it affects

Grid operators must keep supply and demand balanced. Families and businesses pay for new power plants and lines when peaks grow, and AI companies need grid connections to grow. All of them gain if flexible load behaves predictably.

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

Demand, forecasts and power mix come from the U.S. Energy Information Administration's hourly grid monitor [6], July 2024 to June 2026. The 30 GW of new AI load comes from Berkeley Lab's projected growth to 2028 [1]. We invented the companies, because real ones do not publish this information.

## Seeing rivals without asking them

A company cannot ask where its rivals are going, but it can see what they leave behind. If demand in a region keeps coming in above forecast at 3 a.m., somebody is probably showing up there at 3 a.m. Each company keeps a running average of that gap for every region and hour, which we call **crowd memory**. It uses only published data.

<!-- page -->
# The solution: learning a strategy

A company makes two choices each hour: **how sharply** to follow the forecast, from spreading work widely to sending it all to the best slot, and **how fast** to change its load. Together they give 12 possible settings. CarbonMesh uses **Q-learning**, which learns the value of each setting from experience, in a table of 36 situations by 12 settings that each company keeps to itself. We chose tables over a neural network because a person can read one.

Every company starts out sending everything to the best slot at full speed. Its only reward is its own bill, which covers energy at the real price, carbon, moving work, lateness, and a small charge for its own swings. Nothing rewards it for helping others.

**What made learning work.** Our first version barely beat random choice, because the weather moved each bill far more than any decision did. So we gave each company a way to ask what its bill would have been under every other setting. It replays each past hour twelve ways, using its own records and the published demand, and nobody has to experiment on a real grid.

## The working tool

<!-- figure:maps The same hour of the January 2026 winter storm, from the live tool. When every company chases the greenest grid, the Northwest reaches 113% of its record demand. Under CarbonMesh it reaches 97%. Circles show AI load in GW. -->

The **control room** replays a real week under any two strategies and shows, for each grid, how close demand came to its record. **Findings** holds every chart with its uncertainty and exact values. **Inside a company** shows what one company knew at a given hour, what it did, and what each other setting would have cost it. As in many real control rooms, the map stays gray while grids are healthy, so color always means strain.

We considered NetLogo and kept its approach of simple agents with local information. We built the model in Python and the tool as a web page, because training takes many simulated weeks and a judge should not have to install anything.

<!-- page -->
# What we found

These results use July 2025 to June 2026, a year the companies never trained on. We compared six strategies on identical weather and work, across eight random sets of 24 companies. A grid's "record" is its highest hourly demand in our two years of data, and "strain" is energy drawn above 90% of that record.

<!-- figure:bars A full unseen year with 30 GW of new AI load. Black lines are 95% intervals across company sets. "Shared plans" is an unrealistic reference in which every company reveals its schedule. -->

**Chasing the greenest grid strains it.** It cut carbon per MWh by 9%, but strain ended up 15% higher than with no shifting, and AI load on a single grid jumped by as much as 8.4 GW in one hour.

**Avoiding strain helps, and learning makes it calmer.** Sending everything to the least-strained grid cut new peaks from 17.6 to 5.5 GW, but the crowd still lurched from region to region. CarbonMesh kept the benefit and cut the typical swing by a further 53%.

**The companies learned less than we expected.** They could act differently in 36 situations, and in 77% of cases they learned the same setting, which favors good slots without piling into the single best one. That is close to the best fixed rule, so the two tie on cost ($42.03 and $41.99 per MWh). The fixed rule also has a smaller worst swing, 3.4 GW against 5.3, but it was tuned by someone who could see every company.

**The carbon saving is small.** CarbonMesh cut carbon per MWh by only 1.8%. In our model, relieving the grid and cutting carbon pull in different directions, and any tool like this should tell its users which one it serves.

<!-- page -->
# What we found: scale, trust and policy

<!-- figure:sweeps Left: the same strategy causes bigger swings as more companies copy it. Right: strategies drift apart as AI grows. "Retuned rule" is a fixed rule tuned again at 60 and 90 GW. -->

**The choice matters more as AI grows.** At 90 GW of new AI, never shifting would push grids 78 GW past their records, against 48 GW with CarbonMesh. New supply would still be needed.

**At that scale, coordination is worth more.** A fixed rule retuned for 90 GW beat CarbonMesh, with new peaks of 39 GW and a 4% lower cost. At 30 and 60 GW the two tie on cost.

**Would a selfish company cheat?** We let ten companies, one at a time, try all 12 settings while their rivals stayed put. Under a very gentle shared rule, the best switch cut a company's bill by 6.5% on average. Under CarbonMesh, where each company had already found its own setting, it saved 1.0% (95% interval 0.4 to 1.6).

**A grid operator can calm the companies with a charge.** A company's own bill barely notices a sudden jump in load. When we retrained the companies with a charge of $100 per MW of change, the typical swing fell from 2.9 to 1.4 GW per hour and the worst by a quarter, while strain rose 1%.

## How we checked the model

- **27 automated tests** cover the simulator. They check that no work is lost, that no site exceeds its capacity, and that scrambling the future does not change today's decisions.
- **A privacy test** gives one company extra work and confirms that no rival reacts.
- **We removed one piece at a time.** Without crowd memory, cost rises 2.5%. Hiding any one clue about the situation changes it by under 0.3%.
- **We changed our assumptions** about price and flexibility in four ways. Chasing the greenest grid always cost more than doing nothing, and CarbonMesh stayed within 1% of the fixed rule.

<!-- page -->
# Safety

CarbonMesh is an offline simulation. It controls no equipment, uses no personal data, and asks nothing of the people who open it. The main risks come from how its results are used.

| Risk | What we did |
|---|---|
| **Used to control real load too early** | It has no connection to any data center or grid. A real trial would need the grid operator's approval, limits on how fast load can change, and a fallback to normal operation. |
| **Critical work gets delayed** | Half of all work is marked "must run now" and is never moved. Late work is counted and reported, so skipping work cannot look like a saving. |
| **Overstated benefits** | We report ties and losses along with the wins, with intervals, on a year the companies never trained on. |
| **Hidden harm to some regions** | The tool shows all nine grids at every hour, not only a national average. |
| **Companies colluding** | Rivals sharing plans could raise legal and competition problems. CarbonMesh needs no contact between them. |
| **Private information** | Companies in the model are invented. In practice each would learn from its own records, which never leave the company. |
| **Decisions nobody can explain** | Each company's learned strategy is a table that can be printed and read. |
| **Errors in AI-assisted work** | Claude helped write the code and this draft. Automated tests check the model, and every chart is drawn directly from stored results. <span class="todo">[Team: describe how you worked together to check the code, sources and safety]</span> |

## A risk we found in our own idea

A tool that helps one company can hurt everyone once it becomes popular, and CarbonMesh is no exception. We tested it with 0% to 100% of companies using it. Peaks and strain kept falling as more joined, but the typical swing more than tripled, from 0.6 to 2.0 GW per hour. Anyone deploying a tool like this should watch swings as well as averages.

## What this cannot show

Each region is a single pool, so limits on local power lines are missing, and hourly steps hide faster swings. The price curve is simplified and the companies are invented. Our results can compare strategies, but they cannot predict blackouts avoided or money saved.

<!-- page -->
# Research supporting the novel approach

Others have already moved computing work to help the grid, used reinforcement learning in data centers, and shown that many users chasing one signal can create a new peak. This table shows where our work differs.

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
2. **Reading the crowd from public forecast errors,** in place of messages between companies.
3. **Testing a popular strategy at national scale,** on two years of real data from nine grids, including whether a selfish company would keep it.

We cannot prove that nobody has done this. The individual methods, such as Q-learning, come from earlier research. <span class="todo">[Team: add any feedback from mentors on novelty]</span>

## An idea we dropped

Our first design had data centers learn when asking each other for updates was worth the energy. Then we worked out that one message uses about 2,000 times less energy than one AI prompt [14, 15], so there was almost nothing to save. The harder problem is that rivals will not answer, and that became this project.

<!-- page -->
# Learning achievements

<span class="todo">[The team must write this section in its own words. The notes below are the judges' questions, not answers. Delete them when you are done.]</span>

**Andrew Chin** <span class="todo">[Your role. What you learned. The hardest problem you faced and how you dealt with it.]</span>

**Tahmid Islam** <span class="todo">[Same questions.]</span>

**Alex Wang** <span class="todo">[Same questions.]</span>

**As a team** <span class="todo">[What research did you do yourselves? How did you check what the AI tools gave you, and how accurate was it? How did your Team Leader guide you?]</span>

# Next steps

**With three more weeks,** we would test a limit on how fast load may change, set by the grid operator, because CarbonMesh still allows a few large swings. We would also rebuild the basic stampede in NetLogo, separately from our Python code, to see whether the same thing happens.

**If the project advances,** the first job is to put it in front of its users. No grid planner or data center operator has tried the tool yet, and we want to know whether they trust the maps and which assumption they would change first.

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
