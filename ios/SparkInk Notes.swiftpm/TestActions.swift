import AppIntents
import PencilKit
import UIKit
import UniformTypeIdentifiers

// Actions for testing the app from the Shortcuts app. Chain them into a test run: make a test notebook,
// convert it, look at the PDF, clean up. Each one returns plain text (or a file) for the next step.
// See ios/SHORTCUTS.md for ready-made recipes.

enum TestPart: String, AppEnum {
    case all, reader, ink, order, unsure, saving, export, ai

    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Test part"
    static var caseDisplayRepresentations: [TestPart: DisplayRepresentation] = [
        .all: "Everything", .reader: "Reader", .ink: "Ink on a page", .order: "Reading order",
        .unsure: "Unsure words", .saving: "Saving", .export: "Export", .ai: "Apple Intelligence"
    ]
}

struct RunChecksIntent: AppIntent {
    static var title: LocalizedStringResource = "Run SparkInk checks"
    static var description = IntentDescription("Runs the app's built-in checks and returns the report: one PASS, FAIL or SKIP line per check.")

    @Parameter(title: "Part", default: .all)
    var part: TestPart

    static var parameterSummary: some ParameterSummary { Summary("Run SparkInk checks on \(\.$part)") }

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let checks = await SelfTest.run(SelfTest.Part(rawValue: part.rawValue) ?? .all)
        return .result(value: SelfTest.report(checks), dialog: "\(SelfTest.summary(checks))")
    }
}

struct BuildInfoIntent: AppIntent {
    static var title: LocalizedStringResource = "Get SparkInk build info"
    static var description = IntentDescription("Which build is running, on which iPad and iPadOS, and what's available on it.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        .result(value: BuildInfo.describe())
    }
}

// Known writing for the end-to-end test: real PencilKit ink, one line per page, on different papers
enum TestNotebook {
    static let prefix = "SparkInk test notebook"   // distinctive, so cleaning up never touches your own
    static let lines: [(String, Paper)] = [
        ("Pick up milk and eggs", .ruled),
        ("Call Sam about the budget", .grid),
        ("Meeting at 3pm on Friday", .dots),
        ("Book the room for 12 people", .plain)
    ]
}

struct MakeTestNotebookIntent: AppIntent {
    static var title: LocalizedStringResource = "Make a SparkInk test notebook"
    static var description = IntentDescription("Adds a notebook with known writing in real ink, one line per page, on each kind of paper.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let store = Store.shared
        var book = Notebook(title: "\(TestNotebook.prefix) \(Date().formatted(date: .omitted, time: .shortened))")
        book.pages = TestNotebook.lines.map { line, paper in
            var p = Page(paper: paper)
            p.drawing = SelfTest.inkDrawing(of: line, size: 56).dataRepresentation()
            p.edited = Date()
            return p
        }
        store.notebooks.insert(book, at: 0)
        store.saveNow()
        return .result(value: book.title)
    }
}

struct ConvertTestNotebookIntent: AppIntent {
    static var title: LocalizedStringResource = "Convert the SparkInk test notebook"
    static var description = IntentDescription("Converts every page of the newest test notebook, keeps the text with each page, and scores it against the known writing.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let store = Store.shared
        guard let b = store.notebooks.firstIndex(where: { $0.title.hasPrefix(TestNotebook.prefix) }) else {
            return .result(value: "FAIL  No test notebook. Run “Make a SparkInk test notebook” first.", dialog: "There's no test notebook yet.")
        }
        var lines = ["End-to-end test: \(store.notebooks[b].title), build \(BuildInfo.stamp)"]
        var passed = 0
        for (n, expected) in TestNotebook.lines.enumerated() where store.notebooks[b].pages.indices.contains(n) {
            let page = store.notebooks[b].pages[n]
            guard let drawing = try? PKDrawing(data: page.drawing), let picture = Reader.picture(of: drawing) else {
                lines.append("FAIL  Page \(n + 1): no ink"); continue
            }
            let got = (try? await Reader.readText(picture)) ?? ""
            store.notebooks[b].pages[n].text = got
            let k = SelfTest.likeness(got, expected.0)
            let ok = k >= 0.6
            if ok { passed += 1 }
            lines.append("\(ok ? "PASS" : "FAIL")  Page \(n + 1) (\(page.paper.name)): read “\(got)”, \(Int(k * 100))% like “\(expected.0)”")
        }
        let summary = "\(passed) of \(TestNotebook.lines.count) pages read correctly."
        lines.insert(summary, at: 1)
        return .result(value: lines.joined(separator: "\n"), dialog: "\(summary)")
    }
}

struct ExportNotebookPDFIntent: AppIntent {
    static var title: LocalizedStringResource = "Export a SparkInk notebook as PDF"
    static var description = IntentDescription("The newest notebook (or the one with this name) as a PDF of its pages, to look at or share.")

    @Parameter(title: "Notebook name", description: "Leave empty for the newest notebook")
    var name: String?

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<IntentFile> {
        let books = Store.shared.notebooks
        let book: Notebook?
        if let name, !name.isEmpty { book = books.first { $0.title.localizedCaseInsensitiveContains(name) } }
        else { book = books.max { $0.edited < $1.edited } }
        guard let book else { throw TestActionError.noNotebook }
        return .result(value: IntentFile(data: Export.pdf(of: book), filename: "\(book.title).pdf", type: .pdf))
    }
}

struct DeleteTestNotebooksIntent: AppIntent {
    static var title: LocalizedStringResource = "Delete SparkInk test notebooks"
    static var description = IntentDescription("Removes every notebook made by “Make a SparkInk test notebook”. Your own notebooks are not touched.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let store = Store.shared
        let before = store.notebooks.count
        store.notebooks.removeAll { $0.title.hasPrefix(TestNotebook.prefix) }
        store.saveNow()
        return .result(value: "Deleted \(before - store.notebooks.count) test notebook(s).")
    }
}

enum TestActionError: LocalizedError {
    case noNotebook
    var errorDescription: String? { "There are no notebooks with that name." }
}
