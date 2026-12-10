import UIKit

// Which build this is. Raised with every round of changes, so a Shortcut (or the shelf) can confirm
// the iPad is running the latest zip and not an older copy.
enum BuildInfo {
    static let version = "1.2"
    static let round = 3
    static var stamp: String { "\(version) round \(round)" }

    // Everything worth knowing when something goes wrong on one iPad and not another
    @MainActor
    static func describe() -> String {
        let d = UIDevice.current
        return [
            "SparkInk Notes \(stamp)",
            "\(d.model), \(d.systemName) \(d.systemVersion)",
            "Apple Intelligence: \(Tidy.unavailableReason ?? "available")",
            "Camera scanning: \(ScannerView.isAvailable ? "available" : "not available")",
            "Notebooks: \(Store.shared.notebooks.count), pages: \(Store.shared.notebooks.reduce(0) { $0 + $1.pages.count })"
        ].joined(separator: "\n")
    }
}
