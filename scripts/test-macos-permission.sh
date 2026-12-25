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

grant() {
  sudo sqlite3 "$TCC" "INSERT OR REPLACE INTO access
    (service, client, client_type, auth_value, auth_reason, auth_version, indirect_object_identifier, flags)
    VALUES ('kTCCServiceAccessibility', '$APP_ID', 0, 2, 4, 1, 'UNUSED', 0);"
}
# Types the code and reports what TextEdit holds afterwards.
code_works() {
  clear_document
  type_code
  local got; got=$(document)
  echo "-- $1: TextEdit has '$got'"
  shot "$1"
  [ "$got" = "$LINK" ]
}

echo "== Allow the permission while QuickFill runs"
pid=$(app_pid)
allowed_at=$SECONDS
grant
if wait_for 20 notice_gone; then
  echo "-- the notice went away after about $((SECONDS - allowed_at))s"
else
  echo "::warning::The notice is still shown 20s after allowing the permission"
fi

echo "== Short codes must work now"
if code_works 5-allowed-while-running; then
  [ "$(app_pid)" = "$pid" ] || fail "QuickFill restarted during the test"
  echo "RESULT: PASS, short codes started without restarting QuickFill"
  exit 0
fi

# Find out why: is it the running app, or did the permission not take effect?
echo "== Diagnosis: same check after reopening QuickFill"
kill "$pid"; sleep 2
open /Applications/QuickFill.app; sleep 8
if code_works 6-after-reopening; then
  fail "RESULT: short codes work only after reopening QuickFill"
fi
echo "== Diagnosis: again after restarting the permission service"
sudo killall tccd || true; sleep 2
kill "$(app_pid)" || true; sleep 2
open /Applications/QuickFill.app; sleep 8
if code_works 7-after-tccd-restart; then
  fail "RESULT: inconclusive, the permission took effect only after its service restarted"
fi
fail "RESULT: short codes never worked, even after reopening QuickFill"
