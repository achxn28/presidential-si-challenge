# CarbonMesh — 24-clip video recording script

**Working student script / storyboard — 3:55 maximum planned runtime.** Andrew Chin, Tahmid Islam, Alex Wang, Stuyvesant High School. Based on repository main at `5f4c526` (December 22, 2026), including the revised proposal, actual recorded results, interface and original shot list. Review, verify and adapt the lines into your team's own words before recording; the challenge requires that the team create the video content. Do not read the visual cues.

## Editing and recording format

- Generate the silent 1920×1080 visual master from 24 separately numbered clips. The voice workflow does not depend on anyone else's recording: each person sees all clips but records only their eight.
- Aim for the listed slots; record a natural delivery and leave ~0.3 seconds of silence at each edge. Retake only the affected line. Record clean, dry narration (no music, no background audio); preferably WAV, 48 kHz mono, or a consistent high-quality format. Export `01-andrew.wav` etc. using the exact global clip numbers; zip only the eight latest takes for your speaker.
- Verify the screenshot/recording states before recording. Use local backend if slider or custom job inputs are unavailable online. For each independent screenshot or clip, reset the state explicitly; hide browser chrome/notifications and avoid unreadably small charts.
- Keep the final master at 3:55 or less, including title and credits. Adjust shot dwell time, shorten lines, or retake slow narration; avoid unnatural speed changes. Export H.264 MP4, 1080p landscape, AAC audio, under 300 MB, with captions if feasible. Test the final password-free link in a private browser and on another computer; add it to the proposal title page.
- Use actual simulation visuals and numbers; do not imply any real deployment. Current engine is a Python agent-based model inspired by NetLogo, not a completed NetLogo implementation. Confirm with mentors if NetLogo itself is a separate team requirement.

## Visual structure and spoken script

| Clip / time | Speaker | Spoken line | Stage cue (silent master) |
|---|---|---|---|
| 01 · 0:00–0:09 | Andrew | What if every AI company tried to use the cleanest electricity at exactly the same time? Could that actually hurt the grid? | Open with three company icons independently selecting the same green region. Animate the shared load rising; cut to a red grid. |
| 02 · 0:09–0:18 | Tahmid | Data centers already used about four percent of U.S. electricity in 2023. As AI grows, keeping demand predictable becomes increasingly important. | Show 176 TWh / 4.4% with a small source label: Berkeley Lab, 2024; then U.S. grid map. Label figures as all data centers. |
| 03 · 0:18–0:27 | Alex | Some AI work can wait or move to another data center. But competing companies see the same forecasts, not each other's schedules. | Show three separate company queues, common public forecast, and no direct links between companies. |
| 04 · 0:27–0:37 | Andrew | We're Andrew Chin, Tahmid Islam, and Alex Wang from Stuyvesant High School. We built CarbonMesh to study that coordination problem. | Title card: CarbonMesh; three names; Stuyvesant High School; 2027 Presidential SI Challenge. Optional headshots recorded by the students. |
| 05 · 0:37–0:47 | Andrew | Many scheduling tools tell one company where electricity is cleanest. Our question is what happens when twenty-four rivals all follow the same advice. | Show simple animation: one company shifts successfully; more companies copy the rule and a new spike appears. Label illustration. |
| 06 · 0:47–0:57 | Tahmid | We simulated twenty-four invented companies on nine real American grid regions using two years of federal hourly electricity data. | Show nine-region map with sample company nodes; source label EIA-930, July 2024–June 2026. Distinguish observed background data from simulated AI. |
| 07 · 0:57–1:07 | Tahmid | Half the simulated work must run immediately. A quarter can wait, and another quarter can both wait and move between company sites. | Show 50% firm / 25% pausable / 25% portable stacked bar; no animation of firm work moving. |
| 08 · 1:07–1:17 | Tahmid | A regression model predicts the crowd from public demand forecasts and past surprises. It corrects those predictions as new demand data arrives. | Open Inside a company; focus on public forecast and crowd forecast columns. Overlay 'No private rival schedules'. |
| 09 · 1:17–1:27 | Alex | Q-learning then lets each company learn how sharply to follow that forecast and how quickly to change its load, using its own simulated bills. | Scroll to learned strategy/Q-table on Inside a company. Highlight pace and sharpness; show the 36 × 12 table only if visible. |
| 10 · 1:27–1:37 | Alex | Instead of experimenting on a real grid, our model replays past hours under alternative settings to learn what each decision would have cost. | Animate one hour branching into twelve alternative settings; label 'simulated counterfactuals', not real bills. Cut to Control room. |
| 11 · 1:37–1:47 | Alex | Here's the same January winter-storm week, with the same new AI demand. Left, every company chases the greenest grid; right, CarbonMesh with a ramp limit. | Control room, winter, 30 GW, greenest vs CarbonMesh + limit, full adoption. Open at hour 48, play briefly. |
| 12 · 1:47–1:57 | Alex | Watch the Northwest. The greenest strategy pushes it beyond its historical demand record, while CarbonMesh spreads the work more gradually. | Pause at hour 48 or scrub to the red Northwest. Point at both maps; no fabricated precise percentage. |
| 13 · 1:57–2:07 | Andrew | The chart makes the problem visible hour by hour. The dashed line marks the highest demand this grid served in our two-year dataset. | Click Northwest, scroll to 'Northwest, hour by hour'; hover/point to dashed line and two strategy traces. |
| 14 · 2:07–2:17 | Andrew | Now imagine just a few companies shifting work. Increase adoption from ten percent to fifty percent, then everyone. The same advice creates a crowd. | Show Companies that shift work slider from 10% to 50% to 100%; wait for updated scores after each. Use live backend, or record adoption plot fallback. |
| 15 · 2:17–2:27 | Andrew | At full adoption, this simulated week produces 275 gigawatt-hours of strain under the greenest strategy, versus just 52 with CarbonMesh and the ramp limit. | Zoom into verified week score cards; overlay 275 vs 52 GWh (winter week, 30 GW). Define strain visually: energy above 90% of historical record. |
| 16 · 2:27–2:37 | Tahmid | We also tested eight simulated company fleets across an unseen year. CarbonMesh cut grid strain by forty-six percent compared with no shifting. | Findings: annual Grid strain bar chart; highlight no shifting (9.56 TWh) vs CarbonMesh (5.17 TWh). Note 30 GW added AI. |
| 17 · 2:37–2:47 | Tahmid | Private learning nearly matched companies sharing all their plans. When AI load tripled during testing, it was nine percent cheaper than the fixed rule. | Findings: bill comparison / 'keeping up' monthly chart; overlay $41.42 vs $41.32 per MWh and +growth result. Label both as simulated. |
| 18 · 2:47–2:57 | Tahmid | We turned the simulation into a job planner. Enter how much work you have, where it can run, and when it must finish. | Plan a job; select Train a model; show work, sites, 24-hour deadline. Point to calculated recommendation and schedule. |
| 19 · 2:57–3:07 | Alex | Shortening the deadline changes the available schedule. The planner compares estimated costs against immediately running the job and simply chasing green electricity. | Change deadline from 24 to 12 hours, wait for new results; show comparison bars/schedule; use actual recorded result (never assert improvement for this individual job). |
| 20 · 3:07–3:17 | Alex | Grid planners can also explore capacity. In our modeled scenarios, about forty-nine gigawatts of AI caused the same strain as thirty without shifting. | Room for AI; Grid strain measure; highlight dotted 30 GW reference and CarbonMesh ~49 GW. Caption '12 held-out weeks; simulated, not capacity certification'. |
| 21 · 3:17–3:27 | Andrew | But carbon emissions fell by less than two percent. And private learning alone still caused sudden load swings. We tested a grid-imposed ramp limit. | Findings: carbon chart, worst swing 5.8 → 2.0 GW/hour with ramp limit. Show 'trade-off, not a universal win'. |
| 22 · 3:27–3:37 | Tahmid | CarbonMesh does not control real equipment or use personal data. The companies are invented, and hourly regional modeling cannot predict blackouts or guarantee savings. | Show Safety/limits text and simulator; do not show real operations. Overlay 'No live control • No operator validation yet'. |
| 23 · 3:37–3:47 | Alex | We began with communication costs, but our research showed that private information and collective behavior mattered more. The code includes tests for capacity and conservation. | Show early-vs-final design comparison (communication cost → unavailable information), test file names or actual test output, not fabricated terminal results. |
| 24 · 3:47–3:55 | Andrew | Next, we'll test our assumptions with grid planners and data center operators. CarbonMesh helps ask how AI can grow without overwhelming the grid. | End card: CarbonMesh, carbonmesh.vercel.app, GitHub URL, three names. Hold until 3:55. No spoken outro after this. |

## Recording assignments

- **Andrew:** 01, 04, 05, 13, 14, 15, 21, 24
- **Tahmid:** 02, 06, 07, 08, 16, 17, 18, 22
- **Alex:** 03, 09, 10, 11, 12, 19, 20, 23

## Screen capture links and state

- [Control room — winter, hour 48](https://carbonmesh.vercel.app/#room?hour=48&scenario=winter&left=greenest&right=limited&ai_gw=30&adoption=1&flexible=0.5)
- [Inside a company](https://carbonmesh.vercel.app/#company)
- [Plan a job](https://carbonmesh.vercel.app/#plan)
- [Room for AI](https://carbonmesh.vercel.app/#growth)
- [Findings](https://carbonmesh.vercel.app/#findings)

For local live recording, use the same hash fragments at `http://localhost:5173/`; see README. Preload every view; record interactive changes separately to remove loading pauses. If live sliders cannot run, the Findings adoption sweep and recorded examples are acceptable demonstrations, but adjust the narration to match. No fake interaction.

## Why this video complements the written proposal

It includes a visual coordination experiment, a live adoption sweep, the Northwest hour-by-hour comparison, an interactive deadline change, and a view of what a company can observe. These are demonstrations and insights beyond a spoken reading of the written proposal. The result claims are from stored tests; the title, original visuals and final recording should be created/reviewed by the three student authors. Verify the final draft against the official [video requirements and rules](https://orise.orau.gov/si-challenge/complete-the-challenge/requirements.html). Explain actual individual learning and AI assistance in the written Learning Achievements section; confirm any personal claims before making them in the video.
