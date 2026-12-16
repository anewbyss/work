// Shared parts for the Toph deck kit.
// All sizes in millimetres. Change these to match your sleeves.

card_w    = 69;   // sleeved card width  (66 x 91 single sleeve, ~69 x 94 double)
card_h    = 94;   // sleeved card height
fit       = 0.3;  // clearance between parts that slide or rotate
font      = "Liberation Sans:style=Bold";

// Number dial: a disc that turns on a peg. Prints flat, numbers up, no supports.
// n numbers spaced round the edge, starting at `first`.
module dial(r = 18, n = 10, first = 0, h = 3, peg_d = 4.6, mark = -1, labels = []) {
    difference() {
        union() {
            cylinder(r = r, h = h, $fn = 96);
            for (i = [0 : n - 1]) rotate(-i * 360 / n)
                translate([0, r - 4.2, h - 0.01])
                    linear_extrude(0.8)
                        text(len(labels) ? labels[i] : str(first + i),
                             size = len(labels) ? 4.2 : (first + n > 10) ? 3.6 : 4.6,
                             font = font, halign = "center", valign = "center");
            // grip ridges on the rim
            for (i = [0 : 35]) rotate(i * 10) translate([r - 0.2, 0, 0]) cylinder(d = 1.4, h = h, $fn = 12);
        }
        // a dot marks one number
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

// A rough, faceted stone: the hull of jittered points round an ellipse.
// Same seed, same stone.
module rock(size = [40, 30, 20], seed = 1, k = 9, taper = 0.3) {
    j = rands(0.86, 1.0, 3 * k, seed);
    a = rands(0, 360 / k * 0.6, 3 * k, seed + 7);
    hull() for (layer = [0 : 2], i = [0 : k - 1]) {
        t = i * 360 / k + a[layer * k + i];
        f = j[layer * k + i] * [1, 1 - taper * 0.3, 1 - taper][layer];
        translate([cos(t) * size[0] / 2 * f, sin(t) * size[1] / 2 * f, [0, 0.55, 1][layer] * size[2] - (layer == 2 ? 0.01 : 0)])
            cube(0.02, center = true);
    }
}

// A bare footprint (left foot, toes up), about 14 x 30 at s = 1.
module footprint2d(s = 1) scale(s) {
    hull() { translate([0, 4]) scale([1, 1.35]) circle(5.5, $fn = 40); translate([0.8, -9]) circle(4.2, $fn = 32); }
    for (t = [[-3.6, 15.5, 2.3], [0.4, 16.8, 1.8], [3.6, 16, 1.6], [6, 14, 1.35], [7.6, 11.2, 1.15]])
        translate([t[0], t[1]]) circle(t[2], $fn = 20);
}

// Seismic ripples: thin concentric rings out from a point.
module ripples2d(r0 = 10, n = 4, gap = 6, w = 0.9) {
    for (i = [0 : n - 1]) difference() {
        circle(r0 + i * gap + w / 2, $fn = 96);
        circle(r0 + i * gap - w / 2, $fn = 96);
    }
}

// Wavy rock strata: grooves to cut into a face that is w long and h high.
module strata2d(w, h, rows = 7, amp = 1.6, seed = 3) {
    ph = rands(0, 360, rows, seed);
    for (r = [1 : rows - 1]) {
        y = r * h / rows;
        polygon(concat(
            [for (x = [-2 : 2 : w + 2]) [x, y + amp * sin(x * 9 + ph[r]) + amp * 0.5 * sin(x * 23 + ph[r] * 2)]],
            [for (x = [w + 2 : -2 : -2]) [x, y + 0.9 + amp * sin(x * 9 + ph[r]) + amp * 0.5 * sin(x * 23 + ph[r] * 2)]]));
    }
}
