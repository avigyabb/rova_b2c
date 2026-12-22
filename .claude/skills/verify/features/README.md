# Ambora feature map

Each file here describes one user-facing feature of the Ambora iOS app: what it is, how to reach it, how to drive it with Maestro, and what observable end state proves it works.

**Critical selector caveat (RN New Architecture).** Every visible text on a screen collapses into ONE comma-joined `accessibilityText` blob on a parent node. Use regex substrings like `".*Welcome to.*"` in `assertVisible`, never plain literals. See `../SKILL.md` § Drive.

## Features

- `auth.md` — Sign Up, Login, Forgot Password
- `feed.md` — Following + Top tabs, post like/comment
- `profile.md` — user profile, categories, lists, settings
- `add.md` — create item / new list flow
- `explore.md` — discover other users' content
- `groups.md` — group chats and shared lists
