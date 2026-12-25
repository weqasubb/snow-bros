# Snow Bros Arcade — 50 Stages & Online Co-op

A faithful, original browser recreation of the classic **Snow Bros** arcade game featuring:

- **Nick (1P) & Tom (2P)** pixel-art arcade sprites with idle, walk, jump, throw, and push animations.
- **Classic Snow Mechanics**: throw snow puffs to progressively coat enemies (`25% → 50% → 75% → FULL SNOWBALL`), push or kick snowballs across platforms, bounce off walls, trigger chain-reaction eliminations and multi-kill combo bonuses!
- **6 Distinct Enemy Types**: Red Imp, Fire Drake, Shadow Jumper, Whirlwind, Fuse Bomber, and Frost Brute.
- **50 Hand-Crafted Stages across 5 Worlds** (Frost Castle, Ember Fortress, Sky Citadel, Crystal Cavern, Shadow Keep).
- **5 Boss Encounters** at Stages `10, 20, 30, 40, 50` (King Chomp, Pyro Wyrm, Storm Cyclone, Frost Golem, Overlord Umbra).
- **Power-Ups & Bonuses**: Red (power), Blue (range), Yellow (speed), Green (giant invincible mode), food/gems, money bags, 1UP hearts, and `S-N-O-W` bonus letters.
- **Real Online 2-Player Co-op** over WebSockets (`node server/index.js`, **zero external dependencies**):
  - Private rooms with 4-character codes
  - Quick Match auto-pairing
  - Authoritative 60Hz server simulation (`shared/engine.js`) with synchronized enemies, snowballs, combos, and stage progression
  - Automatic session-token reconnection (45s grace window)
- **Mobile & Desktop**: crisp scaled `320×240` pixel-art canvas, multi-touch controls with slideable Left/Right pad, fullscreen option, and Web Audio chiptune SFX/BGM.

## Quick Start

```bash
node server/index.js
```

Open `http://localhost:8080` on desktop or mobile.

## Playing Online Across Separate Internet Connections

Deploy this repo (it uses pure Node.js with **zero npm dependencies**) to any host supporting WebSockets:

- **Render / Railway / Fly.io**: use the included `Dockerfile` or start command `node server/index.js` (`PORT` env var supported).
- Share the deployed `https://...` URL with Player 2 — both players connect automatically via `wss://`.
- You can also override the WebSocket URL directly in **Online 2P Co-op → Server Connection Settings**.

## Automated Verification

```bash
npm test
```
