# Toph table kit

Four 3D-printable accessories for a Toph, the First Metalbender Commander deck.

| # | Model | What it's for | Files |
|---|-------|---------------|-------|
| 1 | Wall Vault | A deck box built like a stone city wall. It holds 100 double-sleeved cards, with a side bay for tokens. A gate in the front wall shows the first card, and the cap's rim is cut into battlements. | `1_wall_vault.scad` → `stl/1_vault_body.stl`, `stl/1_vault_cap.stl` |
| 2 | Type clips | Clips that slide onto a sleeved card to mark it LAND or ARTIFACT, for Ashaya, Liquimetal Torque and the cards that count lands or artifacts. | `2_type_clips.scad` → `stl/2_type_clips_set.stl` (6 LAND, 4 ARTIFACT, 2 blank) |
| 3 | Token Quarry | A card file with labelled slots and a die pocket each for Treasure, Food, Insect, Elemental and Construct tokens. | `3_token_quarry.scad` → `stl/3_token_quarry.stl` |
| 4 | Toph's Pillars | A command-zone stand between stone pillars, with RING (The One Ring burden, 0–9) and SAGA (Urza's Saga lore, I–III) dials. | `4_toph_pillars.scad` → `stl/4_pillars_stand.stl`, `stl/4_pillars_ring.stl`, `stl/4_pillars_saga.stl` |

Every part prints without supports. Suggested settings: PLA, 0.2 mm layers, 3 walls, 15% infill.

The shared sizes are in `common.scad`. `card_w = 69` and `card_h = 94` fit double-sleeved cards. In the deck box, set `deck_t` to the measured thickness of your sleeved deck. For single sleeves, set the clips' `gap` to 0.7.

`viewer/` is an interactive 3D preview page (three.js) that shows the four models.
