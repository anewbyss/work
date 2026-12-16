// 1. AERIE: deck box for the Derevi deck.
// A window in the front wall shows the first card, so keep Derevi at the front.
// A side bay holds tokens and dice. The cap slides over a stepped neck.
// Print the body upright and the cap upside down. No supports needed.

include <common.scad>

part       = "both";   // "body", "cap", "both", or "capview" (cap lifted, for previews)
deck_t     = 72;       // thickness of the card stack: 100 cards, double sleeved
bay_t      = 26;       // token and dice bay
wall       = 2.8;      // thick enough that both the cap and the neck keep 1.2 mm or more
body_h     = 82;       // the cards stand above this so you can grab them
cap_h      = 40;       // tall enough to clear the cards when seated
neck       = 22;       // how far the cap overlaps the body
step       = 1.5;      // the neck is this much thinner than the wall

in_x  = card_w + 1.5;
out_x = in_x + 2 * wall;
out_y = wall + deck_t + wall + bay_t + wall;

module body() {
    difference() {
        union() {
            rbox([out_x, out_y, body_h - neck], 4);
            translate([step, step, 0]) rbox([out_x - 2 * step, out_y - 2 * step, body_h], 4 - step);
        }
        // card well
        translate([wall, wall, wall]) cube([in_x, deck_t, body_h]);
        // token bay
        translate([wall, 2 * wall + deck_t, wall]) rbox([in_x, bay_t, body_h], 2);
        // finger scoop so the deck lifts out
        translate([out_x / 2, wall + deck_t / 2, body_h]) rotate([90, 0, 0])
            cylinder(r = 16, h = deck_t + 2 * wall + 2, center = true, $fn = 64);
        // commander window in the front wall
        translate([out_x / 2, wall + 0.01, wall + 10]) rotate([90, 0, 0])
            linear_extrude(wall + 1) window2d();
        // bird on the back wall
        translate([out_x / 2, out_y - 0.6, 30]) rotate([90, 0, 180])
            linear_extrude(1) bird2d(0.8);
    }
}

module window2d() {
    w = in_x - 18; h = 44;   // keep the top below the neck step
    hull() {
        for (x = [-w / 2 + 6, w / 2 - 6]) translate([x, 6]) circle(6, $fn = 32);
        translate([0, h - 2]) circle(2, $fn = 16);          // pointed top, like a gothic arch
        for (x = [-w / 2, w / 2]) translate([x, h - 20]) square(0.1, center = true);
    }
}

module cap() {
    difference() {
        rbox([out_x, out_y, cap_h], 4);
        translate([step - fit, step - fit, -0.01])
            rbox([out_x - 2 * step + 2 * fit, out_y - 2 * step + 2 * fit, cap_h - wall], 4 - step);
        // top face (the face that sits on the print bed): bird and Bant pips
        translate([out_x / 2, out_y / 2 + 10, cap_h - 0.8]) linear_extrude(1) bird2d(0.95);
        translate([out_x / 2, out_y / 2 - 26, cap_h]) pip_row();
        translate([out_x / 2, out_y / 2 - 40, cap_h - 0.8]) linear_extrude(1)
            text("DEREVI", size = 7, font = font, halign = "center", valign = "center");
    }
}

if (part == "body" || part == "both") body();
if (part == "cap")  translate([0, out_y, cap_h]) rotate([180, 0, 0]) cap();  // top face down for printing
if (part == "both") translate([0, 0, body_h - neck]) cap();                  // seated on the body
if (part == "capview") translate([0, 0, body_h - neck + 30]) cap();
