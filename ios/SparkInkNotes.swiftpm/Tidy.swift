import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

// Fixes words the handwriting reader got wrong, with Apple Intelligence's own model on this iPad.
// Only the text is used (never the picture), and nothing leaves the iPad.
// Needs iPadOS 26 or later on an iPad with Apple Intelligence switched on; otherwise it says why it can't.
enum Tidy {
    static let instructions = """
    You fix text that a handwriting reader produced from someone's handwritten notes.
    Correct words that were clearly misread, using the words around them.
    Keep the writer's own wording, line breaks, lists, names and numbers.
    Do not add, summarise, explain or reorder anything.
    Reply with the corrected text only.
    """

    // Why it can't run here, or nil when it can
    static var unavailableReason: String? {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available: return nil
            case .unavailable(.deviceNotEligible): return "This iPad can't run Apple Intelligence."
            case .unavailable(.appleIntelligenceNotEnabled): return "Turn on Apple Intelligence in Settings to use this."
            case .unavailable(.modelNotReady): return "Apple Intelligence is still downloading. Try again in a while."
            case .unavailable: return "Apple Intelligence isn't available right now."
            }
        }
        return "Needs iPadOS 26 or later."
        #else
        return "Needs iPadOS 26 or later (and a newer Swift Playgrounds)."
        #endif
    }

    static var isAvailable: Bool { unavailableReason == nil }

    // The words the reader was unsure of are listed, so the model knows where to look
    static func fix(_ text: String, unsure: [Reader.Unsure] = []) async throws -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            let session = LanguageModelSession(instructions: instructions)
            var prompt = "Text read from handwriting:\n\n\(text)"
            if !unsure.isEmpty {
                let list = unsure.map { "\($0.word) (or: \($0.options.joined(separator: ", ")))" }.joined(separator: "; ")
                prompt += "\n\nThe reader was unsure of: \(list)"
            }
            let reply = try await session.respond(to: prompt)
            return clean(reply.content, fallback: text)
        }
        #endif
        throw TidyError.unavailable(unavailableReason ?? "Not available.")
    }

    // A reply that is empty or wildly longer than the notes is not a fix: keep the notes as they were
    static func clean(_ reply: String, fallback: String) -> String {
        var t = reply.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.hasPrefix("```") { t = t.split(separator: "\n").dropFirst().filter { !$0.hasPrefix("```") }.joined(separator: "\n") }
        if t.isEmpty || t.count > fallback.count * 2 + 40 { return fallback }
        return t
    }
}

enum TidyError: LocalizedError {
    case unavailable(String)
    var errorDescription: String? { if case .unavailable(let why) = self { return why }; return nil }
}
