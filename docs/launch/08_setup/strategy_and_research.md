# Kursi Kushti: launch kit (2026-11-13)

Game: https://kursikushti.pages.dev. Videos: the English and Hindi 90-second intros.

## Goals and how each platform serves them

| Goal | Best platform | What to show |
|---|---|---|
| Recruiters and engineering managers notice you | LinkedIn, Hacker News, r/threejs | The engineering story: decisions, constraints, failures you diagnosed |
| Indian players and shares | Instagram Reels, YouTube Shorts, X | The Hindi video, short and funny, link in bio or description |
| Gamers find and play it | r/WebGames, r/playmygame, r/IndieGaming | The game itself, a direct link |
| Developer peers | r/developersIndia (Showcase Sunday thread only), r/SideProject | How it was built, without politics |

**Lead with the engineering on professional channels, and with the comedy on social ones.** Recruiters respond to how you think; the satire is the hook that gets the click.

## Risk to plan around (not legal advice; your lawyer has cleared the game)
- NPR reported in April 2026 that Indian authorities are actively ordering platforms to remove political memes about the Prime Minister, that platforms get 3 hours to comply, and that X blocked a satire account in India on request: https://www.npr.org/2026/04/10/nx-s1-5771194/india-cracks-down-on-social-media-jokes-criticizing-prime-minister
- **What this means in practice:**
  - **Keep the professional posts about the build, and keep the game's equal-treatment framing visible:** every party is lampooned equally, nobody is favoured.
  - **Do not tag politicians, parties or their accounts:** it reads as harassment, invites mass reporting, and gets posts removed or geo-blocked.
  - **Make the engineering write-up stand on its own** (LinkedIn article, GitHub README or blog), so your portfolio value survives even if a satire post is taken down.

## Reddit: where it fits and where it does not (rules read from each subreddit on 2026-11-13)

| Subreddit | Verdict | Why (their rule) |
|---|---|---|
| r/WebGames | Post | Rules: must be a webgame, title begins with the game's name, direct link to a single game, no sign-up needed, wait 3 months to repost. All met. |
| r/playmygame | Post | Free and playable, brief description of your part in development, direct link, 1 post per month. "No AI culture wars" protects you from AI flame-wars in comments. |
| r/IndieGaming | Post, with an AI disclosure | Self-promotion at most once every two weeks. GenAI rule: "If GenAI was involved in any aspect of your game's development or promotion, you MUST declare its usage." Games that "heavily rely" on GenAI are not welcome; frame it honestly as code-built gameplay with AI-assisted 3D models from commissioned drawings. |
| r/developersIndia (about 395K members) | Showcase Sunday thread only | Main feed: "No Self-Promotion" and "No Political Discussions". Comment in the weekly Showcase Sunday thread instead, with the tech story and no politics. |
| r/SideProject | Post | A community built for sharing projects. Check the sidebar first; the rules did not load for us. |
| r/threejs | Post a technical showcase | Rules did not load for us; read the sidebar. Lead with the skinning approach. |
| r/india | Do not post | Rule 10, "Generative AI Content is Prohibited", and rule 9, no self-promotion. |
| r/indiasocial | Do not post | "No Politics" and no promotion. |
| r/bangalore | Do not post | "Promotional & classified posts are not allowed." |
| r/StableDiffusion | Do not post | "No Politics", and the models depict politicians. |
| r/LocalLLaMA | Do not post | Off-topic (no LLM inside). |
| r/IndianDankMemes | Avoid | Memes only, "No Political Propaganda", karma and account-age limits. |
| r/IndiaSpeaks | Optional, Friday or weekend only | "Memes are to be allowed only on Friday and the weekend", at mod discretion. It is politically charged, so expect a hostile reception. |
| r/IndianGaming | Avoid | "No Referrals or Self Promotion". |

**General Reddit rules:**
- Don't cross-post the same text everywhere; write each post for its subreddit.
- Space posts days apart.
- Reply to every comment in the first 2 hours.
- Post from an account with some history. A brand-new account posting links gets filtered.

## Hacker News: Show HN (strong for recruiters and engineers)
Show HN is for things people can try without signing up, which fits. Lead with the engineering, with no hype in the title.

**Title:** `Show HN: Kursi Kushti – a browser fighting game whose 3D fighters I generated on a 6 GB GPU`

**Text:**
```
Kursi Kushti is a free, satirical 3D fighting game about Indian politics that runs in the browser (no login): https://kursikushti.pages.dev

Technical bits that may interest HN:
- Deterministic simulation core: 60 Hz fixed step, integer state, seeded RNG, no DOM; ~3,800 tests.
- Fighters: commissioned caricature drawings -> Stability AI's SF3D (image-to-3D), run locally in WSL on a 6 GB laptop GPU -> my own normalising step (ground-disc removal, upright fix, centring on the feet) -> auto-skinned to the game's existing procedural skeleton, so every move kept working.
- Model choice was constrained by licences: Hunyuan3D excludes South Korea, where I am; TRELLIS needs 16+ GB and uses a non-commercial rasteriser. SPAR3D was tested and gave flatter meshes on cartoon input.
- An empirical finding: SF3D built much rounder bodies from cut-outs on white than on transparent backgrounds (likely closer to its training distribution).
- A bug worth sharing: a floor-clearance meant for knocked-down fighters was applied in every pose, so deeper models floated in the stance. I found it by measuring skinned-mesh bounds per pose, not by eye.
- Each fighter is 150-260 KB (meshopt + WebP); the whole site is ~1.5 MB on Cloudflare Pages.

Happy to answer questions about the pipeline.
```

## LinkedIn (recruiters and managers): English video plus engineering story
**Upload the English video natively.** Native video does better than a YouTube link. Put the game link in the first line of the post, or the first comment.

**Post:**
```
I built a satirical 3D fighting game about Indian politics, and the most interesting part was the AI pipeline behind the fighters.

Play it free in your browser: https://kursikushti.pages.dev

Kursi Kushti ("chair wrestling") puts caricatures of leaders from every major party in the same ring, with equal treatment for all. Underneath the comedy is a project I used to stretch my AI/ML engineering:

1. Model selection under real constraints. I needed image-to-3D that runs locally on a 6 GB laptop GPU, with a licence that works where I live. Hunyuan3D was out (its licence excludes South Korea), TRELLIS was out (16+ GB and a non-commercial rasteriser). I chose Stability AI's SF3D and tested SPAR3D against it.

2. Debugging the data, not just the model. The first meshes were flat cut-outs. A controlled experiment showed SF3D builds far rounder bodies from cut-outs on a white background than on a transparent one, a small change in the input distribution with a big effect.

3. Measuring instead of eyeballing. Some fighters "floated" in matches. Measuring the skinned meshes per pose traced it to a floor clearance meant for knocked-down fighters that was being applied in every pose. One-line idea, real fix, test added.

4. Production basics. Deterministic 60 Hz simulation core with ~3,800 tests; 12 fighters at 150-260 KB each; the whole site is ~1.5 MB on Cloudflare Pages; English and Hindi trailers made with Remotion and local TTS.

What I'd love feedback on: the pipeline, the game feel, and which leader you picked first.

#MachineLearning #GenerativeAI #ComputerVision #ThreeJS #GameDev
```
- **Hashtags:** 3 to 5 is the usual best practice, at the end of the post.
- **Timing:** post Tuesday to Thursday, about 9-11 am IST.
- **Follow-up:** a second post a week later, as a short carousel: input drawing -> transparent vs white input -> final in-game fighter.

## X (Twitter): thread, video first
**Tweet 1** (attach the English video, or a 30-60 s cut):
```
I made a free 3D fighting game where Indian politicians from every party fight for the chair.

Kursi Kushti. Runs in your browser, no login:
https://kursikushti.pages.dev

Equal-opportunity satire. Pick your neta. Thread: how I built the fighters
```
**Tweet 2:**
```
Every fighter started as a commissioned caricature drawing.

Image-to-3D with @StabilityAI's SF3D, run locally on a 6 GB laptop GPU, then auto-skinned onto the game's existing skeleton so every punch, kick and KO still works.
```
**Tweet 3:**
```
Biggest surprise: SF3D built flat cardboard cut-outs from transparent PNGs, but proper round heads from the same drawing on a white background.

Same model, same art, different input distribution.
```
**Tweet 4:**
```
Bug of the week: the 3D fighters were floating.

A floor clearance meant for knocked-down bodies was applied while standing. Deeper models = higher float. Found by measuring the skinned mesh per pose, fixed by scaling it with the body's tilt.
```
**Tweet 5:**
```
Stack: TypeScript, three.js, a deterministic 60 Hz core with ~3.8k tests, Cloudflare Pages. ~1.5 MB total.

Hindi trailer below. Play and tell me who you picked.
#gamedev #threejs
```
(Attach the Hindi video to tweet 5.)

**Who to tag:**
- **Tag** @StabilityAI (verified handle) on tweet 2 only.
- **Optionally** tag three.js's creator on tweet 5. The handle is commonly @mrdoob; check it on X first.
- **Do not tag** politicians, parties, news anchors or journalists. It looks like baiting, and it is the fastest route to mass reports and an India geo-block.

## Instagram Reels and YouTube Shorts (Indian audience): Hindi video
- **Format:** cut a 9:16 vertical version, 30-45 s. Lead with the funniest 3 seconds (a fight, not the logo). I can produce this cut.
- **Caption:**
```
नेता लड़ेंगे, कुर्सी के लिए!
Kursi Kushti - free browser fighting game. Link in bio.
Parody for fun. Sab party barabar. 
#KursiKushti #IndianGamer #GameDev #Satire #MadeInIndia #BrowserGame
```
- **Link in bio:** https://kursikushti.pages.dev
- **YouTube:** use the full 90 s video, with a description carrying the link, the disclaimer, and a link to the engineering write-up.

## Reddit post texts

**r/WebGames** (link post, title must start with the game name):
`Kursi Kushti - free 3D parody fighting game where Indian politicians brawl for the chair (no sign-up)` -> https://kursikushti.pages.dev

**r/playmygame:**
```
Title: Kursi Kushti - a free 3D satirical fighting game in your browser

What it is: a parody brawler with 13 leaders from every major Indian party, 6 match types (Classic, TLC, No Man Standing, Rally Rumble, Last Man Standing, Tournament), keyboard, gamepad or touch, plays on phones.
My part: I built it solo: game code, simulation, rendering, and the pipeline that turned commissioned caricature drawings into 3D fighters.
AI disclosure: the 3D models were generated from the drawings with an image-to-3D model (Stability AI SF3D); gameplay and code are hand-built.
Link: https://kursikushti.pages.dev
Feedback on controls and difficulty welcome.
```

**r/IndieGaming** (video post plus a first comment):
```
Title: My parody fighting game where Indian politicians battle for the chair - fighters are 3D models I generated from commissioned caricatures
First comment: Play free: https://kursikushti.pages.dev. GenAI disclosure (per rule 6): 3D models generated from commissioned drawings with Stability AI's SF3D; code, gameplay, animation rig, music and trailer edit are my own.
```

**r/developersIndia, comment in the Showcase Sunday thread only** (no politics in the text):
```
Built a browser 3D fighting game (three.js + TypeScript) - sharing the engineering:
- deterministic 60 Hz simulation core, integer state, ~3,800 tests
- image-to-3D (SF3D) run locally in WSL on a 6 GB GPU; meshes auto-skinned to a procedural skeleton
- per-pose mesh measurement caught a floor-clearance bug that made deep models float
- 150-260 KB per model with meshopt + WebP; ~1.5 MB site on Cloudflare Pages
Link: https://kursikushti.pages.dev - happy to explain any part.
```

**r/SideProject:**
```
Title: I built a free 3D fighting game in the browser and generated its fighters on a 6 GB laptop GPU
Body: the LinkedIn story, shortened, with the link first.
```

**r/threejs:**
```
Title: Skinning image-to-3D meshes onto a procedural skeleton - my browser fighting game
Body: the pipeline steps, a GIF of a punch or kick, the floor-clearance bug, and the link.
```

## Before you post (checklist)
1. **Test on your iPhone.** It is the one device with a past failure.
2. **Make a 9:16 vertical cut** of both videos, plus a GIF of a punch-kick exchange for Reddit and X. I can make these.
3. **Publish the engineering write-up** somewhere permanent: a LinkedIn article, a blog, or a public README. Link it from every professional post.
4. **Decide whether the GitHub repo goes public.** A public repo is the strongest recruiter signal, but it exposes all the code. A middle path: a public repo with the README and architecture write-up only.
5. **Stagger the launch:**
   - Day 1: LinkedIn plus X.
   - Day 2: r/WebGames plus r/playmygame.
   - Day 3: Show HN (weekday morning US time).
   - Day 4: r/IndieGaming plus r/SideProject.
   - Sunday: the r/developersIndia Showcase Sunday comment.
   - Reels and Shorts: from day 1, one per day for a week, with different clips.
6. **Reply to every comment quickly in the first hours.** Early engagement drives reach on every one of these platforms.

## Honest expectations
- **Virality is never guaranteed.** Most of these channels reward good timing and quick replies more than the post text.
- **The posts most likely to reach recruiters** are the LinkedIn story and a Show HN that gets traction. The posts most likely to spread are the Hindi Reels and Shorts.
- **Track it:** add Cloudflare Web Analytics (free, no cookies) before launch to see which channel brings players.
