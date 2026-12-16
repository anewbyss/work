// 3. FLICKER GATE: a place for blinked cards, and a loop counter.
// The deck exiles its own creatures and brings them back: Soulherder at the end step,
// Cloudshift, Restoration Angel, Felidar Guardian. Put an exiled card in the well
// under the gate so nobody forgets it is coming back.
// The two dials (tens and ones) count up to 99: loops of Restoration Angel and
// Felidar Guardian, Soulherder's counters, Soul Warden life, and so on.
// Print the tray upright as modelled (the gate's pointed arch needs no supports)
// and the dials flat.

include <common.scad>

part   = "both";    // "tray", "dial", "both", or "dialview" (dials in place, for previews)
base_h = 6;
pocket = 3.5;       // how deep the card well is
dial_r = 15;
gate_h = 80;
gate_t = 4;

well   = [card_w + 1.5, card_h + 1.5];
front  = 44;                          // strip in front of the well, for the dials
tray_x = 4 + well[0] + 4;
tray_y = front + well[1] + 4 + gate_t;
dials  = [[tray_x / 2 - 18, 23], [tray_x / 2 + 18, 23]];

module tray() {
    difference() {
        rbox([tray_x, tray_y, base_h], 4);
        translate([4, front, base_h - pocket]) rbox([well[0], well[1], pocket + 1], 2);
        // notch to slide a card out
        translate([tray_x / 2, front, base_h]) scale([1, 0.6, 1]) cylinder(r = 12, h = 10, center = true, $fn = 48);
        translate([tray_x / 2, front + well[1] / 2 + 6, base_h - pocket - 0.6]) linear_extrude(1)
            text("EXILED", size = 10, font = font, halign = "center", valign = "center");
        translate([tray_x / 2, front + well[1] / 2 - 8, base_h - pocket - 0.6]) linear_extrude(1)
            text("returns at end step", size = 4.2, font = font, halign = "center", valign = "center");
        for (i = [0 : 1]) translate([dials[i][0], 4, base_h - 0.6]) linear_extrude(1)
            text(["TENS", "ONES"][i], size = 3.4, font = font, halign = "center", valign = "center");
    }
    for (d = dials) translate([d[0], d[1], base_h]) { dial_peg(); dial_pointer(dial_r); }
    gate();
}

module gate() {
    translate([0, tray_y - gate_t, 0]) difference() {
        union() {
            cube([tray_x, gate_t, base_h + 8]);
            translate([4, 0, 0]) hull() {
                cube([tray_x - 8, gate_t, base_h + 50]);
                translate([tray_x / 2 - 4, 0, gate_h]) rotate([-90, 0, 0]) cylinder(r = 3, h = gate_t, $fn = 32);
            }
        }
        // pointed arch through the gate
        translate([tray_x / 2, -1, base_h + 5]) rotate([-90, 0, 0])
            linear_extrude(gate_t + 2) mirror([0, 1]) arch2d(34, 34);
    }
    // Derevi's bird over the arch, on the face toward the player
    translate([tray_x / 2, tray_y - gate_t + 0.01, base_h + 53]) rotate([90, 0, 0])
        linear_extrude(1) bird2d(0.55);
}

module arch2d(w, h) {
    intersection() {
        translate([-w / 2, 0]) square([w, h]);
        union() {
            translate([-w / 2, 0]) square([w, h - w * 0.75]);
            translate([0, h - w * 0.75]) intersection() {
                translate([-w / 2 + w * 0.8, 0]) circle(r = w * 0.8, $fn = 96);
                translate([ w / 2 - w * 0.8, 0]) circle(r = w * 0.8, $fn = 96);
            }
        }
    }
}

if (part == "tray" || part == "both") tray();
if (part == "dial") dial(dial_r, n = 10, first = 0);
if (part == "both") for (d = dials) translate([d[0], d[1], base_h + 0.4]) dial(dial_r, n = 10, first = 0);
if (part == "dialview") for (d = dials) translate([d[0], d[1], base_h + 0.4]) dial(dial_r, n = 10, first = 0);
