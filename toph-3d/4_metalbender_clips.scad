// 4. METALBENDER CLIPS: markers that slide onto a sleeved card when it changes type.
// You can tell them apart by shape alone:
//   LAND      a jagged slab of rock
//   ARTIFACT  a metal strip with a wave bent into its top edge, and rivets at both ends
// Ashaya makes your nontoken creatures Forests. Liquimetal Torque makes a permanent
// an artifact until end of turn. Lotus Cobra, Inventors' Fair and Urza's Saga all
// care what counts as a land or an artifact.
// Print standing up, as laid out: 6 LAND and 6 ARTIFACT. No supports needed.

include <common.scad>

part  = "set";     // "set", "land" or "artifact"
gap   = 0.9;       // card plus sleeve thickness. Use 0.7 for single sleeves.
arm   = 1.4;
len_  = 42;
grip  = 10;
tall  = 16;        // the tallest the outline reaches

depth = 2 * arm + gap;

module profile() {
    square([len_, arm]);
    translate([len_, 0]) square([arm, depth]);
    translate([len_ - grip, arm + gap]) square([grip + arm, arm]);
    translate([len_ - grip + 1.5, arm + gap - 0.25]) square([1.2, 0.3]);
}

// Outlines of the face, x along the clip, y up (becomes height when printed).
// The bottom edge stays flat: it sits on the print bed.
module rock_outline() polygon([[0, 0], [len_ + arm, 0],
                               [len_ + arm, 13], [37, 15.5], [31, 13.2], [24, 16], [15, 13.6], [8, 15], [2, 12.5]]);
module metal_outline() {
    polygon(concat([[0, 0], [len_ + arm, 0]],
                   [for (x = [len_ + arm : -1 : 0]) [x, 13 + 2 * sin(x * 17)]]));
}

module clip(kind) {
    intersection() {
        linear_extrude(tall + 2) profile();
        translate([0, depth + 1, 0]) rotate([90, 0, 0]) linear_extrude(depth + 2)
            if (kind == "land") rock_outline(); else metal_outline();
    }
    // face details, raised on the outer face
    translate([0, 0.01, 0]) rotate([90, 0, 0]) {
        if (kind == "land") {
            linear_extrude(0.7) translate([23, 7]) text("LAND", size = 5.6, font = font, halign = "center", valign = "center");
            // cracks
            linear_extrude(0.4) for (c = [[5, 4, 30], [37, 5, -25]]) translate([c[0], c[1]]) rotate(c[2]) square([0.7, 6]);
        } else {
            linear_extrude(0.7) translate([len_ / 2 + 0.5, 6.5])
                text("ARTIFACT", size = 4.2, font = font, halign = "center", valign = "center");
            // rivets
            for (x = [3.2, len_ - 2.5], z = [3, 9]) translate([x, z])
                cylinder(d1 = 2.4, d2 = 1.4, h = 0.9, $fn = 20);
        }
    }
}

if (part == "set") {
    for (i = [0 : 11]) translate([(i % 2) * (len_ + 8), floor(i / 2) * (depth + 7), 0])
        clip(i < 6 ? "land" : "artifact");
} else clip(part);
