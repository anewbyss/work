# Toph table kit

Four 3D-printable accessories for a Toph, the First Metalbender Commander deck. They take their ideas from earthbending and metalbending: rock strata, seismic ripples, faceted stones and bent, riveted metal. Every shape is an original design. Each piece moves.

| # | Model | What it does | Files |
|---|-------|--------------|-------|
| 1 | Earthbent Drawer | A deck box where the deck lies flat in a stone drawer that slides out of a strata-cut shell. A footprint with seismic ripples is on top, and a 30 mm bay holds tokens and dice. | `1_earthbent_drawer.scad` → `stl/1_drawer_shell.stl`, `stl/1_drawer_drawer.stl` |
| 2 | Seismic Stand | A commander stand on a rock outcrop, ringed by two turning stone rings that count life: ones (0–9) and tens (0–90). | `2_seismic_stand.scad` → `stl/2_seismic_base.stl`, `stl/2_seismic_ones.stl`, `stl/2_seismic_tens.stl` |
| 3 | Mana Pillar | Four 20-faced stone rings (0–19) that click into place on a grooved post, one each for W, U, B, R, G and colourless floating mana (a universal counter for any deck). A keyed rock cap holds them on. Tuned for a Bambu Lab P1S: see `bambu/PRINT_GUIDE.md` and the 3MF project files. | `3_mana_pillar.scad` → `stl/3_pillar_plinth.stl`, `stl/3_pillar_ring.stl` (print 6), `stl/3_pillar_cap.stl`, `stl/3_pillar_fittest.stl` |
| 4 | Metalbender clips | Card-edge clips you can tell apart by shape: a jagged rock slab for LAND, a riveted metal strip with a wave in its top edge for ARTIFACT. | `4_metalbender_clips.scad` → `stl/4_metalbender_clips_set.stl` (6 of each) |

Every part prints without supports, and the STLs already face the right way up. Suggested settings: PLA, 0.2 mm layers, 3 walls, 15% infill.

The shared sizes are in `common.scad`. `card_w = 69` and `card_h = 94` fit double-sleeved cards. In the drawer box, set `deck_t` to the measured height of your sleeved deck lying flat. For single sleeves, set the clips' `gap` to 0.7.

`viewer/` is an interactive 3D preview page (three.js) that shows the four models.
