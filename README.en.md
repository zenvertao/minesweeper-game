# Minesweeper Game

<div align="center">
  <p>A polished Minesweeper experience crafted for desktop and mobile browsers</p>
  <p><a href="https://zenvertao.github.io/minesweeper-game/">🎮 Live Demo</a></p>
  <p>English | <a href="README.md">中文</a></p>
</div>

## ✨ Features
- Responsive board that maximizes space on phones with zero-margin layout
- Centered restart overlay with subtle blur and contextual action text
- Local leaderboard that records best times and lets you rename entries inline
- Consistent light/dark themes, including tuned colors for tiles, numbers, mines, and flags
- Developer mode: append `?dev=1` to unlock custom presets and the Backquote answer overlay

## 🎮 Controls
- Desktop
  - Reveal: Left click
  - Flag: Right click
- Mobile
  - Reveal: Tap a tile
  - Flag: Long-press a tile

## 🚀 Getting Started
### Run directly
Download the project and open `index.html` in a modern browser.

### Local server (recommended)
```bash
python3 -m http.server 8080
# or
npx http-server -p 8080
```

## 📁 Project Structure
```
.
├─ assets/favicon.svg       # Site icon
├─ index.html               # Single-page entry that links CSS and JS
├─ assets/
│  ├─ css/styles.css        # Global styles: layout, board, overlay, leaderboard
│  └─ js/
│     ├─ main.js            # UI coordination, responsive layout, theme, leaderboard
│     ├─ game.js            # Core game logic, pointer handling, cover overlay
│     ├─ leaderboard.js     # Local leaderboard storage and rendering
│     ├─ audio.js           # Sound effect wiring
│     └─ config.js          # Preset definitions and validation limits
```

## 🏆 Leaderboard
- Stores top results in localStorage with name, elapsed time, and timestamp
- Highlights the latest entry when you win and reach the leaderboard
- Allows editing your nickname at any time and syncs existing records automatically

## 🔧 Compatibility
- Works on modern Chrome, Firefox, Edge, and Safari (including iOS)
- Serving through a local web server avoids module loading issues from the `file://` protocol

---

<div align="center">
  <p>Made with ❤️ by Zenver Tao</p>
  <p><a href="LICENSE">License: MIT</a></p>
</div>
