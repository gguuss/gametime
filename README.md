# GameTime

A lightweight, mobile-first web app for tracking how much time each player spends on their turns during board games.

**Live site:** https://gguuss.github.io/gametime/

## Features

- **Quick Game Setup**: Choose 2–10 players and enter custom player names.
- **Turn Tracking**: Use the **Next Player** button to advance in turn order, or tap any player's box to select them directly. Tap the currently active player to pause/resume.
- **Live Duration Charts**: Toggle between a **Pie/Donut** chart and a **Polygon (Radar)** chart showing each player's share of total turn time.
- **Mobile-Friendly**: Dark default theme, large touch targets, drift-free `Date.now()` timing, automatic `localStorage` persistence across reloads, and progressive Screen Wake Lock support.

## Project Structure

- `index.html` — Setup screen, active turn tracker, and native `<dialog>` reset confirmation.
- `styles.css` — Mobile-first dark styling, responsive player grid, and SVG chart layout.
- `app.js` — Game state, drift-free timing, live SVG Pie/Polygon chart rendering, and persistence.
- `ROADMAP.md` — Planned features and game-specific analytics roadmap.

## Build

GameTime is built with vanilla HTML, CSS, and JavaScript with **zero dependencies and no build step**. Edit `index.html`, `styles.css`, or `app.js` directly—changes take effect on reload.

## Run Locally

You can open `index.html` directly in a browser, or run a local static server from the repository root:

```sh
# Using Python 3
python3 -m http.server 8000

# Or using Node.js (npx)
npx serve .
```

Then open `http://localhost:8000` (or the printed URL) in your browser.

## Deploy

The repository is configured for **GitHub Pages** serving directly from the `main` branch root (`/`):

1. Commit your changes to `main`:
   ```sh
   git add -A
   git commit -m "Describe your change"
   ```
2. Push to GitHub:
   ```sh
   git push origin main
   ```
3. GitHub Pages automatically redeploys to https://gguuss.github.io/gametime/ within ~1 minute.

If deploying to a new fork or repository, enable GitHub Pages in **Settings → Pages → Source: Deploy from a branch (`main` / `/ (root)`)**, or via the GitHub CLI:

```sh
gh api --method POST repos/<owner>/<repo>/pages -f "source[branch]=main" -f "source[path]=/"
```

## Roadmap

See [ROADMAP.md](./ROADMAP.md) for planned features, including game-specific presets and statistics charting for games like **Twilight Imperium 4 (TI4)** and **Chess**.
