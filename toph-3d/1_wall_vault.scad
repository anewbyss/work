// 1. WALL VAULT: deck box built like a stone city wall.
// Stone courses are cut into the sides. A square gate in the front wall shows the
// first card, so keep Toph at the front. A side bay holds tokens and dice.
// The cap's lower rim is cut into battlements that sit over the neck.
// Print the body upright and the cap top-down: the battlement gaps then print
// as open notches. No supports needed.

include <common.scad>

part   = "both";   // "body", "cap", "both", or "capview" (cap lifted, for previews)
deck_t = 72;       // thickness of the card stack: 100 cards, double sleeved
bay_t  = 26;       // token and dice bay
wall   = 3;        // thick enough that both the cap and the neck keep 1.3 mm or more
body_h = 82;
cap_h  = 42;       // clears the cards when seated
neck   = 22;
step   = 1.6;
course = 9;        // height of one row of stones

in_x  = card_w + 1.5;
out_x = in_x + 2 * wall;
out_y = wall + deck_t + wall + bay_t + wall;

// Grooves between stones, cut 0.6 mm into one face (2D, x along the face, y up).
module stones2d(w, h, offs = 0) {
    for (r = [1 : floor(h / course)]) translate([0, r * course - 0.4]) square([w, 0.8]);
    for (r = [0 : floor(h / course)], x = [0 : 18 : w + 18])
        translate([x + (r % 2) * 9 + offs, r * course]) square([0.8, course]);
}
module stone_faces(w, d, h) {
    // front and back
    for (y = [-0.01, d - 0.59]) translate([0, y, 0]) rotate([90, 0, 0]) mirror([0, 0, 1])
        linear_extrude(0.6) intersection() { square([w, h]); stones2d(w, h); }
    // left and right
    for (x = [-0.01, w - 0.59]) translate([x, 0, 0]) rotate([90, 0, 90])
        linear_extrude(0.6) intersection() { square([d, h]); stones2d(d, h, 4); }
}

module body() {
    difference() {
        union() {
            rbox([out_x, out_y, body_h - neck], 1);
            translate([step, step, 0]) rbox([out_x - 2 * step, out_y - 2 * step, body_h], 1);
        }
        translate([wall, wall, wall]) cube([in_x, deck_t, body_h]);
        translate([wall, 2 * wall + deck_t, wall]) rbox([in_x, bay_t, body_h], 2);
        translate([out_x / 2, wall + deck_t / 2, body_h]) rotate([90, 0, 0])
            cylinder(r = 16, h = deck_t + 2 * wall + 2, center = true, $fn = 64);
        // the gate: a tall opening with a flat lintel
        translate([out_x / 2 - 18, -1, wall + 9]) cube([36, wall + 2, 40]);
        // stone courses below the neck
        stone_faces(out_x, out_y, body_h - neck - 3);
    }
    // lintel stone over the gate
    translate([out_x / 2 - 23, -1.2, wall + 50]) cube([46, 1.4, 5]);
}

module cap() {
    crenel = 9;
    difference() {
        rbox([out_x, out_y, cap_h], 1);
        translate([step - fit, step - fit, -0.01])
            rbox([out_x - 2 * step + 2 * fit, out_y - 2 * step + 2 * fit, cap_h - wall], 1);
        // battlements: notches in the lower rim, on all four sides
        for (x = [crenel : 2 * crenel : out_x - crenel])
            for (y = [-1, out_y - wall]) translate([x, y, -0.01]) cube([crenel * 0.8, wall + 1, 7]);
        for (y = [crenel : 2 * crenel : out_y - crenel])
            for (x = [-1, out_x - wall]) translate([x, y, -0.01]) cube([wall + 1, crenel * 0.8, 7]);
        // top: a cracked boulder and the name
        translate([out_x / 2, out_y / 2 + 12, cap_h - 0.8]) linear_extrude(1) boulder2d();
        translate([out_x / 2, out_y / 2 - 30, cap_h - 0.8]) linear_extrude(1)
            text("TOPH", size = 11, font = font, halign = "center", valign = "center");
    }
}

module boulder2d() {
    difference() {
        offset(r = 1) polygon([[-22, -12], [-25, 4], [-14, 17], [3, 20], [19, 13], [25, -2], [16, -14], [-4, -17]]);
        offset(r = -2) polygon([[-22, -12], [-25, 4], [-14, 17], [3, 20], [19, 13], [25, -2], [16, -14], [-4, -17]]);
    }
    // crack
    polygon([[-3, 18], [1, 18], [-2, 6], [5, -2], [0, -16], [-3, -16], [1, -2], [-6, 6]]);
}

if (part == "body" || part == "both") body();
if (part == "cap")  translate([0, out_y, cap_h]) rotate([180, 0, 0]) cap();
if (part == "both") translate([0, 0, body_h - neck]) cap();
if (part == "capview") translate([0, 0, body_h - neck + 30]) cap();
