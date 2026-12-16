// 3. MANA PILLAR, tuned for a Bambu Lab P1S (0.4 mm nozzle).
// A floating-mana counter you turn like a stack of earthbent stones.
// A universal floating-mana counter for any deck: six stone rings turn on a pillar,
// one per mana type: white, blue, black, red, green and colourless.
// Each ring has 20 flat faces numbered 0 to 19.
//
// What makes it work:
//  - Click stops. The post has 20 grooves. Each ring has a springy arm in its bore
//    with a nub that drops into a groove, so every number stops square to the front,
//    under the arrow on the plinth and the arrow on the cap.
//  - The cap is keyed. A flat on the top of the post means the cap only fits facing
//    forward, and three small ribs in its socket crush slightly so it holds firmly.
//  - Ring edges are chamfered at 45 degrees, which hides elephant's foot on the
//    first layer and keeps the stack looking like separate stones.
//
// Print: plinth upright, rings flat, cap on its flat side. No supports.

include <common.scad>

part   = "both";    // "plinth", "ring", "cap", "fittest" or "both"
colors = ["W", "U", "B", "R", "G", "C"];   // top to bottom. Remove any you never need.
faces  = 20;
ring_h = 11;
ring_r = 26;        // centre to the middle of a face (faces are 8.2 mm wide)
post_d = 13;
plinth = 9;
gap    = 0.4;       // space between stacked rings
bore   = post_d + 0.5;   // 0.25 mm each side: turns freely on a P1S print
groove = 0.6;       // depth of the post's click grooves
cap_d  = post_d + 0.3;   // cap socket, before the crush ribs
key    = 1.2;       // depth of the flat on the post top
chamfer = 0.6;

a       = 360 / faces;
stack_h = len(colors) * (ring_h + gap);
post_h  = plinth + stack_h + 6;
col_x   = -(ring_r + 10);
corner  = ring_r / cos(a / 2);

module arrow2d(l = 6, w = 6) polygon([[-w / 2, 0], [w / 2, 0], [0, l]]);

// 2D outline of the post: grooves at every face position, all the way round
module post2d(grooves = true) {
    difference() {
        circle(d = post_d, $fn = 96);
        if (grooves) for (i = [0 : faces - 1]) rotate(-90 + i * a) translate([post_d / 2, 0])
            rotate(45) square(groove * sqrt(2), center = true);
    }
}

module plinth() {
    difference() {
        union() {
            rock([100, 86, plinth], seed = 14, k = 13, taper = 0.08);
            // post: grooved where the rings turn, plain and keyed above them
            linear_extrude(plinth + stack_h) post2d();
            translate([0, 0, plinth + stack_h - 0.01]) linear_extrude(post_h - plinth - stack_h + 0.01)
                difference() { post2d(false); translate([-post_d, post_d / 2 - key]) square([2 * post_d, post_d]); }
            // letter column
            translate([col_x - 5, -4, 0]) cube([10, 8, plinth + stack_h + 2]);
            // reading arrow on the plinth, pointing up at the front face of the stack
            translate([0, -corner - 6.4, plinth - 0.01]) linear_extrude(1.2) arrow2d(5, 7);
        }
        for (i = [0 : len(colors) - 1])
            translate([col_x, -4 - 0.01, plinth + (len(colors) - 1 - i) * (ring_h + gap) + ring_h / 2]) rotate([90, 0, 0])
                mirror([0, 0, 1]) linear_extrude(0.8) text(colors[i], size = 6, font = font, halign = "center", valign = "center");
        translate([col_x - 5.01, -4, 0]) rotate([90, 0, 90]) linear_extrude(0.6) strata2d(8, plinth + stack_h + 2, rows = 6, amp = 0.6);
    }
}

module ring2d() rotate(a / 2) circle(r = corner, $fn = faces);

module ring() {
    arm_start = 84;     // the slot that frees the arm starts here...
    arm_len   = 78;     // ...and runs this many degrees
    slot_r    = bore / 2 + 1.7;
    difference() {
        // chamfered 20-sided prism
        hull() {
            linear_extrude(0.01) offset(delta = -chamfer) ring2d();
            translate([0, 0, chamfer]) linear_extrude(ring_h - 2 * chamfer) ring2d();
            translate([0, 0, ring_h - 0.01]) linear_extrude(0.01) offset(delta = -chamfer) ring2d();
        }
        translate([0, 0, -1]) cylinder(d = bore, h = ring_h + 2, $fn = 96);
        // a groove down each corner so neighbouring numbers stay apart
        for (i = [0 : faces - 1]) rotate(a / 2 + i * a) translate([corner, 0, ring_h / 2])
            rotate(45) cube([1.2, 1.2, ring_h + 2], center = true);
        // the springy arm: an arc slot behind it, and a cut across its free end
        translate([0, 0, -1]) linear_extrude(ring_h + 2) {
            intersection() {
                difference() { circle(r = slot_r + 0.45, $fn = 96); circle(r = slot_r - 0.45, $fn = 96); }
                polygon([[0, 0], for (t = [arm_start : 6 : arm_start + arm_len]) 30 * [cos(t), sin(t)],
                         30 * [cos(arm_start + arm_len), sin(arm_start + arm_len)]]);
            }
            rotate(arm_start) translate([bore / 2 - 1, -0.4]) square([slot_r - bore / 2 + 1.45, 0.8]);
        }
    }
    // nub near the free end of the arm. It sits at 108 degrees, a whole number of faces
    // from the front, so when it drops into a groove a face stops square to the front.
    // Its tip stops 0.05 mm short of the groove bottom.
    intersection() {
        rotate(108) translate([post_d / 2 - groove + 0.05 + 0.7, 0, 0]) rotate(45)
            cube([0.7 * sqrt(2), 0.7 * sqrt(2), ring_h * 2], center = true);
        translate([0, 0, chamfer]) cylinder(r = bore / 2 + 0.1, h = ring_h - 2 * chamfer, $fn = 96);
    }
    // numbers raised on the faces
    for (i = [0 : faces - 1]) rotate(-90 + i * a) translate([ring_r - 0.01, 0, ring_h / 2])
        rotate([90, 0, 90]) linear_extrude(0.6)
            text(str(i), size = 5, font = font, halign = "center", valign = "center");
}

module cap() {
    difference() {
        rock([32, 30, 15], seed = 61, k = 9, taper = 0.4);
        // keyed socket: the flat on the post faces the back
        translate([0, 0, -0.01]) linear_extrude(6.2)
            difference() {
                difference() { circle(d = cap_d, $fn = 96); translate([-cap_d, cap_d / 2 - key + 0.15]) square([2 * cap_d, cap_d]); }
                // crush ribs, between the post's flat and its sides
                for (t = [-30, -150, -90]) rotate(t) translate([cap_d / 2 + 0.3, 0]) circle(d = 1.2, $fn = 16);   // 0.15 mm interference
            }
        // arrow on top pointing forward
        translate([0, -1, 15 - 0.8]) linear_extrude(1) rotate(180) arrow2d(5, 5);
    }
}

// Fit test: a short piece of grooved post with the keyed top. Prints in a few minutes.
// Slide one ring on to check the clicks, and press the cap on, before the long plinth.
module fittest() {
    cylinder(d = 30, h = 2, $fn = 64);
    linear_extrude(2 + ring_h + 1) post2d();
    translate([0, 0, 2 + ring_h + 1 - 0.01]) linear_extrude(6)
        difference() { post2d(false); translate([-post_d, post_d / 2 - key]) square([2 * post_d, post_d]); }
}

if (part == "plinth") plinth();
if (part == "fittest") fittest();
if (part == "ring") ring();
if (part == "cap") cap();
if (part == "both") {
    plinth();
    for (i = [0 : len(colors) - 1]) translate([0, 0, plinth + i * (ring_h + gap)]) rotate(i * 3 * a) ring();
    translate([0, 0, plinth + stack_h + 0.5]) cap();
}
