# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

NOVA DRIFT is a single-page arcade space game built with plain HTML/CSS/JS — no framework, no build step, no package manager, no dependencies. The entire game is three static files served as-is.

## Running the game

There is no build/compile/lint/test step. To run it locally, serve the directory with any static file server and open it in a browser, e.g.:

```bash
python -m http.server 8080
```

(This matches the `static-server` config in `.claude/launch.json` used by the preview tool.) Opening `index.html` directly via `file://` also works since there are no ES modules or fetch calls to local files.

## Architecture

- **[index.html](index.html)** — DOM shell only: the `<canvas id="game">` element plus HTML/CSS overlay screens (start, pause, game over) and the HUD (score/lives/level). All overlay text and buttons live here; `game.js` toggles their visibility via `.hidden` class rather than drawing them on canvas.
- **[style.css](style.css)** — arcade neon visual theme (Google fonts "Press Start 2P" + "Orbitron", glow/shadow effects, animations). Overlay screens are centered flex layouts absolutely positioned over the canvas.
- **[game.js](game.js)** — the entire game logic in one file, structured top-to-bottom as:
  - **Canvas/DPR setup** — `resize()` handles devicePixelRatio scaling; called on load and window resize.
  - **Audio** — sound effects (`sfx.collect`, `sfx.hit`, `sfx.shield`, `sfx.gameover`, `sfx.levelup`) are synthesized at runtime with raw WebAudio oscillators/gain nodes (`beep()`), not audio files.
  - **Input** — keyboard state tracked in a `keys{}` map (arrows + WASD), read each frame in `update()`; touch input tracked separately via `touchTarget` (drag-to-move) for mobile.
  - **Entity model** — plain object literals (not classes) for `player`, and arrays `asteroids`, `orbs`, `particles`. Each entity type has a `spawnX()` factory function and is mutated in place each frame, then filtered/spliced when off-screen or consumed.
  - **Game state machine** — top-level mutable flags `running`, `paused`, `over` control both the `update()`/`draw()` loop behavior and which HTML overlay is shown. `startGame()`, `togglePause()`, and `endGame()` are the only functions that transition between these states.
  - **Difficulty curve** — driven by `timeSinceStart`: `difficultyFactor()`, `asteroidInterval()`, and `orbInterval()` scale spawn rate/speed continuously, and `level` increments every 15s (recomputed in `update()`).
  - **Main loop** — a single `requestAnimationFrame` loop (`loop()`) computes `dt` and calls `update(dt)` then `draw()`; the loop keeps scheduling itself whenever `running || paused` so the pause overlay stays responsive without a separate render path.
  - **Rendering** — `draw()` clears the canvas, applies a screen-shake translate, then draws (in order) starfield, orbs, asteroids, particles, player. Everything is drawn with canvas gradients/`shadowBlur` for the glow look rather than sprites/images.
  - **Persistence** — best score only, via `localStorage.getItem/setItem('novadrift_best', ...)`.

## Conventions to preserve when editing

- Keep the "no build tools, no dependencies" constraint — this is meant to run by opening/serving static files directly.
- Sound effects and visuals are procedural (WebAudio beeps, canvas gradients/shapes) rather than external asset files; follow this pattern for new effects instead of introducing binary assets unless asked.
- Entities are plain objects mutated in arrays with manual splice-on-removal, not classes — match this style when adding new entity types (e.g. a new hazard or power-up).
- Overlay screens are real DOM elements toggled with the `.hidden` CSS class, not drawn on canvas — add new UI screens the same way.
