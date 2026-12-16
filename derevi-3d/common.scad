// Shared parts for the Derevi deck kit.
// All sizes in millimetres. Change these to match your sleeves.

card_w    = 69;   // sleeved card width  (66 x 91 single sleeve, ~69 x 94 double)
card_h    = 94;   // sleeved card height
fit       = 0.3;  // clearance between parts that slide or rotate
font      = "Liberation Sans:style=Bold";

// Derevi's bird: spread wings, head up. About 60 x 36 at s = 1.
module bird2d(s = 1) {
    scale(s) union() {
        wing();
        mirror([1, 0]) wing();
        hull() { translate([0, 2]) circle(4.5, $fn = 32); translate([0, -12]) circle(1.6, $fn = 16); }
        translate([0, 8.5]) circle(3.2, $fn = 32);
        translate([0, 11.5]) polygon([[-1.2, 0], [1.2, 0], [0, 3.2]]);       // beak
        polygon([[-4, -11], [4, -11], [5.5, -21], [0, -17], [-5.5, -21]]);   // tail
    }
    module wing()
        polygon([[-1, 2], [-31, 15], [-25, 9], [-29, 7], [-21, 4],
                 [-25, 1], [-15, -1.5], [-17, -4.5], [-4, -6]]);
}

// Bant colour pips: G, W, U. Recessed so you can paint or fill them.
module pip_row(d = 9, gap = 12, depth = 0.8) {
    for (i = [0 : 2]) translate([(i - 1) * gap, 0, -depth])
        difference() {
            cylinder(d = d, h = depth + 0.01, $fn = 48);
            translate([0, 0, -0.1]) linear_extrude(depth + 0.3)
                text(["G", "W", "U"][i], size = d * 0.5, font = font,
                     halign = "center", valign = "center");
        }
}

// Number dial: a disc that turns on a peg. Prints flat, numbers up, no supports.
// n numbers spaced round the edge, starting at `first`.
module dial(r = 18, n = 10, first = 0, h = 3, peg_d = 4.6, mark = -1) {
    difference() {
        union() {
            cylinder(r = r, h = h, $fn = 96);
            for (i = [0 : n - 1]) rotate(-i * 360 / n)
                translate([0, r - 4.2, h - 0.01])
                    linear_extrude(0.8)
                        text(str(first + i), size = (first + n > 10) ? 3.6 : 4.6,
                             font = font, halign = "center", valign = "center");
            // grip ridges on the rim
            for (i = [0 : 35]) rotate(i * 10) translate([r - 0.2, 0, 0]) cylinder(d = 1.4, h = h, $fn = 12);
        }
        // a ring notch marks one number (e.g. Scute Swarm's sixth land)
        if (mark >= 0) rotate(-(mark - first) * 360 / n)
            translate([0, r - 8.6, h - 0.6]) cylinder(d = 2.2, h = 1, $fn = 24);
        translate([0, 0, -0.1]) cylinder(d = peg_d + 2 * fit, h = h + 1, $fn = 32);
    }
}

// The peg a dial turns on, standing up from the part beneath it.
module dial_peg(peg_d = 4.6, h = 3.5) {
    cylinder(d = peg_d, h = h, $fn = 32);
    translate([0, 0, h]) cylinder(d1 = peg_d, d2 = peg_d - 1.2, h = 0.6, $fn = 32);
}
module dial_pointer(r = 18, h = 1) {
    translate([0, r + 1.5, 0]) linear_extrude(h) polygon([[-2.5, 2.5], [2.5, 2.5], [0, -1.5]]);
}

module rbox(size, r = 3) {
    hull() for (x = [r, size[0] - r], y = [r, size[1] - r])
        translate([x, y, 0]) cylinder(r = r, h = size[2], $fn = 32);
}
