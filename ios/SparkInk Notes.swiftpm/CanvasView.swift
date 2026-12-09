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
        canvas.drawing = drawing
        context.coordinator.pageID = pageID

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
            canvas.drawing = drawing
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

        func canvasViewDrawingDidChange(_ canvasView: PKCanvasView) {
            if pageID == parent.pageID { parent.drawing = canvasView.drawing }
        }
    }
}

// Ruled paper behind the ink, like a school notebook
struct RuledPaper: View {
    var body: some View {
        Canvas { ctx, size in
            ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Theme.cream))
            var y: CGFloat = 96
            while y < size.height {
                ctx.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1.5)), with: .color(Theme.rule))
                y += 44
            }
            ctx.fill(Path(CGRect(x: 72, y: 0, width: 1.5, height: size.height)), with: .color(Theme.margin))
        }
    }
}
