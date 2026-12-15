import UIKit
import Vision
import PencilKit

// Reads handwriting with Apple's own text recognition (Vision), on this device: free, private, offline.
enum Reader {
    struct Line {
        var text: String
        var confidence: Float
        var box: CGRect   // Vision's normalised box: 0...1, origin at the bottom left
        var others: [String] = []   // Vision's next-best readings of the same line
    }

    // A word the reader was not sure of, with what else it might be
    struct Unsure: Identifiable, Hashable {
        let id = UUID()
        var word: String
        var options: [String]
        var line: String
    }

    // What was read, and the words worth checking
    struct Reading {
        var text: String
        var unsure: [Unsure]
    }

    // Reads a picture and returns its lines in reading order: top to bottom, and left to right on the same row
    static func read(_ image: CGImage) async throws -> [Line] {
        try await Task.detached(priority: .userInitiated) {
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = true
            request.automaticallyDetectsLanguage = true
            try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
            let lines = (request.results ?? []).compactMap { obs -> Line? in
                let top = obs.topCandidates(3)
                guard let best = top.first else { return nil }
                return Line(text: best.string, confidence: best.confidence, box: obs.boundingBox,
                            others: top.dropFirst().map(\.string))
            }
            return Reader.order(Reader.dedupe(lines))
        }.value
    }

    // Vision sometimes reads the same writing twice: a whole line, and again a piece of it, in boxes on top of
    // each other. Keep the fuller reading and drop the piece, so words don't come out doubled.
    static func dedupe(_ lines: [Line]) -> [Line] {
        let fullestFirst = lines.sorted { $0.text.count != $1.text.count ? $0.text.count > $1.text.count : $0.confidence > $1.confidence }
        var kept: [Line] = []
        for var line in fullestFirst {
            line.text = collapseRepeats(line.text)
            let words = Set(wordsOf(line.text))
            let doubled = kept.contains { k in
                let shared = k.box.intersection(line.box)
                guard !shared.isNull, !words.isEmpty else { return false }
                let smaller = min(k.box.width * k.box.height, line.box.width * line.box.height)
                guard smaller > 0, shared.width * shared.height / smaller > 0.5 else { return false }
                return Double(words.intersection(wordsOf(k.text)).count) / Double(words.count) >= 0.6
            }
            if !doubled { kept.append(line) }
        }
        return kept
    }

    static func wordsOf(_ s: String) -> [String] {
        s.lowercased().split { !$0.isLetter && !$0.isNumber }.map(String.init)
    }

    // "Pick up milk Pick up milk" → "Pick up milk"; "milk milk" → "milk". Short words that are often
    // doubled on purpose ("had had", "that that") are left alone.
    static func collapseRepeats(_ s: String) -> String {
        var w = s.split(separator: " ").map(String.init)
        let key = { (x: String) in x.lowercased().filter { $0.isLetter || $0.isNumber } }
        var i = 0
        while i < w.count {
            var removed = false
            for n in stride(from: (w.count - i) / 2, through: 1, by: -1) {
                let a = w[i..<i + n].map(key), b = w[i + n..<i + 2 * n].map(key)
                guard a == b, a.joined().count >= 3 else { continue }
                if n == 1 && ["had", "that", "is", "do", "so", "very", "bye", "no"].contains(a[0]) { continue }
                w.removeSubrange(i..<i + n)   // drop the first copy, so punctuation after the second stays
                removed = true
                break
            }
            if !removed { i += 1 }
        }
        return w.joined(separator: " ")
    }

    static func order(_ lines: [Line]) -> [Line] {
        let sorted = lines.sorted { $0.box.midY > $1.box.midY }
        var rows: [[Line]] = []
        for line in sorted {
            if let last = rows.last?.first, abs(last.box.midY - line.box.midY) < min(last.box.height, line.box.height) * 0.5 {
                rows[rows.count - 1].append(line)
            } else {
                rows.append([line])
            }
        }
        return rows.flatMap { $0.sorted { $0.box.minX < $1.box.minX } }
    }

    // Lines as text; a wide gap above a line starts a new paragraph
    static func text(of lines: [Line]) -> String {
        var out: [String] = []
        var previous: Line?
        for line in lines {
            if let p = previous, p.box.minY - line.box.maxY > p.box.height * 1.2 { out.append("") }
            out.append(line.text)
            previous = line
        }
        return out.joined(separator: "\n")
    }

    static func readText(_ image: CGImage) async throws -> String {
        text(of: try await read(image))
    }

    static func reading(_ image: CGImage) async throws -> Reading {
        let lines = try await read(image)
        return Reading(text: text(of: lines), unsure: lines.flatMap(unsure(in:)))
    }

    // Words where Vision's readings of a line disagree. Where the readings split words differently,
    // and the line itself is a weak read, the whole line is offered for checking.
    static func unsure(in line: Line) -> [Unsure] {
        let words = line.text.split(separator: " ").map(String.init)
        var out: [Unsure] = []
        let same = line.others.map { $0.split(separator: " ").map(String.init) }.filter { $0.count == words.count }
        for (i, w) in words.enumerated() {
            var options: [String] = []
            for o in same where o[i] != w && !options.contains(o[i]) { options.append(o[i]) }
            if !options.isEmpty { out.append(Unsure(word: w, options: options, line: line.text)) }
        }
        if out.isEmpty && line.confidence < 0.4 && !line.others.isEmpty {
            out.append(Unsure(word: line.text, options: Array(line.others.prefix(2)), line: line.text))
        }
        return out
    }

    // Swaps one unsure word for the chosen one, in its own line only
    static func replace(_ u: Unsure, with choice: String, in text: String) -> String {
        var lines = text.components(separatedBy: "\n")
        guard let at = lines.firstIndex(of: u.line) ?? lines.firstIndex(where: { $0.contains(u.word) }) else { return text }
        if let r = lines[at].range(of: u.word) { lines[at].replaceSubrange(r, with: choice) }
        return lines.joined(separator: "\n")
    }

    // A page's ink as a picture to read: dark ink on white (also in dark mode), with a margin around the writing
    static func picture(of drawing: PKDrawing) -> CGImage? {
        guard !drawing.strokes.isEmpty else { return nil }
        let area = drawing.bounds.insetBy(dx: -24, dy: -24)
        var ink = UIImage()
        UITraitCollection(userInterfaceStyle: .light).performAsCurrent {
            ink = drawing.image(from: area, scale: 2)
        }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        format.opaque = true
        let image = UIGraphicsImageRenderer(size: area.size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: area.size))
            ink.draw(at: .zero)
        }
        return image.cgImage
    }

    // A photo or screenshot, drawn upright (photos carry their rotation separately), at most 4000 px on a side
    static func upright(_ image: UIImage) -> CGImage? {
        let longest = max(image.size.width, image.size.height)
        let k = longest > 4000 ? 4000 / longest : 1
        let size = CGSize(width: image.size.width * k, height: image.size.height * k)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            UIColor.white.setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            image.draw(in: CGRect(origin: .zero, size: size))
        }.cgImage
    }
}
