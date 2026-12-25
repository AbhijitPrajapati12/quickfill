//! Showing the popup picker next to the mouse pointer.

use std::sync::atomic::Ordering;

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
#[cfg(windows)]
use windows::Win32::{
    Foundation::POINT,
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST},
    UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI},
    UI::WindowsAndMessaging::GetCursorPos,
};

use crate::paste;
use crate::state::AppState;
use crate::window::unhide_app;

/// Picker size in logical pixels (scaled by the monitor's DPI).
const WIDTH: f64 = 248.0;
const HEIGHT: f64 = 232.0;
/// Gap between the pointer and the popup.
const OFFSET: i32 = 6;

/// Hotkey handler: opens the picker, or closes it if it's already open.
pub fn toggle(app: &AppHandle) {
    let Some(picker) = app.get_webview_window("picker") else {
        return;
    };
    if picker.is_visible().unwrap_or(false) {
        close(app);
        return;
    }

    let state = app.state::<AppState>();
    state.prev_hwnd.store(paste::foreground(), Ordering::SeqCst);

    let (x, y, w, h) = placement(app);
    let _ = picker.set_position(PhysicalPosition::new(x, y));
    let _ = picker.set_size(PhysicalSize::new(w, h));
    let _ = app.emit_to("picker", "picker:open", state.snapshot());
    unhide_app(app);
    let _ = picker.show();
    let _ = picker.set_focus();
}

/// Hides the picker and gives focus back to the app the user was typing in.
pub fn close(app: &AppHandle) {
    let prev = app.state::<AppState>().prev_hwnd.load(Ordering::SeqCst);
    // Refocus first, while we still own the foreground; the OS is stricter
    // about focus changes once our window is hidden.
    paste::focus_window(prev);
    if let Some(picker) = app.get_webview_window("picker") {
        let _ = picker.hide();
    }
}

/// The pointer position and the work area (screen minus taskbar, menu bar
/// or Dock) of the monitor it is on, in physical pixels.
struct Pointer {
    x: i32,
    y: i32,
    /// left, top, right, bottom
    work: (i32, i32, i32, i32),
    scale: f64,
}

#[cfg(windows)]
fn pointer(_app: &AppHandle) -> Pointer {
    unsafe {
        let mut pt = POINT::default();
        let _ = GetCursorPos(&mut pt);
        let monitor = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);

        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let _ = GetMonitorInfoW(monitor, &mut info);
        let work = info.rcWork;

        let (mut dpi_x, mut dpi_y) = (96u32, 96u32);
        let _ = GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y);
        Pointer {
            x: pt.x,
            y: pt.y,
            work: (work.left, work.top, work.right, work.bottom),
            scale: dpi_x as f64 / 96.0,
        }
    }
}

#[cfg(target_os = "macos")]
fn pointer(app: &AppHandle) -> Pointer {
    let pt = app.cursor_position().unwrap_or_default();
    let monitor = app
        .monitor_from_point(pt.x, pt.y)
        .ok()
        .flatten()
        .or_else(|| app.primary_monitor().ok().flatten());
    let (work, scale) = match monitor {
        Some(m) => {
            let area = m.work_area();
            let (left, top) = (area.position.x, area.position.y);
            let right = left + area.size.width as i32;
            let bottom = top + area.size.height as i32;
            ((left, top, right, bottom), m.scale_factor())
        }
        None => (
            (i32::MIN / 2, i32::MIN / 2, i32::MAX / 2, i32::MAX / 2),
            1.0,
        ),
    };
    Pointer {
        x: pt.x as i32,
        y: pt.y as i32,
        work,
        scale,
    }
}

/// Position and size in physical pixels: below-right of the pointer, flipped
/// to the other side when it would run off the monitor's work area.
fn placement(app: &AppHandle) -> (i32, i32, u32, u32) {
    let Pointer {
        x: px,
        y: py,
        work,
        scale,
    } = pointer(app);
    let (left, top, right, bottom) = work;
    let w = (WIDTH * scale).round() as i32;
    let h = (HEIGHT * scale).round() as i32;

    let mut x = px + OFFSET;
    if x + w > right {
        x = px - w - OFFSET;
    }
    let mut y = py + OFFSET;
    if y + h > bottom {
        y = py - h - OFFSET;
    }
    x = x.clamp(left, (right - w).max(left));
    y = y.clamp(top, (bottom - h).max(top));
    (x, y, w as u32, h as u32)
}
