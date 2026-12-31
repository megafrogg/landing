# wrathofgeb.com Landing Page

Static landing page for `wrathofgeb.com` featuring an interactive macOS-style Terminal window where every submitted command returns `zsh: permission denied: <cmd>`.

## Files

- `index.html` — Page structure and Terminal window markup
- `styles.css` — macOS Terminal styling, dark desktop backdrop, responsive layout
- `engine.js` — Pluggable command engine (`PermissionDeniedEngine`, ready to swap for an `inkjs` story engine later)
- `terminal.js` — Interactive terminal emulator (typing, caret navigation, command history, Ctrl+C/U/W/A/E, drag/resize/zoom/minimize/close window controls, live `cols×rows` titlebar)

## Local Preview

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Swapping in an Ink Story Later

Add `inkjs` and replace `PermissionDeniedEngine` in `terminal.js` with an engine implementing:

- `getBaseTitle()` — Titlebar label prefix
- `getPrompt()` — Prompt string
- `onBoot(io)` — Initial boot/opening passage
- `onCommand(rawInput, io)` — Handles submitted input using `io.println()`, `io.printStream()`, `io.clear()`, `io.setPrompt()`, and `io.setBaseTitle()`
