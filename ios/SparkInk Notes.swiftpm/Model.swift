import Foundation

// The paper behind the ink, chosen per page
enum Paper: String, Codable, CaseIterable, Identifiable {
    case ruled, grid, dots, plain
    var id: String { rawValue }
    var name: String {
        switch self {
        case .ruled: "Ruled"
        case .grid: "Squared"
        case .dots: "Dotted"
        case .plain: "Plain"
        }
    }
}

// A page keeps its ink (PencilKit's own format) and the text it was last turned into.
struct Page: Identifiable, Codable, Equatable {
    var id = UUID()
    var drawing = Data()
    var text = ""
    var paper = Paper.ruled
    var edited = Date()

    init(paper: Paper = .ruled) { self.paper = paper }

    // pages saved by the first version have no paper or edit time: read them with defaults
    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(UUID.self, forKey: .id) ?? UUID()
        drawing = try c.decodeIfPresent(Data.self, forKey: .drawing) ?? Data()
        text = try c.decodeIfPresent(String.self, forKey: .text) ?? ""
        paper = (try? c.decodeIfPresent(Paper.self, forKey: .paper)) ?? .ruled
        edited = try c.decodeIfPresent(Date.self, forKey: .edited) ?? .distantPast
    }
}

struct Notebook: Identifiable, Codable, Equatable {
    var id = UUID()
    var title: String
    var created = Date()
    var cover = 0
    var pages: [Page] = [Page()]

    var edited: Date { pages.map(\.edited).max() ?? created }
    var hasInk: Bool { pages.contains { !$0.drawing.isEmpty } }

    // everything kept as text, page by page
    var keptText: String {
        pages.enumerated().compactMap { n, p in
            p.text.isEmpty ? nil : (pages.count > 1 ? "Page \(n + 1)\n\(p.text)" : p.text)
        }.joined(separator: "\n\n")
    }

    func matches(_ query: String) -> Bool {
        let q = query.trimmingCharacters(in: .whitespaces)
        if q.isEmpty { return true }
        return title.localizedCaseInsensitiveContains(q) || pages.contains { $0.text.localizedCaseInsensitiveContains(q) }
    }
}

// Every notebook, kept in one file in the app's Documents folder on this device.
// One shared store, so Siri and Shortcuts see the same notebooks as the screen.
@MainActor
final class Store: ObservableObject {
    static let shared = Store()

    @Published var notebooks: [Notebook] = [] {
        didSet { if loaded { scheduleSave() } }
    }

    private var loaded = false
    private var pendingSave: Task<Void, Never>?
    private let file: URL

    init(file: URL = URL.documentsDirectory.appending(path: "notebooks.json")) {
        self.file = file
        if let data = try? Data(contentsOf: file),
           let saved = try? JSONDecoder().decode([Notebook].self, from: data) {
            notebooks = saved
        }
        loaded = true
    }

    @discardableResult
    func add(title: String) -> Notebook {
        let book = Notebook(title: title, cover: notebooks.count % Theme.covers.count)
        notebooks.insert(book, at: 0)
        return book
    }

    func delete(_ book: Notebook) {
        notebooks.removeAll { $0.id == book.id }
    }

    func duplicate(_ book: Notebook) {
        var copy = book
        copy.id = UUID()
        copy.title = book.title + " copy"
        copy.created = Date()
        copy.pages = book.pages.map { var p = $0; p.id = UUID(); return p }
        if let i = notebooks.firstIndex(where: { $0.id == book.id }) { notebooks.insert(copy, at: i + 1) } else { notebooks.insert(copy, at: 0) }
    }

    // The page written on most recently, for "convert my last page"
    func lastPage() -> (book: Int, page: Int)? {
        var best: (Int, Int, Date)?
        for (b, book) in notebooks.enumerated() {
            for (p, page) in book.pages.enumerated() where !page.drawing.isEmpty {
                if best == nil || page.edited > best!.2 { best = (b, p, page.edited) }
            }
        }
        return best.map { ($0.0, $0.1) }
    }

    // Writing happens stroke by stroke: save a moment after the last change, not on every stroke
    private func scheduleSave() {
        pendingSave?.cancel()
        pendingSave = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(600))
            guard !Task.isCancelled else { return }
            self?.saveNow()
        }
    }

    func saveNow() {
        guard let data = try? JSONEncoder().encode(notebooks) else { return }
        try? data.write(to: file, options: .atomic)
    }
}
