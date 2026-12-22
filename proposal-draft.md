# CarbonMesh

## Can rival AI companies ease the strain on the power grid without stampeding it?

**2027 Presidential SI Challenge, High School Trailblazer Track**

Stuyvesant High School, New York, NY

| Team member | Grade |
|---|---|
| Andrew Chin | 12 |
| Tahmid Islam | <span class="todo">[grade]</span> |
| Alex Wang | <span class="todo">[grade]</span> |

**Team Leader:** <span class="todo">[name and role of the registered adult]</span>

**Presentation video:** <span class="todo">[password-free link, four minutes at most]</span>

**Code, data and live model:** <span class="todo">[public link, once the repository is public]</span>

<!-- page -->
# Summary

AI data centers are becoming one of the largest new loads on the American power grid. Berkeley Lab estimates that U.S. data centers used 176 TWh in 2023 and could use 325 to 580 TWh in 2028 [1]. One promising answer is flexibility. Some AI work, such as training a model, can wait a few hours or run in another state. If data centers move that work away from strained hours, the grid can serve more of them.

There is a catch. The companies are rivals. Each one can see the same public forecast, and none will tell the others its plans. If all of them pick the same "good" hour, that hour stops being good.

**CarbonMesh** asks whether rival companies can learn, separately, to use flexibility without crowding each other. We built a simulation of 24 competing AI companies on nine real U.S. grids, using two years of federal hourly data. In it, each company improves its own habit with Q-learning, using only its own records and public data.

We trained on one year and tested on the next. With 30 GW of new AI load:

- **Chasing the cleanest power backfires.** When every company does it, grid strain is 15% *higher* than if nobody shifted anything.
- **CarbonMesh cuts strain by 46% and new demand peaks by 70%**, compared with no shifting.
- **It comes close to cooperation.** Its cost is within 2% of a version where all companies share their plans.
- **It does not beat a well-tuned fixed rule.** It ties one on cost, and its largest single swing is bigger. Its advantage is that nobody has to do the tuning or enforce it. With three times as much AI, the tuned rule wins.

The result is a working tool. Anyone can replay a real winter storm on two maps side by side and see what each habit does to the grid. It is meant for grid planners and for the companies that would have to act. It is a simulation, not a controller, and it has not yet been tested with either group.

<!-- page -->
# The objective

## The problem

A power grid has to match supply and demand every second. The hardest hours are rare: a January freeze, an August evening. Grids are built for those hours, so new load that avoids them is far easier to serve. Researchers at Duke University estimate that 76 GW of new load could fit on today's grid if it cut back for just 0.25% of its maximum uptime [2]. The federal AI Action Plan calls for "new and novel ways for large power consumers to manage their power consumption during critical grid periods" [3].

Most tools for this advise one company at a time. They read a public signal, such as where power is cleanest right now, and suggest moving work there. That is good advice for one company. It becomes bad advice when everyone takes it.

Economists know this as the **El Farol bar problem** [4]. A bar is only fun if it is not crowded. Everyone decides at once, and nobody can ask the others. If everyone predicts a quiet night, everyone goes.

Large loads that act together are already a concern. On July 10, 2024, a line fault in the Eastern grid led about 1,500 MW of data center-type load to disconnect at nearly the same moment. Grid operators had not anticipated it [5]. The cause was different from the one we study, but the lesson is similar: many data centers doing the same thing at once is a grid event.

## Our question

**Can competing AI operators, who cannot see each other's plans, learn to relieve the grid without stampeding it?**

| We ask | We measure |
|---|---|
| Does copying the same signal hurt the grid? | Strain, new peaks and hour-to-hour swings |
| Can private learning replace shared plans? | Distance from a full-information reference |
| Would a selfish company stick with it? | What it could save by breaking away |
| What could a grid operator do? | The effect of charging for sudden swings |

## Who it affects

Grid operators must keep supply and demand balanced. Families and businesses pay for new power plants and lines when peaks grow. AI companies need grid connections to grow. All three gain if flexible load behaves predictably.

<!-- page -->
# The solution

## A country of rivals

The model has two layers. The lower layer is public: nine real grid regions. The upper layer is private: 24 companies, each with data centers in three to seven regions. There are no links between companies. They affect each other only by using the same grid.

<!-- figure:network Three of the 24 companies. Blue lines show where each has data centers. The missing link between companies is the heart of the problem. -->

Each hour of the simulation follows the same steps:

1. New work arrives. Half must run now. A quarter can wait 4 to 24 hours. A quarter can wait *and* move to the company's other sites.
2. Each company reads the public demand forecast and scores every region and hour it could use.
3. It spreads its flexible work over the good options, within the limits of its sites and deadlines.
4. The grid sets a price from the load that *actually* shows up, not the forecast. If everyone came, everyone pays.

Demand, forecasts and power mix come from the U.S. Energy Information Administration's hourly grid monitor [6], July 2024 to June 2026. The 30 GW of new AI load comes from Berkeley Lab's projected growth to 2028 [1]. The companies are invented, because real ones do not publish this information.

## Seeing rivals without asking them

A company cannot ask where its rivals are going, but rivals leave footprints. If a region keeps coming in above forecast at 3 a.m., someone is showing up at 3 a.m. Each company keeps a running average of that surprise for every region and hour. We call it **crowd memory**. It uses only published data, so it needs no agreement between companies.

<!-- page -->
# The solution: learning a habit

A company's habit has two parts: **how sharply** it follows the forecast (spread work widely, or send it all to the best slot) and **how fast** it changes its load. That gives 12 possible habits. CarbonMesh uses **Q-learning**, a method that learns the value of each choice from experience. Each company has its own table of 36 situations by 12 habits. We chose tables over a neural network because a person can read one.

Every company starts as a stampeder. Its only reward is its own bill: energy at the real price, carbon, moving work, lateness, and a small charge for its own swings. Nothing rewards helping others.

**What made learning work.** Our first version barely beat random choice. Weather moved each bill far more than any decision did, so the signal was lost. We changed the question from "was my bill low?" to "what would my bill have been with each other habit?" Each company replays every past hour twelve ways, using its own records and the published demand. Nobody has to experiment on a real grid.

## The working tool

<!-- figure:maps The same hour of the January 2026 winter storm, from the live tool. Left: everyone chases the cleanest grid, and the Northwest reaches 113% of its record demand. Right: CarbonMesh, 97%. Circles show AI load in GW. -->

The tool has three views. The **control room** replays a real week under any two habits. The **findings** page holds every chart with its uncertainty and data. **Inside a company** shows what one company can see, what it cannot, and what each other habit would have cost it. The map stays gray while grids are healthy, following the design practice of real control rooms, so color always means trouble.

We considered NetLogo and kept its way of thinking: simple agents with local information. We used Python and a web page instead, because training takes many simulated weeks and a judge should not have to install anything.

<!-- page -->
# What we found

All results use July 2025 to June 2026, a year the companies never saw in training. We compared six habits on identical weather and work, across eight random sets of 24 companies.

<!-- figure:bars A full unseen year with 30 GW of new AI load. Black lines are 95% intervals across company sets. "Shared plans" is an unrealistic reference in which every company reveals its schedule. -->

**Chasing green strains the grid.** It cut carbon per MWh by 9%, but raised strain 15% above doing nothing and caused the largest swings, up to 8.4 GW in one hour.

**Avoiding strain helps, and learning makes it calmer.** Sending everything to the least-strained grid cut new peaks from 17.6 to 5.5 GW, but the crowd still lurched from region to region. CarbonMesh kept the benefit and cut the typical swing by a further 53%.

**Learning found one good habit, not a clever strategy.** Companies could act differently in 36 situations. In 77% of cases they learned the same choice: focus on good slots without piling into the single best one. That is close to the best fixed rule, which explains why the two tie on cost ($42.03 and $41.99 per MWh). The fixed rule has a smaller worst swing, 3.4 GW against 5.3. But it was tuned by someone who could see every company. CarbonMesh companies found theirs alone.

**The carbon saving is small.** CarbonMesh cut carbon per MWh by only 1.8%. Relieving the grid and minimizing carbon are different goals, and a tool should say which one it serves.

<!-- page -->
# What we found: scale, trust and policy

<!-- figure:sweeps Left: one habit becomes more harmful as more companies copy it. Right: the gap between habits widens as AI grows. From twelve held-out weeks. Intervals are in the tool. -->

**It matters more as AI grows.** At 90 GW of new AI, never shifting would push grids 78 GW past their records. If everyone rushed to the least-strained grid, that would be 65 GW. With CarbonMesh it is 48 GW. Flexibility delays the need for new supply but does not remove it.

**Coordination is worth more at that scale.** We retuned the best fixed rule for 90 GW. It beat CarbonMesh, with new peaks of 39 GW and a 4% lower cost. At 30 and 60 GW the two tie on cost.

**Would a selfish company cheat?** One company at a time tried all 12 habits while its rivals stayed put. Under a very gentle shared rule, cheating cut its bill by 6.5% on average. Once every company had learned its own habit, cheating saved only 1.0% (95% interval 0.4 to 1.6).

**A grid operator has a lever.** Private bills barely notice sudden jumps. We retrained the companies with a charge for each jump. At $100 per MW of change, the typical swing fell by half, from 2.9 to 1.4 GW per hour, and the worst by a quarter. Strain rose only 1%.

## How we checked the model

- **27 automated tests** cover the simulator. Among them: energy in equals energy out, no site exceeds its capacity, and scrambling the future does not change a decision made today.
- **A privacy test** gives one company extra work and confirms that no rival reacts in that hour.
- **Taking pieces away** shows what matters. Without crowd memory, cost rises 2.5%. Hiding any one situation clue changes it by under 0.3%, so the clues add almost nothing.
- **Changing our assumptions** about price and flexibility, in four ways, never changed the ranking. Chasing green always cost more than doing nothing.

<!-- page -->
# Safety

CarbonMesh is an offline simulation. It controls no equipment and uses no personal data. The main risks come from how someone might use or trust it.

| Risk | What we did |
|---|---|
| **Used to control real load too early** | It has no connection to any data center or grid. A real trial would need the grid operator's approval, limits on how fast load can change, and a fallback to normal operation. |
| **Critical work gets delayed** | Half of all work is marked "must run now" and is never moved. Late work is counted and reported, so skipping work cannot look like a saving. |
| **Overstated benefits** | We report the ties and losses as well as the wins, with intervals. Results come from a year the model never trained on. |
| **Hidden harm to some regions** | The tool shows all nine grids at every hour, not only a national average. |
| **Companies colluding** | Rivals sharing plans could raise legal and competition problems. CarbonMesh needs no contact between them. |
| **Private information** | Companies in the model are invented. In practice each would learn from its own records, which never leave the company. |
| **Decisions nobody can explain** | Every learned habit is a table that can be printed and read. |
| **Errors in AI-assisted work** | Claude helped write the code and this draft. Automated tests check the model, and every chart is drawn directly from stored results. <span class="todo">[Team: describe your own review of the code and sources]</span> |

## A risk we found in our own idea

A tool that helps one company can hurt everyone when it becomes popular. That is true of CarbonMesh too, so we tested it at every level of use from 0% to 100%. Peaks and strain kept falling as more companies joined, but swings grew. Anyone deploying tools like this should watch swings, not only averages.

## What this cannot show

Regions are single pools, so local line limits are missing. Hourly steps hide faster swings. The price curve is stylized. The companies are synthetic. Our results compare habits. They do not predict blackouts avoided or dollars saved.

<!-- page -->
# Research supporting the novel approach

Moving computing work to help the grid is not new. Neither is reinforcement learning for data centers, nor the discovery that many users chasing one signal can create a new peak. Here is where our work differs.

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
3. **Testing a popular habit at national scale,** on two years of real data from nine grids, including whether a selfish company would keep it.

We cannot prove that nobody has done this. The individual methods, such as Q-learning, come from earlier research. <span class="todo">[Team: add any feedback from mentors on novelty]</span>

## An idea we dropped

Our first design had data centers learn when asking each other for updates was worth the energy. But one message uses about 2,000 times less energy than one AI prompt [14, 15]. The real barrier was never the cost of asking. It was that rivals will not answer.

<!-- page -->
# Learning achievements

<span class="todo">[This page must be written by the team, in your own words. The questions below are prompts, not answers. Delete them when you are done.]</span>

**Andrew Chin** <span class="todo">[What did you work on? What was the hardest problem, and how did you get past it? What do you understand now that you did not in August?]</span>

**Tahmid Islam** <span class="todo">[Same questions.]</span>

**Alex Wang** <span class="todo">[Same questions.]</span>

**As a team** <span class="todo">[How did you divide the work? When did you change your minds, and what convinced you? What did your Team Leader and mentors help with?]</span>

# Next steps

**Put it in front of its users.** We have not yet tested the tool with a grid planner or a data center operator. That comes first. We want to know whether they trust the maps and which assumption they would change.

**Fix the weak point.** CarbonMesh still allows a few large swings. A charge helps. Next we will test a limit on how fast load may change, set by the grid operator.

**Make the model more realistic.** We plan to add power limits inside regions, use measured data center flexibility where it has been published, and replace average carbon with an estimate of the emissions a shift actually avoids.

**Repeat it independently.** We would like to rebuild the core stampede in NetLogo, separately from our Python code, and see whether the same behavior appears.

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
