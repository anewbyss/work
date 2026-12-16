// 2. SCUTE HIVE: token tray for Scute Swarm and the rest of the deck's tokens.
// Left: a well for a stack of Insect token cards.
// Right: seven honeycomb cells, each takes a 16 mm die (one die per pile of tokens).
// Above the cells: a land-count dial. Scute Swarm makes copies of itself once you control
// six or more lands, so the 6 has a dot and the tray marks it.
// Print the tray and the dial flat, open side up. No supports needed.

include <common.scad>

part   = "both";    // "tray", "dial", "both", or "dialview" (dials in place, for previews)
die    = 16.4;      // die size plus clearance
base_h = 14;
floor_ = 1.6;
dial_r = 17;

cell_r = die / 2 / cos(30) + 0.2;   // hexagon radius that fits the die across its flats
pitch  = 2 * cell_r * cos(30) + 2;  // cell spacing, leaves a 2 mm wall
well   = [card_w + 1.5, card_h + 1.5];

tray_x = 4 + well[0] + 6 + 3 * pitch + 4;
tray_y = 4 + well[1] + 4;
cx     = 4 + well[0] + 6 + 1.5 * pitch;   // centre of the honeycomb
cy     = 30;
dial_c = [cx, tray_y - dial_r - 7];

module tray() {
    difference() {
        rbox([tray_x, tray_y, base_h], 5);
        translate([4, 4, floor_]) rbox([well[0], well[1], base_h], 2);
        // thumb notch to lift the token stack
        translate([4 + well[0] / 2, 2, base_h]) rotate([-90, 0, 0]) cylinder(r = 11, h = 10, $fn = 48);
        for (p = hex7()) translate([cx + p[0], cy + p[1], floor_])
            rotate(30) cylinder(r = cell_r, h = base_h, $fn = 6);
        translate([4 + well[0] / 2, 4 + well[1] / 2, floor_ - 0.6]) linear_extrude(1) bird2d(0.7);
    }
    translate([dial_c[0], dial_c[1], base_h]) {
        dial_peg();
        dial_pointer(dial_r);
    }
}

function hex7() = concat([[0, 0]],
    [for (a = [0 : 60 : 300]) [pitch * cos(a), pitch * sin(a)]]);

if (part == "tray" || part == "both") tray();
if (part == "dial") dial(dial_r, n = 12, first = 1, mark = 6);
if (part == "both") translate([dial_c[0], dial_c[1], base_h + 0.4]) dial(dial_r, n = 12, first = 1, mark = 6);
if (part == "dialview") translate([dial_c[0], dial_c[1], base_h + 0.4]) dial(dial_r, n = 12, first = 1, mark = 6);
