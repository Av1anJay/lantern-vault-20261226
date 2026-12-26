# Lantern Deep II — The Sunken Vault

[![make.fun bounty](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200)
[![rank](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200/Av1anJay/lantern-vault-20261226/rank.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200/Av1anJay/lantern-vault-20261226)
[![reward](https://make.fun/badge/best-dungeon-crawler-game-20261226-1200/Av1anJay/lantern-vault-20261226/reward.svg)](https://make.fun/bounty/best-dungeon-crawler-game-20261226-1200/Av1anJay/lantern-vault-20261226)

A turn-based dungeon crawler in a single static page. Five procedurally
generated depths — the Mossy Gate, the Flooded Crypt, the Ember Forge, the
Frost Reliquary and the Sunken Vault — each with its own palette, floor
features and bestiary, ending in a boss fight against the Vault Warden.
Pure HTML/canvas: no libraries, no image or audio files, nothing fetched.
Every tile, creature, lantern and sound effect is generated in code
(vector art + WebAudio synthesis), and the whole game runs offline in a
desktop browser at 1280×720, CSS-scaled to fit the window.

## How to play

- **Descend.** Each depth is a fresh maze of rooms and corridors shrouded in
  fog of war; your lantern reveals a flickering radius around you, explored
  tiles stay dimly remembered, and the minimap tracks stairs, foes and you.
  Step on the glowing stairs ▼ to go deeper (and catch your breath, +6 HP).
- **Fight by bumping.** Move into an enemy to strike it; every step you take,
  the dungeon takes one too. Critical hits, dodges, floating damage, screen
  shake and particles sell every blow.
- **Know your foes.** Gloom Rats chase, Vault Slimes and Forge Ogres tank,
  Crypt Archers and Drowned Acolytes shoot from range and keep their
  distance, Pale Wraiths drift diagonally, and Coin Goblins steal your gold
  and flee — run them down to get it back.
- **Loot and grow.** Gold, six weapons, five armors, potions, three scrolls
  (Embers, Storms, Blink), chests and six run-defining relics (Sun Lens,
  Thorn Circlet, Vampire Chalice, Pilgrim Boots, Drowned Bell, Second
  Heart). Kills grant XP; each level you pick one of three stacking
  blessings.
- **Kill the Warden.** On Depth V the boss telegraphs a 3×3 lantern-mace
  slam (red tiles — move!), hurls violet fire, and summons the vault dead
  at ⅔ and ⅓ health. Victory unlocks the Golden Lantern for future runs;
  death shows your run's epitaph and stats.

## Modes

- **Story** — gentler foes for a first descent.
- **Expedition** — the intended difficulty, double score.
- **Nightmare** — cruel foes, quadruple glory.

Runs, victories, best depth, best score, the Golden Lantern unlock and the
mute preference persist in `localStorage`. The title screen also hosts a
How to Play guide and a Bestiary & Relics gallery with every creature's
stats and behaviour.

## Controls

- **Keyboard:** `WASD`/arrows move (bump to attack), `Space` wait,
  `Q` drink a potion, `1`–`8` use/equip pack items, `H` help, `P`/`Esc`
  pause, `M` mute, `Enter` confirm.
- **Mouse / touch:** click a tile to pathfind there (path preview on hover),
  click a foe to walk up and strike, click pack items to use/equip, click
  mode cards and buttons. Hovering shows item and enemy tooltips.
- `?seed=N` makes the dungeon, loot and combat rolls reproducible;
  `?shot=cover|title|boss|victory|death` stages the screenshot scenes.

## Running locally

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Node 22, standard library only — no install, no build step. Or open
`game/index.html` through any static file server.

## Building the submission dossier

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` with the vendored make.fun library in `vendor/`.

## Layout

```
game/index.html        page shell (canvas + status line)
game/src/rng.js        seeded RNG (?seed=N) and per-tile decoration hash
game/src/data.js       depth themes, bestiary, loot, skills, relics, modes
game/src/dungeon.js    procedural rooms/corridors, line of sight, BFS paths
game/src/art.js        all vector art: tiles, creatures, hero, item icons
game/src/audio.js      synthesized WebAudio sound effects
game/src/main.js       scenes, turn engine, enemy AI, HUD, input, ?shot= staging
screenshots/           1-cover.jpg (mid-combat), 2-title.jpg, 3-boss.jpg, 4-victory.jpg
shots.json             staged ?shot= states the screenshots were captured from
main.ts / serve.ts     dossier entry point and local static server
vendor/makefun-game.ts vendored make.fun dossier library (unchanged from the kit)
```
