import SwiftUI
import PencilKit
import CoreText

// Checks the app on this iPad with known answers: the reader, ink, unsure words, saving, export and
// Apple Intelligence. Run it from the shelf (Self-test) or by asking Siri. "Copy report" gives the details.
@MainActor
enum SelfTest {
    struct Check: Identifiable {
        let id = UUID()
        var name: String
        var passed: Bool?        // nil: skipped (not possible on this iPad)
        var detail: String
    }

    static let phrase = "Pick up milk and eggs on Friday"
    static let second = "Call Sam about the budget"

    // Which part to check; Shortcuts can run one part at a time
    enum Part: String, CaseIterable {
        case all, reader, ink, order, unsure, saving, export, ai
    }

    static func run(_ part: Part = .all) async -> [Check] {
        let all = part == .all
        var out: [Check] = []
        if all || part == .reader {
            out.append(await readFont("Printed text", .systemFont(ofSize: 44), need: 0.9))
            for (name, font) in [("Handwriting font: Noteworthy", "Noteworthy-Bold"), ("Handwriting font: Bradley Hand", "BradleyHandITCTT-Bold"),
                                 ("Handwriting font: Marker Felt", "MarkerFelt-Thin"), ("Joined-up font: Snell Roundhand", "SnellRoundhand")] {
                if let f = UIFont(name: font, size: 48) { out.append(await readFont(name, f, need: 0.7)) }
                else { out.append(Check(name: name, passed: nil, detail: "font not on this iPad")) }
            }
        }
        if all || part == .ink { out.append(await readInk()) }
        if all || part == .order { out.append(await readingOrder()) }
        if all || part == .unsure { out.append(unsureWords()); out.append(doubledWords()) }
        if all || part == .saving { out.append(savedNotebooks()) }
        if all || part == .export { out.append(exports()) }
        if all || part == .ai { out.append(await appleIntelligence()) }
        return out
    }

    static func summary(_ checks: [Check]) -> String {
        let ran = checks.filter { $0.passed != nil }
        let failed = ran.filter { $0.passed == false }
        var s = "\(ran.count - failed.count) of \(ran.count) checks passed."
        if !failed.isEmpty { s += " Failed: " + failed.map(\.name).joined(separator: ", ") + "." }
        return s
    }

    static func report(_ checks: [Check]) -> String {
        let device = UIDevice.current
        var lines = ["SparkInk Notes self-test, build \(BuildInfo.stamp)", "\(device.model), \(device.systemName) \(device.systemVersion)", summary(checks), ""]
        for c in checks {
            let mark = c.passed == nil ? "SKIP" : (c.passed! ? "PASS" : "FAIL")
            lines.append("\(mark)  \(c.name): \(c.detail)")
        }
        return lines.joined(separator: "\n")
    }

    // How alike two texts are, 0...1, ignoring case and spacing
    static func likeness(_ a: String, _ b: String) -> Double {
        let x = Array(a.lowercased().filter { !$0.isWhitespace }), y = Array(b.lowercased().filter { !$0.isWhitespace })
        if x.isEmpty && y.isEmpty { return 1 }
        var row = Array(0...y.count)
        for i in 1...max(x.count, 1) where !x.isEmpty {
            var prev = row[0]; row[0] = i
            for j in 1...max(y.count, 1) where !y.isEmpty {
                let keep = row[j]
                row[j] = min(row[j] + 1, row[j - 1] + 1, prev + (x[i - 1] == y[j - 1] ? 0 : 1))
                prev = keep
            }
        }
        return 1 - Double(row[y.count]) / Double(max(x.count, y.count))
    }

    // Text drawn dark on white, like a page
    static func picture(_ lines: [String], font: UIFont, size: CGSize = CGSize(width: 1400, height: 420)) -> CGImage? {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            for (n, line) in lines.enumerated() {
                (line as NSString).draw(at: CGPoint(x: 60, y: 60 + CGFloat(n) * font.lineHeight * 1.8),
                                        withAttributes: [.font: font, .foregroundColor: UIColor.black])
            }
        }.cgImage
    }

    static func readFont(_ name: String, _ font: UIFont, need: Double) async -> Check {
        guard let img = picture([phrase], font: font) else { return Check(name: name, passed: false, detail: "could not draw the text") }
        do {
            let got = try await Reader.readText(img)
            let k = likeness(got, phrase)
            return Check(name: name, passed: k >= need, detail: "read “\(got)” (\(Int(k * 100))% alike, needs \(Int(need * 100))%)")
        } catch { return Check(name: name, passed: false, detail: error.localizedDescription) }
    }

    // Real PencilKit ink, made from the outlines of letters, through the same path as a written page
    static func readInk() async -> Check {
        let drawing = inkDrawing(of: second, size: 64)
        guard let img = Reader.picture(of: drawing) else { return Check(name: "Ink on a page", passed: false, detail: "page picture was empty") }
        do {
            let got = try await Reader.readText(img)
            let k = likeness(got, second)
            return Check(name: "Ink on a page", passed: k >= 0.6, detail: "\(drawing.strokes.count) strokes, read “\(got)” (\(Int(k * 100))% alike)")
        } catch { return Check(name: "Ink on a page", passed: false, detail: error.localizedDescription) }
    }

    static func inkDrawing(of text: String, size: CGFloat) -> PKDrawing {
        let font = CTFontCreateWithName("Helvetica-Bold" as CFString, size, nil)
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [.font: font]))
        var strokes: [PKStroke] = []
        let ink = PKInk(.pen, color: .black)
        for run in (CTLineGetGlyphRuns(line) as? [CTRun]) ?? [] {
            let n = CTRunGetGlyphCount(run)
            var glyphs = [CGGlyph](repeating: 0, count: n), at = [CGPoint](repeating: .zero, count: n)
            CTRunGetGlyphs(run, CFRange(location: 0, length: n), &glyphs)
            CTRunGetPositions(run, CFRange(location: 0, length: n), &at)
            for i in 0..<n {
                guard let path = CTFontCreatePathForGlyph(font, glyphs[i], nil) else { continue }
                // font outlines point up; a page points down
                var flip = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: 100 + at[i].x, ty: 160)
                guard let placed = path.copy(using: &flip) else { continue }
                for points in outline(placed) where points.count > 1 {
                    let pts = points.enumerated().map { j, p in
                        PKStrokePoint(location: p, timeOffset: Double(j) * 0.01, size: CGSize(width: 3, height: 3),
                                      opacity: 1, force: 1, azimuth: 0, altitude: .pi / 2)
                    }
                    strokes.append(PKStroke(ink: ink, path: PKStrokePath(controlPoints: pts, creationDate: Date())))
                }
            }
        }
        return PKDrawing(strokes: strokes)
    }

    // A glyph outline as lists of points, one list per closed shape
    static func outline(_ path: CGPath) -> [[CGPoint]] {
        var shapes: [[CGPoint]] = [], cur: [CGPoint] = []
        path.applyWithBlock { el in
            let e = el.pointee
            switch e.type {
            case .moveToPoint:
                if !cur.isEmpty { shapes.append(cur) }
                cur = [e.points[0]]
            case .addLineToPoint: cur.append(e.points[0])
            case .addQuadCurveToPoint:
                let a = cur.last ?? e.points[1]
                for t in stride(from: 0.25, through: 1.0, by: 0.25) {
                    let u = 1 - t
                    cur.append(CGPoint(x: u * u * a.x + 2 * u * t * e.points[0].x + t * t * e.points[1].x,
                                       y: u * u * a.y + 2 * u * t * e.points[0].y + t * t * e.points[1].y))
                }
            case .addCurveToPoint:
                let a = cur.last ?? e.points[2]
                for t in stride(from: 0.2, through: 1.0, by: 0.2) {
                    let u = 1 - t
                    cur.append(CGPoint(x: u*u*u*a.x + 3*u*u*t*e.points[0].x + 3*u*t*t*e.points[1].x + t*t*t*e.points[2].x,
                                       y: u*u*u*a.y + 3*u*u*t*e.points[0].y + 3*u*t*t*e.points[1].y + t*t*t*e.points[2].y))
                }
            case .closeSubpath:
                if let first = cur.first { cur.append(first) }
                shapes.append(cur); cur = []
            @unknown default: break
            }
        }
        if !cur.isEmpty { shapes.append(cur) }
        return shapes
    }

    static func readingOrder() async -> Check {
        guard let img = picture([phrase, second], font: .systemFont(ofSize: 44)) else { return Check(name: "Reading order", passed: false, detail: "could not draw") }
        let got = (try? await Reader.readText(img)) ?? ""
        let lines = got.split(separator: "\n").map(String.init)
        let ok = lines.count == 2 && likeness(lines[0], phrase) > 0.8 && likeness(lines[1], second) > 0.8
        return Check(name: "Reading order", passed: ok, detail: "lines: " + lines.map { "“\($0)”" }.joined(separator: ", "))
    }

    // The logic for unsure words, with made-up reader output
    static func unsureWords() -> Check {
        let line = Reader.Line(text: "Pick up mllk today", confidence: 0.6, box: .zero, others: ["Pick up milk today", "Pick up mill today"])
        let u = Reader.unsure(in: line)
        guard u.count == 1, u[0].word == "mllk", u[0].options == ["milk", "mill"] else {
            return Check(name: "Unsure words", passed: false, detail: "found \(u.map { "\($0.word)→\($0.options)" })")
        }
        let fixed = Reader.replace(u[0], with: "milk", in: "Notes\nPick up mllk today")
        let weak = Reader.unsure(in: Reader.Line(text: "Pro Socal", confidence: 0.2, box: .zero, others: ["ProSocial"]))
        let ok = fixed == "Notes\nPick up milk today" && weak.count == 1
        return Check(name: "Unsure words", passed: ok, detail: ok ? "found “mllk” (milk, mill) and fixed it" : "fixed to “\(fixed)”, weak line gave \(weak.count)")
    }

    // The same writing read twice (a whole line and a piece of it, boxes on top of each other) comes out once
    static func doubledWords() -> Check {
        let whole = Reader.Line(text: "Pick up milk and eggs", confidence: 0.9, box: CGRect(x: 0.1, y: 0.5, width: 0.6, height: 0.1))
        let piece = Reader.Line(text: "milk and eggs", confidence: 0.5, box: CGRect(x: 0.35, y: 0.5, width: 0.35, height: 0.1))
        let below = Reader.Line(text: "Call Sam Sam", confidence: 0.9, box: CGRect(x: 0.1, y: 0.3, width: 0.5, height: 0.1))
        let got = Reader.text(of: Reader.order(Reader.dedupe([piece, whole, below])))
        let ok = got == "Pick up milk and eggs\nCall Sam" && Reader.collapseRepeats("I had had enough") == "I had had enough"
        return Check(name: "Doubled words", passed: ok, detail: "read “\(got.replacingOccurrences(of: "\n", with: " / "))”")
    }

    // Saving and loading, including notebooks saved by the first version of the app
    static func savedNotebooks() -> Check {
        let file = URL.temporaryDirectory.appending(path: "selftest-\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: file) }
        let old = #"[{"id":"\#(UUID().uuidString)","title":"Old","created":0,"cover":1,"pages":[{"id":"\#(UUID().uuidString)","drawing":"","text":"hello"}]}]"#
        do {
            try Data(old.utf8).write(to: file)
            let a = Store(file: file)
            guard a.notebooks.first?.pages.first?.text == "hello", a.notebooks.first?.pages.first?.paper == .ruled else {
                return Check(name: "Saved notebooks", passed: false, detail: "first-version notebooks did not load")
            }
            a.notebooks[0].pages.append(Page(paper: .dots))
            a.saveNow()
            let b = Store(file: file)
            let ok = b.notebooks.first?.pages.count == 2 && b.notebooks.first?.pages.last?.paper == .dots
            return Check(name: "Saved notebooks", passed: ok, detail: ok ? "old notebooks load; paper is kept" : "a new page did not survive saving")
        } catch { return Check(name: "Saved notebooks", passed: false, detail: error.localizedDescription) }
    }

    static func exports() -> Check {
        var book = Notebook(title: "Test notes")
        book.pages[0].drawing = inkDrawing(of: "Hi", size: 40).dataRepresentation()
        book.pages[0].text = "Hi there"
        book.pages.append(Page(paper: .grid))
        let pdf = Export.pdf(of: book)
        let md = Export.markdown(of: book)
        let ok = pdf.starts(with: Data("%PDF".utf8)) && pdf.count > 1000 && md.hasPrefix("# Test notes") && md.contains("Hi there")
        return Check(name: "Export", passed: ok, detail: "PDF \(pdf.count / 1024) KB, Markdown \(md.count) characters")
    }

    static func appleIntelligence() async -> Check {
        if let why = Tidy.unavailableReason { return Check(name: "Apple Intelligence fix", passed: nil, detail: why) }
        do {
            let got = try await Tidy.fix("Pick up mlik and egs on Firday")
            let ok = got.lowercased().contains("milk") && got.lowercased().contains("friday")
            return Check(name: "Apple Intelligence fix", passed: ok, detail: "fixed to “\(got)”")
        } catch { return Check(name: "Apple Intelligence fix", passed: false, detail: error.localizedDescription) }
    }
}

// The self-test screen: run it, see what passed, copy the report to send
struct SelfTestView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var checks: [SelfTest.Check] = []
    @State private var running = false
    @State private var copied = false

    var body: some View {
        NavigationStack {
            List {
                if !checks.isEmpty {
                    Section { Text(SelfTest.summary(checks)).font(.headline) }
                }
                Section {
                    ForEach(checks) { c in
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: c.passed == nil ? "minus.circle" : (c.passed! ? "checkmark.circle.fill" : "xmark.octagon.fill"))
                                .foregroundStyle(c.passed == nil ? Color.secondary : (c.passed! ? Color.green : Theme.pink))
                                .font(.title3)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(c.name).font(.headline)
                                Text(c.detail).font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            .overlay { if running { ReadingBadge(label: "Testing…") } }
            .navigationTitle("Self-test")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItemGroup(placement: .confirmationAction) {
                    Button(copied ? "Copied" : "Copy report") { UIPasteboard.general.string = SelfTest.report(checks); copied = true }
                        .disabled(checks.isEmpty)
                    Button("Run again") { run() }.disabled(running)
                }
            }
            .task { run() }
        }
    }

    private func run() {
        running = true
        copied = false
        Task {
            checks = await SelfTest.run()
            running = false
        }
    }
}
