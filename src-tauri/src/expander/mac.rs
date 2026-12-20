//! macOS short-code listener: a listen-only Quartz event tap for key presses
//! and mouse clicks, running on its own thread's run loop. It needs the
//! Accessibility permission; without it short codes stay off (logged), and
//! turning them off and on again in Settings retries.

use std::ffi::c_void;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::channel;
use std::thread;
use std::time::Duration;

use core_foundation::base::TCFType;
use core_foundation::runloop::{kCFRunLoopCommonModes, kCFRunLoopDefaultMode, CFRunLoop};
use core_graphics::event::{
    CGEvent, CGEventFlags, CGEventTap, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement,
    CGEventType, CallbackResult, EventField,
};
use foreign_types::ForeignType;

use super::{backspace, clear, typed, window_changed};
use crate::paste;

/// Generation of the running tap (0 = not running). A tap thread exits, and
/// ignores events, as soon as this no longer matches the generation it was
/// started with, so stop-then-start never leaves two taps active.
static ACTIVE: AtomicU64 = AtomicU64::new(0);
static GENERATION: AtomicU64 = AtomicU64::new(0);
/// The tap's mach port, so the callback can re-enable it if macOS disables it.
static TAP_PORT: AtomicU64 = AtomicU64::new(0);

// Virtual key codes (Carbon `Events.h`).
const KEY_DELETE: i64 = 0x33;
const RESET_KEYS: [i64; 13] = [
    0x24, // Return
    0x4C, // keypad Enter
    0x30, // Tab
    0x35, // Escape
    0x7B, // Left
    0x7C, // Right
    0x7D, // Down
    0x7E, // Up
    0x73, // Home
    0x77, // End
    0x74, // Page Up
    0x79, // Page Down
    0x75, // Forward Delete
];

/// Installs the event tap (no-op if it is already running).
pub fn start() {
    if ACTIVE.load(Ordering::SeqCst) != 0 {
        return;
    }
    if !paste::accessibility_trusted(false) {
        eprintln!(
            "QuickFill: short codes need the Accessibility permission \
             (System Settings > Privacy & Security > Accessibility)"
        );
        return;
    }
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    ACTIVE.store(generation, Ordering::SeqCst);

    let (ready_tx, ready_rx) = channel();
    thread::spawn(move || {
        let tap = CGEventTap::new(
            CGEventTapLocation::Session,
            CGEventTapPlacement::HeadInsertEventTap,
            CGEventTapOptions::ListenOnly,
            vec![
                CGEventType::KeyDown,
                CGEventType::LeftMouseDown,
                CGEventType::RightMouseDown,
                CGEventType::OtherMouseDown,
            ],
            move |_proxy, event_type, event| {
                if ACTIVE.load(Ordering::SeqCst) == generation {
                    on_event(event_type, event);
                }
                CallbackResult::Keep
            },
        );
        let Ok(tap) = tap else {
            eprintln!("QuickFill: couldn't create the keyboard event tap");
            let _ = ACTIVE.compare_exchange(generation, 0, Ordering::SeqCst, Ordering::SeqCst);
            let _ = ready_tx.send(());
            return;
        };
        let Ok(source) = tap.mach_port().create_runloop_source(0) else {
            eprintln!("QuickFill: couldn't attach the keyboard event tap");
            let _ = ACTIVE.compare_exchange(generation, 0, Ordering::SeqCst, Ordering::SeqCst);
            let _ = ready_tx.send(());
            return;
        };
        CFRunLoop::get_current().add_source(&source, unsafe { kCFRunLoopCommonModes });
        tap.enable();
        TAP_PORT.store(
            tap.mach_port().as_concrete_TypeRef() as usize as u64,
            Ordering::SeqCst,
        );
        let _ = ready_tx.send(());

        // Run in short slices so a stop() is noticed without a cross-thread call.
        while ACTIVE.load(Ordering::SeqCst) == generation {
            CFRunLoop::run_in_mode(
                unsafe { kCFRunLoopDefaultMode },
                Duration::from_millis(500),
                false,
            );
        }
        drop(tap); // invalidates the tap
    });
    let _ = ready_rx.recv();
}

/// Removes the event tap (its thread exits within half a second).
pub fn stop() {
    ACTIVE.store(0, Ordering::SeqCst);
}

fn on_event(event_type: CGEventType, event: &CGEvent) {
    match event_type {
        CGEventType::KeyDown => on_key_down(event),
        CGEventType::LeftMouseDown | CGEventType::RightMouseDown | CGEventType::OtherMouseDown => {
            // A click may move the text cursor to another field.
            clear()
        }
        CGEventType::TapDisabledByTimeout | CGEventType::TapDisabledByUserInput => {
            let port = TAP_PORT.load(Ordering::SeqCst) as usize as *mut c_void;
            if !port.is_null() {
                unsafe { CGEventTapEnable(port, true) };
            }
        }
        _ => {}
    }
}

fn on_key_down(event: &CGEvent) {
    // Skip our own backspaces and Cmd+V.
    if event.get_integer_value_field(EventField::EVENT_SOURCE_USER_DATA) == paste::SYNTHETIC_MARK {
        return;
    }
    let app = paste::foreground();
    window_changed(app);

    // Never expand inside QuickFill itself (e.g. while editing a code), and
    // Cmd/Ctrl combos are shortcuts, not typing. Option is left alone: on a
    // Mac it types characters.
    let shortcut = event
        .get_flags()
        .intersects(CGEventFlags::CGEventFlagCommand | CGEventFlags::CGEventFlagControl);
    if app == std::process::id() as isize || shortcut {
        clear();
        return;
    }
    let key = event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE);
    if key == KEY_DELETE {
        backspace();
        return;
    }
    if RESET_KEYS.contains(&key) {
        clear();
        return;
    }
    if let Some(text) = key_to_text(event) {
        typed(&text);
    }
}

/// The character(s) the key press types, as macOS already worked them out
/// for the current keyboard layout and modifiers.
fn key_to_text(event: &CGEvent) -> Option<String> {
    let mut out = [0u16; 8];
    let mut len: std::ffi::c_ulong = 0;
    unsafe {
        CGEventKeyboardGetUnicodeString(
            event.as_ptr() as *mut c_void,
            out.len() as std::ffi::c_ulong,
            &mut len,
            out.as_mut_ptr(),
        );
    }
    let len = (len as usize).min(out.len());
    (len > 0).then(|| String::from_utf16_lossy(&out[..len]))
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    fn CGEventKeyboardGetUnicodeString(
        event: *mut c_void,
        max_len: std::ffi::c_ulong,
        actual_len: *mut std::ffi::c_ulong,
        buffer: *mut u16,
    );
    fn CGEventTapEnable(tap: *mut c_void, enable: bool);
}
