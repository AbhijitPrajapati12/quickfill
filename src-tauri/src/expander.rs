//! Short codes: watches typing system-wide and, when the last characters
//! typed match an item's code (e.g. ":gh"), erases the code and pastes the
//! item's value. The OS-specific listener lives in `win` (a low-level
//! keyboard hook) and `mac` (a Quartz event tap); both feed the functions
//! below from their own listener thread.
//!
//! Privacy: only the last `BUFFER_LEN` characters are kept, in memory, and the
//! buffer is cleared on Enter/Tab/navigation, shortcuts, mouse clicks and
//! window switches.
//! Nothing typed is ever logged or written to disk.

use std::cell::RefCell;
use std::sync::mpsc::{channel, Sender};
use std::sync::{OnceLock, RwLock};
use std::thread::{self, sleep};
use std::time::Duration;

use crate::paste;
use crate::store::{self, Item};

#[cfg(target_os = "macos")]
mod mac;
#[cfg(windows)]
mod win;

#[cfg(target_os = "macos")]
use mac as os;
#[cfg(windows)]
use win as os;

const BUFFER_LEN: usize = 32;

/// (code, item) pairs the listener matches against.
static CODES: RwLock<Vec<(String, Item)>> = RwLock::new(Vec::new());
/// Hands matches from the listener thread to the worker that does the typing.
static WORKER: OnceLock<Sender<Expansion>> = OnceLock::new();

struct Expansion {
    erase: usize,
    item: Item,
}

thread_local! {
    static BUFFER: RefCell<String> = const { RefCell::new(String::new()) };
    static LAST_WINDOW: RefCell<isize> = const { RefCell::new(0) };
}

pub fn set_codes(items: &[Item]) {
    let codes = items
        .iter()
        .filter(|i| !i.value.is_empty())
        .filter_map(|i| i.code.clone().map(|c| (c, i.clone())))
        .collect();
    *CODES.write().unwrap() = codes;
}

/// Turns short codes on or off. Off fully removes the keyboard listener.
pub fn set_enabled(enabled: bool) {
    if enabled {
        WORKER.get_or_init(spawn_worker);
        os::start();
    } else {
        os::stop();
    }
}

fn spawn_worker() -> Sender<Expansion> {
    let (tx, rx) = channel::<Expansion>();
    thread::spawn(move || {
        for job in rx {
            // Let the target app process the code's last keystroke first.
            sleep(Duration::from_millis(40));
            paste::send_backspaces(job.erase);
            sleep(Duration::from_millis(20));
            // Resolved now, not when saved, so a 2FA code is current.
            let result = store::output(&job.item).and_then(|text| paste::paste_text(&text));
            if let Err(e) = result {
                eprintln!("QuickFill: short code paste failed: {e}");
            }
        }
    });
    tx
}

/// Typing in a different window (or app) starts fresh.
fn window_changed(window: isize) {
    let switched = LAST_WINDOW.with(|last| {
        let changed = *last.borrow() != window;
        *last.borrow_mut() = window;
        changed
    });
    if switched {
        clear();
    }
}

fn backspace() {
    BUFFER.with(|b| {
        b.borrow_mut().pop();
    });
}

/// Adds typed text to the buffer and starts an expansion if a code matches.
fn typed(text: &str) {
    if text.chars().any(char::is_control) {
        clear();
        return;
    }

    let matched = BUFFER.with(|b| {
        let mut buffer = b.borrow_mut();
        buffer.push_str(text);
        let excess = buffer.chars().count().saturating_sub(BUFFER_LEN);
        if excess > 0 {
            let cut = buffer.char_indices().nth(excess).map_or(0, |(i, _)| i);
            buffer.drain(..cut);
        }
        let codes = CODES.read().unwrap();
        codes
            .iter()
            .find(|(code, _)| buffer.ends_with(code.as_str()))
            .map(|(code, item)| Expansion {
                erase: code.chars().count(),
                item: item.clone(),
            })
    });

    if let Some(job) = matched {
        clear();
        if let Some(worker) = WORKER.get() {
            let _ = worker.send(job);
        }
    }
}

fn clear() {
    BUFFER.with(|b| b.borrow_mut().clear());
}
