//! macOS: Quartz events (`CGEvent`) for keystrokes and `NSRunningApplication`
//! for focus. Sending keystrokes needs the Accessibility permission.

use std::thread::sleep;
use std::time::{Duration, Instant};

use arboard::Clipboard;
use core_foundation::base::TCFType;
use core_foundation::boolean::CFBoolean;
use core_foundation::dictionary::{CFDictionary, CFDictionaryRef};
use core_foundation::string::CFString;
use core_graphics::event::{CGEvent, CGEventFlags, CGEventTapLocation, CGKeyCode, EventField};
use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};
use objc2_app_kit::{NSApplicationActivationOptions, NSRunningApplication, NSWorkspace};

/// Written into every event we post, so the short-code listener can skip
/// our own backspaces and Cmd+V.
pub const SYNTHETIC_MARK: i64 = 0x5146_494c; // "QFIL"

const KEY_V: CGKeyCode = 0x09;
const KEY_DELETE: CGKeyCode = 0x33;

/// Whether QuickFill may send keystrokes (System Settings > Privacy &
/// Security > Accessibility). With `prompt`, macOS shows its permission
/// dialog if it hasn't been granted yet.
pub fn accessibility_trusted(prompt: bool) -> bool {
    let options = CFDictionary::from_CFType_pairs(&[(
        CFString::new("AXTrustedCheckOptionPrompt"),
        CFBoolean::from(prompt),
    )]);
    unsafe { AXIsProcessTrustedWithOptions(options.as_concrete_TypeRef()) }
}

pub fn set_clipboard(clipboard: &mut Clipboard, text: String) -> Result<(), arboard::Error> {
    clipboard.set_text(text)
}

/// Mac apps expect plain LF line endings.
pub fn line_endings(text: &str) -> String {
    text.replace("\r\n", "\n")
}

pub fn send_paste() {
    send_key(KEY_V, CGEventFlags::CGEventFlagCommand);
}

pub fn send_backspaces(count: usize) {
    for _ in 0..count {
        send_key(KEY_DELETE, CGEventFlags::CGEventFlagNull);
    }
}

/// Process id of the frontmost app (0 if unknown).
pub fn foreground() -> isize {
    NSWorkspace::sharedWorkspace()
        .frontmostApplication()
        .map_or(0, |app| app.processIdentifier() as isize)
}

/// Brings the app with process id `pid` to the front and waits (briefly)
/// until macOS confirms it.
pub fn focus_window(pid: isize) {
    if pid <= 0 || foreground() == pid {
        return;
    }
    if let Some(app) = NSRunningApplication::runningApplicationWithProcessIdentifier(pid as i32) {
        app.activateWithOptions(NSApplicationActivationOptions::ActivateAllWindows);
    }
    let start = Instant::now();
    while start.elapsed() < Duration::from_millis(300) {
        if foreground() == pid {
            return;
        }
        sleep(Duration::from_millis(10));
    }
}

/// If the user is still holding Shift/Ctrl/Option/Cmd, our Cmd+V would turn
/// into another shortcut, so wait (up to 1s) for them to let go.
pub fn wait_for_modifiers_released() {
    let modifiers = CGEventFlags::CGEventFlagShift
        | CGEventFlags::CGEventFlagControl
        | CGEventFlags::CGEventFlagAlternate
        | CGEventFlags::CGEventFlagCommand;
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(1) {
        if !current_flags().intersects(modifiers) {
            return;
        }
        sleep(Duration::from_millis(15));
    }
}

/// Modifier keys currently held down.
pub fn current_flags() -> CGEventFlags {
    let bits = unsafe { CGEventSourceFlagsState(CGEventSourceStateID::CombinedSessionState) };
    CGEventFlags::from_bits_truncate(bits)
}

/// Posts a key press and release with the given modifiers.
fn send_key(key: CGKeyCode, flags: CGEventFlags) {
    for down in [true, false] {
        let Ok(source) = CGEventSource::new(CGEventSourceStateID::HIDSystemState) else {
            return;
        };
        let Ok(event) = CGEvent::new_keyboard_event(source, key, down) else {
            return;
        };
        event.set_flags(flags);
        event.set_integer_value_field(EventField::EVENT_SOURCE_USER_DATA, SYNTHETIC_MARK);
        event.post(CGEventTapLocation::HID);
    }
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventSourceFlagsState(state: CGEventSourceStateID) -> u64;
}

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> bool;
}
