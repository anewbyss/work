// 4. TOPH'S PILLARS: command-zone stand with two counters.
// Toph stands in a slot between two stone pillars, leaning back 12 degrees.
// Two dials sit on the plinth in front:
//   RING  0 to 9   burden counters on The One Ring
//   SAGA  I to III lore counters on Urza's Saga
// Print the stand flat on its base and the dials flat, numbers up. No supports.

include <common.scad>

part   = "stand";   // "stand", "ring", "saga", "dialview" or "cardview"
tilt   = 12;
slot_w = 1.8;
base_h = 9;
dial_r = 14;
dials  = [[-26, -20], [26, -20]];
slot_y = 6;

module stand() {
    difference() {
        union() {
            rock([130, 96, base_h], seed = 4, k = 14, taper = 0.06);
            // ridge that holds the card
            translate([0, slot_y, base_h - 1]) rock([84, 20, 14], seed = 11, k = 10, taper = 0.25);
            // earthbent pillars either side
            for (s = [-1, 1]) translate([s * 49, slot_y + 6, base_h - 1])
                rock([22, 20, s < 0 ? 58 : 46], seed = s < 0 ? 21 : 33, k = 8, taper = 0.45);
            for (s = [-1, 1]) translate([s * 36, slot_y + 16, base_h - 1])
                rock([14, 13, s < 0 ? 30 : 38], seed = s < 0 ? 41 : 52, k = 7, taper = 0.5);
        }
        translate([0, slot_y, base_h + 1]) rotate([-tilt, 0, 0])
            translate([-card_w / 2 - 0.5, -slot_w / 2, 0]) cube([card_w + 1, slot_w, 30]);
        for (i = [0 : 1]) translate([dials[i][0], dials[i][1] - dial_r - 5, base_h - 0.6]) linear_extrude(1)
            text(["RING", "SAGA"][i], size = 4.2, font = font, halign = "center", valign = "center");
    }
    for (d = dials) translate([d[0], d[1], base_h]) { dial_peg(); dial_pointer(dial_r); }
}

module ring_dial() dial(dial_r, n = 10, first = 0);
module saga_dial() dial(dial_r, n = 3, labels = ["I", "II", "III"]);

if (part == "stand") stand();
if (part == "ring") ring_dial();
if (part == "saga") saga_dial();
if (part == "dialview") {
    translate([dials[0][0], dials[0][1], base_h + 0.4]) ring_dial();
    translate([dials[1][0], dials[1][1], base_h + 0.4]) saga_dial();
}
if (part == "cardview") translate([0, slot_y, base_h + 1]) rotate([-tilt, 0, 0])
    translate([-card_w / 2, -0.4, 0]) cube([card_w, 0.8, card_h]);
