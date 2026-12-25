// Reads another app's windows through the Accessibility API, for
// test-macos-permission.sh. Web content appears only some time after the
// first request, so callers should retry.
//
//   swift ax.swift text <pid>                    every element's text
//   swift ax.swift press <pid> <button prefix>   press a button
//   swift ax.swift close <pid>                   click the red close button
import ApplicationServices
import Foundation

func attribute(_ element: AXUIElement, _ name: String) -> AnyObject? {
    var value: AnyObject?
    return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
}

func texts(_ element: AXUIElement) -> [String] {
    [kAXTitleAttribute, kAXValueAttribute, kAXDescriptionAttribute]
        .compactMap { attribute(element, $0) as? String }
        .filter { !$0.isEmpty }
}

func walk(_ element: AXUIElement, _ depth: Int, _ visit: (AXUIElement, String, Int) -> Bool) -> Bool {
    let role = attribute(element, kAXRoleAttribute) as? String ?? "?"
    if visit(element, role, depth) { return true }
    guard depth < 40 else { return false }
    for child in attribute(element, kAXChildrenAttribute) as? [AXUIElement] ?? [] {
        if walk(child, depth + 1, visit) { return true }
    }
    return false
}

let args = CommandLine.arguments
guard args.count >= 3, let pid = pid_t(args[2]) else { exit(2) }
let app = AXUIElementCreateApplication(pid)
// Asks WebKit to expose the page.
AXUIElementSetAttributeValue(app, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue)

var windows: AnyObject?
let status = AXUIElementCopyAttributeValue(app, kAXWindowsAttribute as CFString, &windows)
let list = windows as? [AXUIElement] ?? []
if list.isEmpty {
    fputs("ax: no windows (status \(status.rawValue), trusted \(AXIsProcessTrusted()))\n", stderr)
    exit(1)
}

switch args[1] {
case "text":
    for window in list {
        _ = walk(window, 0) { element, role, depth in
            print(String(repeating: " ", count: depth) + role + " " + texts(element).joined(separator: " | "))
            return false
        }
    }
case "press" where args.count == 4:
    for window in list {
        let pressed = walk(window, 0) { element, role, _ in
            role == kAXButtonRole && texts(element).contains { $0.hasPrefix(args[3]) }
                && AXUIElementPerformAction(element, kAXPressAction as CFString) == .success
        }
        if pressed { exit(0) }
    }
    exit(1)
case "close":
    for window in list {
        guard let button = attribute(window, kAXCloseButtonAttribute) else { continue }
        let result = AXUIElementPerformAction(button as! AXUIElement, kAXPressAction as CFString)
        exit(result == .success ? 0 : 1)
    }
    exit(1)
default:
    exit(2)
}
