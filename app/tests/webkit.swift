// Isolated test browser. No Safari settings, remote automation or browser profile.
import AppKit
import WebKit

let args = CommandLine.arguments
guard args.count == 5, let url = URL(string: args[1]),
      args[1] == "offline" || (url.host == "127.0.0.1" && url.scheme == "http"),
      let width = Double(args[3]), let height = Double(args[4]),
        ["desktop", "laptop", "mobile", "empty", "retry", "first", "first-play", "method", "narrow",
         "guided", "guide-phone", "guide-narrow", "guide-nav", "first-phone", "compare", "compare-phone",
         "beams", "reveal", "track-display", "tracks-phone", "tracks-retry", "sequence", "sequence-phone",
         "moments", "moments-still", "invitation", "contact", "continue", "continue-still", "card",
         "large-text", "large-text-still", "spectrum", "angles", "angles-phone", "foreground"].contains(args[2]) else {
    fatalError("Expected loopback URL or offline, test case, width and height.")
}
let scenario = args[2]
let foreground = scenario == "foreground"
let app = NSApplication.shared
app.setActivationPolicy(foreground ? .regular : .accessory)
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
if !foreground, #available(macOS 14.0, *) {
    // Keep this test window's clock running when the terminal is frontmost.
    config.preferences.inactiveSchedulingPolicy = .none
}
if !foreground {
    let bootstrap = try String(contentsOfFile: "tests/browser-init.js", encoding: .utf8)
    config.userContentController.addUserScript(WKUserScript(
        source: "window.testScenario = '\(scenario)';\n" + bootstrap,
        injectionTime: .atDocumentStart, forMainFrameOnly: true))
}
var frame = NSRect(x: 0, y: 0, width: width, height: height)
if foreground, let bounds = NSScreen.main?.visibleFrame {
    frame.size.width = min(width, bounds.width)
    frame.size.height = min(height, bounds.height - 32)
}
let window = NSWindow(contentRect: frame, styleMask: foreground ? [.titled] : [.borderless], backing: .buffered, defer: false)
let web = WKWebView(frame: frame, configuration: config)
window.contentView = web
if foreground {
    window.title = "ParticleReplay — native frame check"
    window.center()
    app.activate(ignoringOtherApps: true)
    window.makeKeyAndOrderFront(nil)
} else {
    window.orderFront(nil)
}
let interactions = try String(contentsOfFile: foreground ? "tests/foreground.js" : "tests/browser-checks.js", encoding: .utf8)

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(scenario): \(message)\n".utf8))
    exit(1)
}

class Navigation: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    // Send events only to this isolated window; no global mouse or OS automation.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "testReturn" {
            for type in [NSEvent.EventType.keyDown, .keyUp] {
                guard let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [],
                    timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                    context: nil, characters: "\r", charactersIgnoringModifiers: "\r", isARepeat: false,
                    keyCode: 36) else { fail("Could not construct local Return key") }
                window.sendEvent(event)
            }
            return
        }
        guard let point = message.body as? [String: Double], let x = point["x"], let y = point["y"] else {
            fail("Invalid test drag")
        }
        func windowPoint(_ x: Double, _ y: Double) -> NSPoint {
            web.convert(NSPoint(x: x, y: web.isFlipped ? y : web.bounds.height - y), to: nil)
        }
        let start = windowPoint(x, y)
        let end = windowPoint(point["toX"] ?? x + 52, point["toY"] ?? y - 14)
        let sequence: [(NSEvent.EventType, NSPoint)]
        switch message.name {
        case "press": sequence = [(.leftMouseDown, start)]
        case "move": sequence = [(.leftMouseDragged, start)]
        case "release": sequence = [(.leftMouseUp, start)]
        case "testTap": sequence = [(.leftMouseDown, start), (.leftMouseUp, start)]
        default: sequence = [(.leftMouseDown, start), (.leftMouseDragged, end), (.leftMouseUp, end)]
        }
        for (type, location) in sequence {
            guard let event = NSEvent.mouseEvent(with: type, location: location, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: type == .leftMouseUp ? 0 : 1) else {
                fail("Could not construct local mouse event")
            }
            window.sendEvent(event)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let onScreen = { !NSScreen.screens.isEmpty && app.isActive && window.isKeyWindow && window.occlusionState.contains(.visible) }
        let info: [String: Any] = foreground
            ? ["onScreen": onScreen(), "screenCount": NSScreen.screens.count]
            : [:]
        webView.callAsyncJavaScript(interactions, arguments: info, in: nil, in: .page) { result in
            switch result {
            case .failure(let error): fail("\((error as NSError).userInfo)")
            case .success(let value):
                print("\(scenario) \(args[3])x\(args[4]): \(value)")
                if foreground {
                    if let report = value as? String, report.hasPrefix("BLOCKED:") { exit(2) }
                    guard onScreen() else { fail("Window lost foreground; discard timing.") }
                    exit(0)
                }
                webView.takeSnapshot(with: nil) { image, error in
                    guard let image = image, let bytes = image.tiffRepresentation,
                          let png = NSBitmapImageRep(data: bytes)?.representation(using: .png, properties: [:]) else {
                        fail(error?.localizedDescription ?? "snapshot failed")
                    }
                    let prefix = args[1] == "offline" ? "offline-" : ""
                    let name = "\(prefix)\(scenario)-\(args[3])x\(args[4]).png"
                    do { try png.write(to: URL(fileURLWithPath: "test-results/\(name)")) }
                    catch { fail(error.localizedDescription) }
                    exit(0)
                }
            }
        }
    }
}

let delegate = Navigation()
web.navigationDelegate = delegate
for name in foreground ? ["press", "move", "release"] : ["testDrag", "testTap", "testReturn"] {
    config.userContentController.add(delegate, name: name)
}
if args[1] == "offline" {
    let file = URL(fileURLWithPath: "dist/ParticleReplay.html")
    web.loadFileURL(file, allowingReadAccessTo: file)
} else {
    web.load(URLRequest(url: url))
}
app.run()
