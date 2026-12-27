# I Want to Believe: crop circle field explorer

Status: engine-first order agreed with the owner on 2026-12-24; three rounds are built, including a 250 m formation; the owner's reaction to round 3 is next. The [call] items are still open to change.

Items marked **[call]** are Claude's proposals. Everything under "What was asked for" came from the owner.

## Why

The owner is fascinated by crop circles and wants a cool, playful tool that shows how the fields might have looked, using modern real-time shading, so other people can explore and have fun.

### What was asked for

- A page that runs on GitHub Pages.
- Real crop circles rendered in beautiful, fast, procedural vegetation: grass, corn, or whatever crop is on record.
- Built with TSL (Three.js Shading Language).
- You can watch a formation form.
- Eventually: all the crop circles, and all three kinds of fun (explore, watch it form, make your own).
- Data approach C: hand-built recipes first, traced archive diagrams later.

## Goals for version 1

1. Five formations that look striking from the air **and** from inside the field.
2. Pressing play lays the crop down progressively; a slider scrubs both ways.
3. Change the crop, time of day and wind and see the same formation differently.
4. Smooth on an ordinary gaming or work laptop, usable on a recent phone.
5. A data format that later supports traced diagrams and a "make your own" editor without a rewrite.

### Not in version 1

The editor, share-your-own links, auto-tracing, thousands of entries, search, a world map, snow/ice/sand, sound, VR, accounts, any server.

### What would make it a failure

- It reads as a green texture with a stencil on it. Laid crop must look like combed, light-catching stems.
- It is a database with a 3D viewer attached. The field comes first.
- It presents invented detail as fact, or uses someone's artwork or photos without permission.

## Approaches considered (data)

- **A. Rebuild by hand.** Sharp, gives order and direction, slow per formation.
- **B. Auto-trace archive diagrams.** Wide coverage; needs permission, soft up close, order and direction guessed.
- **C. A first, then B, one shared format. Chosen by the owner:** great-looking start and a route to everything.

## The experience [call]

The page opens straight into a finished field at low sun, seen from the air, slowly drifting. No landing page.

```
+--------------------------------------------------------------+
| I WANT TO BELIEVE                              About  Credits |
|                                                              |
|                 (full-screen live field)                     |
|                                                              |
| Milk Hill, Wiltshire                                         |
| 12 Aug 2001 · wheat · about 244 m · reconstruction           |
|                                                              |
| [Play]  o-----------------------o   Air | Drone | Walk       |
| Crop: Wheat v    Sun: ---o---    Wind: -o-----               |
| < [Waden Hill] [Barbury] [MILK HILL] [Stonehenge] [Owsle.] > |
+--------------------------------------------------------------+
```

- **Air:** orbit and zoom. **Drone:** free flight, never below the crop tops. **Walk:** eye height 1.7 m, WASD and mouse on desktop, on-screen stick and drag on touch. Walkers can go anywhere; standing crop bends aside near them and springs back. It does not permanently flatten.
- **Forming:** about 40 seconds by default, whatever the size. Crop goes down as if by an invisible force; no people, machines or lights are shown, and the site takes no position on who makes them. Formations open finished; play restarts from an untouched field. Scrubbing gives the exact state for that moment, so it must not depend on simulation history.
- **Crop:** defaults to the recorded one. Changing it shows "not the recorded crop" and a one-click reset. The formation keeps its size.
- **Sun:** one slider from dawn through noon to dusk, then moonlit night. Default is low evening sun.
- Controls fade after a few seconds without input. Keyboard accessible; `prefers-reduced-motion` stops the drift, and forming then only happens when asked.
- The formation is in the URL (`#/milk-hill-2001`), so links work on GitHub Pages without server routing. Crop, sun and camera are not stored in v1.

## Formations for version 1 [call]

| Formation | Recorded crop | Why | Size |
|---|---|---|---|
| Waden Hill, 19 Apr 2008 | Oilseed rape coming into flower | Curved arms, small, first yellow-flower crop | 55 m recorded (180 ft; another report says 200 ft) |
| Barbury Castle "pi", 1 Jun 2008 | Barley, green | Stepped spiral ring; satisfying to watch form | 87 m recorded (285 ft; reports range from 150 to 300 ft) |
| Stonehenge "Julia Set", 7 Jul 1996 | Wheat, green to gold | A curling chain of 149 circles (often given as 151) | About 157 m, estimated; the well-known 915 ft is said to be along the curve |
| Milk Hill "galaxy", 12 Aug 2001 | Wheat, ripe | Six arms, 409 circles; the performance test | About 244 m, estimated; sources range from 780 to 1,000 ft |
| Avebury Avenue, 16 Aug 2010 | Maize | Winged disc along the rows; tall crop feels different on foot | About 100 m, estimated from row spacing |

**Avebury replaces Owslebury, 29 Jul 2012.** Crop Decoder lists Owslebury as maize, but its ground photos show wheat ears and Temporary Temples files it as wheat. Crop Decoder's maize label is wrong for several other entries too, so check a photo before trusting it.

Facts were checked against a second source, and each recipe was compared with real aerial photos by a reviewer who did not build it. If a formation proves impractical to rebuild accurately, swap it for one in the same crop and tell the owner.

## Formation recipe

One TypeScript file per formation in `engine/recipes/` (plain data, with a little helper code where it makes the geometry clearer), validated in tests. Distances in metres, origin at the centre, angles in degrees anticlockwise from east.

- **Facts:** id, name, place, country, date, crop, growth stage (green, flowering, ripe), size with `recorded` or `estimated`, optional GPS, source links, credit.
- **Provenance:** `rebuilt`, `traced` or `invented` (the later editor).
- **Tramlines:** angle, spacing, offset.
- **Parts,** an ordered list. Each has:
  - *Shape:* circle, ring, arc band, polygon, or stroked path (lines and curves with a width).
  - *Action:* `flatten`, or `stand`, which cuts that area out of the parts listed before it. A later `flatten` may lay crop down inside it again, so islands can nest.
  - *Lay:* swirl (direction plus inward/outward angle), radial, along the path, or a fixed angle.
  - *Growth:* centre outward, outside inward, along the path, or across.
  - *Timing:* by default starts when the previous part ends; may instead start with the previous part. Length is in proportion to area, with a minimum of about 0.3 s so small circles are still seen landing. The whole is then scaled to the 40 seconds.
- **Groups:** rotate-repeat, mirror, and repeat-along-a-path with scaling. Milk Hill may also use an explicit list of circles. A group counts as one part for timing. **[call]** Its copies form together by default (all six arms grow at once); a group can instead run its copies one after another, with overlap, as in circles appearing along an arm.

**Overlap rule [call]:** list order decides *what* is flat, as with paint: later parts act on earlier ones. Clock time decides *how* it lies: where several surviving `flatten` parts overlap, the one that reaches that point first in the animation wins, because crop already down stays as it fell. A point that ends up standing never goes down during the animation.

Lay direction, order and timing are plausible reconstructions unless a source documents them. The page says so.

## How it renders

```
recipe -> compile (CPU, pure code) -> flat list of primitives
       -> draw into the field map (GPU) -> vegetation + ground read the map
          "progress" 0..1 is one number compared with fall time
```

**Field map.** A texture storing, per point: lay direction (two channels), fall time, and coverage with a soft edge. It is drawn once on load with ordinary render passes, so it works in both renderers. One map covers the whole formation. A second, finer map follows the camera so that edges stay crisp on foot. Starting points: 2048² overall (about 12 cm per pixel at 244 m) and 1024² over 40 m (about 4 cm).

**Vegetation, one system with three distances:**
1. *Near:* individual plants, bent by the map, with wind and crop-specific geometry.
2. *Middle:* simplified clumps sharing positions with the near plants, dithered to hide the switch.
3. *Far and aerial:* a raised surface with stem-direction shading and shadowed edges. **This is what Air view mostly shows, so it gets as much care as the plants.**

Laid stems form a low, layered mat, not blades rotated to zero height. Stems shine along their length, so brightness changes with sun and viewing angle; that is the signature look. Light also passes through thin leaves.

**Crops:** grass, wheat, barley, oilseed rape and maize. Each is a set of parameters plus a plant shape: height, density, row spacing, stiffness, head or flower, and colours by growth stage. Barley has long whiskers that ripple in wind; rape has yellow flowers; maize has rows, broad leaves and tassels. Shapes are procedural, with no downloaded models. Real densities (hundreds of wheat stems per square metre) are not feasible, so plants are widened and thinned to look full.

**Setting:** gently rolling ground, tramlines, soil, a soft horizon of hedges and hills, procedural sky, sun shadows, light haze. It evokes southern England; it does not copy the real site.

**Two quality paths.** In Three.js 0.188 the WebGL2 fallback runs basic compute but ignores GPU-chosen (indirect) counts; checked in the source.
- *WebGPU:* the GPU culls plants and picks their detail level, then draws with indirect counts.
- *WebGL2:* fixed patches culled on the CPU, fewer plants, shorter near range. Same formations and controls.
- Neither available: a short message and a still image of the field.

## Performance targets [call]

| Device | Target |
|---|---|
| Desktop GPU around RTX 3060 level, 1080p | 60 fps in every view |
| Integrated laptop graphics | 30 fps at reduced quality |
| Recent phone | 30 fps at reduced quality |

Quality adjusts itself from measured frame time (plant count, near range, render scale), with a manual override. Initial download under 2 MB compressed. Milk Hill is the benchmark formation. Whatever cannot be measured on real hardware is reported as untested.

## Technology [call]

TypeScript, Three.js 0.188 (exact version pinned, since TSL still changes), Vite, Vitest. Plain HTML/CSS for controls, no UI framework. GitHub Actions deploys to Pages from `main` under `/IWanTToBelieve/`.

The tools need Node 22.12 or newer. The owner's machine has 18.15, so it needs an upgrade first; ask before doing it.

**Pieces, kept separate:** recipes (data), compiler (no graphics dependency), field map, vegetation, environment, cameras, controls. The compiler and field map know nothing about crops; crops know nothing about specific formations.

## Sources, rights and credit

- Use facts, link and credit the source. Do not copy or hot-link photos or diagrams.
- **Allowed now [call]:** looking at publicly viewable photos and archive diagrams, taking measurements by eye, and privately comparing a finished recipe against them. **Not until permission:** automated extraction of shapes from someone's diagram. Shapes of Wisdom sells its drawings and its terms restrict reuse, so do not use it at all.
- **Accuracy for a rebuild [call]:** number of elements, symmetry and structure must match; main features should sit within about 5% of the overall diameter. Small circles may follow the underlying curve rather than measured positions. The page always says "reconstruction".
- No bulk downloading. Cropdecoder's `robots.txt` disallows `/api/`; respect it.
- Tracing starts only after cropcirclecenter's owner agrees. Claude drafts the email; the owner sends it. The Credits page links to that archive's donation page.
- Formations may have human designers with rights of their own. The Credits page gives a way to ask for a correction or removal through GitHub issues.
- No code licence is added until the owner picks one.

## Build order

**Changed on 2026-12-24 at the owner's suggestion: engine first.** The engine is developed as plain modules in `engine/` and viewed as a private Claude artifact. The recipe framework, site and deployment come after the look is settled. This replaces steps 0 and 1 below, and Node and GitHub Pages are not needed until step 2.

- **Round 1:** one wheat circle and ring; air and walking views; sun, wind and forming sliders; vector field view; tuning panel.
- **Round 2 (owner's feedback on round 1):** five crops, light through leaves, shade between plants, smoother wind, less uniformity, countryside and sky, new interface.
- **Round 3:** a rough 250 m formation, for the aerial look and speed.

The owner reacts after each round. What round 1 settled:
- The formation is a vector field with extra channels: lay direction (2), fall time, and signed distance to the edge. Crop, ground, canopy and shadows read only this. For now it is filled on the CPU.
- Plants need no compute or indirect draws. The CPU picks visible tiles from a quadtree and the vertex shader works out every plant, so WebGPU and WebGL2 share one path. This supersedes "Two quality paths".
- Three.js is pinned to 0.187.0, because 0.188.0 was three days old.

What round 2 settled:
- A crop is a list of ribbons plus colours and habits in `engine/crops.js`. Adding one needs no shader work unless it has a new kind of part.
- Light loses each colour at its own rate as it passes through standing crop. Shade between plants is worked out from the field map (depth in the crop, distance to the nearest edge), not from a screen pass.
- Sky, sunlight colour, ambient light and haze all come from one small scattering table, rebuilt when the sun moves.
- Any noise layer that tiles within a few metres shows as a pattern from the air. Mix two turned, unequal scales.
- Draw front to back.

What round 3 settled:
- The test formation, "Galaxy", has 409 circles in six arms, 244 m across. Its layout is invented at Milk Hill's scale; it is not a reconstruction.
- The field map is 2048 x 2048 and covers 64 m or 256 m, so a texel is 3 cm or 12.5 cm. Each formation has its own texture and changing formation only swaps which one is read.
- The canopy sheet has depth. Each pixel follows its line of sight down into the crop, stepping by the field map's distance to the nearest edge, until it meets a tuft or the side of a cut. It writes the depth it found, so people stand properly in front of or behind it. Its texture has fixed sizes on the ground, never sizes in pixels. Where real plants still stand, the sheet keeps below their ears.
- From low angles that sheet is drawn as upright rows of stems on lines fixed to the field, one behind the other. A row's outline comes from its place on the field, so it stays the same however the camera moves. Its mix of ears, leaves and stems comes from the baked pictures, averaged so that nothing stretches sideways.
- Beyond a set distance no plants are drawn, only the canopy sheet, so the 250 m view is cheaper than the 30 m one.
- Most of the visible lag was stutter, not drawing cost: compiling a crop's shaders, filling the map and rebuilding the sky. The first two now happen in small steps after the page opens, and sunlight through the air is tabulated once.
- Quality follows the GPU's own timing. WebGL2 has none, so there it follows missed frames and backs off longer after each drop.
- Detail belongs to the plant, not its tile. How much a plant has thinned out, and which of the three models it uses, depends on its own distance, so nothing changes when a tile changes level. The CPU only has to submit enough tiles.
- Edges of the formation and tractor lines are softened by the size of a pixel and resolved through the four samples, so they stay unbroken from high up. Plants take on the canopy sheet's colour before they hand over to it.
- The scene is drawn once with 4x multisampling. Temporal antialiasing was rejected because wind-blown stems smear, and screen-space occlusion and shadow maps because the vector field already gives both without noise.
- Frames are paced in whole screen refreshes: up to about 120 a second while something is moving, about 60 otherwise, and 30 after a minute untouched in an unfocused window.
- Mist, drifting pollen and a flock of rooks are procedural and decorative. No source records them.
- Three.js 0.187 can leave a render target set after `compileAsync`; the frame loop resets it.

What the first five formations settled:
- Recipes are drawn as seen from above, x right and y up, in the orientation of the photo they were measured from. `tram` says which way the tractor lines run in that drawing, and the page turns the formation to match its own field. The map has z down the page, so placing a recipe also flips it; tests hold the handedness.
- Shapes: circle, ring, arc, path and polygon. Groups: turns and mirror. Repeat-along-a-path was not needed.
- Flattened shapes that should read as one must overlap by 0.3 m, or a thin wall shows at the seam.
- A stage (colours and height for that day) applies only while the formation is shown in the crop it was found in.
- Maps are drawn in a worker, at 5 cm a texel up to 2048 x 2048. The last three are kept.
- `npm run plan -- <id> <file.png>` draws a recipe from above, for comparing with photos.
- The invented "Galaxy" stand-in is gone. "Five circles" stays, labelled as invented.

**TypeScript and deployment (2026-12-24, at the owner's request).** The engine is strict TypeScript, bundled by Vite with Three.js included. `npm run dev` serves it and `npm run check` runs the type check, tests and build. Every push to `main` runs the same check in GitHub Actions and deploys to GitHub Pages. The tools are pinned to versions that run on Node 18, so no Node upgrade was needed; tests use Node's own runner.

Original order, still valid from step 2:

0. **Setup, needs the owner's OK:** Node upgrade; permission to push and to turn on Pages through GitHub Actions.
1. **Look test:** one 30 m circle in wheat, plus a rough 250 m stand-in made of many circles to test the large aerial view. All three distances, sun slider and progress slider. Deployed to Pages. Judged in WebGPU on the owner's own computer; WebGL2 only has to prove that the field map and a basic patch of plants draw correctly. *The owner decides whether the look is right before more is built. If it isn't, keep working on the look or rethink the method; do not start step 2.*
2. **Recipes and forming:** format, compiler, field map; Barbury Castle and Milk Hill.
3. **Crops:** barley, rape, maize, grass; the remaining three formations.
4. **Experience:** cameras, formation strip, controls, touch, credits, fallback, quality tuning.

Later, each with its own design: a few dozen formations; traced archive (if permitted); the editor with share links, which writes the same recipes.

## The journey

The owner asked for a page that loads and simply travels from one crop circle to the next, seamlessly. It is what the page now opens with; everything else is one press or one drag away.

- **One field, no cuts.** The camera flies on over the crop, over the hills and round in a wide turn, and the next formation and crop take the field while it is out of view. `engine/journey.ts` checks the real view before each change and waits over the present field until the next one is ready.
- **The flight** (`engine/tour.ts`) is a list of poses two seconds apart, smoothed by a cubic B-spline, so speed and turning never jump. It is plain maths, and the tests fly all 24 crossings in three screen shapes.
- **The day moves on** from stop to stop, always forwards, through dusk, moonlight and dawn. From -0.2 to 0 is the end of the night that 1 to 1.2 begins.
- **Taking over:** dragging, scrolling or a movement key keeps the same view and hands over the camera. It carries on after 25 seconds without a touch, unless the person chose Explore or used a control. People who ask for less motion get a still view and a button.
- **Order and time of day** of the stops are in `STOPS`.

## Checking it works

- Automated tests: recipe validation, compiled geometry (such as 409 circles for Milk Hill), overlap and `stand` rules, and fall time at sample points.
- Fixed-camera screenshots of every formation and crop in both renderers, looked at by a person, not just compared by pixels.
- Same progress value gives the same picture whether reached by playing or scrubbing.
- Frame time recorded for Milk Hill in all three views.

## Left to the builder

Exact plant counts, map sizes and detail distances; plant shapes; shading maths; culling details; file names; interface styling within the layout above.

## Main risks

1. **Aerial look.** Too fine for real plants, too important for a flat texture. Tested first, in step 1.
2. **Visible jumps between distances.** Shared positions and dithering; also judged in step 1.
3. **Rebuilding accuracy.** Milk Hill has 409 circles. Positions come from its geometric structure, to the accuracy set out under Sources.
4. **TSL changes.** Version pinned.
