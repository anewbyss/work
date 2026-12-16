// 3. TOKEN QUARRY: a card file for the deck's five kinds of token.
// Each slot holds a stack of one kind of token card. Beside each slot, a pocket
// takes a 16 mm die to count that kind when the pile gets large.
//   TREASURE   Tireless Provisioner, Treasure Vault
//   FOOD       Tireless Provisioner
//   INSECT     Scute Swarm
//   ELEMENTAL  Titania, Protector of Argoth
//   CONSTRUCT  Urza's Saga
// Labels run up the outside wall next to each slot. Print upright. No supports.

include <common.scad>

kinds  = ["TREASURE", "FOOD", "INSECT", "ELEMENTAL", "CONSTRUCT"];
slot   = 17.4;     // each slot holds about 25 sleeved token cards
div    = 1.6;
wall   = 2.4;
h      = 58;       // the cards stand about 38 mm above the rim
div_h  = 46;
die    = 16.6;
ledge  = 24;

in_x  = card_w + 1.5;
pitch = slot + div;
out_y = 2 * wall + len(kinds) * slot + (len(kinds) - 1) * div;
out_x = wall + in_x + wall + ledge;
function yc(i) = wall + i * pitch + slot / 2;

difference() {
    rbox([out_x, out_y, h], 2);
    // card slots, separated by lower dividers
    for (i = [0 : len(kinds) - 1]) translate([wall, wall + i * pitch, wall]) cube([in_x, slot, h]);
    translate([wall, wall, div_h]) cube([in_x, out_y - 2 * wall, h]);
    // thumb scoop down the middle of the dividers
    translate([wall + in_x / 2, out_y / 2, div_h]) rotate([90, 0, 0])
        cylinder(r = 14, h = out_y - 2 * wall, center = true, $fn = 64);
    // die pockets
    for (i = [0 : len(kinds) - 1])
        translate([out_x - ledge / 2 - 1, yc(i), h - 10]) linear_extrude(11) offset(r = 1) square(die - 2, center = true);
    // labels running up the outer wall
    for (i = [0 : len(kinds) - 1])
        multmatrix([[0, 0, 1, out_x - 0.6], [0, -1, 0, yc(i)], [1, 0, 0, 5], [0, 0, 0, 1]]) linear_extrude(1)
            text(kinds[i], size = 4.6, font = font, halign = "left", valign = "center");
    // stone courses on the front and back walls
    for (y = [-0.01, out_y - 0.59], r = [1 : 5])
        translate([0, y, r * 9.5]) cube([out_x, 0.6, 0.8]);
}
