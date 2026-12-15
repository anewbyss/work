import SwiftUI
import PhotosUI

// The shelf of notebooks, and reading a photo, a screenshot or a scanned page
@MainActor
struct LibraryView: View {
    @EnvironmentObject private var store: Store
    @State private var path: [UUID] = []
    @State private var renaming: Notebook?
    @State private var newTitle = ""
    @State private var photo: PhotosPickerItem?
    @State private var scanning = false
    @State private var result: ReadResult?
    @State private var busy = false
    @State private var problem: String?
    @State private var query = ""
    @State private var testing = false

    private var shown: [Notebook] { store.notebooks.filter { $0.matches(query) } }

    private let columns = [GridItem(.adaptive(minimum: 170), spacing: 20)]

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    header
                    LazyVGrid(columns: columns, spacing: 24) {
                        if query.isEmpty {
                            Button { newNotebook() } label: { NewCover() }
                                .buttonStyle(.plain)
                                .accessibilityLabel("New notebook")
                        }
                        ForEach(shown) { book in
                            NavigationLink(value: book.id) { Cover(book: book, query: query) }
                                .buttonStyle(.plain)
                                .contextMenu {
                                    Button("Rename", systemImage: "pencil") { newTitle = book.title; renaming = book }
                                    Button("Duplicate", systemImage: "plus.square.on.square") { store.duplicate(book) }
                                    Button("Delete", systemImage: "trash", role: .destructive) { store.delete(book) }
                                }
                        }
                    }
                    if !query.isEmpty && shown.isEmpty {
                        ContentUnavailableView.search(text: query)
                    }
                }
                .padding(24)
            }
            .background(Theme.cream.ignoresSafeArea())
            .navigationTitle("SparkInk Notes")
            .searchable(text: $query, prompt: "Search titles and typed text")
            .navigationDestination(for: UUID.self) { id in
                if let i = store.notebooks.firstIndex(where: { $0.id == id }) {
                    NotebookView(book: $store.notebooks[i])
                }
            }
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    PhotosPicker(selection: $photo, matching: .images) {
                        Label("Read a photo or screenshot", systemImage: "photo")
                    }
                    if ScannerView.isAvailable {
                        Button { scanning = true } label: { Label("Scan pages", systemImage: "doc.viewfinder") }
                    }
                    Button { testing = true } label: { Label("Self-test", systemImage: "checklist") }
                }
            }
            .sheet(isPresented: $testing) { SelfTestView() }
            .overlay { if busy { ReadingBadge() } }
            .onChange(of: photo) { _, item in if let item { readPhoto(item) } }
            .sheet(isPresented: $scanning) {
                ScannerView { pages in scanning = false; readScans(pages) } onCancel: { scanning = false }
                    .ignoresSafeArea()
            }
            .sheet(item: $result) { r in ReadView(result: r, onSave: nil) }
            .alert("Rename notebook", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
                TextField("Title", text: $newTitle)
                Button("Save") {
                    if let book = renaming, let i = store.notebooks.firstIndex(where: { $0.id == book.id }) {
                        let t = newTitle.trimmingCharacters(in: .whitespaces)
                        if !t.isEmpty { store.notebooks[i].title = t }
                    }
                    renaming = nil
                }
                Button("Cancel", role: .cancel) { renaming = nil }
            }
            .alert("Could not read that", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
                Button("OK", role: .cancel) { problem = nil }
            } message: { Text(problem ?? "") }
        }
    }

    private var header: some View {
        HStack(spacing: 14) {
            Image(systemName: "bolt.fill")
                .font(.system(size: 30, weight: .bold))
                .foregroundStyle(Theme.navy)
                .frame(width: 60, height: 60)
                .background(Theme.yellow, in: Circle())
                .overlay(Circle().stroke(Theme.navy, lineWidth: 2))
            VStack(alignment: .leading, spacing: 2) {
                Text("Write with Apple Pencil, then turn it into text.")
                    .font(.title3.weight(.semibold))
                Text("Reading happens on this iPad: free, private and offline.")
                    .foregroundStyle(.secondary)
                Text("Build \(BuildInfo.stamp)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .foregroundStyle(Theme.navy)
        }
    }

    private func newNotebook() {
        let book = store.add(title: "Notebook \(store.notebooks.count + 1)")
        path.append(book.id)
    }

    private func readPhoto(_ item: PhotosPickerItem) {
        busy = true
        Task {
            defer { busy = false; photo = nil }
            do {
                guard let data = try await item.loadTransferable(type: Data.self),
                      let image = UIImage(data: data), let cg = Reader.upright(image) else {
                    problem = "That picture could not be opened."
                    return
                }
                let r = try await Reader.reading(cg)
                result = ReadResult(title: "From your photo", text: r.text.isEmpty ? "No writing found in this picture." : r.text, unsure: r.unsure)
            } catch {
                problem = error.localizedDescription
            }
        }
    }

    private func readScans(_ pages: [UIImage]) {
        guard !pages.isEmpty else { return }
        busy = true
        Task {
            defer { busy = false }
            var parts: [String] = []
            var unsure: [Reader.Unsure] = []
            for (n, page) in pages.enumerated() {
                guard let cg = Reader.upright(page), let r = try? await Reader.reading(cg) else { continue }
                parts.append(pages.count > 1 ? "Page \(n + 1)\n\(r.text)" : r.text)
                unsure += r.unsure
            }
            result = ReadResult(title: "From your scan", text: parts.joined(separator: "\n\n"), unsure: unsure)
        }
    }
}

struct ReadResult: Identifiable {
    let id = UUID()
    var title: String
    var text: String
    var page: UUID? = nil   // set when the text came from one page, so it can be kept with it
    var unsure: [Reader.Unsure] = []
}

struct Cover: View {
    let book: Notebook
    var query = ""

    // where the search word turns up in the typed text, for a hint on the cover
    private var snippet: String? {
        guard !query.isEmpty else { return nil }
        for p in book.pages {
            if let r = p.text.range(of: query, options: .caseInsensitive) {
                let from = p.text.index(r.lowerBound, offsetBy: -20, limitedBy: p.text.startIndex) ?? p.text.startIndex
                let to = p.text.index(r.upperBound, offsetBy: 40, limitedBy: p.text.endIndex) ?? p.text.endIndex
                return "…" + p.text[from..<to].replacingOccurrences(of: "\n", with: " ") + "…"
            }
        }
        return nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Spacer()
            Text(book.title)
                .font(.headline)
                .lineLimit(2)
            if let snippet {
                Text(snippet).font(.footnote).lineLimit(3)
            }
            Text(book.pages.count == 1 ? "1 page" : "\(book.pages.count) pages")
                .font(.subheadline)
                .opacity(0.7)
        }
        .foregroundStyle(Theme.navy)
        .padding(16)
        .frame(maxWidth: .infinity, minHeight: 200, alignment: .leading)
        .background(Theme.covers[book.cover % Theme.covers.count], in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Theme.navy, lineWidth: 2))
        .shadow(color: .black.opacity(0.9), radius: 0, x: 4, y: 4)
    }
}

struct NewCover: View {
    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: "plus").font(.system(size: 34, weight: .bold))
            Text("New notebook").font(.headline)
        }
        .foregroundStyle(Theme.navy)
        .frame(maxWidth: .infinity, minHeight: 200)
        .background(.white, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Theme.navy, style: StrokeStyle(lineWidth: 2, dash: [8, 6])))
    }
}

struct ReadingBadge: View {
    var label = "Reading…"
    var body: some View {
        HStack(spacing: 10) {
            ProgressView()
            Text(label).font(.headline)
        }
        .foregroundStyle(Theme.navy)
        .padding(.horizontal, 20)
        .padding(.vertical, 14)
        .background(Theme.yellow, in: Capsule())
        .overlay(Capsule().stroke(Theme.navy, lineWidth: 2))
    }
}
