# Mana Pillar on a Bambu Lab P1S

Three project files, ready to open in Bambu Studio:

| File | What's on the plate | Notes |
|------|---------------------|-------|
| `mana_pillar_fit_test.3mf` | A short grooved post and one ring | **Print this first.** It takes a few minutes and checks the click and the cap fit. |
| `mana_pillar_rings_and_cap.3mf` | 4 rings (W, R, G, C) and the cap | Each ring is a separate, named object, so you can give each one its own colour. |
| `mana_pillar_plinth.3mf` | The plinth with its post and letter column | The longest print, at about 61 mm tall. |

## Settings

These are for the stock 0.4 mm nozzle.

- **Printer:** Bambu Lab P1S, 0.4 mm nozzle. Use the textured PEI or cool plate.
- **Filament:** PLA. Matte PLA looks most like stone. PETG also works and makes the ring's springy arm more forgiving.
- **Process:** the 0.16 mm Optimal preset. The finer layers keep the numbers on the ring faces crisp.
- **Walls:** 3 wall loops. Infill 15%.
- **Seam position:** Aligned. Studio then tends to tuck the seam into the grooves at the ring corners, away from the numbers.
- **Supports:** off. **Brim:** off. Leave elephant foot compensation at its default; the ring chamfers take care of the rest.

## Colours

- **With an AMS:** the four slots hold white, red, green and grey. In the object list, set each ring's filament to its colour and give the cap any colour you like.
  - Set **Process → Others → Print sequence** to **By object**, then press **Arrange**. Studio then finishes one ring before starting the next, so it swaps filament 3 or 4 times in total instead of on every layer.
  - If Studio says the objects don't fit with the extruder clearance, split them across two plates.
- **Without an AMS:** print one ring per colour, one after another. In Studio, right-click a ring and delete the others, or move them to a second plate.

## If the fit is off

All of these are at the top of `3_mana_pillar.scad`. Change one, then export that part again.

| Problem | Change |
|---------|--------|
| Rings are too tight to turn, or won't click | Raise `bore` by 0.1 (it starts at `post_d + 0.5`) |
| Clicks are too weak | Raise `groove` from 0.6 to 0.7 |
| The arm cracks | Print the rings in PETG, or lower `groove` to 0.5 |
| The cap is loose | Lower `cap_d` by 0.1 |
| The cap won't go on | Raise `cap_d` by 0.1 |

## How the clicks work

The post has 20 grooves. Each ring has a thin arm, cut free on three sides, with a nub that drops into a groove. The nub sits a whole number of faces round from the front. So when a ring clicks into place, one number sits square to the front, between the arrow on the plinth and the arrow on the cap. A flat on top of the post means the cap only fits facing forward.
