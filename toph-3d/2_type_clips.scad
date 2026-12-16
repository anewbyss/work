// 2. TYPE CLIPS: markers that slide onto a sleeved card to show it has changed type.
// In this deck permanents keep picking up extra types: Ashaya makes your nontoken
// creatures Forests, Liquimetal Torque turns a permanent into an artifact until end of
// turn, and Mycosynth Lattice makes everything an artifact.
// Clip a card and the whole table can see that it now counts as a land or an
// artifact for Lotus Cobra, landfall, Inventors' Fair, Urza's Saga and the rest.
// Print standing up, as laid out (one set: 6 LAND, 4 ARTIFACT, 2 blank). No supports.

include <common.scad>

part  = "set";     // "set" (the full print plate), "land", "artifact" or "blank"
gap   = 0.9;       // card plus sleeve thickness. Tighten to 0.7 for single sleeves.
arm   = 1.4;       // wall thickness
len_  = 40;        // length of the face
grip  = 10;        // how far the back arm reaches over the card
tall  = 12;        // width of the clip, printed as its height

module profile() {
    // face
    square([len_, arm]);
    // spine at the closed end
    translate([len_, 0]) square([arm, 2 * arm + gap]);
    // back arm, with a small nub that presses on the sleeve
    translate([len_ - grip, arm + gap]) square([grip + arm, arm]);
    translate([len_ - grip + 1.5, arm + gap - 0.25]) square([1.2, 0.3]);
}

module mountain2d() polygon([[0, 0], [4, 6.5], [5.8, 4], [8.5, 8], [13, 0]]);
module gear2d() difference() {
    union() { circle(3.2, $fn = 24); for (a = [0 : 45 : 315]) rotate(a) translate([3.6, 0]) square([1.8, 1.6], center = true); }
    circle(1.5, $fn = 16);
}

module clip(kind) {
    linear_extrude(tall) profile();
    if (kind != "blank")
        // raised label on the outer face (the face toward you on the table)
        translate([0, 0.01, 0]) rotate([90, 0, 0]) linear_extrude(0.7) {
            translate([3, tall / 2 - (kind == "land" ? 4 : 0)])
                if (kind == "land") mountain2d(); else translate([3.5, 0]) gear2d();
            translate([kind == "land" ? 27 : 12.5, tall / 2])
                text(kind == "land" ? "LAND" : "ARTIFACT", size = kind == "land" ? 5.6 : 4.4,
                     font = font, halign = kind == "land" ? "center" : "left", valign = "center");
        }
}

if (part == "set") {
    kinds = ["land", "land", "land", "land", "land", "land",
             "artifact", "artifact", "artifact", "artifact", "blank", "blank"];
    for (i = [0 : len(kinds) - 1])
        translate([(i % 2) * (len_ + 8), floor(i / 2) * (2 * arm + gap + 6), 0]) clip(kinds[i]);
} else clip(part);
