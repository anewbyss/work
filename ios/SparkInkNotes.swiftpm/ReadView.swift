import SwiftUI

// What was read: check the unsure words, fix the rest, then copy, share or keep it with the page
@MainActor
struct ReadView: View {
    let title: String
    @State var text: String
    @State private var unsure: [Reader.Unsure]
    var onSave: ((String) -> Void)?
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false
    @State private var fixing = false
    @State private var fixProblem: String?
    @State private var beforeFix: String?

    init(result: ReadResult, onSave: ((String) -> Void)?) {
        self.title = result.title
        self._text = State(initialValue: result.text)
        self._unsure = State(initialValue: result.unsure)
        self.onSave = onSave
    }

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                if text.isEmpty {
                    ContentUnavailableView("Nothing to read yet", systemImage: "scribble",
                                           description: Text("Write on the page with Apple Pencil, then convert it."))
                } else {
                    if !unsure.isEmpty { checkWords }
                    Text("Check names and numbers: you can type straight into the text, or write in it with Apple Pencil (Scribble).")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    TextEditor(text: $text)
                        .font(.body)
                        .padding(8)
                        .background(.white, in: RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.navy, lineWidth: 2))
                        .accessibilityLabel("Typed text")
                    actions
                }
            }
            .padding(20)
            .background(Theme.cream.ignoresSafeArea())
            .overlay { if fixing { ReadingBadge(label: "Fixing…") } }
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                if let onSave, !text.isEmpty {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Keep with page") { onSave(text); dismiss() }
                    }
                }
            }
            .alert("Can't fix with Apple Intelligence", isPresented: Binding(get: { fixProblem != nil }, set: { if !$0 { fixProblem = nil } })) {
                Button("OK", role: .cancel) { fixProblem = nil }
            } message: { Text(fixProblem ?? "") }
        }
    }

    // The words the reader wasn't sure of: tap one to pick what it should be
    private var checkWords: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Check \(unsure.count == 1 ? "this word" : "these \(unsure.count) words")")
                .font(.headline)
                .foregroundStyle(Theme.navy)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(unsure) { u in
                        Menu {
                            ForEach(u.options, id: \.self) { o in Button(o) { choose(o, for: u) } }
                            Button("Keep “\(u.word)”", systemImage: "checkmark") { unsure.removeAll { $0.id == u.id } }
                        } label: {
                            Text(u.word)
                                .font(.body.weight(.semibold))
                                .padding(.horizontal, 12)
                                .frame(minHeight: 44)
                                .background(Theme.yellow.opacity(0.5), in: Capsule())
                                .overlay(Capsule().stroke(Theme.navy, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3])))
                        }
                        .accessibilityLabel("Unsure word \(u.word)")
                        .accessibilityHint("Choose what it should be")
                    }
                }
            }
        }
    }

    private var actions: some View {
        HStack(spacing: 12) {
            Button {
                UIPasteboard.general.string = text
                copied = true
            } label: { Label(copied ? "Copied" : "Copy", systemImage: copied ? "checkmark" : "doc.on.doc") }
                .buttonStyle(ChunkyButtonStyle())
            ShareLink(item: text) { Label("Share", systemImage: "square.and.arrow.up") }
                .buttonStyle(ChunkyButtonStyle(fill: .white))
            Spacer()
            if let before = beforeFix {
                Button { text = before; beforeFix = nil } label: { Label("Undo fix", systemImage: "arrow.uturn.backward") }
                    .buttonStyle(ChunkyButtonStyle(fill: .white))
            } else {
                Button { fix() } label: { Label("Fix with Apple Intelligence", systemImage: "sparkles") }
                    .buttonStyle(ChunkyButtonStyle(fill: .white))
                    .disabled(fixing)
                    .accessibilityHint("Corrects misread words on this iPad. Only the text is used.")
            }
        }
    }

    private func choose(_ choice: String, for u: Reader.Unsure) {
        let oldLine = u.line
        text = Reader.replace(u, with: choice, in: text)
        unsure.removeAll { $0.id == u.id }
        // other unsure words on the same line now live in the changed line
        let newLine = Reader.replace(u, with: choice, in: oldLine)
        for i in unsure.indices where unsure[i].line == oldLine { unsure[i].line = newLine }
    }

    private func fix() {
        if let why = Tidy.unavailableReason { fixProblem = why; return }
        fixing = true
        let original = text
        Task {
            defer { fixing = false }
            do {
                let fixed = try await Tidy.fix(original, unsure: unsure)
                if fixed != original { beforeFix = original; text = fixed; unsure = [] }
            } catch {
                fixProblem = error.localizedDescription
            }
        }
    }
}
