#!/usr/bin/env bash
# Read-only: is the currently-booted instance worth driving? Exit non-zero on first failure.
set -u
BUNDLE_ID=com.swing.b2capp
fail=0

check() {
  local name=$1; shift
  if "$@" >/dev/null 2>&1; then
    echo "  ok: $name"
  else
    echo "  FAIL: $name"
    fail=1
  fi
}

echo "doctor:"
check "sim booted" bash -c 'xcrun simctl list devices booted | grep -q Booted'
check "app installed" bash -c "xcrun simctl listapps booted | grep -q $BUNDLE_ID"
check "Metro on 8081" curl -sf http://localhost:8081/status
check "screenshot capture" bash -c 'xcrun simctl io booted screenshot /tmp/ambora-verify/_doctor.png && rm -f /tmp/ambora-verify/_doctor.png'

export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home}
export PATH="$JAVA_HOME/bin:$PATH"
check "maestro available" bash -c 'command -v maestro'

exit $fail
