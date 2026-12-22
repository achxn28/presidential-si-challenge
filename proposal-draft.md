# CarbonMesh
## Adaptive decentralized scheduling for energy-efficient AI infrastructure

**2027 Presidential SI Challenge | High School Trailblazer Track**

**Andrew Chin · Tahmid Islam · Alex Wang**

Stuyvesant High School, New York, NY

- Andrew Chin — Grade 12
- Tahmid Islam — Grade [TBD]
- Alex Wang — Grade [TBD]

**Team leader:** [TBD: registered supervising adult, school or organization]

**Presentation video:** [TBD: password-free link, maximum four minutes]

**Working draft | December 21, 2026**

[ASSUMPTION] marks proposed design choices or unconfirmed parameters. [TBD] marks information awaiting confirmation. [HYPOTHESIS] marks predictions to test. [NOT YET COMPLETED] marks work or evidence not yet produced. Trailblazer eligibility remains subject to establishing novelty.

<!-- page -->
# 2. Summary

**Research question:** Can geographically distributed AI computing nodes learn when to execute, defer, offload, or request fresh information about jobs and peers in order to reduce energy consumption or operational emissions while maintaining service reliability?

U.S. data centers consumed an estimated 176 TWh of electricity in 2023, or 4.4% of national electricity use. Lawrence Berkeley National Laboratory projects a scenario range of 325–580 TWh in 2028 [1]. These figures cover all data centers, not AI alone. As AI demand expands, the computing infrastructure supporting it must balance electricity use, carbon emissions, and service performance.

CarbonMesh proposes a decentralized scheduler in which regional nodes independently make computing decisions from local state and imperfect information about peers. Rather than continuously synchronizing every node, the scheduler learns when requesting newer information is worth its communication, processing, and waiting costs.

NetLogo will be the experimental environment: computing nodes, job queues, electricity regions and network links interact over simulated time. A reinforcement learning policy will choose job placement and refresh actions. The team will compare its behavior against conventional, carbon-aware and decentralized scheduling baselines on identical workloads, measuring energy, emissions, latency and deadline violations.

[HYPOTHESIS] Adaptive coordination can improve the energy or emissions trade-off in networks with changing workloads and outdated peer information. It may confer no advantage when communication is inexpensive, grid carbon intensity is uniform or the system is saturated.

**Potential impact:** Cloud operators and research computing networks could use the resulting policy and simulation methodology to identify when geographical workload shifting is worthwhile and when local execution is more efficient. Nationwide benefits would depend on further validation and adoption.

[NOT YET COMPLETED] CarbonMesh is a proposed system. The team has not yet demonstrated its novelty, trained the policy, measured performance, or established real-world savings. The proposal will be revised with verified team contributions and experimental evidence.

<!-- page -->
# 3. The objective

## A national infrastructure challenge

Berkeley Lab estimates that data centers could account for 6.7–12% of U.S. electricity consumption in 2028 under its modeled scenarios [1]. Energy-efficient computing matters to operators, electricity systems, communities hosting infrastructure, and users who depend on reliable AI services.

Scheduling provides a potential intervention without requiring new hardware. An interactive inference request must return promptly; an offline batch job may tolerate delay. Electricity generation mix also varies across regions and time [2,3]. However, a cleaner destination is not necessarily more energy-efficient: moving work can increase electricity use through transfers, queue congestion, or less efficient hardware even while reducing emissions.

## Questions to investigate

| Research question | Testable expectation [HYPOTHESIS] |
|---|---|
| Can delaying nonurgent jobs reduce emissions? | Flexible deadlines enable execution in lower-intensity hours. |
| When does offloading consume more energy than it saves? | Transfer overhead, inefficient hardware and congestion can erase savings. |
| Can decentralized scheduling compete with centralized control? | Local decisions may tolerate stale information better in some conditions, though centralized methods may win elsewhere. |
| When is coordination worth its cost? | A learned refresh policy may outperform fixed intervals and simple age thresholds. |
| What performance trade-offs arise? | Benefits may diminish as deadlines tighten and utilization increases. |

[ASSUMPTION] The target is a network of cooperating, authorized computing facilities executing compatible jobs. No claims are made about anonymous device networks or unrestricted public cloud transfers.

The goal is to characterize the conditions in which decentralization and adaptive communication help—not to assume they always do.

<!-- page -->
# 4. The solution
## 4.1 Agent-based simulation

NetLogo is the core test environment, not a visualization layer. Individual nodes accept, reject, queue, defer and transfer jobs using independently maintained state. The aggregate network behavior emerges from these interactions.

<!-- diagram:architecture -->

| Entity | Model state |
|---|---|
| Regional computing node | Compute slots, service rate, queue, hardware compatibility, idle/active power, carbon intensity, cached peer estimates |
| Job | Arrival, computational work, payload size, required hardware, deadline, priority, status and origin |
| Network link | Bandwidth, propagation delay, availability, communication energy and pending traffic |
| Electricity region | Hourly carbon intensity; optionally electricity price |

Each simulation tick advances job arrivals, messages and transfers; nodes then make authorized decisions, execute work, and record energy and completion. Transfers require receiving-node admission, and unique job IDs prevent double execution.

[ASSUMPTION] Begin with five independently managed regional pools, one-second ticks, 4–16 abstract compute slots per pool, and 24-hour episodes with queue draining. Test interactive deadlines of 5–30 seconds and flexible deadlines of 1–6 hours. These illustrative settings are not measured production values. Initially exclude distributed training collectives and live hardware migration.

<!-- page -->
# 4. The solution (continued)
## 4.2 Energy and emissions accounting

For each node, approximate IT power from idle and active power and utilization. Facility power includes cooling and other infrastructure through power usage effectiveness (PUE).

```
P_IT(t) = P_idle + (P_active - P_idle) × u(t)
E_facility = P_IT × PUE × Δt / 3,600,000
E_total = Σ E_facility + Σ E_external_network
C_total = Σ (E_component × CI_component)
```

Power is in W, time in s, energy in kWh, and carbon intensity (CI) in g CO2/kWh. Consequently, C_total is in g CO2. Include idle electricity for the full run, policy inference, control messages and job transfers exactly once. Do not add cooling again after applying PUE.

[ASSUMPTION] Account for operational electricity and average grid CO2 intensity; exclude embodied emissions and offsets. Treat uncertain network and cooling parameters as sensitivity ranges. Average intensity estimates operational emissions, not the marginal emissions actually avoided.

## 4.3 Reinforcement learning and adaptive communication

Each node observes its queue, utilization, grid intensity, job requirements and deadline slack, plus cached peer states and their age. It cannot read instantaneous global state. A policy chooses:

- Execute or queue locally.
- Offload to a compatible peer, subject to admission.
- Defer a flexible job within available slack.
- Request a peer-state update, then reconsider after a modeled response delay.

[ASSUMPTION] Start with discretized observations and tabular Q-learning; expand to a compact neural policy if warranted. Training may use network-wide feedback, but execution must use only locally available observations. NetLogo can simulate decentralization within one program; a physical deployment is separate.

Reward penalizes normalized incremental energy, emissions, aggregate waiting and newly missed deadlines:

```
r = -(wE·E/Eref + wC·C/Cref + wL·W/Wref + wD·M/Mref)
```

[TBD] Select normalization constants, weights and credit assignment from training/baseline data. Include communication overhead within energy and emissions. Use admission checks, compatibility masks and safe fallback policies; report actual violations instead of claiming deadline guarantees.

<!-- page -->
# 4. The solution (continued)
## 4.4 Evaluation and verification

| Comparator | Decision rule |
|---|---|
| Round-robin | Cycle through eligible destinations. |
| Least-loaded / lowest latency | Minimize estimated queue or completion time. |
| Carbon-aware greedy | Minimize estimated emissions subject to deadline and compatibility constraints. |
| Centralized optimization | Compare delayed information with an ideal fresh-information reference; account for coordination costs. |
| Decentralized fixed / threshold refresh | Request peer information periodically or when age/uncertainty exceeds a threshold. |
| Decentralized RL with fixed refresh | Learn placement but not communication decisions. |
| CarbonMesh | Jointly learn placement and information refresh. |

[ASSUMPTION] Replay identical arrivals and grid traces across policies. Target 30 independent evaluation seeds per major scenario; vary workload burstiness, deadline flexibility, network size, message delay, transfer energy and grid differences. Train on earlier dates and test frozen policies on held-out dates and seeds. Use paired comparisons with confidence intervals.

**Measures:** total kWh, Wh/job, total kg CO2, g CO2/job, completion rate, deadline violation rate, median/p95 latency, utilization, bytes transferred and coordination overhead. Report total and per-job outcomes so that dropping work cannot masquerade as savings.

[ASSUMPTION] Initial success target: at least 5% lower energy or emissions versus the strongest comparable heuristic in a tested scenario, with no lower completion rate and no more than a one-percentage-point increase in deadline violations. This is not an observed result. Report null results and both environmental metrics; ablate the learned refresh action and vary its cost to isolate its effect.

**Data and model verification:** Use public EIA-930 hourly data [2], align time zones and document the intensity calculation. Use sourced or explicitly synthetic workloads and calibrated power/throughput profiles [TBD]. Check capacity, ownership, queue and energy invariants against hand-calculated cases. If supervised devices and meters are available, validate selected wall power, task latency and transfer assumptions using a two- or three-computer cluster. This cannot establish nationwide performance.

[NOT YET COMPLETED] No training, dataset ingestion, experimental runs or physical measurements are reported.

<!-- page -->
# 5. Safety

The initial project is an offline simulation using public grid statistics and synthetic or de-identified workload metadata. It will not operate actual data centers or process users' private prompts.

| Risk | Proposed mitigation |
|---|---|
| Unauthorized transfers or sensitive data | Use synthetic metadata; restrict destinations to authorized, compatible nodes; do not store credentials in Git. |
| Overload, repeated transfers or missed deadlines | Add admission checks, unique ownership, timeouts, transfer limits and local fallback. Log failures. |
| Misleading environmental claims | Separate energy, average-grid emissions and marginal impacts. Disclose model boundaries and uncertainty. |
| Out-of-distribution policy behavior | Evaluate held-out and stressed scenarios; do not permit uncontrolled live deployment. |
| Physical safety in cluster tests | Use ordinary supervised computers and rated plug-in meters; do not modify wiring or overload circuits. |
| Security and reliable evidence | Validate imported data, review dependencies, preserve experiment records, and check AI-generated claims against original sources. |

[TBD] Review these safeguards with the registered supervising adult. Record actual decisions, permitted equipment and procedures. For future deployment, require authenticated communications, workload authorization, monitoring, fault recovery and operator-approved performance constraints.

<!-- page -->
# 6. Research supporting the novel approach

Existing literature establishes carbon-aware scheduling, multi-agent reinforcement learning and adaptive communication independently. CarbonMesh must distinguish itself from these methods rather than claim to invent any of them.

| Prior work | Established approach and implication |
|---|---|
| Google carbon-aware computing [3] | Shifts flexible workloads to cleaner hours; delaying work is not new. |
| Zhang et al. [4] | Applies multi-agent RL to geographically distributed generative-AI training; geographic MARL is prior art. |
| Topcu et al. [5] | Models distributed LLM serving under latency constraints and evaluates load-update frequency; directly overlaps our problem. |
| IC3Net [6] and ETCNet [9] | Learn when agents should communicate; adaptive messaging is already established. |
| Green Software Foundation SDK [10] | Supplies time- and location-dependent carbon signals; these signals are inputs, not our invention. |

## Candidate technical contribution

[HYPOTHESIS] A decentralized policy that jointly selects job placement and peer-state refresh actions, explicitly accounting for coordination costs and time-dependent electricity intensity, may offer a distinct scheduling formulation for AI workloads. The proposed comparison identifies when requesting an update pays for itself through better placement, reduced congestion or improved deadline outcomes.

The contribution is not proven novel. A targeted literature review must compare the closest approaches' state and action spaces, objectives, communication protocols, and evaluation conditions, including age-of-information research. Request NetLogo mentor feedback on the distinction and on the validity of the agent abstraction.

If comparable work already implements the same joint policy, narrow or redesign the contribution, or enter Standard Track. NetLogo integration and nationwide relevance alone do not establish novelty [11,12].

<!-- page -->
# 7. Learning achievements

[ASSUMPTION] The following is a proposed division of work, not a record of completed contributions. Confirm with all three team members.

| Team member | Proposed responsibility and learning |
|---|---|
| Andrew Chin | Distributed architecture, job ownership and message interfaces; queueing and decentralized control. |
| Tahmid Islam | NetLogo agents, network links and energy accounting; model verification and emergent behavior. |
| Alex Wang | RL policy, baseline comparison and experimental analysis; learning and reproducibility. |

All three will contribute to literature review, source verification, safety and communication of findings. Record distinct contributions in dated Git commits, experiment logs and meeting notes.

[TBD] Each member must describe an actual obstacle, how it was addressed, what they learned, and evidence of their own contributions. Include specific support from the registered Team Leader and actual NetLogo mentor feedback. Report observed accuracy, held-out results and independent verification of AI-assisted claims when available.

# 8. Next steps

**Before the December 23 submission:** Confirm roster grades, Team Leader, track eligibility and candidate novelty. Obtain mentor feedback, implement and test a minimal NetLogo model if feasible, and record an original four-minute presentation with a password-free link. Report only work actually completed.

| Additional week | Planned deliverable |
|---|---|
| 1 | Calibrate simulation; import grid traces; implement non-AI baselines. |
| 2 | Train joint placement/refresh policy; implement fixed and threshold comparators. |
| 3 | Run held-out evaluations and ablations; report uncertainty, limitations and reproducibility. |

For regional competition, expand workload and network scenarios, measure a small authorized cluster if feasible, and identify the conditions where the scheduler fails as well as succeeds. A deployable system requires further integration, security controls and operational validation.

<!-- page -->
# 9. References and acknowledgements

1. Lawrence Berkeley National Laboratory (2024). [2024 United States Data Center Energy Usage Report](https://eta-publications.lbl.gov/publications/2024-lbnl-data-center-energy-usage-report).
2. U.S. Energy Information Administration. [Hourly Electric Grid Monitor: EIA-930 methodology and data](https://www.eia.gov/electricity/930-content/about.html).
3. Radovanović, A., et al. (2023). [Carbon-Aware Computing for Datacenters](https://doi.org/10.1109/TPWRS.2022.3173250). IEEE Transactions on Power Systems, 38(2), 1270–1280.
4. Zhang, S., Xu, M., Lim, W. Y. B., & Niyato, D. (2023). [Sustainable AIGC Workload Scheduling of Geo-Distributed Data Centers: A Multi-Agent Reinforcement Learning Approach](https://doi.org/10.1109/GLOBECOM54140.2023.10437617). IEEE GLOBECOM.
5. Topcu, B., Cim, M., Ozturk, Z., & Kandemir, M. T. (2026). [Dissecting the Carbon-SLO Tension in Geo-Distributed LLM Serving](https://arxiv.org/abs/2610.14571). Preprint.
6. Singh, A., Jain, T., & Sukhbaatar, S. (2018). [Learning when to Communicate at Scale in Multiagent Cooperative and Competitive Tasks](https://arxiv.org/abs/1812.09755).
7. NetLogo Center. [Python Extension documentation](https://docs.netlogo.org/py).
8. NetLogo Center. [BehaviorSpace documentation](https://docs.netlogo.org/behaviorspace).
9. IEEE. [Event-Triggered Communication Network With Limited-Bandwidth Constraint for Multi-Agent Reinforcement Learning](https://ieeexplore.ieee.org/document/9597491/).
10. Green Software Foundation. [Carbon Aware SDK](https://carbon-aware-sdk.greensoftware.foundation/docs/overview).
11. Presidential SI Challenge. [Requirements and Deliverables](https://orise.orau.gov/si-challenge/complete-the-challenge/requirements.html).
12. Presidential SI Challenge. [Scoring Guides](https://orise.orau.gov/si-challenge/resources/scoring-guides.html).

**Proposed tools:** NetLogo for interacting agents, its Python extension for the RL policy [7], and BehaviorSpace for reproducible repeated experiments [8]. [TBD] Record actual tool versions, datasets and licenses.

**Acknowledgements:** [TBD] Identify the registered Team Leader and acknowledge Jacob Kelter, John Chen, Sihan Cheng or other mentors only for guidance actually provided.

**AI disclosure:** ChatGPT assisted with brainstorming, literature discovery, framing, editing and document preparation. Team members must read and verify the sources, revise the proposal in their own words, carry out experiments, and accurately document their contributions before submission.

[NOT YET COMPLETED] This remains a working draft, not a submission-ready record of research.
