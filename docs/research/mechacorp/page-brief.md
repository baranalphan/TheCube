# mechacorp.ai — page brief

Source: https://www.mechacorp.ai/ (single route) → local `/` (`src/app/page.tsx`).

## Structure
- Whole page is `main.hs-root` (fixed, black). Overlay DOM sits on top of a WebGL viewport.
- `.hs-viewport` inset `clamp(36px,6.67vh,65px)` × `clamp(20px,6.67vw,96px)`, radius 20px ("poster" profile).
- Two canvases: 3D world + an overlay canvas for the 3D headline copy (never occluded by the world).
- Stamps (RM Neue 600, 8px, uppercase, line-height .84):
  - top-left "K9 FIELD TEST 2026 ■ / SAN FRANCISCO"
  - bottom-left nav: X (Twitter), LinkedIn, Jobs (mailto:jobs@), Contact (mailto:hello@)
  - bottom-right: current terrain labels "left / right" (e.g. "MOSS GARDEN / ROAD").
- Top-right logo button (30px mark, inverted) cycles mode dark → neon → light → dark.
- Dock (bottom centre, 44px pills): mail link, "Mailing List" CTA (387px, opens email form → POST /api/subscribe), dice button "Surprise me" with 30s auto-deal ring.
- Loader: spinning mark + 160px progress bar + percentage; viewport reveals with clip-path inset animation, corners fly in.

## Scene (from the live store, see `public/sites/mechacorp/data/scene.json`)
- Orthographic camera: azimuth -45°, elevation 22.5°, half-height = 15.2·tan(7.75°) ≈ 2.07 world units, target (0, .35, 0).
- Pointer tilt ±4° azimuth / ±2° elevation, damping 4; drag orbit 0.25°/px (elevation clamped 6–60°).
- Four 16.5-unit quadrants meeting at the origin: back (+x,−z) and front (−x,+z) are dark "section" grid floors;
  left (−x,−z) and right (+x,+z) are textured terrain from one of 9 sets
  (tokyo, city, climates, woodland, coast, zen, roadworks, badlands, park). Opening deal and "surprise" mix left from one set and right from another.
- K9 walks in place at the origin heading −X (procedural IK gait: walk cps .72, stride .105, lift .05, duty .68); the world travels +X at
  stanceSpeed·groundSpeed(.7). Props repeat with the quadrant's period and wrap; decals wrap per quadrant.
- Axis lines (white 30%, fade 7) + orange marker square (0.15) at the origin.
- Lidar pulse every 7s: orange dotted ring expanding to radius 9; detected props get orange boxes and "NAME 0.9x" tags.
- Headline copy (RM Neue 600, tracking −.05em, line-height .84) as 3D planes:
  title "Mecha\nCorporation" size .5 at (−1.32,1.39,−.74) facing +z; tagline size .23 at (−1.32,−.66,−.74) rotated −90°;
  "Meet K9…" size .135 at (−.83,1.6,2.09) anchored top. Each has an index label "[ 1.0" etc.
- Modes: dark (default), light (#f2f2ee page, light floor, black type), neon (orange CRT line rendering, barrel distortion).

## Interactions
- Hover dog → "K9 QUADRUPED 1.00" box; click dog → cycles look (graphite → bone → signal → field → ops).
- Click headline → camera focuses on it, releases after ~2.5s.
- Wheel → changes dog walking speed.
- Dice → new terrain deal with quadrant shrink/regrow; auto deal every 30s (ring progress on the dice).
