// 2. SEISMIC STAND: commander stand and life counter in one.
// Toph stands on a rock outcrop in the middle. Around it, two stone rings spread
// out like the vibrations she reads through the ground: turn them to set your life.
//   inner ring  ones  0-9
//   outer ring  tens  0-90
// Read both numbers at the arrows on the front. Lifegain from Zuran Orb and
// Everybody Lives! is covered up to 99.
// Print the base flat, and each ring flat, numbers up. No supports needed.

include <common.scad>

part   = "both";    // "base", "ones", "tens", "both" or "cardview"
tilt   = 12;
slot_w = 1.8;
plate  = 4;         // base plate thickness
ring_h = 5;
hub_r  = 24;
r1     = 41;        // outer edge of the ones ring
r2     = 60;        // outer edge of the tens ring
base_r = 68;

module base() {
    difference() {
        union() {
            cylinder(r = base_r, h = plate, $fn = 120);
            // hub the inner ring turns on
            cylinder(r = hub_r, h = plate + ring_h + 1, $fn = 96);
            // rock outcrop on the hub, holding the card
            translate([0, 2, plate + ring_h + 0.5]) rock([44, 30, 16], seed = 8, k = 11, taper = 0.35);
            // rim arrow for the tens ring
            translate([0, -base_r + 1, plate - 0.01]) linear_extrude(ring_h + 1.5)
                polygon([[-3.5, 0], [3.5, 0], [0, base_r - r2 - 1.3]]);
        }
        translate([0, 2, plate + ring_h + 2]) rotate([-tilt, 0, 0])
            translate([-card_w / 2 - 0.5, -slot_w / 2, 0]) cube([card_w + 1, slot_w, 30]);
        // seismic ripples across the base plate, outside the rings
        translate([0, 0, plate - 0.6]) linear_extrude(1) ripples2d(r0 = r2 + 2.2, n = 1, w = 0.8);
    }
    // arrow on top of the hub, pointing at the ones ring
    translate([0, 0, plate + ring_h + 1 - 0.01]) linear_extrude(1.2)
        polygon([[-3.5, -hub_r + 7], [3.5, -hub_r + 7], [0, -hub_r + 0.4]]);
}

// A stone ring with numbers round it. The number at the front is read.
module ring(ri, ro, labels, seed) {
    n = len(labels);
    difference() {
        cylinder(r = ro, h = ring_h, $fn = 120);
        translate([0, 0, -1]) cylinder(r = ri, h = ring_h + 2, $fn = 120);
        // seismic grooves near both edges
        translate([0, 0, ring_h - 0.6]) linear_extrude(1) ripples2d(r0 = ri + 1.6, n = 1, w = 0.8);
        translate([0, 0, ring_h - 0.6]) linear_extrude(1) ripples2d(r0 = ro - 1.6, n = 1, w = 0.8);
        // grip notches on the outer edge, between the numbers
        for (i = [0 : n - 1]) rotate(-90 + (i + 0.5) * 360 / n) translate([ro, 0, -1]) cylinder(r = 1.6, h = ring_h + 2, $fn = 16);
    }
    for (i = [0 : n - 1]) rotate(-90 + i * 360 / n) translate([(ri + ro) / 2, 0, ring_h - 0.01])
        rotate(90) linear_extrude(0.8)
            text(labels[i], size = (ro - ri) * 0.42, font = font, halign = "center", valign = "center");
}
module ones() ring(hub_r + fit, r1, [for (i = [0 : 9]) str(i)], 1);
module tens() ring(r1 + fit, r2, [for (i = [0 : 9]) str(i * 10)], 2);

if (part == "base" || part == "both") base();
if (part == "ones") ones();
if (part == "tens") tens();
if (part == "both") { translate([0, 0, plate]) ones(); translate([0, 0, plate]) tens(); }
if (part == "cardview") translate([0, 2, plate + ring_h + 2]) rotate([-tilt, 0, 0])
    translate([-card_w / 2, -0.4, 0]) cube([card_w, 0.8, card_h]);
