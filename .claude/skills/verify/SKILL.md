---
name: verify
description: Drive the Ambora iOS app in the simulator (Expo dev build, bundle id com.swing.b2capp) with Maestro to prove behavior — launch Metro + the installed .app, run a Maestro flow against the booted sim, capture screenshot + flow report evidence under .claude/skills/verify/evidence/, clean up on exit. Use whenever a change needs more than "it compiled" — login flow, Feed/Explore/Add/Groups/Profile screens, rerank, comments, deep links via amborasocial://.
---

# verify

Drive the real Ambora app the way a user would, prove the change works, save the evidence.

## Why it exists

Type-check and build success tell you the bundle is syntactically valid. They do not tell you a tap reaches a screen, Firebase returns data, or a rerank actually reorders. This skill is how an agent proves behavior against the real target: iOS Simulator running the installed `ambora.app` dev build, driven by Maestro, observed with `xcrun simctl` screenshots.

Read the [feature map](features/README.md) for what the app does and what observable state proves each feature works.

## Preconditions (one-time, per machine)

1. Xcode + iOS 26 Simulator installed (`xcrun simctl list runtimes` shows iOS 26.x).
2. Maestro CLI: `brew tap mobile-dev-inc/tap && brew install mobile-dev-inc/tap/maestro`. Requires Java; helpers set `JAVA_HOME`.
3. An iOS debug build exists at `~/Library/Developer/Xcode/DerivedData/ambora-*/Build/Products/Debug-iphonesimulator/ambora.app`. Build via Xcode or `npx expo run:ios` if missing.
4. Test creds in env when needed: `export AMBORA_TEST_EMAIL=... AMBORA_TEST_PASSWORD=...`. Never commit these.

## Launch

```bash
bash .claude/skills/verify/helpers/launch.sh
```

**Ready** = the Sign Up screen ("Welcome to ambora\social") or (if session saved) the Profile tab is visible. Confirm with a screenshot, not a log line.

## Doctor

```bash
bash .claude/skills/verify/helpers/doctor.sh
```

Checks sim booted, app installed, Metro on 8081, screenshot works, Maestro available. Non-zero → re-run Launch.

## Drive

Flows live in `flows/`. Example:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home
export PATH="$JAVA_HOME/bin:$PATH"
maestro test .claude/skills/verify/flows/<flow>.yaml \
  --format junit \
  --output .claude/skills/verify/evidence/<flow>-report.xml
```

**Selectors — critical gotcha.** This RN app on the New Architecture exposes *every visible text on a screen as one combined `accessibilityText` string* on a parent node, comma-joined. There is no per-Text accessibility node and no `testID` on most elements.

- `assertVisible: "Welcome Back!"` with plain literal **fails**.
- `assertVisible: ".*Welcome Back.*"` (regex substring) **works**.
- `tapOn` by text usually fails too — use `tapOn: { point: "X%,Y%" }` with coordinates from the screenshot, or add a `testID` and `tapOn: { id: "foo" }`.

Dump the hierarchy with `maestro hierarchy` to see what's exposed.

**Known text handles** (re-grep when a flow breaks):

| Screen | Handle |
|---|---|
| Sign Up (unauthed landing) | "Welcome to", "ambora\social", placeholders `username`/`email`/`password`/`confirm password`, button `sign up`, link `Login Here.` |
| Login | "Welcome Back! 🎉", placeholders `email`/`password`, link `Sign up here.` |
| Forgot password | "Forgot Your Password? 🤔", placeholder `email`, "Back To Login." |
| Bottom tabs | Order: Feed, Explore, Add, Groups, Profile. Default post-login: Profile. |

**Deep links.** URL scheme is `amborasocial://`. `xcrun simctl openurl booted "amborasocial://<path>"` jumps past navigation.

## Evidence

Every run writes to `.claude/skills/verify/evidence/<timestamp>-<flow>/`:

- `report.xml` — Maestro JUnit output
- `before.png`, `after.png` — framing the action (`xcrun simctl io booted screenshot <path>`)
- `metro.log` tail — relevant JS errors
- `firebase-state.json` — optional DB snapshot for side-effect verification

**Proof standards:**
- Exercise the real user path, never call handlers directly.
- Before + after screenshots, not just the final screen.
- Verify DB side effects — optimistic UI updates lie.
- No mocks of Firebase, auth, or storage.

A passing Maestro report alone isn't proof; the screenshots and DB snapshots are.

## Cleanup

```bash
bash .claude/skills/verify/helpers/teardown.sh
```

Terminates the app, kills Metro PID from `/tmp/ambora-verify/metro.pid`, shuts down sim only if Launch booted it. Evidence under `.claude/skills/verify/evidence/` is **never** deleted.

## Isolation

- One booted sim only; multiple make Maestro non-deterministic.
- Metro on 8081 is process-wide; kill another Expo project before Launch or you'll serve the wrong bundle.

## Helpers

- `helpers/launch.sh` — boot sim if needed, start Metro, install + launch app, wait for bundle
- `helpers/doctor.sh` — read-only health check
- `helpers/teardown.sh` — reverse of launch, preserves evidence
