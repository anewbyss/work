import SwiftUI

// What was read: check and fix it, then copy, share or keep it with the page
@MainActor
struct ReadView: View {
    let title: String
    @State var text: String
    var onSave: ((String) -> Void)?
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    init(title: String, text: String, onSave: ((String) -> Void)?) {
        self.title = title
        self._text = State(initialValue: text)
        self.onSave = onSave
    }

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 12) {
                if text.isEmpty {
                    ContentUnavailableView("Nothing to read yet", systemImage: "scribble",
                                           description: Text("Write on the page with Apple Pencil, then convert it."))
                } else {
                    Text("Check names and numbers: you can type straight into the text, or write in it with Apple Pencil (Scribble).")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    TextEditor(text: $text)
                        .font(.body)
                        .padding(8)
                        .background(.white, in: RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.navy, lineWidth: 2))
                    HStack(spacing: 12) {
                        Button {
                            UIPasteboard.general.string = text
                            copied = true
                        } label: { Label(copied ? "Copied" : "Copy", systemImage: copied ? "checkmark" : "doc.on.doc") }
                            .buttonStyle(ChunkyButtonStyle())
                        ShareLink(item: text) { Label("Share", systemImage: "square.and.arrow.up") }
                            .buttonStyle(ChunkyButtonStyle(fill: .white))
                    }
                }
            }
            .padding(20)
            .background(Theme.cream.ignoresSafeArea())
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
        }
    }
}
