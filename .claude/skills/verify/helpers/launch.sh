#!/usr/bin/env bash
# Boot sim (marker: "booted-by-us" when we did it), start Metro, install + launch Ambora.
# Idempotent: safe to re-run.
set -u
STATE_DIR=/tmp/ambora-verify
mkdir -p "$STATE_DIR"
BUNDLE_ID=com.swing.b2capp
SIM_NAME="iPhone 17 Pro"
REPO=/Users/neilrayamajhi/rova_b2c

export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home}
export PATH="$JAVA_HOME/bin:$PATH"

# 1. Sim
if ! xcrun simctl list devices booted 2>/dev/null | grep -q Booted; then
  echo "booting $SIM_NAME..."
  xcrun simctl boot "$SIM_NAME"
  touch "$STATE_DIR/booted-by-us"
fi
open -a Simulator

# 2. Metro
if ! curl -sf http://localhost:8081/status >/dev/null 2>&1; then
  echo "starting Metro..."
  (cd "$REPO" && CI=1 EXPO_NO_TELEMETRY=1 nohup npx expo start >"$STATE_DIR/metro.log" 2>&1 &)
  echo $! > "$STATE_DIR/metro.pid"
  # Wait up to 60s for Metro to answer
  for i in $(seq 1 60); do
    curl -sf http://localhost:8081/status >/dev/null 2>&1 && break
    sleep 1
  done
else
  echo "Metro already on 8081"
fi

# 3. Install + launch
APP=$(ls -td ~/Library/Developer/Xcode/DerivedData/ambora-*/Build/Products/Debug-iphonesimulator/ambora.app 2>/dev/null | head -1)
if [[ -z "$APP" ]]; then
  echo "no debug build found; run: cd $REPO && npx expo run:ios" >&2
  exit 1
fi
echo "installing $APP"
xcrun simctl install booted "$APP"
xcrun simctl terminate booted "$BUNDLE_ID" 2>/dev/null
xcrun simctl launch booted "$BUNDLE_ID"

# 4. Wait for bundle
echo "waiting for bundle..."
for i in $(seq 1 90); do
  if grep -qE "BUNDLE.*100%|iOS Bundled" "$STATE_DIR/metro.log" 2>/dev/null; then
    echo "bundle ready"
    exit 0
  fi
  sleep 1
done
echo "bundle did not finish in 90s; check $STATE_DIR/metro.log" >&2
exit 2
