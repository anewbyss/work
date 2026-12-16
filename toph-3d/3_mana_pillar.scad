// 3. MANA PILLAR: a floating-mana counter you turn like a stack of earthbent stones.
// Food Chain, Lotus Field, Treasure and Sol Ring can leave a lot of mana floating.
// Four stone rings turn on a pillar, one per mana type: white, red, green and colourless.
// Each ring has 20 flat faces numbered 0 to 19. Turn a ring until the amount faces you.
// The letter column beside the stack says which ring is which.
// A rock cap presses onto the top of the post to keep the rings on.
// Print the plinth upright, the rings flat and the cap on its flat side. No supports needed.

include <common.scad>

part   = "both";    // "plinth", "ring", "cap", or "both"
colors = ["W", "R", "G", "C"];
faces  = 20;
ring_h = 11;
ring_r = 24;        // distance from centre to the middle of a face
post_d = 13;
plinth = 9;
gap    = 0.4;       // space between stacked rings

stack_h = len(colors) * (ring_h + gap);
col_x   = -(ring_r + 9);

module plinth() {
    rock([84, 66, plinth], seed = 14, k = 13, taper = 0.08);
    // post
    cylinder(d = post_d, h = plinth + stack_h + 6, $fn = 64);
    // letter column: a thin standing slab of stone to the left of the stack
    difference() {
        translate([col_x - 5, -4, 0]) cube([10, 8, plinth + stack_h + 2]);
        for (i = [0 : len(colors) - 1])
            translate([col_x, -4 - 0.01, plinth + (len(colors) - 1 - i) * (ring_h + gap) + ring_h / 2]) rotate([90, 0, 0])
                mirror([0, 0, 1]) linear_extrude(0.8) text(colors[i], size = 6, font = font, halign = "center", valign = "center");
        // strata on the column's side
        translate([col_x - 5.01, -4, 0]) rotate([90, 0, 90]) linear_extrude(0.6) strata2d(8, plinth + stack_h + 2, rows = 6, amp = 0.6);
    }
}

module ring() {
    a = 360 / faces;
    difference() {
        // ring_r is to a flat face, so the corner radius is ring_r / cos(a / 2)
        rotate(a / 2) cylinder(r = ring_r / cos(a / 2), h = ring_h, $fn = faces);
        translate([0, 0, -1]) cylinder(d = post_d + 2 * fit + 0.2, h = ring_h + 2, $fn = 64);
        // a groove down each corner so neighbouring numbers stay apart
        for (i = [0 : faces - 1]) rotate(a / 2 + i * a) translate([ring_r / cos(a / 2), 0, -1])
            translate([0, 0, ring_h / 2 + 1]) rotate(45) cube([2, 2, ring_h + 2], center = true);
        // a groove round the top and bottom edge so stacked rings read as separate stones
        for (z = [-0.01, ring_h - 0.59]) translate([0, 0, z])
            difference() { cylinder(r = ring_r + 2, h = 0.6, $fn = 64); cylinder(r = ring_r - 0.8, h = 0.6, $fn = 64); }
    }
    // numbers raised on the faces, reading level when the ring lies on the stack
    for (i = [0 : faces - 1]) rotate(-90 + i * a) translate([ring_r - 0.01, 0, ring_h / 2])
        rotate([90, 0, 90]) linear_extrude(0.7)
            text(str(i), size = 4.6, font = font, halign = "center", valign = "center");
}

module cap() {
    difference() {
        rock([30, 28, 14], seed = 61, k = 9, taper = 0.4);
        translate([0, 0, -0.01]) cylinder(d = post_d + 0.15, h = 6.2, $fn = 64);   // press fit
    }
}

if (part == "plinth") plinth();
if (part == "ring") ring();
if (part == "cap") cap();
if (part == "both") {
    plinth();
    for (i = [0 : len(colors) - 1]) translate([0, 0, plinth + i * (ring_h + gap)]) rotate(i * 37) ring();
    translate([0, 0, plinth + stack_h + 0.5]) cap();
}
