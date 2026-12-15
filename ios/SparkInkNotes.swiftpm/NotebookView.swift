import SwiftUI
import PencilKit

// One notebook: write on its pages, turn a page or the whole notebook into text, share it
@MainActor
struct NotebookView: View {
    @Binding var book: Notebook
    @State private var index = 0
    @State private var result: ReadResult?
    @State private var busy = false
    @State private var sharing: SharedFile?
    @AppStorage("fingerDraws") private var fingerDraws = false

    private var pageCount: Int { book.pages.count }
    private var page: Page { book.pages[safe: index] }

    private var drawing: Binding<PKDrawing> {
        Binding(
            get: { (try? PKDrawing(data: book.pages[safe: index].drawing)) ?? PKDrawing() },
            set: {
                guard book.pages.indices.contains(index) else { return }
                book.pages[index].drawing = $0.strokes.isEmpty ? Data() : $0.dataRepresentation()
                book.pages[index].edited = Date()
            }
        )
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                PaperView(paper: page.paper)
                CanvasView(pageID: page.id, drawing: drawing, fingerDraws: fingerDraws)
                if page.drawing.isEmpty {
                    Text(fingerDraws ? "Write here with Apple Pencil or your finger" : "Write here with Apple Pencil")
                        .font(.title3)
                        .foregroundStyle(Theme.navy.opacity(0.35))
                        .allowsHitTesting(false)
                }
            }
            .overlay { if busy { ReadingBadge() } }
            pageBar
        }
        .navigationTitle(book.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                // plain system buttons: the top bar draws its own button shapes (glass on iPadOS 26),
                // so a style of our own here would show as a button inside a button
                Button { fingerDraws.toggle() } label: {
                    Label(fingerDraws ? "Finger draws: on" : "Finger draws: off",
                          systemImage: fingerDraws ? "hand.point.up.left.fill" : "hand.point.up.left")
                }
                .accessibilityHint("When off, only Apple Pencil writes and your hand can rest on the page")
                shareMenu
                Menu {
                    Button("Convert this page", systemImage: "doc.text") { readPage() }
                    Button("Convert the whole notebook", systemImage: "books.vertical") { readNotebook() }
                } label: {
                    Label("Convert", systemImage: "bolt.fill")
                } primaryAction: { readPage() }
                .labelStyle(.titleAndIcon)
                .disabled(busy)
                .accessibilityHint("Tap to convert this page. Hold for the whole notebook.")
            }
        }
        .sheet(item: $result) { r in
            let save: ((String) -> Void)? = r.page.map { id in { text in keep(text, on: id) } }
            ReadView(result: r, onSave: save)
        }
        .sheet(item: $sharing) { f in ShareSheet(items: [f.url]) }
        .onChange(of: book.id) { _, _ in index = 0 }
    }

    private var shareMenu: some View {
        Menu {
            Button("PDF of the pages", systemImage: "doc.richtext") {
                sharing = Export.file(Export.pdf(of: book), name: book.title, ext: "pdf").map(SharedFile.init)
            }
            Button("Markdown of the typed text", systemImage: "text.alignleft") {
                sharing = Export.file(Data(Export.markdown(of: book).utf8), name: book.title, ext: "md").map(SharedFile.init)
            }
            .disabled(book.keptText.isEmpty)
            Button("Copy the typed text", systemImage: "doc.on.doc") { UIPasteboard.general.string = book.keptText }
                .disabled(book.keptText.isEmpty)
        } label: { Label("Share notebook", systemImage: "square.and.arrow.up") }
    }

    private var pageBar: some View {
        HStack(spacing: 16) {
            Button { index -= 1 } label: { Image(systemName: "chevron.left") }
                .disabled(index == 0)
                .accessibilityLabel("Previous page")
            Text("Page \(index + 1) of \(pageCount)")
                .font(.headline)
                .monospacedDigit()
            Button { index += 1 } label: { Image(systemName: "chevron.right") }
                .disabled(index >= pageCount - 1)
                .accessibilityLabel("Next page")
            Spacer()
            Menu {
                Picker("Paper", selection: paperBinding) {
                    ForEach(Paper.allCases) { Text($0.name).tag($0) }
                }
                Divider()
                Button("Duplicate page", systemImage: "plus.square.on.square") { duplicatePage() }
                Button("Move page earlier", systemImage: "arrow.up") { movePage(by: -1) }.disabled(index == 0)
                Button("Move page later", systemImage: "arrow.down") { movePage(by: 1) }.disabled(index >= pageCount - 1)
                if pageCount > 1 {
                    Divider()
                    Button("Delete page", systemImage: "trash", role: .destructive) { deletePage() }
                }
            } label: { Label("Page", systemImage: "doc.badge.ellipsis") }
            Button { addPage() } label: { Label("New page", systemImage: "plus") }
                .buttonStyle(ChunkyButtonStyle(fill: .white))
        }
        .font(.title3)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.bar)
    }

    private var paperBinding: Binding<Paper> {
        Binding(get: { page.paper }, set: { if book.pages.indices.contains(index) { book.pages[index].paper = $0 } })
    }

    // a new page uses the same paper as the one you're on
    private func addPage() {
        book.pages.insert(Page(paper: page.paper), at: index + 1)
        index += 1
    }

    private func duplicatePage() {
        var copy = page
        copy.id = UUID()
        copy.edited = Date()
        book.pages.insert(copy, at: index + 1)
        index += 1
    }

    private func movePage(by step: Int) {
        let to = index + step
        guard book.pages.indices.contains(index), book.pages.indices.contains(to) else { return }
        book.pages.swapAt(index, to)
        index = to
    }

    private func deletePage() {
        guard pageCount > 1 else { return }
        book.pages.remove(at: index)
        index = min(index, book.pages.count - 1)
    }

    private func keep(_ text: String, on page: UUID) {
        if let i = book.pages.firstIndex(where: { $0.id == page }) { book.pages[i].text = text }
    }

    private func readPage() {
        guard book.pages.indices.contains(index) else { return }
        let page = book.pages[index]
        guard let drawing = try? PKDrawing(data: page.drawing), let picture = Reader.picture(of: drawing) else {
            result = ReadResult(title: "Page \(index + 1)", text: "", page: page.id)
            return
        }
        busy = true
        let n = index
        Task {
            defer { busy = false }
            let r = (try? await Reader.reading(picture)) ?? Reader.Reading(text: "", unsure: [])
            result = ReadResult(title: "Page \(n + 1)", text: r.text, page: page.id, unsure: r.unsure)
        }
    }

    private func readNotebook() {
        busy = true
        Task {
            defer { busy = false }
            var parts: [String] = []
            var unsure: [Reader.Unsure] = []
            for (n, page) in book.pages.enumerated() {
                guard let drawing = try? PKDrawing(data: page.drawing), let picture = Reader.picture(of: drawing),
                      let r = try? await Reader.reading(picture), !r.text.isEmpty else { continue }
                parts.append("Page \(n + 1)\n\(r.text)")
                unsure += r.unsure
            }
            result = ReadResult(title: book.title, text: parts.joined(separator: "\n\n"), unsure: unsure)
        }
    }
}

extension Array where Element == Page {
    // the page at i, or a blank one while the list is changing
    subscript(safe i: Int) -> Page { indices.contains(i) ? self[i] : Page() }
}

struct SharedFile: Identifiable {
    let id = UUID()
    let url: URL
    init(_ url: URL) { self.url = url }
}

// The iPad's share sheet, for files (PDF, Markdown)
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}
