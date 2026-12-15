import SwiftUI

// The SparkInk colours: sunny yellow, deep navy, cream paper, berry pink.
enum Theme {
    static let yellow = Color(red: 1.0, green: 0.824, blue: 0.247)    // #FFD23F
    static let navy = Color(red: 0.078, green: 0.129, blue: 0.239)    // #14213D
    static let cream = Color(red: 1.0, green: 0.984, blue: 0.941)     // #FFFBF0
    static let pink = Color(red: 0.761, green: 0.145, blue: 0.361)    // #C2255C
    static let rule = Color(red: 0.788, green: 0.839, blue: 0.918)    // ruled lines #C9D6EA
    static let margin = Color(red: 1.0, green: 0.7, blue: 0.75)       // the red margin line

    static let covers: [Color] = [
        yellow,
        Color(red: 0.55, green: 0.85, blue: 0.95),
        Color(red: 0.98, green: 0.62, blue: 0.72),
        Color(red: 0.62, green: 0.88, blue: 0.62),
        Color(red: 0.80, green: 0.70, blue: 0.98)
    ]
}

// A big, friendly button: rounded, with a navy outline and a hard shadow
struct ChunkyButtonStyle: ButtonStyle {
    var fill: Color = Theme.yellow

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(Theme.navy)
            .padding(.horizontal, 16)
            .frame(minHeight: 44)
            .background(fill, in: Capsule())
            .overlay(Capsule().stroke(Theme.navy, lineWidth: 2))
            .shadow(color: .black.opacity(configuration.isPressed ? 0 : 0.9), radius: 0, x: 3, y: 3)
            .offset(x: configuration.isPressed ? 2 : 0, y: configuration.isPressed ? 2 : 0)
    }
}
