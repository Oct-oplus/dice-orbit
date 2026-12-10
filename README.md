# Dice Orbit

> A bioluminescent circular tug-of-war dice game built for the **Web** and **Telegram HTML5 Games**, featuring zero-framework Vanilla JS, Canvas 2D particle FX, procedural PCM WAV audio for iOS/Android, and HMAC-SHA256 signed serverless leaderboards on Vercel.

![Dice Orbit Preview](docs/preview.jpg)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?style=flat-square&logo=javascript&logoColor=000)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=node.js&logoColor=fff)
![Vercel](https://img.shields.io/badge/Deploy-Vercel_Serverless-000000?style=flat-square&logo=vercel&logoColor=fff)
![Telegram Bot API](https://img.shields.io/badge/Telegram-HTML5_Game-26A5E4?style=flat-square&logo=telegram&logoColor=fff)
![License: MIT](https://img.shields.io/badge/License-MIT-a88bff?style=flat-square)

---

## How to Play

1. Both opponents share **one glowing orb** starting at **START** (`12 o'clock`) on a 12-node circular track.
2. **Player 1 (You)** rolls the dice (`1–6`) to push the orb **clockwise ↻** toward **FINISH** (`6 o'clock`).
3. **Player 2 / Bot** rolls to pull the orb **counter-clockwise ↺** toward **FINISH**.
4. **Exact-Finish Rule:** You cannot overshoot **FINISH**. If you are `3` steps away and roll `4`, `5`, or `6`, the orb stays put and the turn passes. Roll `1` or `2` to get closer, or `3` to land on **FINISH** and win!
5. **Streak Scoring (vs Bot):** Each win awards `100` base points + a speed bonus (fewer rolls = higher bonus) + a streak multiplier (`+40 × (streak - 1)`). Scores accumulate across consecutive wins and reset if the Bot wins.

---

## Key Engineering Highlights

- **Zero-Framework Frontend (`Vanilla JS + CSS + Canvas 2D`)**: Instant load times with a polar-coordinate circular board, data-attribute driven CSS state transitions, and a `devicePixelRatio`-aware 60fps particle system.
- **Procedural Binary WAV Audio Engine**: Generates 16-bit PCM `RIFF/WAVE` audio buffers in memory (`ArrayBuffer` + `DataView` → Base64) and plays them via an HTML5 `<audio>` pool with `navigator.audioSession.type = 'playback'`, bypassing iOS Safari / Telegram WKWebView silent-mode restrictions with **zero external audio files**.
- **Dual Web & Telegram Modes**:
  - **Web Browser:** Supports **vs Bot** (with `localStorage` personal best) and **2 Players** pass-and-play.
  - **Telegram Groups:** Launches directly via Inline Mode (`@BotUsername`) or `/play` and syncs streak scores to the native Telegram group leaderboard via `setGameScore`.
- **Cryptographic Score Integrity (`HMAC-SHA256`)**: Game launch URLs are signed server-side and verified with `crypto.timingSafeEqual` in `/api/score` to prevent score spoofing and timing attacks.
- **Serverless-First Backend**: Runs as Vercel Serverless Functions (`api/webhook.js`, `api/score.js`, `api/setup-webhook.js`) with an Express local dev server (`server.js`) sharing the same handler module (`api/_lib.js`).

---

## Project Structure

```text
dice-orbit/
├── api/
│   ├── _lib.js           # Shared HMAC signing, Telegram API client & update router
│   ├── webhook.js        # POST /api/webhook (Telegram commands, inline & Play button)
│   ├── score.js          # POST /api/score   (HMAC verification + setGameScore)
│   ├── setup-webhook.js  # GET  /api/setup-webhook (one-click Telegram webhook registration)
│   └── health.js         # GET  /api/health
├── public/
│   ├── index.html        # Semantic HTML + Telegram Games/WebApp SDKs + SVG icons
│   ├── styles.css        # Bioluminescent risograph theme & state-driven CSS
│   └── app.js            # Circular modulo engine, Canvas 2D FX & procedural WAV audio
├── docs/
│   └── preview.jpg       # Cover illustration
├── server.js             # Local Express dev server (Web preview + Telegram polling)
├── vercel.json           # Vercel serverless routing config
├── .env.example          # Environment variable template
└── package.json
```

---

## Quick Start

### Play Locally in Your Browser
```bash
git clone https://github.com/Oct-oplus/dice-orbit.git
cd dice-orbit
npm install
npm start
```
Open `http://localhost:3000` in your browser to play immediately (no Telegram token required for Web mode).

### Deploy to Vercel (Web + Telegram Bot)
1. Import this repository into **Vercel** and click **Deploy** (your Web version is live immediately!).
2. *(Optional — to enable Telegram Group play)*:
   - Create a bot via `@BotFather` (`/newbot`), enable inline mode (`/setinline`), and register the game (`/newgame`, short name `dice_orbit`).
   - Add `BOT_TOKEN`, `GAME_SHORT_NAME=dice_orbit`, and a random `SCORE_SECRET` in **Vercel → Settings → Environment Variables**, then **Redeploy**.
   - Visit `https://<your-vercel-domain>/api/setup-webhook` once to connect Telegram's webhook.

---

## License

Released under the [MIT License](LICENSE).
