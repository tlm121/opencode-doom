# opencode-doom

A DOOM-inspired first-person raycasting shooter that runs natively inside the [OpenCode](https://opencode.ai) TUI as a plugin. No game engine, no external server, no extra runtime packages — just a Solid/OpenTUI plugin rendered with colored half-block cells.

![opencode-doom gameplay](docs/screenshot.png)

## Features

- First-person raycast renderer (half-block pixels, textured walls, lighting, sprites, particles, muzzle flash)
- 11 hostiles, two weapons, pickups, health/ammo, death and victory screens, restart
- Mouse look, click/hold to fire, keyboard controls, responsive movement smoothing
- Cursor hidden while playing and restored when returning to OpenCode
- Live side panel (`MODEL // ACTIVITY`) showing the active session's model, status, current tool call, reasoning, or streamed text
- Live minimap (at terminal widths where there is room)
- Tiny release: `opencode-doom.zip` is under 10 KB compressed

## Requirements

- OpenCode TUI v2 (built and tested against v2.6.4)
- A truecolor terminal with mouse reporting support
- `node` available in `PATH` (used by `install.sh` to register the plugin in `cli.json`)

## Install

### Option A — install from the release ZIP

Download [`opencode-doom.zip`](https://github.com/tlm121/opencode-doom/raw/main/opencode-doom.zip) or clone the repo, then:

```sh
unzip opencode-doom.zip -d opencode-doom
./opencode-doom/install.sh
```

### Option B — clone the repo and install the prebuilt plugin

```sh
git clone https://github.com/tlm121/opencode-doom.git
./opencode-doom/dist/install.sh
```

### Manual install

```sh
mkdir -p "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/doom"
cp dist/tui.tsx dist/package.json "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/doom/"
```

Then add the plugin directory to the `plugins` array in
`${XDG_CONFIG_HOME:-$HOME/.config}/opencode/cli.json`:

```json
{
  "plugins": ["*", "/home/YOU/.config/opencode/doom"]
}
```

### Finish

Restart OpenCode, then type `/doom` in the prompt and press Enter. The first time, press `Enter`, `Space`, or click to start the game.

## How to play

Kill all 11 hostiles. When the last one dies the green exit portal unlocks — step into it to win. Find ammo boxes (`+10` shells) and medkits (`+25` health) around the map.

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Move and strafe (`←` / `→` turn) |
| Mouse move / drag | Look around |
| Left click | Start / restart; fire; hold to keep firing |
| `Space` / `F` / `J` | Fire; hold to keep firing |
| `1` / `2` | Select shotgun / pistol |
| `Enter` / `Space` | Start from title; restart after death or victory |
| `R` | Restart after death or victory |
| `Esc` | Return to OpenCode (restores your cursor) |

Weapon cooldown is enforced, so holding fire repeats at each weapon's cadence (shotgun is slower and spends 2 shells per blast; pistol is faster and spends 1).

### Side panel: what the model is doing

The right-hand panel refreshes live from the active OpenCode session:

- Model ID
- Status: `RUNNING`, `IDLE`, `ERROR`, or `NO SESSION`
- Current activity label: `TOOL · <name>`, `THINKING`, `WRITING`, `WAITING`, `IDLE`, or `ERROR`
- Current detail: the running tool's command/path/input, reasoning text, or streamed response text, wrapped to the panel width

The panel appears when the terminal is at least 68 columns wide and 18 rows tall; on narrower terminals the game takes the full width. The side panel adjusts its width across terminal sizes (tested at 140×42 and 80×24).

## Uninstall

```sh
rm -rf "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/doom"
```

Remove the `/.../opencode/doom` entry from the `plugins` array in `cli.json`, then restart OpenCode.

## Development

Requirements: Node.js, Python 3, and the Python `zopfli` package for ZIP building.

```sh
npm install
npm test                 # headless gameplay/logic regression tests
npm run build            # bundle src into dist/tui.tsx (esbuild + Babel parser + terser)
python3 -m pip install -r requirements-dev.txt
npm run zip              # rebuild opencode-doom.zip from dist/
```

Source layout:

- `game.ts` — map, raycasting, weapons, enemy AI, pickups, game-state machine
- `tui.tsx` — Solid/OpenTUI plugin, renderer, input, HUD, title/win/death screens, sidebar
- `test.mjs` — headless gameplay tests
- `build.mjs` — esbuild bundle, JSX-safe terser pass, property mangling
- `mkzip.py` — deterministic zopfli ZIP writer
- `dist/` — shippable files: `tui.tsx`, `install.sh`, `README.md`, `package.json`
- `opencode-doom.zip` — release archive (contains `tui.tsx`, `install.sh`, `README.md`)

The release ZIP is built from `dist/` with `npm run zip`; `dist/tui.tsx` is the single-file bundle that OpenCode loads.
