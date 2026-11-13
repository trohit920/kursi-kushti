# Kursi Kushti: engineering notes

Kursi Kushti is a free, satirical 3D fighting game about Indian politics that runs in the browser: https://kursikushti.pages.dev. These notes describe how it was built and the decisions behind it. They are meant for engineers and hiring managers. Publish them as a LinkedIn article, a blog post, or a public README.

## At a glance
- **Stack:** TypeScript, three.js and Vite, hosted on Cloudflare Pages. The whole site is about 1.5 MB.
- **Simulation:** a deterministic core in a fixed 60 Hz step, with integer state and a seeded RNG, and no access to the DOM or the renderer. It is covered by about 3,800 tests.
- **Fighters:** 12 leaders as 3D models, each 150-260 KB, made from commissioned caricature drawings with image-to-3D.
- **Trailers:** English and Hindi, made in Remotion from gameplay captured deterministically, with local text-to-speech and original synthesised music.

## 1. A deterministic core first
The rules of the game live apart from the rendering. One function takes a state and one input per player and returns a new state. It never mutates the old state, uses no floats in the state, and reads no clock or `Math.random`. Two benefits follow:
- **Testing:** any bug can be replayed exactly from a seed and an input list, so tests are reliable.
- **Video capture:** the trailers re-ran real matches frame by frame with virtual time, so every frame is perfectly smooth.

## 2. Choosing an image-to-3D model under real constraints
**Requirements:**
- runs locally on a 6 GB laptop GPU, with no cloud services;
- a licence that allows use from South Korea, and commercial use later.

**Candidates:**

| Model | Outcome |
|---|---|
| Hunyuan3D (Tencent) | Ruled out: its licence excludes South Korea and covers the outputs |
| TRELLIS (Microsoft) | Ruled out: needs 16-24 GB, and its texture step depends on a rasteriser licensed for non-commercial use only |
| SPAR3D (Stability AI) | Tested: about 7 GB in low-memory mode and slow on 6 GB, and it produced flatter meshes on cartoon drawings |
| **SF3D (Stability AI)** | **Chosen:** about 6 GB, textured output, free under US$1M annual revenue worldwide |

**Engineering details:**
- **Environment:** SF3D runs in WSL Ubuntu, because Windows had no C++ compiler.
- **CPU texture baker:** without the CUDA toolkit, its texture baker builds for CPU only. A small wrapper moves only those calls to the CPU.
- **Antivirus workaround:** the Windows antivirus locked pip's temporary files on the shared drive, so they were moved to WSL's own disk.

## 3. Debugging the data, not the model
The first meshes were thin cut-outs with a mirrored face on the back of the head. A controlled experiment on one character changed one variable at a time:

| Input | Result |
|---|---|
| Transparent cut-out | Flat |
| The same cut-out on white | Round head with hair on the back |
| A three-quarter view | Round but turned sideways, with a worse face |

The white-background input is closer to what SF3D was trained on: it performs its own background removal. That one change fixed 9 of 12 fighters. The remaining three kept their earlier versions where the white-background output was worse, for example one lost its legs.

## 4. Normalising and skinning
Each mesh is turned to face +Z and has its drawn ground shadow cut away. Its lean is fixed by putting the head over the legs, and it is centred on its feet so it stands on its floor ring. Then it is compressed: meshopt for the geometry, WebP for the texture, 1024 px, about 7,400 triangles.

**Per-fighter override:** one fighter's long robe ends in a flat, low hem, which the ground-disc search took for the floor, cutting away her legs. A per-fighter option now skips that cut.

**Skinning:** bones are fitted from landmarks, given as shares of the mesh bounds. Weights come from the distance to each bone segment minus that body part's thickness, blended at the joints. The game's existing joint rotations drive the bones every frame, so every move, hit reaction and knockout works without hand animation.

## 5. Measure, don't eyeball
Some fighters looked like they floated in matches. A diagnostic page measured the skinned-mesh bounds per pose:
- **At rest, every model touched the floor.** In the fighting stance, deeper models rose by up to 0.55 units, on fighters about 3 units tall.
- **The cause:** a pelvis clearance of half the model's depth, meant to stop a knocked-down body sinking through the floor, was applied in every pose.
- **The fix:** scale the clearance by how far the body tilts. It is zero upright and half the depth when lying flat, and it is covered by tests.
- **After the fix:** every fighter stands on the floor, with toes dipping at most slightly as the knees bend.

## 6. Shipping
- **Lazy loading:** models load only for the two fighters in a match, starting at the pre-match screen. A model that fails to load falls back to the built figure, so a match never hangs.
- **Caching:** hashed code is cached for a year. Models revalidate on each visit, and the offline cache keeps them for play without a connection.
- **Licence obligations:** "Powered by Stability AI" is on the About screen, and a NOTICE file ships with the game.

## What I would do next
- Improve the block pose and the hit flash for the 3D models: blocking hides the face, and the flash washes a fighter out.
- Add the two fighters still waiting for art.
- Run real-device performance passes on low-end phones.
