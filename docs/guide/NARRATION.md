# Narration that sounds human

How to write and pace narration so it sounds like a person explaining something they love, not a machine reading a
summary. Read this before writing any script; `tools/write/script-lint.mjs` checks the mechanical parts (§3, §4).
CRAFT.md covers structure (hook, ABT, beat sheet); this file covers **voice**: the words and the rhythm.

Written 2026-11-26 after the user rejected Networking V1 for its look, pacing and script ("should be more human like").
Sources at the end. Real channels are named here as references only.

---

## 1. Why V1 sounded like AI (our own mistakes, so we don't repeat them)
| What V1 did | Why it sounds machine-made | Do instead |
|---|---|---|
| 12 topics in 18 min (bits, signals, nodes, roles, sizes, 7 topologies, traffic flows, tiers, DIY, mistakes, recap) | A checklist, not a story. ~90 s per idea = rushed, however slow the voice. | **Fewer ideas, each one earned** (§2). A first-timer gets ~4–6 real ideas from an 18-min video. |
| `[beat]` after almost every sentence ("It's on, [beat] or it's off.") | Fake drama. People pause before a reveal, not after every line. | Beats only before/after the 2–3 moments that matter in a scene. |
| Staccato fragments: "Private. Predictable." "Same machine. Different role." | The ad-copy rhythm language models love. | Say it in one natural sentence: "It's private and predictable, but it only ever joins two places." |
| Formula reveals: "The catch? [beat] …", "So why pay for it? [beat] Survival.", "And here's the part people miss." | Each is fine once; as a habit it's a tic viewers notice. | Ask questions the viewer would really ask, and answer them like a person would. |
| Triads everywhere: "what it costs, what happens when something breaks, and how hard it is to grow" | "Rule of three" is a top AI tell. | One example, told properly, beats three listed. |
| "We'll see that in episode 15 / 34 / 58 / 13 / 11" | Every forward reference says "not now". | At most one or two teasers per video, for the ideas viewers will actually be curious about. |
| Definitions first: "A set of rules like that is called a protocol." | Textbook order. | Story/example first, then the name for it (§2, concrete before abstract). |
| No one is talking: no opinion, no surprise, no "I got this wrong once" | Sounds like a narrator reading, not a person explaining. | Give the narrator a point of view (§5). |
| Recap as a list of fragments: "Point-to-point. Bus. Ring. Star. Mesh." | Reads like slide bullets. | End on the payoff of the opening question, then (if wanted) a short spoken recap in real sentences. |

## 2. How good human explainers build a script
- **One question, chased all the way.** The video is about one thing the viewer wants to know ("what actually
  happens when I press send?"). Every scene moves that question forward; anything that doesn't is cut or saved for
  another episode. Kurzgesagt and Veritasium spend weeks to years on this part, and drafts are rewritten many times.
- **Concrete before abstract** (Grant Sanderson's main advice): the real example, story or object first; the general
  idea and its name after the viewer has already half-guessed it. Resist opening with the definition.
- **Misconception first** (Derek Muller's research): say the wrong idea the viewer probably holds, show why it
  fails, then the real one. Already in CRAFT §14; it's also the most human move there is ("I used to think…").
- **Fewer ideas, more depth.** Each idea gets its *why*: why it exists, what problem it solved, what breaks without it.
  A good test: could a viewer explain this idea to a friend tomorrow? If not, it was listed, not taught.
- **Real people and real history.** Who built it, what went wrong, what it cost. A story with a person in it holds
  attention far longer than a mechanism alone (Johnny Harris, Tom Scott: the human angle is the hook).
- **Anecdote → bait → reflection** (Ira Glass, This American Life). An *anecdote* is a sequence of things happening
  ("you tap send; the phone turns the H into a number…"), which pulls people along by itself. *Bait* is a question
  raised early and answered later. The *moment of reflection* steps back: "here's why that matters". Alternate
  action and reflection; an anecdote that never reaches a reflection is the classic failure. His interview trick
  works for scripts too: *what did people expect to happen, and what actually happened?*
- **Rational, optimistic, a little dry** (the Kurzgesagt tone): calm, warm, quietly funny, cheerful pictures carrying
  big or strange facts. The humour comes from the facts being absurd, not from jokes bolted on.
- **Let the picture talk.** If the animation already shows it, the narration says less or nothing. Test: mute it —
  if the shot is still clear, cut the sentence. A few seconds of music and motion with no words is breathing room,
  not dead air.
- **Never rush.** A new idea gets set-up → example → the idea → a second example or a consequence. If a scene can't
  fit that, it has too many ideas. (In maximum depth: §2b.)

## 2b. Depth: ask, then go all the way
Before planning, **ask the user: maximum or focused?** (WORKFLOW rule 6.)
- **Maximum** (Networking Animated, decided 2026-11-26: "I want full understanding of everything"). Every concept the
  narration mentions gets the full checklist below, and no term is used before it's explained.
  - "Fewer ideas" still applies, but it now means *mention fewer things*, not *explain them less*.
  - The length follows the content: if the explained version runs long, the user chooses a longer video or a split
    into parts. Never rush to fit a target.
- **Focused.** The key concepts (★ in the inventory) get the full checklist; everything else is named in one honest
  sentence.

**What "explained in full" means** (the concept-inventory checklist):
1. A plain sentence.
2. The real mechanism, step by step and slowly.
3. Real numbers.
4. Why it exists, and the history behind it.
5. What breaks without it, and the edge cases.
6. The usual misconception.
7. Something the viewer can see or try themselves.
8. How it connects to the episode's question.

A concept is understood when the viewer could explain it to a friend *and* answer "why?" twice.

**Shallow looks like:**
- a definition followed by the next topic;
- "we'll get to that later" about something the sentence just relied on;
- a number with no sense of scale;
- a mechanism described by its result ("the signal carries the bits") instead of its steps ("the voltage goes up for
  a one…, and the receiver samples it every…");
- a simplification that is actually false, such as "everything on the wire is binary". Modern links send 4, 16 or
  even 4,096 levels per symbol. Simplify, but never say something false; say "for now, picture…" and later reveal the
  fuller truth.

## 3. Words: write the way you'd say it to a friend
- **Talk to one person** ("you"), with contractions (it's, you'll, that's), plain verbs (use, not utilize; is, not
  serves as / stands as).
- **One idea per sentence, but not one word per sentence.** Mix lengths: a longer sentence that carries the viewer
  through a thought, then a short one that lands it. Never three tiny sentences in a row.
- **Real specifics instead of adjectives.** Not "incredibly fast" but "fourteen thousandths of a second".
- **Signpost like a person.** "Okay, so here's what's weird about that." / "Hang on, though." / "Now, you might be
  wondering why…" — sparingly, and never the stock ones below.
- **Banned stock phrases** (the linter flags them; from Wikipedia's "Signs of AI writing" + V1):
  delve · tapestry · testament · pivotal · underscore · showcase · vibrant · intricate · multifaceted · "the digital
  landscape" · seamless · harness · unlock · game-changer · revolutionize · ever-evolving · realm · embark ·
  let's dive in / deep dive · buckle up · here's the kicker / thing / twist / catch · here's where it gets interesting ·
  here's the part people miss · let that sink in · it's important to note / worth noting · in conclusion / in summary ·
  at its core · in today's world · the magic/beauty of · plays a crucial role · serves as / stands as · not only… but
  also · "it's not X, it's Y" · isn't just · lock it in · picture this · "Enter: X" · simply put · whether you're… ·
  fascinating / mind-blowing.
- **Shapes to avoid as habits:** "X, Y, and Z" triads; "Question? [beat] One-word answer."; "Not X. Not Y. Just Z.";
  ending every scene on a one-line zinger.
- **Allowed and human:** hedges and honesty ("roughly", "usually", "this part confused me for ages"), small jokes and
  asides, opinions ("honestly, this is the cleverest part"), saying something twice in different words when it matters.

## 3a. The humanizer pass (all 26 patterns, adapted for narration)
Source: **humanizer v4.0.0** by Siqi Chen (MIT), pinned in `vendor.json`, cloned to `vendor/humanizer/` by
`tools/setup/setup.mjs`. The full text with before/after examples is `vendor/humanizer/SKILL.md`; read it once.
In Claude Code it's also installed as the `humanizer` skill.

**The two rules behind all 26.** Every sentence has to add something the viewer didn't already have, and a tell counts
in proportion to how rarely a careful writer would do it on purpose (§1–§5 justify an edit on one sighting; the ones
marked *weak alone* need company).

**How we run it** (WORKFLOW "One video", step 1):
1. Write the narration from the concept inventory.
2. Run the humanizer skill on each narration block in *embedded mode* (return only the final text). Our voice
   (NARRATION §3–§5) is the writing sample, so it overrides the generic rules.
3. Keep every fact: the pass may cut and rephrase, never add a fact that isn't in the script's sources. (Humanizer
   v4 allows adding specific detail; we only add *sourced* detail.)
4. Run `script-lint`, which catches the mechanical patterns (marked **L** below).
5. Read it aloud, or voice a sample, for the rest.

| # | Pattern | In narration | |
|---|---|---|---|
| **A** | **Staging instead of stating** | | |
| 1 | Not X but Y ("it's not just a cable, it's a lifeline") | Keep a contrast only when it corrects a belief viewers really hold ("it doesn't go up, it goes down") | L |
| 2 | One-line closers and dramatic fragments ("Let that sink in.", "every. single. day.") | One short line is fine when it lands a *new* fact or answers the episode's question | L |
| 3 | Sayings that sound deep ("the real question is", "at its core", "the language of") | Say the specific claim | L |
| 4 | Staged run-up ("Let's dive in", "Here's the thing", "Honestly?", "let's break this down") | Just say it | L |
| 5 | Arguing with no one ("To be clear", "I'm not saying", "You might think… but") | Misconception scenes are fine: they name a belief viewers really hold | L |
| **B** | **Rhythm by rule** | | |
| 6 | Forced triads | Three items only when the meaning has three | L |
| 7 | Repeated sentence openings ("It… It… It…") | Vary, or merge the sentences; a deliberate build is fine | L |
| 8 | Dashes as the universal connector | No em or en dashes in narration: TTS reads them as odd pauses | L |
| 9 | Stacked qualifiers ("could potentially", "might arguably") *weak alone* | One honest hedge is good ("roughly", "usually") | L |
| 10 | Hyphenated pairs everywhere *weak alone* | Inaudible; applies to on-screen text only | — |
| 11 | Passive voice and missing subjects *weak alone* | Say who does what: "the router sends it", not "it is sent" | read |
| **C** | **Inflation and borrowed authority** | | |
| 12 | Overused AI words (delve, crucial, pivotal, showcase, testament, underscore, quietly, additionally, enhance, garner, interplay, valuable, vibrant …) | Plain words | L |
| 13 | Inflated significance ("setting the stage for", "exciting times ahead", "plays a key role") | Keep the fact, drop the importance claim | L |
| 14 | Vague connection ("associated with", "linked to") | Name the relationship. Careful: "a MAC address associated with a port" is a real technical sense | read |
| 15 | Shallow -ing riders ("…, highlighting how much we depend on it") | Say the concrete consequence | L |
| 16 | Sales language (groundbreaking, stunning, renowned, nestled) | Say what it is | L |
| 17 | Borrowed authority ("experts argue", "industry reports", "studies show") | Name the source from the Sources line, or cut | L |
| 18 | Avoiding is/are/has ("serves as", "functions as", "boasts") | Use is, are, has | L |
| **D** | **Formatting by rule** | | |
| 19 | Bold as decoration | On-screen text and docs only | — |
| 20 | Decorative headings (Title Case, emoji) | Scene titles and on-screen labels: sentence case, no emoji | read |
| 21 | Curly quotes *weak alone* | Inaudible | — |
| **E** | **Leftovers** | | |
| 22 | Chatbot residue ("I hope this helps", "Great question!") | Never in a script | L |
| 23 | Knowledge-limit disclaimers and guesses ("based on available information", "it is believed that") | State what the source shows, or cut | L |
| 24 | A heading repeated in the first sentence | The first narration line mustn't just repeat the scene title | read |
| 25 | Writing about the document ("in this video we will…", "as shown below") | Show it; don't announce it | L |
| **F** | **Wrong reader** | | |
| 26 | Re-explaining what the reader knows | In a series: don't re-teach a whole earlier video; a one-line bridge is enough | read |

**L** = script-lint flags it. **read** = check by reading aloud. **—** = doesn't apply to a voiced script.

## 3b. Talk, don't write (radio rules)
Broadcast writers have done this for a century; their rules carry over directly (NPR Training, broadcast texts):
- **Say it out loud first, then write it down.** The test for every line: *would you say it that way?* If not, rewrite it.
- **Grammar can bend; clarity can't.** Spoken English isn't written English, and the user's rule for this series is
  *understandable beats correct*. All of these are fine:
  - fragments ("Two cables. Then six. Then forty-five.", used as a deliberate build, not as a tic);
  - starting with And, But or So;
  - ending on a preposition ("the box everything plugs into");
  - casual words: "kind of", "pretty much", "a bunch of", "basically" (sparingly), "which is wild".
  Not fine: anything a first-time listener has to replay to understand.
- **One clause at a time.** Speech rarely stacks dependent clauses. Not "The router, which sits between your home and
  your provider, forwards…" but "The router sits between your home and your provider. Its job is…".
- **Subject, verb, then everything else.** Put who's doing what first; the ear can't look back.
- **Who said it, before what they said:** "Google says the latency is under twenty milliseconds", not the reverse.
- **Numbers the way people say them:** round ("about fifteen milliseconds", "over twelve hundred"), and one number
  per sentence. Exact values go on screen, not in the voice.
- **Pair a long sentence with a short one.** The long one carries the thought; the short one lands it.
- **Spoken signposts, in moderation:** "So,", "Okay, so…", "Now,", "Well,", "Right.", "Anyway,". They're how people
  mark a turn in speech (they are among the most frequent markers in recorded conversation), but every other line
  sounds like filler. The linter warns above about one per 60 words.
- **No scripted "um" or "uh".** A real speaker's fillers sound natural; TTS-generated ones sound fake. Use a pause or
  "well" instead.

## 3c. Cringe: the other way to sound fake
Robotic is one failure; trying too hard is the other. The linter flags these:
- **Stock YouTube openers and outros:** "hey guys", "what's up everyone", "smash that like button", "make sure to
  subscribe", "hit the bell", "without further ado", "in this video we will…" (start the story instead of announcing it).
- **Hype:** "you won't believe", "mind blown", "plot twist", "spoiler alert", "fun fact", "but wait, there's more",
  "the rest is history", "stay tuned", "insane", "crazy", "literally".
- **Talking down:** "obviously", "as you can see", "simple, right?" (if it were obvious, they wouldn't be watching).
- **Opener tics:** "Ever wondered…?" and "Imagine…" at the top of every scene.
- **Forced humour:** a pun per scene, explaining the joke, fake enthusiasm. One or two genuine smiles per video, from
  the material itself, is plenty.
- **Over-performing awe:** let the fact be amazing by itself ("the cable is about as thick as a garden hose, and it
  crosses the Atlantic"). Don't tell the viewer how to feel about it.

## 4. Pacing: how a real narrator breathes
- **Speed:** popular explainer narrators speak at roughly 175–185 words a minute *while speaking* (Tom Scott ~179,
  CGP Grey ~178, Wendover ~185, measured by Deepgram). The slowness people feel comes from **pauses and pictures**,
  not slow talking. Chatterbox at natural pace (~213 wpm while speaking, measured) is in that range; don't time-stretch it
  (LESSONS: the user heard echo).
- **Pause for meaning:** a short pause before a reveal and after a big idea; a longer one (1–2 s, often with only
  music and motion) when a scene changes. Not after every line: the linter warns above ~3.5 `[beat]`s per 100 words.
- **Paragraphs are breaths.** Group 2–4 sentences that make one point, then a paragraph break.
- **Rhythm varies.** The linter warns when sentence lengths barely change across a scene (monotone).
- **Hold the picture.** After a key visual payoff, give it 2–4 s without narration so the eye can catch up (Mayer's
  pacing principle, CRAFT §1).
- **Read it aloud** (or voice it with tts.py and listen) before approving. Silent reading hides every rhythm problem.

## 5. The narrator's voice (decide per series, with the user)
Pick one and keep it:
- **"I" — a person with opinions** (Tom Scott, Veritasium, Johnny Harris): "I want to show you something that surprised me."
- **"We" — a warm guide** (Kurzgesagt): "We tend to think of the internet as a cloud. It's actually mostly cables."
- **Neutral documentary** (BBC style): no pronoun, calm authority.
Whatever the choice, the narrator should sound like they *care* about the subject and know where the viewer gets stuck.

**Networking Animated: "we"** (decided with the user 2026-11-26). A warm guide exploring alongside the viewer:
"we" for discovering together ("let's follow that H"), "you" for the viewer's own world ("your phone", "your router").

## 6. Process (replaces "write the script in one pass")
1. Research (sources sheet, real numbers, real history, the common misconceptions).
2. **The one question** + the 4–6 ideas that answer it, in order (one line each) → user approval.
3. **Beat outline**: per scene, the example → the idea → the consequence, and the visual that carries it → approval.
4. Draft the narration *out loud* in your head: would a person say this sentence?
4b. **Humanizer pass** on every narration block (§3a).
5. `node tools/write/script-lint.mjs <script>`: fix every AI-phrase / staccato / beat-density warning (or justify it).
6. Voice a 1–2 minute sample with the project's voice and let the user listen before voicing the whole thing.
7. Revise after hearing it. Writing is rewriting.

**Endings:** close on the story's payoff, answering the opening question with everything the viewer now knows. A
bulleted recap or a quiz is optional, not the default (Networking Animated: payoff only, decided 2026-11-26).

## 7. Before / after (V1 lines, rewritten)
**V1:** "Every computer is built from switches. [beat] Billions of them. Tiny ones, inside chips. And a switch can only be
in one of two states. [beat] It's on, [beat] or it's off."
**Human:** "Inside your phone there are billions of tiny switches, and every one of them can only do two things: be on,
or be off. That sounds far too simple to run Netflix. But hold on to it, because everything in this video is built
out of that one boring fact."

**V1:** "And here's the part people miss. [beat] Those words describe a role, not a kind of hardware. … Same machine.
Different role."
**Human:** "Here's something that tripped me up when I was learning this: 'server' isn't a kind of computer. It's a job.
Your laptop is a client when it loads this page, and if your friend connects to it to grab a file, your laptop is the
server for those few seconds."

---

### Sources
1. Wikipedia, "Signs of AI writing" (WikiProject AI Cleanup): https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
2. Kurzgesagt, "Our video process" (research, months of script drafts, expert review): https://kurzgesagt.org/youtube/
3. 3Blue1Brown FAQ, creator tips ("concrete before abstract"): https://www.3blue1brown.com/faq/
4. Deepgram, "Who explains the most? An analysis of educational YouTubers" (words per minute): https://blog.deepgram.com/who-explains-the-most-an-analysis-of-educational-youtubers
5. Videomaker, "Writing effective narration" (read aloud, silence, pace with the visuals, leave slack): https://www.videomaker.com/article/f5/7356-writing-effective-narration/
6. Async, "How Tom Scott became the king of educational YouTubers" (relevant, fascinating, human): https://async.com/blog/tom-scott-youtube/
7. Documentarytube, "Johnny Harris vs Vox" (presenter-led storytelling): https://www.documentarytube.com/blog/johnny-harris-vs-vox-how-their-documentary-styles-differ/
8. Muller, D. — misconception-first explanations (see CRAFT.md §14 sources).
9. NPR Training, "Would you say it that way? Tips on writing for your voice": https://www.npr.org/sections/npr-training/2025/05/31/g-s1-66074/would-you-say-it-that-way-tips-on-writing-for-your-voice
10. NPR Training, "Campfire tales: the essentials of writing for radio": https://www.npr.org/sections/npr-training/2025/05/31/g-s1-65875/campfire-tales-the-essentials-of-writing-for-radio
11. IJNet, "How to write broadcast news stories" (pair long with short, attribution first): https://ijnet.org/en/resource/how-write-broadcast-news-stories
12. Ira Glass on storytelling (anecdote, bait, moment of reflection): https://www.thisamericanlife.org/extras/ira-glass-on-storytelling
13. Kurzgesagt, "Who we are" (humour and a good story matter as much as facts): https://kurzgesagt.org/who-we-are
14. Discourse markers in speech (so, okay, well, right, anyway): https://tesolblog.org/?p=223
15. YouTube Culture & Trends, "Hey guys! How creators greet their audiences": https://blog.youtube/culture-and-trends/hey-guys-how-creators-greet-their-audiences/
16. Siqi Chen, *humanizer* v4.0.0 (MIT), pinned in vendor.json: https://github.com/blader/humanizer
