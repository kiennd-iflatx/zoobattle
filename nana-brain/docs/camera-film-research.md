# Nana Live: camera and "film look" research

Legend: [V] = seen in a web source this session (URL given). [K] = general film/graphics knowledge, not re-checked here. [?] = guess, test it. Every number marked [?] is a starting value to tune by eye.

## 1. Sources and what to borrow

| Source | What to borrow |
|---|---|
| He, Cohen, Salesin 1996, "The Virtual Cinematographer" (SIGGRAPH). https://www.microsoft.com/en-us/research/?p=150986 , patent https://patents.google.com/patent/US6040841 [V] | Film idioms as small hierarchical finite state machines: one idiom per scene type (a person walking, two talking, three talking). Rule "don't cross the line": after the first shot from one side of the line of interest, stay on that side. Camera modules may nudge actors a little so the shot frames well (we may do this: nudge Nana or a prop by a few cm, only while off-screen or right after a cut) [V for idiom+line rule; the nudge idea is from the abstract]. |
| Christianson et al. AAAI-96, "Declarative Camera Control for Automatic Cinematography" (DCCL), 16 idioms from a film textbook. https://mlanthology.org/aaai/1996/christianson1996aaai-declarative [V] | Describe shots in screen terms (who, size, side of frame), not in world coordinates. The solver then finds a camera. Our shot table should be data in screen terms. |
| Lino and Christie 2012 "Efficient Composition for Virtual Camera Control" and 2015 "Intuitive and efficient camera control with the Toric space". https://history.siggraph.org/?p=112722 , code ToricCam (C++, GPLv3, do not copy) https://sites.google.com/site/christophelino/softwares/toric-cam [V] | For two targets (Nana + a creature or a visitor) the set of camera positions that give the wanted on-screen positions is a 2D surface; search 3 or 4 numbers instead of 7. Limit: points only, no occlusion (an Eurographics 2020 paper adds occlusion anticipation: https://diglib7.eg.org/bitstream/handle/10.1111/cgf13949/v39i2pp523-533.pdf [V]). Plan: do not port it. A cheap version: choose camera distance from the wanted size, angle from the wanted screen offset, then run our own occlusion ray test (see old prototype). |
| Jhala and Young AAAI-05 "A Discourse Planning Approach to Cinematic Camera Control for Narratives in Virtual Environments". https://mlanthology.org/aaai/2005/jhala2005aaai-discourse [V title only] | Story plan -> shot plan. Maps to our split: AI brain gives hints, rules turn them into shots. Not needed in detail. |
| Survey "Camera Trajectory Generation" https://arxiv.org/pdf/2506.00974 [V title] | Index to later work; not read. |
| Esports observers: GIST learned observer (https://cilab.gist.ac.kr/hp/wp-content/uploads/publications/international_journal/2023/ESWA_AO.pdf), IJIMAI 2026 LoL system (https://www.ijimai.org/index.php/ijimai/article/view/6566), Unity CineCast (https://gamesbeat.com/?p=165210) [V existence only] | They are learned or player-follow; I found no published rule set for cut timing. Only borrow the idea: an interest score per target, switch when another target's score beats the current by a margin (hysteresis). Margin value is [?]. |
| Rockstar Editor, Forza replay, The Sims, Animal Crossing photo mode [K, not searched] | Replay and director modes use a fixed menu of camera types (chase, hood, cinematic fixed pole cameras) and cut among them with a minimum hold; cozy games use slow orbit/zoom and a shallow DOF on the subject. Nothing precise to cite. |
| Bordwell, average shot length (ASL). https://www.scribd.com/document/414274235/Bordwell02-pdf , https://davidbordwell.net/blog/2012/10/07/stretching-the-shot/trackback/ [V] | Hollywood 1930-60 ASL about 8-11 s; 1970s 5-9 s; 1990s 2-8 s; modern Hollywood 5 s or less. A film averaging 11 s counts as "long take" style. |
| ASL of slow films (blog, approximate): Tarkovsky Ivan's Childhood 17.9 s, Mirror 23.2 s, Andrei Rublev 34.1 s, Stalker about 68 s, Satantango about 150 s. https://unspokencinema.blogspot.com/2007/01/average-shot-length.html [V, one blogger, treat as rough] | Target for chill stream: ASL 20-40 s. Shots over about 15 s feel "slow" to modern viewers (https://www.wikipedia.org/wiki/Slow_cutting [V]). |
| Walter Murch, Rule of Six: emotion 51 %, story 23 %, rhythm 10 %, eye-trace 7 %, 2D plane 5 %, 3D space 4 %. https://www.studiobinder.com/blog/walter-murch-rule-of-six/ [V] | Priority when choosing a cut: cut where the mood/story changes first; break continuity (3D space, 2D plane) before breaking emotion. Gives us a ranking for "can we cut now". |
| pmndrs/postprocessing: EffectPass merges many effects in one fullscreen pass. https://github.com/pmndrs/postprocessing , https://pmndrs.github.io/postprocessing/manual [V] | Use it (or our own single merged pass) rather than chaining passes. Do not mix with three's EffectComposer. Check it works with our WebGPU path first; three has its own node-based post-processing for WebGPURenderer: https://threejs.org/manual/pages/webgpu-postprocessing.html [V exists]. |
| No per-effect mobile cost numbers found [V gap]. | Measure on the live PC; budget in section 4 is [?]. |

## 2. Film grammar as rules [K unless noted]

- Sizes: establishing (whole home/zoo, tiny Nana), wide (full body plus room), medium (waist up, Nana plus nearby object), close (head and shoulders, creature face), insert (an object: cup, plant, window, a creature's paw).
- 180 degree rule [V as "don't cross the line" in VC]: when two subjects talk or look at each other, keep a line between them and keep every camera on one side until a deliberate neutral shot (wide, or a camera on the line) is shown.
- 30 degree rule: two consecutive cuts on the same subject must differ by at least 30 degrees of camera angle OR at least one shot size step (wide to medium). Otherwise it reads as a jump cut.
- Cut on action: cut while Nana's movement is in progress (turning, sitting down, stepping through a door), the new shot starts in motion.
- Eyeline match: if Nana looks at something (left of frame), the next shot shows it, and it sits where she was looking (screen left to right).
- Shot-reverse-shot (Nana talking to visitor or creature): over-the-shoulder or single close of each, alternating, each hold 3-6 s [?], same size, same side of the line.
- Framing: rule of thirds, subject eyes on upper third line; lead room: space in front of facing direction (about 1/3 of frame width, ~20 % minimum); headroom: small, top of head about 8-12 % below the top edge in medium/close; a walking subject gets lead room in movement direction.
- Old prototype checked "horizon in the upper third" (sky share <= 1/3, low hero <= 40 %) which is a good, testable framing rule to keep.

## 3. Film look in real time

Aspect and lens
- YouTube live is 16:9. Real 2.39:1 letterbox = black bars, so 1920x1080 holds a 1920x803 picture. Render only the 803-pixel band: saves about 25 % pixels (a gain, not a cost) [K]. Alternative 2.0:1 or 2.2:1 as a softer cinema feel [?]. Keep UI/subtitles in the black bars (good place for chat quotes). Decide with the owner: 2.39:1 reads "film" most, but players of a blocky world may see less. Live tab only.
- FOV (vertical, in three.js terms): establishing/wide 38-50; medium 28-35; close 18-24 (telephoto, flattens depth, makes the toon models look like miniature film sets); insert 15-20. Old prototype used a fixed 46 for everything; vary the lens per shot instead. Lens values [?] except that longer lens = compressed background [K].
- Keep camera height at eye level of the subject for medium/close; low (knee to chest) only for creature-hero shots; high only for establishing.

Depth of field
- Cheap choices in order: (1) fake with two-layer blur is not possible in one pass; (2) pmndrs DepthOfField/Bokeh uses the depth buffer, cost is one or two fullscreen passes, ok on a GPU PC [K, not measured]; (3) tilt-shift style blur (blur top and bottom bands by screen y, no depth read): cheapest and suits a miniature blocky world [K]. Use focus on subject distance, apply on close and insert shots only; wide shots stay sharp. Wrong: strong bokeh on thin outline toon edges shimmers; keep the blur radius small (about 2-4 px at 1080p) [?].

Grade, vignette, grain, bloom
- Colour grade: one merged shader doing lift/gamma/gain + saturation + a gentle S-curve; a 3D LUT texture is equally cheap (one texture fetch). Warm highlights, slightly teal-cool shadows, saturation about 0.9 (toon colours are already strong) [?]. Different grade per time of day (warm morning, neutral noon, amber evening, blue night) driven from the game clock.
- Vignette: cheap, 10-20 % darkening at the corners [?].
- Film grain: cheap if animated noise at 24 Hz not 60 Hz, low amplitude (about 2-4 %) [?]; wrong on flat toon colours if too strong (looks dirty), and can hurt YouTube compression (grain costs bitrate, so keep subtle).
- Bloom: only a soft, high-threshold bloom on lamps, windows at night, sun glint. Costs several downsampled passes (the most expensive item here); use half or quarter resolution. Suits cozy night scenes.
- Light: time-of-day direct light angle, long warm shadows, volumetric-ish light shafts as a few additive quads in windows (cheap, no raymarch) [K]. Soft shadows if available.
- Motion: no handheld shake (it fights blocky/toon style and looks fake) [?]. Use slow dolly (0.2-0.5 m/s), slow push-in (about 3-8 % size over the shot), slow orbit under 3 deg/s, crane up on establishing. Ease in/out. Optionally a very light breathing sway (about 0.1 deg, 0.15 Hz) on static shots so "locked off" does not look frozen [?].
- Motion blur: skip (blocky models, cost, artefacts). Chromatic aberration: skip or tiny at corners. Lens flare, depth haze: haze (fog tinted by time of day) is free and gives depth.
- Anti-aliasing matters most for the "film" feel on a stream: use MSAA or SMAA; because YouTube re-encodes, render 1080p minimum, 1440p supersample if the GPU allows [?].

## 4. Music and editing

- Chill parts: no cut on the beat; cut only on scene logic (section 5a). Cuts and music beats are decoupled.
- Music moments (a song starts, a special event): allow cuts on a downbeat every 2 or 4 bars; at 70-90 BPM a bar is about 2.7-3.4 s, so cut every 4 bars (about 11-14 s). Fast sections (rare): every 2 bars [?]. Do not cut during the first 2 s after a track starts; start the shot slightly before the downbeat when moving shots are used (the move arrives on the beat) [K].
- Needs a beat grid (BPM from the music file's metadata, not live audio analysis). Not verified that the music source exposes it.
- Slow dissolves of 1.5-3 s may overlap a music transition [?].

## 5. Live-specific

- Never cut away mid-shot for a reaction; queue it. Event goes in a queue with a priority, and is shown at the next legal cut point (a shot is legal to cut after its minimum hold, or at once if it is in its last 20 %).
- Max delay: normal event (chat message, a visitor arriving) up to 8 s; a visitor at the door while the current shot is under min hold: wait the rest of min hold (min 4 s) [?]. If the wait would exceed 8 s, use an INSERT: cut to a 2-3 s insert of the event (door, visitor, bubble) and cut back to the same shot size (not the same exact frame, 30 degree rule).
- Cheap tricks that keep the film feel: (a) sound or voice first (the chat is read by Nana's voice/subtitle in the black bar, the picture stays), (b) cutaway insert, (c) the next shot is chosen by the event ("the visitor is on screen right, so Nana medium from the left").
- Rate limit: at most one event-driven cut per 10 s [?]; merge events inside that window (the next shot shows the most important one).
- Hold what is on screen during the story-critical moment: never cut within 1.5 s before or after Nana starts a sentence (Murch: emotion/story beat first) [K].
- Locations and day changes: dissolve (1.5-2.5 s), the only dissolves. Fade to black on the day end/start (2-3 s) [?]. Everything else hard cut.
- The AI brain gives only: mood (calm/cozy/curious/playful/cheerful), focus target, "important moment" flag. The rules do the rest. The old prototype's `MOODS` map is exactly this.

## 6. Old prototype (commit 11f784e8 and two before)

Commits: a02b53ce (streamer mode `?streamer=1`), 4aeb8cbc (angles and clean frame), 11f784e8 (keep line of sight clear of companion creatures, lock side angle, seven shots at the zoo). Files: `client/src/streamer/camera.js` (pure, no DOM/Three), `index.js` (page, copies pose to the perspective camera, FOV 46), `director.js` + `scenarios/` (what Nana does), test `client/src/__tests__/streamer-camera.test.js` (14 tests), doc `docs/claude/streamer.md`.

What camera.js does
- 7 shots in a table `SHOTS` (dist, eye, look, side offset, behind): wide (orbit, 16 m, high), follow (7.4 m behind shoulder), side (6.2 m, 82 degrees), close (4.35 m), low (knee-to-chest), overhead (13.5 m), push (8.6 to 4.6 m dolly).
- Sequencer `createShots`: never the same type twice in a row, each shot 6-15 s random, a hint (next type) is used at the next boundary, `force` is a hard cut, `setMood` biases the pool, 1.4 s blend after a non-forced switch, all types used once before repeating.
- `clearLine`/`sightBlocked`: camera swings 0.45..2.3 rad around the subject or raises when a body (pet, big animal, mount) is between lens and subject; side shot only raises so it stays in 80-100 degrees. `liftClear` raises over blocker rects. `CAM_FLOOR` 0.72 m.
- Tests cover: no repeats, 6-15 s, hint, force, order of distance, floor, sky share, side band, clear line.

Keep
- Pure module with tests; the pose-for-shot-at-time idea; `clearLine` and `liftClear` (occlusion handling, real value); `CAM_FLOOR`; sky share rule; MOODS + hint + force API (the AI brain interface); seeded RNG for repeatable runs; page copies a pose onto the camera and never touches game state; clean frame.
Change
- 6-15 s, random, no film grammar: too short and too random for "film". Make hold depend on shot size and mood (section 7), choose by idiom/state machine, not random pool.
- 1.4 s "blend" between shots is a slow crossfade-like move, which is the opposite of the owner's rule (hard cut). Use hard cuts, dissolve only for place/day change.
- One FOV 46 for every shot: add per-shot FOV.
- No 30 degree rule, no 180 line, no cut on action, no eyeline: add (section 7).
- Orbit wide shot constantly rotating (0.18 rad/s about 10 deg/s) is too fast for chill; use under 3 deg/s.
- Overhead and low-hero shots are gimmicks for a quiet film; use rarely or drop overhead.
- `push` uses a fixed 12 s time scale; tie the move to the actual shot length.

## 7. Ready-to-implement rule set (a)

### 7.1 Shot list (hold = seconds, [?] tune)
| id | size | lens (vFOV) | use | hold min-max | move |
|---|---|---|---|---|---|
| EST | establishing (whole home/zoo, Nana small) | 42-50 | start of a scene, new place/time of day | 12-25 | crane up/orbit under 2 deg/s, or static |
| WIDE | wide, full body + room | 36-42 | Nana moving, default "master" | 15-35 | slow dolly 0.3 m/s or static |
| MED | medium, waist up, 3/4 angle 30-45 deg off axis | 28-34 | Nana doing a task (cooking, reading, tending) | 10-25 | slow push 5 % |
| CLOSE | head and shoulders or creature face | 18-24 | emotion, thought line, creature reaction | 5-12 | none or push 3 % |
| INSERT | object detail (hands, cup, plant, paws, window) | 15-22 | reaction events, rhythm, covering a cut | 2-5 | none |
| OTS/SRS pair | over-the-shoulder, alternating | 24-30 | Nana talks to visitor/creature | 3-7 each | none |
| FOLLOW | behind or side-on, 3/4 | 30-38 | walking from A to B | until arrival or 15-30 | tracking at walker speed with 0.5 s lag |

Average target: ASL about 20-30 s overall for "chill"; allow 6-10 s only in music moments or event sequences.

### 7.2 Choosing the next shot (state machine per scene, VC-style)
- Scene type from the brain/game: idle-at-home, task, walk, talk, visitor-arrives, creature-event, new-place, night/sleep.
- Idiom example "task": EST (once on entering) -> WIDE -> MED -> INSERT -> MED(other angle) -> CLOSE (only if mood is cozy/curious) -> WIDE ...; weights by mood: calm favours WIDE/MED long holds; curious favours CLOSE/INSERT; playful favours FOLLOW and shorter holds; cheerful favours WIDE.
- Bias shot size changes by at most 2 steps up/down (no EST straight to CLOSE).
- Same subject twice in a row: require a size step or at least 30 degrees. Same size twice with different subject allowed.
- Keep a "line" per two-subject scene; remember its side; cross it only through WIDE or a camera placed on the line.
- Score = idiom fit + mood fit - repeat penalty (last 3 shots) - occlusion penalty; pick best, or weighted random among top 3 with a seeded RNG.

### 7.3 Cut rules
- Minimum hold = lower bound of the table; shot never ends before it, except reaction override (7.5).
- A shot ends when its hold timer runs out AND a "good cut point" is reached: Nana starts/ends a movement or action, turns her head, finishes a sentence, a creature enters/leaves the frame. If none appears within hold-max + 5 s, cut anyway.
- Cut on action: begin the new shot while the action is going (about 0.3 s into it).
- Subject leaves frame: let her exit, cut after about 1 s of empty frame, or cut on the exit.
- Do not cut during the 1.5 s around the start of speech or a subtitle appearing.
- Camera must pass the occlusion test (reuse `clearLine`) and the frame test (subject on thirds, lead room, sky share <= 1/3) before the cut; if none of the candidates pass, hold the current shot.
- After a cut, no cut for at least 4 s (hard floor), never the same shot id twice in a row.

### 7.4 Transitions
- Hard cut: all shot changes inside one place and one time of day.
- Dissolve 1.5-2.5 s: place change (home -> zoo) or time-of-day phase change.
- Fade through black 2-3 s: night -> morning day change, stream start/end.
- No wipes, no whip, no zoom transitions, no blend between moving shots.

### 7.5 Reaction rules (live events)
- Queue event with priority 1-3. Priority 3 (a visitor reaching Nana, a creature dramatic event): react at once only if current shot has already held its minimum; else wait up to 4 s [?]. Priority 2 (visitor arriving in view/chat message with response): wait for the next cut point, max 8 s; if exceeded, use INSERT. Priority 1 (small chat): no cut, subtitle in the black bar only.
- Reaction shot = INSERT (2-3 s) or CLOSE on Nana's face when she answers, then back to MED/WIDE of a different angle (30 degrees).
- Max one event-driven cut per 10 s; the others merge.
- Never interrupt a dissolve; queue until it ends.
- The brain's "focus" hint is a soft vote (weight in 7.2 score), used at the next cut point; it never forces a cut except a priority-3 event.

## 8. Cheap "film look" effects, live tab only (b) ranked (value for the film feel / cost)

1. Letterbox 2.39:1 (or 2.2:1) with real reduced render area: free or a gain; biggest "film" signal. Put subtitle/chat in the bars.
2. Per-shot lens (FOV table) and slow eased camera moves (no shake): free, very high value.
3. Colour grade by time of day (one lift/gamma/gain + S-curve in a merged shader, or LUT): negligible cost, high value.
4. Vignette: negligible cost.
5. Depth haze/fog tinted by time of day: free, adds depth.
6. Soft high-threshold bloom on lamps/windows, half-res: low-medium cost; good for night/cozy.
7. Subtle 24 Hz film grain: negligible cost; keep amplitude low (bitrate).
8. Tilt-shift/DOF on CLOSE and INSERT only: medium cost, strong "miniature film set" look for blocky worlds; use cheap tilt-shift first.
9. Light shafts as additive quads in windows and warm key-light angle with long shadows: low cost.
10. Supersampling render at 1.25-1.5x with good AA: GPU cost but the strongest quality gain after YouTube compression (live PC only).
Skip: handheld shake, motion blur, strong chromatic aberration, lens flares, heavy SSAO/ray effects (blocky toon style, artefacts).
Cost note: put 3, 4, 7 (and the grade) in one merged fullscreen pass; bloom and DOF are separate passes. Not measured on our scene [?]; measure on the live PC before keeping each.

## 9. Not verified
- Exact cut/hold rules of Rockstar Editor, Forza, The Sims, Animal Crossing (no sources found).
- Eyeline, 180, 30 degree rules and shot sizes: well-known film grammar but not re-fetched here.
- All [?] numbers.
- Whether our WebGPU path accepts pmndrs/postprocessing; whether the music source gives a BPM.
