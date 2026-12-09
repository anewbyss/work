import Foundation

// A page keeps its ink (PencilKit's own format) and the text it was last turned into.
struct Page: Identifiable, Codable, Equatable {
    var id = UUID()
    var drawing = Data()
    var text = ""
}

struct Notebook: Identifiable, Codable, Equatable {
    var id = UUID()
    var title: String
    var created = Date()
    var cover = 0
    var pages: [Page] = [Page()]
}

// Every notebook, kept in one file in the app's Documents folder on this device.
@MainActor
final class Store: ObservableObject {
    @Published var notebooks: [Notebook] = [] {
        didSet { if loaded { scheduleSave() } }
    }

    private var loaded = false
    private var pendingSave: Task<Void, Never>?
    private let file = URL.documentsDirectory.appending(path: "notebooks.json")

    init() {
        if let data = try? Data(contentsOf: file),
           let saved = try? JSONDecoder().decode([Notebook].self, from: data) {
            notebooks = saved
        }
        loaded = true
    }

    func add(title: String) -> Notebook {
        let book = Notebook(title: title, cover: notebooks.count % Theme.covers.count)
        notebooks.insert(book, at: 0)
        return book
    }

    func delete(_ book: Notebook) {
        notebooks.removeAll { $0.id == book.id }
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
