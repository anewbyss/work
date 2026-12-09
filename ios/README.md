# SparkInk Notes for iPad (Swift Playgrounds)

A native iPad version of SparkInk Notes. It does what the web version can't:

- **Real Apple Pencil writing (PencilKit):** iPadOS itself rejects your palm and the side of your hand.
  Pressure and tilt work, Apple Pencil double-tap works, and so does squeeze on Apple Pencil Pro.
  You get Apple's own tool palette: pen, marker, pencil, eraser, lasso, ruler and colours.
- **Handwriting to text with Apple's own reader (Vision):** on the iPad, free, offline, and nothing is sent anywhere.
  It's much stronger on joined-up writing than the web version's reader.
- **Read a photo or screenshot:** a Goodnotes page, a whiteboard or a printed sheet, straight from Photos.
- **Scan paper pages** with the camera (Apple's document scanner), then read them.
- **After converting:** fix the text by typing or by writing in it with Apple Pencil (Scribble).
  Then copy it, share it, or keep it with the page.
- **Storage:** notebooks are kept on the iPad, in the app's own storage.

## Put it on your iPad

1. Install **Swift Playgrounds** from the App Store. It's free and needs iPadOS 17 or later.
2. Get `SparkInk-Notes.swiftpm.zip` onto the iPad. For example, save it to Files from the chat, AirDrop it,
   or download it from GitHub.
3. In **Files**, tap the zip to unzip it, then tap **SparkInk Notes.swiftpm**. It opens in Swift Playgrounds.
   You can also open Swift Playgrounds and choose it under **Locations**.
4. Press **Run** (▶). The first build takes a minute.
5. Tap the expand button to use the app full screen. Your notebooks stay between runs.

To keep it on the Home Screen like any other app, you need an Apple Developer account.
In Swift Playgrounds, use **App Settings → Upload to App Store Connect**, then install it with TestFlight.
On a Mac you can also open the folder in Xcode.

## How it is built

| File | What it does |
| --- | --- |
| `Package.swift` | The app's settings: name, icon, iPad and iPhone, camera permission for scanning |
| `SparkInkApp.swift` | Starts the app; saves when you leave it |
| `Model.swift` | Notebooks and pages, saved as one file in the app's Documents folder |
| `LibraryView.swift` | The shelf of notebooks; reading a photo, a screenshot or a scan |
| `NotebookView.swift` | Writing on pages; converting a page or a whole notebook |
| `CanvasView.swift` | The PencilKit writing surface and tool palette; ruled paper |
| `Reader.swift` | Reads handwriting with Vision, puts the lines in reading order |
| `ReadView.swift` | The result: check it, copy, share or keep with the page |
| `ScannerView.swift` | The camera document scanner |
| `Theme.swift` | SparkInk colours and buttons |
