// swift-tools-version: 5.9

// SparkInk Notes for iPad (and iPhone), as a Swift Playgrounds app.
// Open this folder in Swift Playgrounds on iPad (or Xcode on a Mac) and press Run.

import PackageDescription
import AppleProductTypes

let package = Package(
    name: "SparkInk Notes",
    platforms: [
        .iOS("17.0")
    ],
    products: [
        .iOSApplication(
            name: "SparkInk Notes",
            targets: ["AppModule"],
            bundleIdentifier: "app.sparkink.notes",
            teamIdentifier: "",
            displayVersion: "1.1",
            bundleVersion: "2",
            appIcon: .asset("AppIcon"),
            accentColor: .presetColor(.yellow),
            supportedDeviceFamilies: [
                .pad,
                .phone
            ],
            supportedInterfaceOrientations: [
                .portrait,
                .landscapeRight,
                .landscapeLeft,
                .portraitUpsideDown(.when(deviceFamilies: [.pad]))
            ],
            capabilities: [
                .camera(purposeString: "SparkInk Notes uses the camera to scan pages of handwriting so it can read them. Pages stay on this device.")
            ]
        )
    ],
    targets: [
        .executableTarget(
            name: "AppModule",
            path: "."
        )
    ]
)
