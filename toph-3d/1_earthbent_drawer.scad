// 1. EARTHBENT DRAWER: a deck box that opens like a block of stone pushed out of a cliff.
// The deck lies flat in a drawer that slides out of a shell cut with wavy rock strata.
// A bare footprint with seismic ripples marks the top, for the earthbender who
// sees through her feet. The drawer has a second bay for tokens and dice.
// Print the shell standing on its closed end, and the drawer standing on its
// stone face. Both come out of these files already turned that way. No supports needed.

include <common.scad>

part   = "both";    // "shell", "drawer", "both", or "open" (drawer pulled out, for previews)
deck_t = 72;        // height of the card stack lying flat: 100 cards, double sleeved
bay    = 30;        // token bay, in front of the deck
dw     = 2;         // drawer walls
sw     = 2.6;       // shell walls
slide  = 0.5;       // gap between drawer and shell

in_w  = card_w + 1.5;
in_l  = card_h + 1.5;
dr    = [in_w + 2 * dw, dw + bay + dw + in_l + dw, deck_t + 1 + dw];   // drawer outside
sh    = [dr[0] + 2 * (slide + sw), dr[1] + slide + sw, dr[2] + 2 * (slide + sw)];
face  = 4;          // drawer front plate, covers the shell opening

module drawer() {
    difference() {
        union() {
            cube(dr);
            // front plate, flush with the shell outside
            translate([-(slide + sw), -face, -(slide + sw)]) cube([sh[0], face, sh[2]]);
        }
        translate([dw, dw, dw]) cube([in_w, bay, dr[2]]);
        translate([dw, 2 * dw + bay, dw]) cube([in_w, in_l, dr[2]]);
        // thumb scoop so the deck lifts out
        translate([dr[0] / 2, 2 * dw + bay + in_l / 2, dr[2]]) rotate([0, 90, 0])
            cylinder(r = 18, h = dr[0] + 2, center = true, $fn = 64);
        // pull: a crack in the stone face you hook a finger into
        translate([dr[0] / 2, -face - 0.01, dr[2] / 2 + 6]) rotate([-90, 0, 0])
            linear_extrude(3) offset(r = 1.2) polygon([[-14, 0], [-6, 4], [0, -1], [7, 3], [14, -1], [7, 1], [0, -4], [-6, 1]]);
        // strata on the face plate
        translate([-(slide + sw), -face - 0.01, -(slide + sw)]) rotate([90, 0, 0]) mirror([0, 0, 1])
            linear_extrude(0.6) strata2d(sh[0], sh[2], rows = 8, seed = 9);
    }
}

module shell() {
    o = [-(slide + sw), 0, -(slide + sw)];
    difference() {
        translate(o) cube(sh);
        translate([-slide, -0.01, -slide]) cube([dr[0] + 2 * slide, dr[1] + slide + 0.01, dr[2] + 2 * slide]);
        // strata on both sides
        for (x = [o[0] - 0.01, o[0] + sh[0] - 0.59]) translate([x, 0, o[2]]) rotate([90, 0, 90])
            linear_extrude(0.6) strata2d(sh[1], sh[2], rows = 8, seed = x > 0 ? 5 : 7);
        // footprint and ripples on top
        translate([dr[0] / 2, sh[1] * 0.55, o[2] + sh[2] - 0.7]) linear_extrude(1) {
            translate([-5, -14]) footprint2d(1.25);
            ripples2d(r0 = 26, n = 3, gap = 6, w = 1.1);
        }
        // back: a finger hole to push the drawer out
        translate([dr[0] / 2, sh[1] - sw - 1, dr[2] / 2]) rotate([-90, 0, 0]) cylinder(d = 16, h = sw + 2, $fn = 48);
    }
}

if (part == "both" || part == "open") shell();
if (part == "both") drawer();
if (part == "open") translate([0, -55, 0]) drawer();
// print orientations
if (part == "shell")  translate([0, 0, sh[1]]) rotate([-90, 0, 0]) shell();
if (part == "drawer") translate([0, 0, face]) rotate([90, 0, 0]) drawer();
