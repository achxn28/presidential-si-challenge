# CarbonMesh: Adaptive Decentralized Scheduling for Energy-Efficient AI Infrastructure

> **PRELIMINARY WORKING DRAFT — NOT FOR SUBMISSION**
>
> Proposed High School Trailblazer Track entry for the 2027 Presidential SI Challenge. Draft dated December 20, 2026.
>
> **[ASSUMPTION]** denotes an unconfirmed design choice or proposed parameter. **[TBD]** requires team confirmation or missing evidence. **[HYPOTHESIS]** denotes a prediction to test. **[NOT YET COMPLETED]** denotes work or results that must not be represented as accomplished.
>
> This draft was prepared with ChatGPT using the team’s initial idea and publicly available research. The team must verify the sources, confirm its own contributions, conduct the proposed work, and revise the submission in its own words. No prototype, experimental results, mentor endorsement, or deployment is claimed.

## 1. Title Page

**Project title:** CarbonMesh: Adaptive Decentralized Scheduling for Energy-Efficient AI Infrastructure **[ASSUMPTION: working name]**

**Competition:** 2027 Presidential SI Challenge — High School Trailblazer Track **[ASSUMPTION: final track depends on substantiating novelty]**

**School:** Stuyvesant High School, New York, NY

**Student team members:**

- Andrew Chin — Stuyvesant High School, Grade 12.
- **[TBD: add every other registered student, their school, and grade. Do not assume that every student on the mentor email is part of this team.]**

**Team Leader:** **[TBD: registered supervising adult and school or organization]**

**Mentors:** **[TBD: confirm actual guidance received and obtain permission where appropriate. The NetLogo mentor office-hours invitation identifies Jacob Kelter, John Chen, and Sihan Cheng as available resources; it does not establish their endorsement of this proposal.]**

**Video:** **[TBD: password-free URL to the team's original presentation, no longer than four minutes]**

---

## 2. Summary

As artificial intelligence becomes increasingly integrated into American industry, education, health services, and public infrastructure, the computing systems that support it demand growing amounts of electricity. Lawrence Berkeley National Laboratory estimates that all U.S. data centers consumed 176 terawatt-hours (TWh) in 2023, equivalent to 4.4% of national electricity consumption, and projects a scenario range of 325–580 TWh in 2028 [1]. These figures describe the data center sector as a whole, not AI alone.

CarbonMesh proposes a decentralized, energy- and carbon-aware job scheduler for geographically distributed AI computing resources. Instead of relying exclusively on a central controller to choose where jobs execute, regional computing nodes will make decisions using their own state and selectively exchanged information about neighboring nodes. Jobs may be executed locally, routed to another region, or delayed when their deadlines permit.

The proposed innovation is an adaptive coordination policy that learns not only where and when a job should run, but also when obtaining fresh information about another node is worth the communication, processing, and waiting costs. This addresses a trade-off between coordination overhead and scheduling accuracy that becomes important when workload and energy conditions change.

NetLogo will serve as the agent-based experimental environment: computing nodes, jobs, queues, and network links will interact independently over time. A reinforcement learning (RL) policy will learn decisions from simulated outcomes. Initial experiments will compare CarbonMesh with conventional and carbon-aware scheduling methods, holding the incoming workloads and hardware constant across methods.

**[HYPOTHESIS]** Adaptive information exchange can improve energy or emissions efficiency relative to fixed-interval coordination while maintaining acceptable completion deadlines in some network conditions. It may offer little or no benefit when communication is cheap, carbon intensity is uniform, or network congestion is severe. Both successful and unsuccessful conditions are important research findings.

**[NOT YET COMPLETED]** The scheduler and its validation are proposed, not completed. The team intends to publish reproducible simulation experiments and, if practical, conduct small-scale physical measurements. Nationwide benefit would depend on subsequent validation and adoption by computing operators; the proposal does not claim demonstrated nationwide energy savings.

---

## 3. The Objective

### 3.1 National challenge and motivation

Electricity consumption is a growing operational concern for data centers, with implications for electricity supply, computing costs, and emissions. The 2024 Berkeley Lab report estimates that data center electricity demand could represent 6.7–12% of total U.S. electricity consumption by 2028 under its modeled scenarios [1]. Operators must also deliver services reliably, making simply postponing every computation impractical.

Computing jobs differ in their flexibility. An interactive inference request may have a tight service deadline, whereas an offline document-processing or batch inference workload may tolerate hours of delay. Regional electricity grids also differ in their generation mix over time [2,3]. Therefore, scheduling can influence both operational emissions and, when hardware utilization or transfer overhead changes, electricity consumption.

A cleaner electricity source is not necessarily a more energy-efficient one. Sending a job to another location can consume more electricity while producing fewer emissions; keeping it local can do the reverse. Our research treats these outcomes separately.

### 3.2 Intended beneficiaries

- AI service and cloud operators seeking efficient workload placement.
- Smaller regional computing operators and research institutions that may lack complete global scheduling information.
- Electricity systems and communities affected by growth in data center demand.
- Users of AI services whose performance must be protected when sustainability policies are applied.

**[ASSUMPTION]** The target deployment is a network of cooperating, authorized computing facilities, not public volunteers or arbitrary consumer devices. Facilities must be permitted to exchange workload information and execute the same compatible jobs.

### 3.3 Research questions and hypotheses

| Question | Hypothesis to test |
|---|---|
| Can delaying nonurgent AI jobs reduce operational emissions? | [HYPOTHESIS] Flexible jobs can benefit from time periods with lower grid emissions intensity, provided deadlines are respected. |
| When does offloading increase total electricity use or emissions? | [HYPOTHESIS] Large transfers, inefficient destination hardware, queueing, or coordination overhead can erase the benefit. |
| Can decentralized scheduling compete with centralized scheduling under stale information? | [HYPOTHESIS] Local decisions may be more robust under certain delays and workload shocks; an ideal centralized scheduler may still perform better. |
| How should a decentralized node decide when to request an update? | [HYPOTHESIS] Learned, workload-sensitive refresh decisions can improve on fixed intervals and simple age thresholds. |
| How do latency and deadline constraints limit the feasible savings? | [HYPOTHESIS] The benefits decline as jobs become less flexible or overall utilization approaches capacity. |

The primary contribution will be an empirically evaluated scheduling and communication policy, not the assertion that decentralization is universally superior.

## 4. The Solution

### 4.1 Proposed architecture

```text
Historical grid data + workload profiles
                   |
                   v
       NetLogo simulation environment
  +--------------------------------------+
  | Regional nodes, jobs, queues, links  |
  | Grid intensity, power, communication |
  | Simulated time and accounting        |
  +--------------------------------------+
       | Local observations   ^ Actions
       v                      |
      Reinforcement learning policy
                   |
                   v
      BehaviorSpace comparative trials
      Metrics, uncertainty, trade-offs
```

NetLogo will be the experimental core, not a visualization wrapper. Its agents will independently maintain local state, communicate through simulated links, accept or reject work, and generate the network's observed behavior. Python may be used for a learned policy through NetLogo's Python extension [7]. BehaviorSpace can automate parameter sweeps and replicated experiments [8].

### 4.2 Model specification

**[ASSUMPTION — initial model scope]** Five regional computing nodes, later expanded to 10–25 nodes; one node represents an independently managed pool of compatible servers rather than necessarily one physical computer. Begin with independent inference and batch jobs. Exclude distributed model-training collectives, checkpoint migration across accelerators, and live migration in the first prototype.

| Agent or component | State and behavior |
|---|---|
| Computing node | Available compute slots, service rate, queue length, hardware compatibility, idle/active power, local carbon intensity, cached peer information and its age. |
| Job | Arrival time, computational work, payload size, required hardware, deadline, priority, status, and original region. |
| Network link | Bandwidth, propagation delay, availability, estimated energy per transferred data volume, and pending traffic. |
| Electricity region | Time-dependent carbon intensity and optionally electricity price; maps nodes to historical U.S. grid regions. |

**[ASSUMPTION — simulation parameters]** A tick initially represents one simulated second; an hourly grid trace updates carbon intensity at hourly boundaries. Use 24-hour test episodes with a queue-draining period so that incomplete jobs cannot create artificial savings. Example starting conditions are 5 nodes with 4–16 abstract compute slots each, interactive job deadlines of 5–30 seconds, flexible job deadlines of 1–6 hours, and workload sizes spanning short and long jobs. These are experimental placeholders, not measured production parameters. Confirm computational units, transfer times, service rates, power coefficients, and time resolution against references or measurements before interpretation.

During each tick, NetLogo generates or replays job arrivals, advances pending messages and transfers, allows authorized node decisions, executes available work, and records power use and job completion. Incoming transfers require receiving-node admission. A unique job ID and explicit ownership state prevent duplicate execution. Job work is conserved; each job completes, remains queued, or is reported as unfinished/failed.

### 4.3 Energy and carbon accounting

For each node, approximate its instantaneous IT power by a configurable idle-to-active model:

```
P_IT(t) = P_idle + (P_active - P_idle) × utilization(t)
E_facility(t) = P_IT(t) × PUE(t) × Δt / 3,600,000
```

Here power is in watts, time in seconds, and facility energy in kWh. PUE is a dimensionless facility-to-IT energy ratio; it accounts approximately for non-IT overhead including cooling. Do not add cooling again after multiplying by PUE.

Add network transfer and coordination energy outside the facility accounting boundary only where those costs are not already included:

```
E_total = Σ E_facility + Σ E_external_network

C_total = Σ (E_component × CI_component)
```

Carbon intensity (CI) is in g CO₂/kWh and C_total is in g CO₂. If using a CO₂e source instead, label the resulting metric accordingly. External network energy is estimated separately for job payloads and control messages; local policy inference and message-processing power must be included exactly once. Always-on idle energy is included for the full experiment.

**[ASSUMPTION]** The preliminary accounting uses operational electricity and average grid CO₂ intensity; it excludes embodied hardware emissions, carbon offsets, construction, and lifecycle impacts. The intensity associated with transit networks may be uncertain, so test multiple reasonable values. Average-intensity accounting estimates operational emissions rather than proving the actual marginal emissions avoided by a scheduling decision.

Electricity price, if added, is an independent secondary metric rather than a substitute for measured energy or emissions.

### 4.4 AI method: adaptive scheduling and communication

CarbonMesh models scheduling as a partially observable sequential decision problem: local nodes have current local state, but peer state arrives after a delay and may have changed. Reinforcement learning is suitable because an action can affect future congestion, missed deadlines, or available capacity rather than merely its immediate reward.

For an available job, a node observes:

- Its own utilization, queue, current power and carbon intensity.
- Cached estimates of peer queue, capacity, carbon intensity, link delay, and information age.
- Job computation, payload size, deadline slack, and compatibility.
- Whether a refresh is already outstanding.

The policy can choose to:

1. Execute or queue a compatible job locally.
2. Offload to an eligible neighboring node.
3. Defer an eligible flexible job within its remaining slack.
4. Request updated information from a selected neighbor, then reconsider after a modeled response delay.

**[ASSUMPTION]** Initially discretize the observations into a manageable number of bins and use tabular Q-learning with a shared policy across homogeneous decision-makers. Once a baseline works, consider a compact neural policy (DQN or an actor-critic method) and centralized training with decentralized execution. Training may evaluate system-wide outcomes, but inference at a node must use only information actually available to that node. A single NetLogo process is sufficient to simulate decentralized decisions; it is not itself a physically decentralized deployment.

A reproducible Q-learning update is:

```
Q(s,a) ← Q(s,a) + η [r + γ max_a' Q(s',a') − Q(s,a)]
```

Here η is the learning rate and γ is the discount factor. Peer updates are actions with nonzero time and communication/processing cost; requesting them cannot reveal true global state instantaneously.

The objective balances incremental operating costs against service reliability:

```
r_t = -[w_E × E_t/E_ref + w_C × C_t/C_ref
        + w_L × W_t/W_ref + w_D × M_t/M_ref]
```

E_t and C_t include the energy and emissions from coordination; W_t is aggregate waiting accrued in the interval and M_t is newly missed deadlines. Reference values normalize the different units and are fixed using training/baseline data. The weights are **[TBD]** and will be varied in sensitivity tests. A positive completion incentive may be added, but the primary evaluation will hold offered workload and required completion constant. A shared episode reward or carefully allocated incremental costs prevents each node from benefiting at the expense of the overall network; the credit assignment choice is **[TBD]**.

A deterministic safety layer masks hardware-incompatible routes and deferrals that obviously exceed known slack; a receiving node must accept the transfer. A mask based on estimates cannot guarantee every deadline, so report violations rather than claiming guaranteed performance. If no feasible route exists, fall back to a documented local admission policy and record any failure.

**Proposed differentiator:** The AI policy jointly chooses job placement and information-refresh actions with an explicitly modeled cost of coordination. It learns whether a stale estimate is sufficiently reliable for a decision or whether requesting an update is justified by likely downstream congestion, emissions, or deadline savings.

### 4.5 Comparison methods and experimental design

| Method | Scheduling and information access |
|---|---|
| Round-robin | Cycles through eligible destinations, irrespective of carbon intensity. |
| Least-loaded | Chooses the smallest estimated queue. |
| Lowest predicted completion time | Includes queue, transfer, and execution time. |
| Carbon-aware greedy | Minimizes estimated incremental emissions subject to deadline and compatibility constraints. |
| Centralized optimization | Chooses job placements from global estimates; compare delayed observations and a fresh-information reference. |
| Decentralized fixed-refresh heuristic | Uses local state and periodic peer refreshes. |
| Decentralized event-triggered heuristic | Requests a refresh if age, queue uncertainty, or queue change crosses a threshold. |
| Decentralized RL with fixed refresh | Learns job placement but not when to communicate. |
| CarbonMesh | Learns both placement and information-refresh decisions. |

The idealized centralized reference is an upper-information benchmark, not a fair real-world cost comparison by itself. Include a delayed-information centralized variant, account for its update costs, and document the solver's optimization limits. If time is limited, round-robin, carbon-aware greedy, fixed/threshold refresh and the learned joint policy are the minimum useful comparisons; a full centralized optimization comparison is necessary before making claims about decentralization itself.

**[ASSUMPTION — experimental plan]** Use paired workload traces and random seeds for each policy. Vary the network size, workload intensity and burstiness, job flexibility, grid differences, message delay, transfer energy, and communication frequency. Initially target at least 10 independent seeds for debugging and 30 evaluation seeds per major scenario when computationally feasible. Train only on earlier traces; reserve distinct dates and workload seeds for evaluation. Compare the trained policy frozen at test time, and report uncertainty (e.g., paired bootstrap 95% confidence intervals) rather than only best runs.

Primary measures:

- Total facility plus external network electricity (kWh), and energy per completed job (Wh/job).
- Total estimated operational carbon emissions (kg CO₂), and carbon per completed job (g CO₂/job).
- Completion rate, missed deadlines, unfinished jobs, median and 95th-percentile completion latency.
- Compute utilization, messages sent, bytes transferred, refresh delay, decision computation time, and estimated coordination overhead.

**[ASSUMPTION — preliminary success criterion]** With identical offered work, aim to find scenarios where the learned joint policy achieves at least a 5% reduction in energy or emissions relative to the strongest comparable heuristic without increasing deadline violation rate by more than one percentage point or reducing completion rate. This is a proposed evaluation threshold, NOT an observed result. Report both energy and emissions even if only one improves, and show the trade-off curve. A null result would be reported honestly.

Ablations: disable learning-based communication, remove or vary refresh cost, restrict all policies to the same cache age, and compare local-only with global observations. This isolates whether benefits arise from the claimed innovation rather than from unequal information, extra flexibility, or a weak baseline.

### 4.6 Data and verification

- Use public EIA Form EIA-930 hourly grid data, including generation and emissions estimates, aligned to a common time zone [2]. Derive a consistent regional average intensity with documented numerator, denominator, imports treatment, and missing-data handling.
- Do not let agents peek at future grid readings. A forecast must be derived from earlier data, or labeled as an idealized sensitivity scenario.
- **[TBD]** Choose a documented workload trace, or generate synthetic arrivals with disclosed distributions and distinguish synthetic results from empirical evidence.
- **[TBD]** Obtain server power and throughput measurements or published profiles; use conservative parameter ranges for uncertain network and cooling overhead.
- Verify invariants: no duplicate or lost jobs, capacity never exceeded, nonnegative queues and energy, and no free or instantaneous refreshes. Test tiny deterministic cases against hand calculations.
- Example arithmetic check, not an experiment: a 100 W load running for 3,600 s consumes 0.1 kWh; at 400 g CO₂/kWh, its electricity corresponds to 40 g CO₂. This assumes no additional overhead.
- **[ASSUMPTION]** If suitable devices and meters are available, build a small authorized cluster using two or three computers, run repeatable local and remote sample tasks, and measure wall power, transfer duration, and response latency. These measurements can calibrate selected model parameters but cannot validate nationwide data-center behavior.

**[NOT YET COMPLETED]** No simulations have been run, policies trained, datasets ingested, or physical measurements collected for this draft. All results and accuracy statements must be filled in using the team's actual work. Record model version, settings, seeds, and scripts for reproducibility.

## 5. Safety

The initial project is an offline simulator using public electricity statistics and synthetic or suitably de-identified workloads. It will not control real data centers or process private user prompts.

| Risk | Planned mitigation |
|---|---|
| Sensitive or unauthorized workload transfers | Use synthetic task metadata; never upload real user data or secrets; enforce pre-authorized destination boundaries. |
| Missed deadlines, unstable routing or repeated transfers | Use admission control, unique job ownership, transfer limits, timeouts, and local fallback; report degraded service. |
| Misleading sustainability claims | Distinguish energy, average-grid emissions and marginal impact. Disclose uncertainty, accounting boundaries, and failed cases. |
| Policy behavior outside training conditions | Evaluate held-out and stressed scenarios; do not permit uncontrolled live deployment. |
| Physical or electrical risks in a test cluster | Use ordinary supervised computers and appropriately rated plug-in meters; do not modify electrical wiring or overload circuits. |
| Data and software security | Store no credentials in Git, validate data imports, cite licenses, pin dependencies where practical, and review code before execution. |

**[TBD]** Team members and supervising adult must review these measures, confirm permitted devices and data, and document actual safety decisions and any user-feedback process.

## 6. Research Supporting the Novel Approach

### 6.1 Existing research

A literature review is essential because neither carbon-aware job scheduling nor reinforcement learning is independently new.

| Prior work | Established contribution | Implication for CarbonMesh |
|---|---|---|
| Radovanović et al., Carbon-Aware Computing for Datacenters [3] | Google's operational approach shifts flexible computation toward cleaner hours using forecasts and planning. | Deferring flexible jobs cannot be claimed as our invention; include a strong carbon-aware comparator. |
| Zhang et al., Sustainable AIGC Workload Scheduling [4] | Multi-agent RL schedules AI training across regions using utilization, electricity cost, and emissions-related signals. | Geographic MARL is prior art. Differentiate the information-refresh decision and its overhead, not decentralization alone. |
| Topcu et al., Dissecting the Carbon-SLO Tension [5] (2026 preprint) | Models geo-distributed LLM serving and compares carbon-aware optimization under latency requirements; evaluates load-update frequency. | Directly overlaps our problem. Investigate adaptive, decentralized refresh decisions versus fixed or threshold-based communication, rather than claiming update staleness is new. |
| Singh et al., IC3Net [6] | Learns when multi-agent systems should communicate using a gating approach. | Learning when to communicate is established; our candidate contribution is its joint application with energy-aware scheduling and cost accounting. |
| Event-Triggered Communication Network (ETCNet) [9] | Event-triggered communication for RL under bandwidth limits. | A nonlearned threshold and learned communication comparator are essential; adaptive messaging is not automatically novel. |
| Green Software Foundation Carbon Aware SDK [10] | Provides location- and time-dependent carbon signals for software decisions. | Existing carbon signals can be inputs rather than a new invention. |

These sources support the rationale but do not prove the proposed method is unprecedented. Some existing methods may work well; we must identify their limitations in the particular tested setting, not assert broad failure.

### 6.2 Candidate novelty claim

**[HYPOTHESIS / NOVELTY NOT YET ESTABLISHED]** A cost-aware decentralized policy jointly learns which eligible node should execute each AI job and whether a peer-state refresh is worthwhile, under explicit deadline and energy constraints. Its contribution would be a specific decision formulation and experimental characterization of when the added communication pays for itself, compared with strong fixed-refresh, threshold-refresh and centralized baselines.

Before submitting, conduct targeted searches for combinations of carbon-aware AI scheduling, age of information, event-triggered communication, decentralized admission control, partial observability, and energy-aware multi-agent RL. Read the detailed methods (not just abstracts) of the closest papers, compare state/action spaces and objectives, and write down the precise difference. Ask NetLogo mentors to challenge the architectural and novelty claims.

If existing work already implements substantially the same joint approach, revise the technical contribution (or enter Standard Track). Using NetLogo, combining known techniques, and addressing a national-scale problem are not sufficient on their own to qualify as novel. [11,12]

## 7. Learning Achievements

**[NOT YET COMPLETED / TEAM INPUT REQUIRED]** Proposed division of responsibilities, not a claim that these roles have been assigned or completed.

| Workstream | Proposed owner and learning goals |
|---|---|
| Distributed systems and architecture | Andrew Chin **[ASSUMPTION]** — develop job state and communication interfaces; study queueing, decentralized control, and network delays. |
| NetLogo modeling and visualization | **[TBD]** — implement node/job agents, queues, messaging, and model accounting; study emergent system behavior. |
| RL and evaluation | **[TBD]** — implement and test the learning policy, baseline algorithms, uncertainty reporting, and held-out evaluation. |
| Research, data and communication | **[TBD]** — verify grid sources and literature, connect national relevance to the objective, and document the results and video. |

Roles may be combined or reassigned depending on the registered team. All team members should explain their own contribution, what they learned, an actual obstacle and how it was solved. Keep a dated Git/development log, experiment records, and meeting notes.

**[TBD]** Team Leader support: document specific guidance and dates once confirmed. **[TBD]** Mentor input: record actual feedback and resulting changes, if meetings occur.

**[NOT YET COMPLETED]** Accuracy verification: report actual deterministic test results, comparisons to measured/published values, held-out policy performance, and specific checks of AI-assisted content against primary sources. Do not insert percentages until results exist. The model is not considered verified simply because it executes.

## 8. Next Steps

### Before the December 23, 2026 submission

- Confirm roster, team leader, track selection and working title.
- Obtain mentor feedback on the model abstraction, reward design, and whether the candidate contribution is distinct from published work.
- Complete a minimal evidence-producing prototype if possible: deterministic NetLogo job movement, communication delay, queue/energy accounting, at least one carbon-aware heuristic, and an explicitly labeled first policy implementation or design mock-up.
- Run small verification cases and report the evidence actually obtained; differentiate prototype behavior from projected capabilities.
- Finalize proposal and references, and create a password-free four-minute video that explains the problem, demonstrates feasibility, and identifies remaining work.
- **[TBD]** Confirm title-page details and final submission permissions with the registered Team Leader.

### Three additional weeks of development (proposed)

| Week | Deliverable |
|---|---|
| 1 | Calibrate the base simulation, implement baseline policies and import representative grid traces. |
| 2 | Train the initial joint scheduling/refresh policy and implement matched fixed and threshold-refresh comparators. |
| 3 | Evaluate on held-out workloads, analyze energy/emissions/deadline trade-offs, perform ablations, and document limitations and reproducibility. |

If selected for regional competition, expand to more nodes and workload conditions, improve validation using a supervised small cluster if available, and present the conditions in which the policy works or fails. A deployable regional scheduler would additionally need integration with a real job orchestration framework, authenticated protocols, workload compatibility checks, fault recovery, monitoring, and operator-approved performance and security controls. Real deployment requires a separate validation and authorization process.

## 9. References and Acknowledgements

### References

All references are preliminary and must be personally reviewed by the team before final submission. URLs link to original research, government/public agency data, technical documentation, or official competition instructions.

1. Lawrence Berkeley National Laboratory. (2024). [2024 United States Data Center Energy Usage Report](https://eta-publications.lbl.gov/publications/2024-lbnl-data-center-energy-usage-report). See also [Berkeley Lab's report summary](https://newscenter.lbl.gov/2025/01/15/berkeley-lab-report-evaluates-increase-in-electricity-demand-from-data-centers/).
2. U.S. Energy Information Administration. [Hourly Electric Grid Monitor: Form EIA-930 data and methodology](https://www.eia.gov/electricity/930-content/about.html); [hourly generation data API](https://www.eia.gov/opendata/browser/electricity/rto/fuel-type-data?data=value&frequency=hourly).
3. Radovanović, A., et al. (2023). [Carbon-Aware Computing for Datacenters](https://doi.org/10.1109/TPWRS.2022.3173250). IEEE Transactions on Power Systems, 38(2), 1270–1280.
4. Zhang, S., Xu, M., Lim, W. Y. B., & Niyato, D. (2023). [Sustainable AIGC Workload Scheduling of Geo-Distributed Data Centers: A Multi-Agent Reinforcement Learning Approach](https://doi.org/10.1109/GLOBECOM54140.2023.10437617). IEEE GLOBECOM. [Preprint](https://arxiv.org/abs/2304.07948).
5. Topcu, B., Cim, M., Ozturk, Z., & Kandemir, M. T. (2026). [Dissecting the Carbon-SLO Tension in Geo-Distributed LLM Serving](https://arxiv.org/abs/2610.14571). arXiv preprint; distinguish preprint results from peer-reviewed evidence.
6. Singh, A., Jain, T., & Sukhbaatar, S. (2018). [Learning when to Communicate at Scale in Multiagent Cooperative and Competitive Tasks](https://arxiv.org/abs/1812.09755). arXiv.
7. NetLogo Center. [NetLogo Python Extension documentation](https://docs.netlogo.org/py).
8. NetLogo Center. [NetLogo BehaviorSpace documentation](https://docs.netlogo.org/behaviorspace).
9. IEEE. [Event-Triggered Communication Network With Limited-Bandwidth Constraint for Multi-Agent Reinforcement Learning](https://ieeexplore.ieee.org/document/9597491/).
10. Green Software Foundation. [Carbon Aware SDK overview](https://carbon-aware-sdk.greensoftware.foundation/docs/overview).
11. Presidential SI Challenge. [Requirements and Deliverables](https://orise.orau.gov/si-challenge/complete-the-challenge/requirements.html).
12. Presidential SI Challenge. [Scoring Guides](https://orise.orau.gov/si-challenge/resources/scoring-guides.html).

### Tool disclosure and acknowledgements

ChatGPT assisted with preliminary brainstorming, a literature search, project framing, and preparation of this working draft. Its outputs have not been independently validated by the student team. NetLogo, BehaviorSpace, Python, and potential learning libraries are proposed tools; list the exact tools and versions actually used in the final submission. **[TBD]** Acknowledge the supervising teacher, NetLogo mentors, and other contributors only for assistance they actually provided.

---

## Internal completion checklist (remove or integrate before final PDF)

- [ ] Confirm Trailblazer eligibility; establish a specific contribution against the closest published methods.
- [ ] Confirm the registered team and supervising adult, roles and grade levels.
- [ ] Verify every citation by reading the original source and add any sources, tools and datasets actually used.
- [ ] Replace assumptions with sourced parameters or explicitly labeled experimental choices.
- [ ] Insert actual results, validation evidence, learning achievements, and challenges; retain limitations and avoid invented performance claims.
- [ ] Record mentor feedback, team contributions, and AI disclosure.
- [ ] Title page + at most 10 additional pages, 12-point font or larger, one PDF under 30 MB; summary at most one page.
- [ ] Video: maximum four minutes and 300 MB; original student content; accessible without a password, tested before submission.
- [ ] Target layout allocation: title page (1); summary (1); objective (1); solution (3); safety (0.5); novelty research (1.5); learning (1); next steps (0.5); references (1.5). Total 11 pages including title, subject to typesetting and final checks.
- [ ] Submit via the registered Team Leader before Dec. 23, 2026, 5 p.m. Eastern Time.
