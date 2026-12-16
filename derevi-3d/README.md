# Derevi table kit

Four 3D-printable accessories for a Derevi, Empyrial Tactician Commander deck.

| # | Model | What it's for | Files |
|---|-------|---------------|-------|
| 1 | Aerie deck box | Holds 100 double-sleeved cards. A side bay holds tokens and dice. A window in the front wall shows the first card, so keep Derevi at the front. | `1_aerie_deck_box.scad` → `stl/1_aerie_body.stl`, `stl/1_aerie_cap.stl` |
| 2 | Scute Hive | A well for Insect token cards, seven honeycomb cells for 16 mm dice, and a land-count dial (1–12) with a dot on 6, where Scute Swarm starts copying itself. | `2_scute_hive.scad` → `stl/2_hive_tray.stl`, `stl/2_hive_dial.stl` |
| 3 | Flicker Gate | A well labelled "returns at end step" for exiled cards (Soulherder, Cloudshift, Restoration Angel). Tens and ones dials count Restoration Angel and Felidar Guardian loops, up to 99. | `3_flicker_gate.scad` → `stl/3_gate_tray.stl`, `stl/3_gate_dial_x2.stl` (print 2) |
| 4 | Derevi's Perch | A command-zone stand with spread wings. It holds the card leaning back 15° and has recessed G, W and U pips you can paint. | `4_derevi_perch.scad` → `stl/4_perch.stl` |

Every part prints without supports. Suggested settings: PLA, 0.2 mm layers, 3 walls, 15% infill.

## Fitting your sleeves

The shared sizes are in `common.scad`. `card_w = 69` and `card_h = 94` fit double-sleeved cards; use about 67 × 92 for single sleeves. In the deck box, set `deck_t` to the measured thickness of your sleeved deck. To re-export a part, run:

```
openscad -D 'part="body"' -o stl/1_aerie_body.stl 1_aerie_deck_box.scad
```

`viewer/` is an interactive 3D preview page (three.js) that shows the four models.
