import SwiftUI
import PencilKit

// The writing surface: PencilKit, so iPadOS itself does palm rejection, pressure and tilt, and Apple Pencil
// double-tap and squeeze (Pencil Pro) work as everywhere else on the iPad, through the tool picker.
struct CanvasView: UIViewRepresentable {
    let pageID: UUID
    @Binding var drawing: PKDrawing
    var fingerDraws: Bool

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> PKCanvasView {
        let canvas = PKCanvasView()
        canvas.delegate = context.coordinator
        canvas.backgroundColor = .clear
        canvas.isOpaque = false
        canvas.isScrollEnabled = false
        canvas.drawingPolicy = fingerDraws ? .anyInput : .pencilOnly
        // the paper is always light, so the ink is always dark, also when the iPad is in dark mode
        canvas.overrideUserInterfaceStyle = .light
        canvas.tool = PKInkingTool(.pen, color: .black, width: 3)
        context.coordinator.pageID = pageID
        context.coordinator.load(drawing, into: canvas)

        let picker = context.coordinator.picker
        picker.colorUserInterfaceStyle = .light
        picker.setVisible(true, forFirstResponder: canvas)
        picker.addObserver(canvas)
        DispatchQueue.main.async { canvas.becomeFirstResponder() }
        return canvas
    }

    func updateUIView(_ canvas: PKCanvasView, context: Context) {
        context.coordinator.parent = self
        canvas.drawingPolicy = fingerDraws ? .anyInput : .pencilOnly
        // only when another page is shown: replacing the drawing while writing would drop the stroke
        if context.coordinator.pageID != pageID {
            context.coordinator.pageID = pageID
            context.coordinator.load(drawing, into: canvas)
            canvas.undoManager?.removeAllActions()
        }
    }

    static func dismantleUIView(_ canvas: PKCanvasView, coordinator: Coordinator) {
        coordinator.picker.setVisible(false, forFirstResponder: canvas)
        coordinator.picker.removeObserver(canvas)
    }

    final class Coordinator: NSObject, PKCanvasViewDelegate {
        var parent: CanvasView
        var pageID: UUID?
        let picker = PKToolPicker()

        init(_ parent: CanvasView) { self.parent = parent }

        private var loading = false

        // showing a page's ink is not writing on it: don't count it as an edit
        func load(_ drawing: PKDrawing, into canvas: PKCanvasView) {
            loading = true
            canvas.drawing = drawing
            loading = false
        }

        func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
            if !loading && pageID == parent.pageID { parent.drawing = canvasView.drawing }
        }
    }
}

// The page's paper behind the ink: ruled like a school notebook, squared, dotted or plain
struct PaperView: View {
    var paper: Paper = .ruled

    var body: some View {
        Canvas { ctx, size in
            ctx.withCGContext { cg in Export.drawPaper(paper, in: CGRect(origin: .zero, size: size), cg) }
        }
        .accessibilityHidden(true)
    }
}
