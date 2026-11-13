# Kursi Kushti social launch kit: start here

This folder holds every post, video and image for launching the game https://kursikushti.pages.dev on social media. It was prepared on 2026-11-13.

## What is in this folder

| Folder | Contents |
|---|---|
| `AGENT_MANIFEST.json` | Machine-readable plan: every post with its day, platform, text file and media. Give this to your AI agent first. |
| `01_linkedin/` | Two posts: the launch post (video), and a carousel post one week later |
| `02_x_twitter/` | A 5-tweet thread, with the media for each tweet |
| `03_hacker_news/` | Show HN title and first comment |
| `04_reddit/` | One file per subreddit, with its rules; `reddit_DO_NOT_POST.txt` lists where not to post |
| `05_instagram_reels/` | Captions for the Hindi and English reels |
| `06_youtube/` | Titles, descriptions and tags for the long videos and the Shorts |
| `07_engineering_writeup/ENGINEERING.md` | The technical story for recruiters; publish it somewhere permanent |
| `08_setup/` | Analytics setup, plus the full strategy and the research behind it |
| `media/video/` | Trailers in English and Hindi (16:9, 90 s), vertical cuts in English and Hindi (9:16, 44 s), and a 12-second fight clip |
| `media/images/` | LinkedIn carousel (PDF plus 5 PNGs) and the YouTube thumbnails (English and Hindi) |
| `media/gif/` | A looping fight GIF |

Every post file starts with a header: platform, post ID, when to post, what to attach, and the rules. Below the header is the exact text to paste.

## Steps on your personal laptop

### 1. Before launch (about 30 minutes)
1. **Unzip this kit.** If it came in more than one part, unzip all the parts into the same folder (see "If the kit came in parts" below).
2. **Turn on analytics:** follow `08_setup/cloudflare_web_analytics.md`. It's free, uses no cookies, and needs no code change.
3. **Test on your iPhone:** open the game in Safari, try both orientations, and play one full match.
4. **Publish the write-up:** put `07_engineering_writeup/ENGINEERING.md` up as a LinkedIn article (or a blog post, or a public GitHub README). Keep its address handy; professional posts can link to it.
5. **Prepare your profiles:** on Instagram and YouTube, set the profile link to https://kursikushti.pages.dev.

### 2. Launch schedule

| Day | Post | Files |
|---|---|---|
| 1 | LinkedIn launch post, morning IST | `01_linkedin/linkedin_post_1_launch.txt` |
| 1 | X thread, evening IST | `02_x_twitter/x_thread.txt` |
| 1 | Instagram Hindi reel, YouTube Hindi video and Short | `05_instagram_reels/`, `06_youtube/` |
| 2 | r/WebGames and r/playmygame | `04_reddit/` |
| 3 | Show HN, 6:30-8:30 pm IST | `03_hacker_news/show_hn.txt` |
| 3 | Instagram English reel, YouTube English video and Short | `05_instagram_reels/`, `06_youtube/` |
| 4 | r/IndieGaming (with the AI declaration comment) and r/SideProject | `04_reddit/` |
| 5 | r/threejs | `04_reddit/reddit_r_threejs.txt` |
| First Sunday | A comment in r/developersIndia's Showcase Sunday thread | `04_reddit/reddit_r_developersIndia_showcase_sunday.txt` |
| 8 | LinkedIn carousel post (upload the PDF as a document) | `01_linkedin/linkedin_post_2_carousel.txt` |

### 3. During launch
- **Reply to every comment in the first 2 hours** after each post. That is what platforms reward most.
- **Do not tag politicians, parties, news anchors or journalists.** It invites mass reporting, and possibly a block in India.
- **Do not post the same text twice.** Each platform has its own version here.
- **Watch the analytics:** the referrers show which channel brings players. Put more effort into whichever works.

## Using another AI agent
Give the agent this folder and this instruction:

> Read `AGENT_MANIFEST.json` and `00_START_HERE.md` in this folder. For each post in day order, show me the exact text from its `text_file` and the media to attach, and wait for my approval before I publish. Follow the `global_rules` in the manifest and never use the subreddits in `04_reddit/reddit_DO_NOT_POST.txt`.

**Important:** don't let any agent post automatically from your accounts. Reddit, X and LinkedIn treat automated posting as spam and can suspend accounts. Approve and publish each post yourself.

## If the kit came in parts
Unzip each part into the same parent folder. They all unpack into `kursi-kushti-social/`, and the files fit together; nothing needs joining.

## Facts used in the posts (all verified)
- **Game:** free, in the browser, no login. Six match types, 13 leaders plus a mascot; 12 leaders are 3D models.
- **Simulation:** a deterministic 60 Hz core with about 3,800 tests.
- **Models and hosting:** 3D models of 150-260 KB each; the site is about 1.5 MB on Cloudflare Pages.
- **Pipeline:** the models were made with Stability AI's SF3D, run locally on a 6 GB laptop GPU. Hunyuan3D was excluded by its South Korea clause; TRELLIS by GPU memory and a non-commercial component.
