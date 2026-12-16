// 4. DEREVI'S PERCH: command-zone stand.
// Derevi stands in a tilted slot on a wing-shaped base, so the command zone is
// easy to spot across the table. The front carries the three Bant pips.
// Print flat on the base. No supports needed.

include <common.scad>

slot_w = 1.8;     // a sleeved card is about 0.6 mm, double sleeved about 1 mm
tilt   = 15;      // how far the card leans back
base_h = 6;

part   = "perch";  // "perch", or "cardview" (a card in the slot, for previews)

module base2d() {
    // a plate under the card, with Derevi's wings spread out behind it
    offset(r = 2) bird2d(1.55);
    translate([0, -22]) offset(r = 5) square([card_w - 10, 26], center = true);
}

module perch() {
    difference() {
        union() {
            linear_extrude(base_h) base2d();
            // ridge that holds the card slot
            translate([0, -10, 0]) rotate([-tilt, 0, 0]) translate([-card_w / 2 + 6, -4, 0])
                cube([card_w - 12, 8, 12]);
        }
        translate([0, -10, base_h - 2]) rotate([-tilt, 0, 0])
            translate([-card_w / 2 - 1, -slot_w / 2, 0]) cube([card_w + 2, slot_w, 20]);
        // trim anything that leans below the bed
        translate([-100, -100, -20]) cube([200, 200, 20]);
    }
    // pips on the front edge
    translate([0, -30, base_h]) difference() {
        translate([-20, -6, 0]) cube([40, 12, 1.4]);
        translate([0, 0, 1.4]) pip_row(d = 8, gap = 12);
    }
}

if (part == "perch") perch();
if (part == "cardview") translate([0, -10, base_h - 2]) rotate([-tilt, 0, 0])
    translate([-card_w / 2, -0.4, 0]) cube([card_w, 0.8, card_h]);
