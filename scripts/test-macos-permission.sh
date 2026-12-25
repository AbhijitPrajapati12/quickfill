#!/bin/bash
# End-to-end check of the macOS Accessibility permission, run by the "macOS
# build" workflow on GitHub's Macs. It installs the .dmg, types ":gh" into
# TextEdit without the permission (nothing may happen), then allows it while
# QuickFill keeps running (":gh" must turn into the link).
#
# It edits the system's permission database, which only works on a CI machine
# with System Integrity Protection off. Don't run it on your own Mac.
#
# Usage: test-macos-permission.sh <QuickFill.dmg> <folder for screenshots>
set -euo pipefail

[ "${CI:-}" = true ] || { echo "This changes system permissions; it runs only in CI."; exit 1; }
DMG=$1
SHOTS=$2
APP_ID=com.quickfill.app
TCC="/Library/Application Support/com.apple.TCC/TCC.db"
DOC="$HOME/quickfill-test.txt"
LINK=https://github.com/
mkdir -p "$SHOTS"

shot() { screencapture -x "$SHOTS/$1.png" || true; }
fail() { echo "::error::$1"; shot failure; exit 1; }
trap 'shot last' EXIT

# Runs AppleScript inside QuickFill's process.
quickfill() {
  osascript -e 'tell application "System Events"' \
    -e "tell (first process whose bundle identifier is \"$APP_ID\")" \
    -e "$1" -e 'end tell' -e 'end tell'
}

# The text of everything in QuickFill's windows.
window_text() {
  osascript - "$APP_ID" <<'OSA' 2>/dev/null || true
on run argv
  set out to ""
  tell application "System Events"
    tell (first process whose bundle identifier is (item 1 of argv))
      repeat with w in windows
        repeat with e in (entire contents of w)
          try
            set out to out & (value of e as text) & linefeed
          end try
          try
            set out to out & (name of e as text) & linefeed
          end try
        end repeat
      end repeat
    end tell
  end tell
  return out
end run
OSA
}

# wait_for <seconds> <command...>: until the command succeeds.
wait_for() {
  local end=$((SECONDS + $1)); shift
  until "$@"; do
    [ $SECONDS -lt $end ] || return 1
    sleep 1
  done
}

notice_shown() { [[ "$(window_text)" == *"QuickFill needs your permission"* ]]; }
# An unreadable window must not count as "gone".
notice_gone() {
  local text; text=$(window_text)
  [[ -n "${text//[[:space:]]/}" && "$text" != *"QuickFill needs your permission"* ]]
}

focus_textedit() {
  open -a TextEdit "$DOC"
  sleep 2
}

document() {
  osascript -e 'tell application "System Events" to tell process "TextEdit" to get value of text area 1 of scroll area 1 of window 1'
}

clear_document() {
  focus_textedit
  osascript -e 'tell application "System Events"' -e 'keystroke "a" using command down' \
    -e 'key code 51' -e 'end tell'
  sleep 1
  [ -z "$(document)" ] || fail "Couldn't empty the TextEdit document"
}

type_code() {
  osascript -e 'tell application "System Events"' -e 'keystroke ":"' -e 'delay 0.2' \
    -e 'keystroke "g"' -e 'delay 0.2' -e 'keystroke "h"' -e 'end tell'
  sleep 3
}

# Opens the popup (Cmd+Shift+Space) and chooses its first item.
press_popup_choice() {
  osascript -e 'tell application "System Events"' \
    -e 'key code 49 using {command down, shift down}' -e 'delay 2' -e 'key code 36' -e 'end tell'
  sleep 3
}

frontmost() {
  osascript -e 'tell application "System Events" to get bundle identifier of first process whose frontmost is true'
}

echo "== Install"
mount=$(mktemp -d)
hdiutil attach -nobrowse -quiet -mountpoint "$mount" "$DMG"
cp -R "$mount/QuickFill.app" /Applications/
hdiutil detach -quiet "$mount"
sw_vers

echo "== Start without the permission"
: > "$DOC"
open /Applications/QuickFill.app
sleep 8
shot 1-first-start
# The system's own permission dialog would cover the window.
pkill -x universalAccessAuthWarn || true
quickfill 'set frontmost to true'
echo "-- window text:"; window_text

osascript - "$APP_ID" <<'OSA'
on run argv
  tell application "System Events"
    tell (first process whose bundle identifier is (item 1 of argv))
      repeat with e in (entire contents of window 1)
        try
          if role of e is "AXButton" and (name of e as text) starts with "Skip" then
            click e
            return "clicked"
          end if
        end try
      end repeat
    end tell
  end tell
  error "Skip button not found"
end run
OSA
wait_for 20 notice_shown || fail "The permission notice isn't shown"
shot 2-notice

echo "== Short codes must stay off"
clear_document
type_code
shot 3-without-permission
[ "$(document)" = ":gh" ] || fail "Expected ':gh' to stay as typed, got '$(document)'"

echo "== Without it, the popup must open the window with the notice"
focus_textedit
quickfill 'set visible to false' || true
focus_textedit
press_popup_choice
shot 4-popup-without-permission
[ "$(frontmost)" = "$APP_ID" ] || fail "Choosing an item didn't bring QuickFill to the front"
wait_for 10 notice_shown || fail "Choosing an item didn't show the notice"

echo "== Allow the permission while QuickFill runs"
pid=$(pgrep -f /Applications/QuickFill.app/Contents/MacOS)
sudo sqlite3 "$TCC" "INSERT OR REPLACE INTO access
  (service, client, client_type, auth_value, auth_reason, auth_version, indirect_object_identifier, flags)
  VALUES ('kTCCServiceAccessibility', '$APP_ID', 0, 2, 4, 1, 'UNUSED', 0);"
wait_for 30 notice_gone || fail "The notice is still shown after allowing the permission"
shot 5-allowed

echo "== Short codes must work now"
clear_document
type_code
shot 6-with-permission
[ "$(document)" = "$LINK" ] || fail "Expected '$LINK', got '$(document)'"

echo "== The popup must paste too"
clear_document
press_popup_choice
shot 7-popup-with-permission
[ "$(document)" = "$LINK" ] || fail "Popup: expected '$LINK', got '$(document)'"
[ "$(pgrep -f /Applications/QuickFill.app/Contents/MacOS)" = "$pid" ] || fail "QuickFill restarted during the test"
echo "Passed"
