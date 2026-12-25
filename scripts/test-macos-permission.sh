#!/bin/bash
# End-to-end check of the macOS Accessibility permission, run by the "macOS
# build" workflow on GitHub's Macs. It installs the .dmg, types ":gh" into
# TextEdit without the permission (nothing may happen), then checks that
# choosing an item in the popup brings up QuickFill's window with the notice.
#
# Usage: test-macos-permission.sh <QuickFill.dmg> <folder for screenshots>
set -euo pipefail

[ "${CI:-}" = true ] || { echo "This installs an app and types into others; it runs only in CI."; exit 1; }
DMG=$1
SHOTS=$2
APP_ID=com.quickfill.app
TCC="/Library/Application Support/com.apple.TCC/TCC.db"
DOC="$HOME/quickfill-test.txt"
LINK=https://github.com/
mkdir -p "$SHOTS"
AX=$(mktemp -d)/ax
swiftc -o "$AX" "$(dirname "$0")/ax.swift"

shot() { screencapture -x "$SHOTS/$1.png" || true; }
fail() {
  echo "::error::$1"
  echo "-- front app: $(frontmost)"
  echo "-- QuickFill's windows:"; window_text
  echo "-- TextEdit: '$(document 2>&1)'"
  shot failure
  exit 1
}
trap 'shot last' EXIT

# Runs AppleScript inside QuickFill's process.
quickfill() {
  osascript -e 'tell application "System Events"' \
    -e "tell (first process whose bundle identifier is \"$APP_ID\")" \
    -e "$1" -e 'end tell' -e 'end tell'
}

app_pid() { pgrep -f /Applications/QuickFill.app/Contents/MacOS; }

# The text of everything in QuickFill's windows.
window_text() { "$AX" text "$(app_pid)" || true; }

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
  [[ "$text" == *"SHORT CODE"* && "$text" != *"QuickFill needs your permission"* ]]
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
press_skip() { "$AX" press "$(app_pid)" Skip; }
wait_for 30 press_skip || fail "Couldn't press Skip on the welcome screen"
wait_for 20 notice_shown || fail "The permission notice isn't shown"
shot 2-notice

echo "== Short codes must stay off"
clear_document
type_code
shot 3-without-permission
[ "$(document)" = ":gh" ] || fail "Expected ':gh' to stay as typed, got '$(document)'"

# Opens the popup from TextEdit and chooses the first item; QuickFill's window
# must then be in front with the notice. Problems are collected, not fatal, so
# one run shows every result.
PROBLEMS=0
problem() { echo "::error::$1"; PROBLEMS=$((PROBLEMS + 1)); }
check_popup_notice() {
  local name=$1 front
  focus_textedit
  echo "-- $name: before the popup, front=$(frontmost)"
  osascript -e 'tell application "System Events" to key code 49 using {command down, shift down}'
  sleep 2
  front=$(frontmost)
  shot "$name-popup"
  echo "-- $name: popup open, front=$front"; window_text | grep -E "AXWindow|paste|GitHub" || true
  if [ "$front" != "$APP_ID" ]; then
    problem "$name: the popup didn't open"
    return
  fi
  osascript -e 'tell application "System Events" to key code 36'
  sleep 3
  front=$(frontmost)
  shot "$name-chosen"
  echo "-- $name: item chosen, front=$front"
  [ "$front" = "$APP_ID" ] || problem "$name: choosing an item didn't bring QuickFill to the front"
  wait_for 10 notice_shown || problem "$name: the notice isn't shown"
  echo "-- $name: TextEdit is '$(document)'"
}

echo "== Without it, the popup must open the window with the notice (window closed)"
"$AX" close "$(app_pid)" || problem "Couldn't close QuickFill's window"
sleep 1
check_popup_notice closed

echo "== The same when the whole app is hidden, as with Cmd+H"
quickfill 'set visible to false'
sleep 1
echo "-- hidden: visible=$(quickfill 'get visible')"
check_popup_notice hidden

[ "$PROBLEMS" = 0 ] || { echo "$PROBLEMS problem(s), see above"; exit 1; }
echo "Passed"
