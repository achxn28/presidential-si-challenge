# CarbonMesh — Revised Final Video Script

**Target runtime:** 3:55 (hard limit 4:00, including credits)  
**Team:** Andrew Chin, Tahmid Islam, Alex Wang — Stuyvesant High School  
**Format:** 24 independent clips, eight per student; audio-only narration over slides, original diagrams and real demonstration recordings.

This replaces the earlier storyboard. Only read the dialogue; the stage cues are for the editor. All students should verify the claims and review/adapt their lines in their own words before recording, consistent with the competition's student-created-content requirement.

## Master storyboard

### 1. Introductions

**0:00–0:15 | Presentation slides**

| Clip / time | Speaker | Spoken dialogue | Visual direction |
|---|---|---|---|
| 01 · 0:00–0:05 | Andrew | Hi, I'm Andrew Chin from Stuyvesant High School. | CarbonMesh title slide. Reveal Andrew's name. |
| 02 · 0:05–0:10 | Tahmid | I'm Tahmid Islam, and we're investigating AI's growing electricity demands. | Reveal Tahmid's name. |
| 03 · 0:10–0:15 | Alex | And I'm Alex Wang. Together, we built CarbonMesh. | Reveal Alex's name and CarbonMesh logo. |

### 2. The problem

**0:15–0:45 | Presentation slides and animations**

| Clip / time | Speaker | Spoken dialogue | Visual direction |
|---|---|---|---|
| 04 · 0:15–0:25 | Andrew | In 2023, data centers consumed over four percent of American electricity. As artificial intelligence expands, managing that demand becomes increasingly important. | Animate national electricity consumption statistics. Cite Berkeley Lab's 2024 report. |
| 05 · 0:25–0:35 | Tahmid | Some computing tasks can be delayed or relocated to regions with cleaner, cheaper electricity. But what happens when every company does this simultaneously? | Animate multiple data centers redirecting workloads toward the same region. |
| 06 · 0:35–0:45 | Alex | Individually intelligent decisions can collectively overwhelm a grid. Competing companies also cannot realistically share all their private workload information. That's the problem CarbonMesh addresses. | Show overloaded grid region and isolated company networks. |

### 3. Our solution

**0:45–1:15 | Animated technical diagrams**

| Clip / time | Speaker | Spoken dialogue | Visual direction |
|---|---|---|---|
| 07 · 0:45–0:55 | Andrew | We developed an agent-based simulation of twenty-four competing companies across nine American electricity regions, using two years of actual federal electricity data. | Show the US simulation map, companies and EIA data source. |
| 08 · 0:55–1:05 | Tahmid | Our first intelligence component uses regression to predict where competing companies might shift their workloads, using publicly available electricity forecasts and historical demand patterns. | Animate public grid data entering the crowd prediction model. |
| 09 · 1:05–1:15 | Alex | Our second component uses reinforcement learning. Each company independently learns how aggressively to shift its workload, based on its own simulated electricity costs. | Animate Q-learning feedback: decision, outcome, reward, updated policy. |

### 4. Live demonstration

**1:15–2:55 | Actual CarbonMesh screen recordings**

| Clip / time | Speaker | Spoken dialogue | Visual direction |
|---|---|---|---|
| 10 · 1:15–1:26 | Andrew | Here's CarbonMesh in action. Our control room compares different scheduling strategies under identical grid conditions, allowing us to isolate the effects of each approach. | Open the Control Room. Introduce the side-by-side comparison and regional map. |
| 11 · 1:26–1:37 | Tahmid | On the left, companies independently chase the cleanest electricity. On the right, they use CarbonMesh with a limit on how quickly workloads can change. | Select the two strategies and start the winter-storm simulation. |
| 12 · 1:37–1:48 | Alex | Notice the Northwest region. As companies converge on the same location, conventional scheduling pushes demand beyond its historical record. CarbonMesh distributes that workload more gradually. | Zoom into Northwest. Pause at hour 48 and highlight the difference. |
| 13 · 1:48–1:59 | Andrew | We can also change how many companies participate. A strategy that works for a small number of companies can become problematic when everyone adopts it. | Increase adoption from 10% to 50% to 100%. Show the changing demand patterns. |
| 14 · 1:59–2:10 | Tahmid | Looking inside an individual company, we can see how its predictions influence its decisions without requiring access to any competitor's private workload schedule. | Navigate to *Inside a Company*. Highlight forecasts and scheduling decisions. |
| 15 · 2:10–2:21 | Alex | Reinforcement learning allows companies to evaluate alternative decisions in simulation, learn from their consequences, and adjust their scheduling policies as conditions evolve. | Highlight the learning policy, alternative settings and cost feedback. |
| 16 · 2:21–2:32 | Andrew | We also built a practical job planner. An operator can specify a computing task, its energy requirements, available facilities, and its completion deadline. | Navigate to *Plan a Job*. Enter an example training workload. |
| 17 · 2:32–2:43 | Tahmid | By shortening the deadline, we can observe how the recommended schedule changes and evaluate the trade-off between flexibility, electricity costs, and operational requirements. | Change the deadline from 24 to 12 hours. Show the updated schedule. |
| 18 · 2:43–2:55 | Alex | Finally, our capacity explorer allows grid planners to investigate how different scheduling policies could accommodate additional AI infrastructure without proportionally increasing existing grid strain. | Navigate to *Room for AI*. Demonstrate the modeled capacity comparison. |

### 5. Results and validation

**2:55–3:25 | Presentation slides and experimental charts**

| Clip / time | Speaker | Spoken dialogue | Visual direction |
|---|---|---|---|
| 19 · 2:55–3:05 | Andrew | To validate our approach, we tested eight simulated company fleets on an unseen year of electricity data, separating training from evaluation. | Show training and testing timeline and experimental methodology. |
| 20 · 3:05–3:15 | Tahmid | Compared with no workload shifting, CarbonMesh reduced simulated grid strain by forty-six percent and added regional peak demand by sixty-nine percent. | Animate the comparative results using bar charts. |
| 21 · 3:15–3:25 | Alex | However, carbon emissions fell by less than two percent. This challenged our original hypothesis and showed that grid stability was our more significant finding. | Display emissions results alongside grid stability results. Highlight the unexpected finding. |

### 6. Responsible AI, future steps and conclusion

**3:25–3:55 | Presentation slides**

| Clip / time | Speaker | Spoken dialogue | Visual direction |
|---|---|---|---|
| 22 · 3:25–3:35 | Andrew | CarbonMesh uses public electricity data and simulated companies, not personal or confidential information. Its recommendations remain experimental and do not directly control real infrastructure. | Safety and limitations slide. |
| 23 · 3:35–3:45 | Tahmid | Our next steps are to validate our assumptions with electricity providers, improve the physical realism of our model, and test against actual computing workloads. | Three-step development roadmap. |
| 24 · 3:45–3:55 | Alex | Ultimately, CarbonMesh explores how artificial intelligence can help manage its own growing infrastructure demands, supporting a more reliable and sustainable American electricity grid. | National grid visualization fades into CarbonMesh logo and team credits. |

## Recording assignments

- **Andrew:** 01, 04, 07, 10, 13, 16, 19, 22
- **Tahmid:** 02, 05, 08, 11, 14, 17, 20, 23
- **Alex:** 03, 06, 09, 12, 15, 18, 21, 24

Each person receives the full silent visual master and records only their eight numbered clips. No face-camera or live group recording is needed. Use consistent microphone settings and preferably WAV (48 kHz mono); leave a short pause at both ends. Retake individual clips as necessary. File names follow `01-andrew.wav`, `02-tahmid.wav`, `03-alex.wav`, etc. Return `andrew.zip`, `tahmid.zip`, and `alex.zip` containing exactly the latest eight files per person.

## Production notes

- Produce 2:15 of presentation slides, diagrams and results visuals and 1:40 of actual CarbonMesh screen recordings.
- Keep the slide style consistent with the application. Use original team-created diagrams, readable charts, actual screenshots and appropriate source attribution.
- Synchronize the separate narration tracks, normalize volume, adjust pauses and transitions, and add captions if feasible. Timings are targets, not rehearsed durations: shorten lines or adjust dwell times if needed rather than artificially accelerating speech.
- Single landscape 1920×1080 H.264 MP4 with AAC audio, no more than 300 MB and 4:00 including credits. Aim for 3:45–3:55. Upload with password-free access, test across multiple computers, and include the link on the proposal title page.
- Verify numerical claims against actual stored simulation results; distinguish modeled findings from real-world measurements. The 2023 4.4% figure refers to all data centers, not just AI. The 30-to-49 GW comparison is at modeled equivalent strain, not validated capacity. Current simulation is a Python agent-based model inspired by NetLogo, not a completed NetLogo implementation; confirm the mentor requirement separately.

## Screen capture setup

- [Control Room — winter, hour 48](https://carbonmesh.vercel.app/#room?hour=48&scenario=winter&left=greenest&right=limited&ai_gw=30&adoption=1&flexible=0.5)
- [Inside a Company](https://carbonmesh.vercel.app/#company)
- [Plan a Job](https://carbonmesh.vercel.app/#plan)
- [Room for AI](https://carbonmesh.vercel.app/#growth)
- [Findings](https://carbonmesh.vercel.app/#findings)

Use the same hash fragments at `http://localhost:5173/` with the local backend if interactive controls are unavailable online. Reset each clip's simulation state explicitly. Preload all views and capture actual interactions; if unavailable, show recorded examples and adjust dialogue accordingly. Hide browser chrome and notifications, and keep charts legible.

## Experimental graphics

Show the held-out comparison clearly: 46% lower modeled grid strain and 69% lower added peak demand compared with no shifting. Supporting findings, where appropriate, include 9% lower cost against the fixed rule under tripled AI load, modeled 30 vs 49 GW at equivalent strain, and the winter-week 275 vs 52 GWh strain comparison between greenest-first and ramp-limited CarbonMesh. Label scenario conditions and units. Carbon emissions improved by less than 2%; do not overstate carbon or actual grid savings.

The video complements the written proposal with the live adoption sweep, hourly Northwest comparison, company decision view, deadline change, and capacity explorer. Review the official [guidebook](https://orise.orau.gov/si-challenge/documents/guidebook.pdf) before submitting.
