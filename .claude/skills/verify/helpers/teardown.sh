#!/usr/bin/env bash
# Terminate app, kill Metro we started, shut down sim only if we booted it.
# Never deletes evidence/.
set -u
STATE_DIR=/tmp/ambora-verify
BUNDLE_ID=com.swing.b2capp

xcrun simctl terminate booted "$BUNDLE_ID" 2>/dev/null

if [[ -f "$STATE_DIR/metro.pid" ]]; then
  pid=$(cat "$STATE_DIR/metro.pid")
  [[ -n "$pid" ]] && kill "$pid" 2>/dev/null
  rm -f "$STATE_DIR/metro.pid"
fi
pkill -f "expo start" 2>/dev/null

if [[ -f "$STATE_DIR/booted-by-us" ]]; then
  echo "shutting down sim (we booted it)"
  xcrun simctl shutdown booted
  rm -f "$STATE_DIR/booted-by-us"
fi

echo "teardown complete; evidence preserved under .claude/skills/verify/evidence/"
