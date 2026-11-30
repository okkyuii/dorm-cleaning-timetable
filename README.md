# Dorm Cleaning Timetable

A free web app for your 8-housemate fixed dorm cleaning schedule (`buang sampah`, `kemas meja`, `cuci singki`, and `sapu lantai`), with blank unassigned cells, daily task lookup, housemate filter, print view, Google sign-in + Firebase chat, and GitHub Pages deployment (`npm run deploy`).

## Quick Start

1. Extract this zip folder.
2. Replace `YOUR_GITHUB_USERNAME` in `package.json` and `dorm-cleaning-roster` if you use a different repo name in `vite.config.js` and `package.json`.
3. Paste your Firebase Web App credentials into `FIREBASE_CONFIG` inside `src/App.jsx` (and enable Google sign-in + Firestore in Firebase).
4. Run:
   ```bash
   npm install
   npm run deploy
   ```
5. In GitHub **Settings -> Pages**, deploy from the `gh-pages` branch (`/(root)`).
