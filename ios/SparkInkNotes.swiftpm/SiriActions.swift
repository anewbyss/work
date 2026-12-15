import AppIntents
import PencilKit
import UIKit

// Things you can ask Siri (or put in a Shortcut). They run on this iPad, like everything else in the app.

struct RunSelfTestIntent: AppIntent {
    static var title: LocalizedStringResource = "Run the self-test"
    static var description = IntentDescription("Checks SparkInk Notes on this iPad, says how many checks passed and copies the full report.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let checks = await SelfTest.run()
        let report = SelfTest.report(checks)
        UIPasteboard.general.string = report
        return .result(value: report, dialog: "\(SelfTest.summary(checks)) The full report is copied, ready to paste.")
    }
}

struct ConvertLastPageIntent: AppIntent {
    static var title: LocalizedStringResource = "Convert my last page"
    static var description = IntentDescription("Turns the page you wrote on most recently into text, keeps the text with the page and gives it back.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let store = Store.shared
        guard let last = store.lastPage(),
              let drawing = try? PKDrawing(data: store.notebooks[last.book].pages[last.page].drawing),
              let picture = Reader.picture(of: drawing) else {
            return .result(value: "", dialog: "There's no writing yet. Write on a page with Apple Pencil first.")
        }
        let (b, p) = (last.book, last.page)
        let text = try await Reader.readText(picture)
        if store.notebooks.indices.contains(b), store.notebooks[b].pages.indices.contains(p), !text.isEmpty {
            store.notebooks[b].pages[p].text = text
        }
        let where_ = "\(store.notebooks[b].title), page \(p + 1)"
        if text.isEmpty { return .result(value: "", dialog: "I couldn't read any words on \(where_).") }
        return .result(value: text, dialog: "From \(where_): \(text)")
    }
}

struct ReadBackNotesIntent: AppIntent {
    static var title: LocalizedStringResource = "Read back my notes"
    static var description = IntentDescription("Gives the typed text kept in the notebook you wrote in most recently.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let store = Store.shared
        guard let book = store.notebooks.max(by: { $0.edited < $1.edited }) else {
            return .result(value: "", dialog: "You don't have any notebooks yet.")
        }
        let text = book.keptText
        if text.isEmpty { return .result(value: "", dialog: "\(book.title) has no typed text yet. Convert a page first.") }
        return .result(value: text, dialog: "\(book.title): \(text)")
    }
}

struct NewNotebookIntent: AppIntent {
    static var title: LocalizedStringResource = "New notebook"
    static var description = IntentDescription("Starts a new notebook.")
    static var openAppWhenRun = true

    @Parameter(title: "Name", requestValueDialog: "What should the notebook be called?")
    var name: String

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let t = name.trimmingCharacters(in: .whitespacesAndNewlines)
        Store.shared.add(title: t.isEmpty ? "Notebook \(Store.shared.notebooks.count + 1)" : t)
        return .result(dialog: "Made a notebook called \(t.isEmpty ? "Notebook" : t).")
    }
}

struct SparkInkShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: ConvertLastPageIntent(),
                    phrases: ["Convert my last page in \(.applicationName)", "Read my handwriting in \(.applicationName)",
                              "\(.applicationName) convert my page"],
                    shortTitle: "Convert last page", systemImageName: "bolt.fill")
        AppShortcut(intent: ReadBackNotesIntent(),
                    phrases: ["Read back my notes in \(.applicationName)", "What did I write in \(.applicationName)"],
                    shortTitle: "Read back notes", systemImageName: "text.bubble")
        AppShortcut(intent: NewNotebookIntent(),
                    phrases: ["New notebook in \(.applicationName)", "Start a \(.applicationName) notebook"],
                    shortTitle: "New notebook", systemImageName: "book.closed")
        AppShortcut(intent: RunSelfTestIntent(),
                    phrases: ["Run the \(.applicationName) self-test", "Test \(.applicationName)"],
                    shortTitle: "Self-test", systemImageName: "checklist")
    }
}
