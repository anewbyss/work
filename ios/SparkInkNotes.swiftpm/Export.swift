import UIKit
import PencilKit

// Turning a notebook into files to share: a PDF of the pages as written, and Markdown of the typed text
enum Export {
    static let pageSize = CGSize(width: 1024, height: 1366)   // iPad Pro 12.9" in points, portrait

    // Draws a page's paper into a Core Graphics context, origin at the top left (screen and PDF alike)
    static func drawPaper(_ paper: Paper, in rect: CGRect, _ ctx: CGContext) {
        ctx.setFillColor(UIColor(Theme.cream).cgColor)
        ctx.fill(rect)
        let rule = UIColor(Theme.rule)
        switch paper {
        case .ruled:
            ctx.setFillColor(rule.cgColor)
            var y: CGFloat = 96
            while y < rect.height { ctx.fill(CGRect(x: 0, y: y, width: rect.width, height: 1.5)); y += 44 }
            ctx.setFillColor(UIColor(Theme.margin).cgColor)
            ctx.fill(CGRect(x: 72, y: 0, width: 1.5, height: rect.height))
        case .grid:
            ctx.setFillColor(rule.withAlphaComponent(0.7).cgColor)
            var x: CGFloat = 0
            while x < rect.width { ctx.fill(CGRect(x: x, y: 0, width: 1, height: rect.height)); x += 32 }
            var y: CGFloat = 0
            while y < rect.height { ctx.fill(CGRect(x: 0, y: y, width: rect.width, height: 1)); y += 32 }
        case .dots:
            ctx.setFillColor(rule.cgColor)
            var y: CGFloat = 32
            while y < rect.height {
                var x: CGFloat = 32
                while x < rect.width { ctx.fillEllipse(in: CGRect(x: x - 1.5, y: y - 1.5, width: 3, height: 3)); x += 32 }
                y += 32
            }
        case .plain:
            break
        }
    }

    // One PDF sheet per page: paper and ink as you see them, scaled down if the writing runs wider than the sheet
    static func pdf(of book: Notebook) -> Data {
        let bounds = CGRect(origin: .zero, size: pageSize)
        return UIGraphicsPDFRenderer(bounds: bounds).pdfData { r in
            for page in book.pages {
                r.beginPage()
                drawPaper(page.paper, in: bounds, r.cgContext)
                guard let drawing = try? PKDrawing(data: page.drawing), !drawing.strokes.isEmpty else { continue }
                let area = drawing.bounds.union(CGRect(origin: .zero, size: CGSize(width: 1, height: 1)))
                let full = CGRect(x: 0, y: 0, width: max(area.maxX, pageSize.width), height: max(area.maxY, pageSize.height))
                let k = min(pageSize.width / full.width, pageSize.height / full.height)
                var ink = UIImage()
                UITraitCollection(userInterfaceStyle: .light).performAsCurrent { ink = drawing.image(from: full, scale: 2) }
                ink.draw(in: CGRect(x: 0, y: 0, width: full.width * k, height: full.height * k))
            }
        }
    }

    // The kept text of each page, as Markdown with the notebook's title on top
    static func markdown(of book: Notebook) -> String {
        var out = "# \(book.title)\n"
        for (n, page) in book.pages.enumerated() where !page.text.isEmpty {
            if book.pages.count > 1 { out += "\n## Page \(n + 1)\n" }
            out += "\n" + page.text.trimmingCharacters(in: .whitespacesAndNewlines) + "\n"
        }
        return out
    }

    // Writes a file to share into the temporary folder, named after the notebook
    static func file(_ data: Data, name: String, ext: String) -> URL? {
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/\\:?%*|\"<>")).joined(separator: "-")
        let url = URL.temporaryDirectory.appending(path: "\(safe.isEmpty ? "Notebook" : safe).\(ext)")
        do { try data.write(to: url, options: .atomic); return url } catch { return nil }
    }
}
