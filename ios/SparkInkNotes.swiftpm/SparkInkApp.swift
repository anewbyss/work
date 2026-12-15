import SwiftUI

// SparkInk Notes: write with Apple Pencil, then turn the page into text on this device.
@main
struct SparkInkApp: App {
    @StateObject private var store = Store.shared   // the same notebooks Siri sees
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            LibraryView()
                .environmentObject(store)
                .tint(Theme.navy)
                // leaving the app saves at once (writing otherwise saves a moment after the last stroke)
                .onChange(of: phase) { _, now in if now != .active { store.saveNow() } }
        }
    }
}
