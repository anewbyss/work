import SwiftUI
import PencilKit

// One notebook: write on its pages, turn a page or the whole notebook into text
@MainActor
struct NotebookView: View {
    @Binding var book: Notebook
    @State private var index = 0
    @State private var result: ReadResult?
    @State private var busy = false
    @AppStorage("fingerDraws") private var fingerDraws = false

    private var pageCount: Int { book.pages.count }

    private var drawing: Binding<PKDrawing> {
        Binding(
            get: { (try? PKDrawing(data: book.pages[safe: index].drawing)) ?? PKDrawing() },
            set: { if book.pages.indices.contains(index) { book.pages[index].drawing = $0.dataRepresentation() } }
        )
    }

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                RuledPaper()
                CanvasView(pageID: book.pages[safe: index].id, drawing: drawing, fingerDraws: fingerDraws)
                if book.pages[safe: index].drawing.isEmpty {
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
                Toggle(isOn: $fingerDraws) { Label("Draw with finger", systemImage: "hand.point.up.left") }
                    .toggleStyle(.button)
                    .accessibilityHint("When off, only Apple Pencil writes and your hand can rest on the page")
                Button { readNotebook() } label: { Label("Convert notebook", systemImage: "books.vertical") }
                    .disabled(busy)
                Button { readPage() } label: { Label("Convert page", systemImage: "bolt.fill") }
                    .buttonStyle(ChunkyButtonStyle())
                    .disabled(busy)
            }
        }
        .sheet(item: $result) { r in
            if let page = r.page {
                ReadView(title: r.title, text: r.text, onSave: { text in keep(text, on: page) })
            } else {
                ReadView(title: r.title, text: r.text, onSave: nil)
            }
        }
        .onChange(of: book.id) { _, _ in index = 0 }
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
            if pageCount > 1 {
                Button(role: .destructive) { deletePage() } label: { Label("Delete page", systemImage: "trash") }
            }
            Button { addPage() } label: { Label("New page", systemImage: "plus") }
                .buttonStyle(ChunkyButtonStyle(fill: .white))
        }
        .font(.title3)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(.bar)
    }

    private func addPage() {
        book.pages.insert(Page(), at: index + 1)
        index += 1
    }

    private func deletePage() {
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
        Task {
            defer { busy = false }
            let text = (try? await Reader.readText(picture)) ?? ""
            result = ReadResult(title: "Page \(index + 1)", text: text, page: page.id)
        }
    }

    private func readNotebook() {
        busy = true
        Task {
            defer { busy = false }
            var parts: [String] = []
            for (n, page) in book.pages.enumerated() {
                guard let drawing = try? PKDrawing(data: page.drawing), let picture = Reader.picture(of: drawing),
                      let text = try? await Reader.readText(picture), !text.isEmpty else { continue }
                parts.append("Page \(n + 1)\n\(text)")
            }
            result = ReadResult(title: book.title, text: parts.joined(separator: "\n\n"))
        }
    }
}

extension Array where Element == Page {
    // the page at i, or a blank one while the list is changing
    subscript(safe i: Int) -> Page { indices.contains(i) ? self[i] : Page() }
}
