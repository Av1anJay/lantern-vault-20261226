// Lantern Deep II — The Sunken Vault
// A turn-based, procedurally generated dungeon crawler. Five themed depths,
// five enemy behaviours plus a boss, loot, skills, relics and meta progress.
// No libraries, no assets, no network: vector art + synthesized audio only.
import { makeRng, seedFromUrl, tileHash } from './rng.js';
import { DEPTHS, ENEMIES, WEAPONS, ARMORS, CONSUMABLES, SKILLS, RELICS, MODES } from './data.js';
import { generateDungeon, isFloor, hasLos, findPath, MAP_W, MAP_H, WALL } from './dungeon.js';
import { rr, circle, shade, drawFloorTile, drawWallTile, drawStairs, drawChest, drawItemIcon, drawGlyph, drawCreature, drawHero, drawTorch } from './art.js';
import { sfx } from './audio.js';

const W = 1280, H = 720, TILE = 44, VIEW_W = 896;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SEED = seedFromUrl();
const SHOT = params.get('shot');

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- meta progression (localStorage) ----------
const META_KEY = 'lantern-vault-meta-v1';
let meta = { runs: 0, wins: 0, bestDepth: 0, bestScore: 0, goldenLantern: false };
try { meta = { ...meta, ...JSON.parse(localStorage.getItem(META_KEY) || '{}') }; } catch { /* fresh */ }
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* ignore */ } }

// ---------- game state ----------
let rng = makeRng(SEED);
let scene = 'title'; // title | help | bestiary | game | levelup | dead | victory
let overlay = null; // help | pause (over the game scene)
let selectedMode = 'expedition';
let mode = MODES[1];
let depth = 1;
let dungeon = null;
let player = null;
let enemies = [];
let floorItems = [];
let chests = [];
let explored = new Set();
let visible = new Set();
let logLines = [];
let particles = [];
let floats = [];
let projectiles = [];
let telegraphs = []; // boss slam tiles {x,y}
let camX = 0, camY = 0;
let shake = 0;
let turnCount = 0;
let pendingLevels = 0;
let levelChoices = [];
let pathQueue = [];
let pathTarget = null;
let pathTimer = 0;
let hoverTile = null;
let mouse = { x: -99, y: -99 };
let buttons = [];
let invCells = [];
let banner = null; // {title, sub, t}
let bossRef = null;
let stats = null;
let titleDungeon = null;
let elapsed = 0;
let runSeed = SEED;

const key = (x, y) => `${x},${y}`;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const theme = () => DEPTHS[depth - 1];

function log(msg, color = '#cfd6e4') {
  logLines.push({ msg, color });
  if (logLines.length > 40) logLines.shift();
}
function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function newPlayer() {
  return {
    x: 0, y: 0, px: 0, py: 0, facing: 1, flash: 0,
    hp: 42, maxHp: 42, level: 1, xp: 0, xpNext: 30,
    baseAtk: 4, baseDef: 0, gold: 12,
    weapon: { kind: 'weapon', name: 'Rusty Shortsword', atk: 3, tier: 1 },
    armor: { kind: 'armor', name: 'Padded Coat', def: 1, tier: 1 },
    inventory: [
      { kind: 'consumable', id: 'potion', name: 'Crimson Potion', desc: 'Heal 18 HP' },
      { kind: 'consumable', id: 'potion', name: 'Crimson Potion', desc: 'Heal 18 HP' },
    ],
    skills: {}, relics: [], steps: 0, secondHeartUsed: false,
  };
}
const playerAtk = () => player.baseAtk + player.weapon.atk + (player.skills.power || 0) * 2;
const playerDef = () => player.baseDef + player.armor.def + (player.skills.guard || 0);
const lanternRadius = () =>
  6 + (player.skills.flame || 0) + (player.relics.includes('lens') ? 2 : 0);
const critChance = () => 0.08 + (player.skills.crit || 0) * 0.12;
const dodgeChance = () => (player.skills.swift || 0) * 0.12;

function startRun(modeId = selectedMode, seed = SEED) {
  mode = MODES.find((m) => m.id === modeId) || MODES[1];
  selectedMode = mode.id;
  runSeed = seed;
  rng = makeRng(seed);
  depth = 1;
  turnCount = 0;
  pendingLevels = 0;
  player = newPlayer();
  stats = { kills: 0, goldEarned: 0, chests: 0, itemsFound: 0, damageDealt: 0, startedAt: performance.now() };
  logLines = [];
  meta.runs++;
  saveMeta();
  enterDepth(1, true);
  scene = 'game';
  overlay = null;
  log(`You descend into ${theme().name}.`, '#ffd98a');
  log('Find the stairs ▼. Bump foes to attack.', '#9fb4cc');
  announce(`Depth 1, ${theme().name}. Find the stairs.`);
}

function enterDepth(d, first = false) {
  depth = d;
  dungeon = generateDungeon(rng, d - 1);
  player.x = dungeon.start.x;
  player.y = dungeon.start.y;
  player.px = player.x; player.py = player.y;
  camX = player.x; camY = player.y;
  explored = new Set();
  enemies = [];
  floorItems = [];
  chests = [];
  telegraphs = [];
  pathQueue = [];
  bossRef = null;
  populateFloor(first);
  updateVisibility();
  banner = { title: theme().name, sub: theme().sub, t: 0 };
  if (d > meta.bestDepth) { meta.bestDepth = d; saveMeta(); }
  if (d === 5) log('Something vast is breathing in the dark…', '#c9a2ff');
}

function freeTile(minDistFromPlayer = 5) {
  for (let tries = 0; tries < 300; tries++) {
    const room = rng.pick(dungeon.rooms);
    const x = rng.int(room.x, room.x + room.w - 1);
    const y = rng.int(room.y, room.y + room.h - 1);
    if (!isFloor(dungeon, x, y)) continue;
    if (Math.abs(x - player.x) + Math.abs(y - player.y) < minDistFromPlayer) continue;
    if (enemies.some((e) => e.x === x && e.y === y)) continue;
    if (x === dungeon.stairs.x && y === dungeon.stairs.y) continue;
    return { x, y };
  }
  return null;
}

function spawnEnemy(type, at = null) {
  const base = ENEMIES[type];
  const pos = at || freeTile(type === 'warden' ? 0 : 6);
  if (!pos) return null;
  const scaleHp = type === 'warden' ? 1 : 1 + (depth - 1) * 0.22;
  const e = {
    type, kind: base.kind, name: base.name,
    x: pos.x, y: pos.y, px: pos.x, py: pos.y, facing: -1, flash: 0,
    maxHp: Math.round(base.hp * scaleHp * mode.hpMul),
    atk: Math.max(1, Math.round((base.atk + (depth - 1) * 0.8) * mode.atkMul)),
    def: base.def, xp: base.xp, speed: base.speed, moveBank: 0,
    stolen: 0, seen: false, turnsAlive: 0, summonedAt: [0.66, 0.33],
  };
  e.hp = e.maxHp;
  enemies.push(e);
  if (type === 'warden') bossRef = e;
  return e;
}

function randomLootItem() {
  const roll = rng.next();
  if (roll < 0.34) {
    const c = rng.pick(CONSUMABLES);
    return { kind: 'consumable', ...c };
  }
  if (roll < 0.58) {
    const pool = WEAPONS.filter((w) => w.tier <= depth + 1);
    const w = pool[Math.min(pool.length - 1, Math.max(0, depth - 1 + rng.int(-1, 1)))];
    return { kind: 'weapon', ...w };
  }
  if (roll < 0.78) {
    const pool = ARMORS.filter((a) => a.tier <= depth + 1);
    const a = pool[Math.min(pool.length - 1, Math.max(0, depth - 1 + rng.int(-1, 1)))];
    return { kind: 'armor', ...a };
  }
  if (roll < 0.9) return { kind: 'gold', name: 'Gold Pile', amount: rng.int(8, 22) + depth * 4 };
  const unowned = RELICS.filter((r) => !player.relics.includes(r.id));
  if (unowned.length) {
    const r = rng.pick(unowned);
    return { kind: 'relic', ...r };
  }
  return { kind: 'gold', name: 'Gold Pile', amount: 30 };
}

function populateFloor(first) {
  const count = 7 + depth * 2 + (mode.id === 'nightmare' ? 3 : 0);
  for (let i = 0; i < count; i++) spawnEnemy(rng.pick(theme().enemies));
  if (depth === 5) {
    const br = dungeon.bossRoom;
    spawnEnemy('warden', { x: br.cx, y: br.cy });
    // The vault itself: a ring of treasure around the Warden.
    for (const [dx, dy] of [[-2, -1], [2, -1], [-2, 1], [2, 1], [0, -2]]) {
      const x = br.cx + dx, y = br.cy + dy;
      if (isFloor(dungeon, x, y)) floorItems.push({ x, y, item: { kind: 'gold', name: 'Vault Gold', amount: rng.int(25, 45) } });
    }
  }
  const chestCount = depth === 5 ? 1 : 2;
  for (let i = 0; i < chestCount; i++) {
    const pos = freeTile(4);
    if (pos) chests.push({ ...pos, opened: false });
  }
  const itemCount = first ? 5 : 6;
  for (let i = 0; i < itemCount; i++) {
    const pos = freeTile(2);
    if (pos) floorItems.push({ ...pos, item: randomLootItem() });
  }
  // A guaranteed potion near the entrance keeps runs fair.
  const near = freeTile(2);
  if (near) floorItems.push({ ...near, item: { kind: 'consumable', ...CONSUMABLES[0] } });
}

function updateVisibility() {
  visible = new Set();
  const r = lanternRadius();
  for (let y = player.y - r - 1; y <= player.y + r + 1; y++) {
    for (let x = player.x - r - 1; x <= player.x + r + 1; x++) {
      if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
      const d = Math.hypot(x - player.x, y - player.y);
      if (d <= r + 0.4 && hasLos(dungeon, player.x, player.y, x, y)) {
        visible.add(key(x, y));
        explored.add(key(x, y));
      }
    }
  }
  for (const e of enemies) if (visible.has(key(e.x, e.y))) e.seen = true;
}

// ---------- effects ----------
function burst(x, y, color, n = 14, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    particles.push({
      x: (x + 0.5) * TILE, y: (y + 0.5) * TILE,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.45 + Math.random() * 0.5, t: 0, color, size: 2 + Math.random() * 3.4,
    });
  }
}
function floatText(x, y, text, color = '#fff', big = false) {
  floats.push({ x: (x + 0.5) * TILE, y: y * TILE, text, color, t: 0, big });
}

// ---------- combat ----------
function gainGold(amount, x, y) {
  const total = Math.round(amount * (1 + (player.skills.greed || 0) * 0.5));
  player.gold += total;
  stats.goldEarned += total;
  if (x !== undefined) floatText(x, y, `+${total} gold`, '#ffd98a');
  return total;
}

function gainXp(amount) {
  player.xp += amount;
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level++;
    player.xpNext = Math.round(player.xpNext * 1.45 + 12);
    pendingLevels++;
  }
}

function damageEnemy(e, raw, { crit = false, source = 'hit' } = {}) {
  const dmg = Math.max(1, raw - e.def);
  e.hp -= dmg;
  e.flash = 0.18;
  stats.damageDealt += dmg;
  floatText(e.x, e.y, crit ? `${dmg}!` : `${dmg}`, crit ? '#ffd24d' : '#ffffff', crit);
  burst(e.x, e.y, crit ? '#ffd24d' : '#ff8a7a', crit ? 20 : 11);
  if (player.relics.includes('vamp') && source === 'hit') {
    player.hp = Math.min(player.maxHp, player.hp + Math.max(1, Math.round(dmg * 0.15)));
  }
  if (e.hp <= 0) killEnemy(e);
  return dmg;
}

function killEnemy(e) {
  enemies = enemies.filter((o) => o !== e);
  stats.kills++;
  burst(e.x, e.y, ENEMIES[e.type].color, 26, 170);
  floatText(e.x, e.y - 0.4, `+${e.xp} XP`, '#a8e6ff');
  gainXp(e.xp);
  const base = ENEMIES[e.type];
  let gold = rng.int(base.gold[0], base.gold[1]) + e.stolen;
  if (e.stolen > 0) log(`You recover your ${e.stolen} stolen gold!`, '#ffd98a');
  if (gold > 0) gainGold(gold, e.x, e.y + 0.5);
  if (player.skills.leech) player.hp = Math.min(player.maxHp, player.hp + player.skills.leech);
  if (rng.chance(0.16)) floorItems.push({ x: e.x, y: e.y, item: randomLootItem() });
  log(`${e.name} is defeated.`, '#9fd8a8');
  sfx.die();
  if (e.type === 'warden') {
    bossRef = null;
    setTimeout(() => { if (scene === 'game') winRun(); }, 650);
  }
}

function damagePlayer(raw, attacker = null) {
  if (scene !== 'game') return;
  if (rng.chance(dodgeChance())) {
    floatText(player.x, player.y, 'Dodged!', '#a8e6ff');
    return;
  }
  const dmg = Math.max(1, raw - playerDef());
  player.hp -= dmg;
  player.flash = 0.22;
  shake = Math.min(10, 3 + dmg * 0.5);
  floatText(player.x, player.y, `-${dmg}`, '#ff7a8a', dmg >= 9);
  burst(player.x, player.y, '#ff7a8a', 10);
  sfx.hurt();
  if (attacker && player.relics.includes('thorns')) {
    attacker.hp -= 2;
    floatText(attacker.x, attacker.y, '2', '#7fd08a');
    if (attacker.hp <= 0) killEnemy(attacker);
  }
  if (player.hp <= 0) {
    if (player.relics.includes('heart') && !player.secondHeartUsed) {
      player.secondHeartUsed = true;
      player.hp = 1;
      log('The Second Heart beats once more!', '#ff9a4d');
      burst(player.x, player.y, '#ff9a4d', 34, 200);
      sfx.levelup();
    } else {
      player.hp = 0;
      dieRun();
    }
  }
}

function playerAttack(e) {
  player.facing = e.x >= player.x ? 1 : -1;
  const crit = rng.chance(critChance());
  sfx.swing();
  const raw = playerAtk() + rng.int(-1, 3);
  const dmg = damageEnemy(e, crit ? raw * 2 : raw, { crit });
  if (crit) { sfx.crit(); shake = Math.max(shake, 5); log(`Critical hit on ${e.name} for ${dmg}!`, '#ffd24d'); }
  else sfx.hit();
  if (player.skills.flame && enemies.includes(e)) {
    e.hp -= player.skills.flame;
    floatText(e.x, e.y + 0.4, 'burn', '#ff9a4d');
    if (e.hp <= 0) killEnemy(e);
  }
}

// ---------- items ----------
function describeItem(item) {
  if (item.kind === 'weapon') return `${item.name} — ATK +${item.atk} (click: equip)`;
  if (item.kind === 'armor') return `${item.name} — DEF +${item.def} (click: equip)`;
  if (item.kind === 'relic') return `${item.name} — ${item.desc}`;
  if (item.kind === 'gold') return `${item.name} — ${item.amount} gold`;
  return `${item.name} — ${item.desc} (click: use)`;
}

function pickupAt(x, y) {
  const idx = floorItems.findIndex((f) => f.x === x && f.y === y);
  if (idx === -1) return;
  const { item } = floorItems[idx];
  if (item.kind === 'gold') {
    floorItems.splice(idx, 1);
    gainGold(item.amount, x, y);
    sfx.coin();
    return;
  }
  if (item.kind === 'relic') {
    floorItems.splice(idx, 1);
    player.relics.push(item.id);
    stats.itemsFound++;
    log(`Relic found: ${item.name} — ${item.desc}.`, '#ffd98a');
    burst(x, y, item.color, 30, 180);
    sfx.levelup();
    updateVisibility();
    return;
  }
  if (player.inventory.length >= 12) {
    log('Your pack is full — the item stays here.', '#ff9a8a');
    return;
  }
  floorItems.splice(idx, 1);
  player.inventory.push(item);
  stats.itemsFound++;
  log(`Picked up ${item.name}.`, '#cfd6e4');
  floatText(x, y, item.name, '#ffe9b0');
  sfx.coin();
}

function useInventory(index) {
  if (scene !== 'game' || overlay) return;
  const item = player.inventory[index];
  if (!item) return;
  if (item.kind === 'weapon') {
    player.inventory[index] = player.weapon;
    player.weapon = item;
    log(`Equipped ${item.name} (ATK +${item.atk}).`, '#ffd98a');
    sfx.ui();
    return;
  }
  if (item.kind === 'armor') {
    player.inventory[index] = player.armor;
    player.armor = item;
    log(`Equipped ${item.name} (DEF +${item.def}).`, '#ffd98a');
    sfx.ui();
    return;
  }
  if (item.kind !== 'consumable') return;
  player.inventory.splice(index, 1);
  const scrollMul = player.relics.includes('bell') ? 1.5 : 1;
  if (item.id === 'potion') {
    const healed = Math.min(18, player.maxHp - player.hp);
    player.hp += healed;
    floatText(player.x, player.y, `+${healed} HP`, '#7fd08a', true);
    burst(player.x, player.y, '#7fd08a', 18);
    log(`The potion restores ${healed} HP.`, '#7fd08a');
    sfx.potion();
  } else if (item.id === 'elixir') {
    player.hp = player.maxHp;
    floatText(player.x, player.y, 'FULL HP', '#ffd98a', true);
    burst(player.x, player.y, '#ffd98a', 30, 180);
    sfx.potion();
  } else if (item.id === 'fire') {
    const targets = enemies.filter((e) => visible.has(key(e.x, e.y)));
    log(`Embers erupt across ${targets.length} foes!`, '#ff9a4d');
    for (const e of [...targets]) damageEnemy(e, Math.round(12 * scrollMul), { source: 'scroll' });
    shake = Math.max(shake, 6);
    sfx.scroll();
  } else if (item.id === 'storm') {
    const targets = enemies.filter((e) => visible.has(key(e.x, e.y)))
      .sort((a, b) => dist(a, player) - dist(b, player));
    if (targets[0]) {
      projectiles.push({ x: player.x, y: player.y, tx: targets[0].x, ty: targets[0].y, t: 0, color: '#a8e6ff', kind: 'bolt' });
      damageEnemy(targets[0], Math.round(16 * scrollMul), { source: 'scroll' });
      log(`Lightning strikes ${targets[0].name}!`, '#a8e6ff');
    } else log('The storm finds no target.', '#9fb4cc');
    sfx.scroll();
  } else if (item.id === 'blink') {
    const pos = freeTile(6) || freeTile(0);
    if (pos) {
      burst(player.x, player.y, '#c9a2ff', 22);
      player.x = pos.x; player.y = pos.y; player.px = pos.x; player.py = pos.y;
      camX = pos.x; camY = pos.y;
      burst(player.x, player.y, '#c9a2ff', 22);
      log('You blink through the dark!', '#c9a2ff');
      pickupAt(player.x, player.y);
      updateVisibility();
    }
    sfx.scroll();
  }
  endPlayerTurn();
}

function openChest(chest) {
  chest.opened = true;
  stats.chests++;
  const item = randomLootItem();
  const gold = rng.int(10, 26) + depth * 5;
  gainGold(gold, chest.x, chest.y);
  floorItems.push({ x: chest.x, y: chest.y, item });
  burst(chest.x, chest.y, '#ffd98a', 26, 160);
  log(`Chest opened: ${gold} gold and ${item.name}!`, '#ffd98a');
  sfx.chest();
  pickupAt(chest.x, chest.y);
}

// ---------- turn engine ----------
function enemyAt(x, y) { return enemies.find((e) => e.x === x && e.y === y); }

function tryPlayerStep(dx, dy) {
  if (scene !== 'game' || overlay || pendingLevels > 0) return false;
  const nx = player.x + dx, ny = player.y + dy;
  if (dx) player.facing = dx;
  const foe = enemyAt(nx, ny);
  if (foe) {
    playerAttack(foe);
    endPlayerTurn();
    return true;
  }
  const chest = chests.find((c) => c.x === nx && c.y === ny && !c.opened);
  if (chest) {
    openChest(chest);
    endPlayerTurn();
    return true;
  }
  if (!isFloor(dungeon, nx, ny)) return false;
  player.x = nx; player.y = ny;
  player.steps++;
  sfx.step();
  pickupAt(nx, ny);
  updateVisibility();
  if (depth < 5 && nx === dungeon.stairs.x && ny === dungeon.stairs.y) {
    descend();
    return true;
  }
  const freeStep = player.relics.includes('boots') && player.steps % 6 === 0;
  if (freeStep) log('Pilgrim Boots: a free step!', '#6fc3df');
  else endPlayerTurn();
  return true;
}

function descend() {
  sfx.stairs();
  const healed = Math.min(6, player.maxHp - player.hp);
  player.hp += healed;
  enterDepth(depth + 1);
  log(`You descend to ${theme().name}.${healed ? ` (+${healed} HP)` : ''}`, '#ffd98a');
  announce(`Depth ${depth}, ${theme().name}.`);
}

function waitTurn() {
  if (scene !== 'game' || overlay) return;
  log('You hold your lantern high and wait.', '#9fb4cc');
  endPlayerTurn();
}

function endPlayerTurn() {
  if (scene !== 'game') return;
  turnCount++;
  enemiesTurn();
  updateVisibility();
  if (scene === 'game' && pendingLevels > 0) openLevelUp();
}

function openLevelUp() {
  levelChoices = rng.shuffle(SKILLS).slice(0, 3);
  scene = 'levelup';
  sfx.levelup();
  log(`Level ${player.level}! Choose a blessing.`, '#a8e6ff');
}

function chooseSkill(index) {
  const skill = levelChoices[index];
  if (!skill) return;
  player.skills[skill.id] = (player.skills[skill.id] || 0) + 1;
  if (skill.id === 'vitality') {
    player.maxHp += 14;
    player.hp = Math.min(player.maxHp, player.hp + 14);
  }
  log(`Blessing gained: ${skill.name}.`, '#a8e6ff');
  burst(player.x, player.y, '#a8e6ff', 30, 190);
  pendingLevels--;
  if (pendingLevels > 0) levelChoices = rng.shuffle(SKILLS).slice(0, 3);
  else scene = 'game';
  updateVisibility();
  sfx.ui();
}

function score() {
  if (!stats) return 0;
  return Math.round((player.gold + stats.kills * 25 + (depth - 1) * 300 + player.level * 100) * mode.scoreMul);
}

function finishMeta(won) {
  const s = score();
  if (s > meta.bestScore) meta.bestScore = s;
  if (depth > meta.bestDepth) meta.bestDepth = depth;
  if (won) { meta.wins++; meta.goldenLantern = true; }
  saveMeta();
}
function dieRun() {
  scene = 'dead';
  finishMeta(false);
  sfx.lose();
  burst(player.x, player.y, '#ff7a8a', 40, 220);
  announce(`You died on depth ${depth}. Score ${score()}.`);
}
function winRun() {
  scene = 'victory';
  gainGold(150);
  finishMeta(true);
  sfx.win();
  for (let i = 0; i < 5; i++) burst(player.x + rng.int(-2, 2), player.y + rng.int(-2, 2), '#ffd98a', 26, 210);
  announce(`Victory! Score ${score()}.`);
}

// ---------- enemy AI ----------
function stepToward(e, tx, ty, diagonal = false) {
  const blocked = (x, y) => (x === player.x && y === player.y) || !!enemyAt(x, y);
  if (!diagonal) {
    const path = findPath(dungeon, e.x, e.y, tx, ty, blocked);
    if (path && path.length) {
      const [nx, ny] = path[0];
      if (!blocked(nx, ny)) { e.x = nx; e.y = ny; e.facing = nx >= e.x ? 1 : -1; return true; }
    }
    return false;
  }
  const options = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = e.x + dx, ny = e.y + dy;
    if (isFloor(dungeon, nx, ny) && !blocked(nx, ny)) {
      options.push({ nx, ny, d: Math.hypot(tx - nx, ty - ny) });
    }
  }
  options.sort((a, b) => a.d - b.d);
  if (options.length && options[0].d < Math.hypot(tx - e.x, ty - e.y)) {
    e.facing = options[0].nx >= e.x ? 1 : -1;
    e.x = options[0].nx; e.y = options[0].ny;
    return true;
  }
  return false;
}

function stepAway(e) {
  const options = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const nx = e.x + dx, ny = e.y + dy;
    if (isFloor(dungeon, nx, ny) && !enemyAt(nx, ny) && !(nx === player.x && ny === player.y)) {
      options.push({ nx, ny, d: Math.hypot(player.x - nx, player.y - ny) });
    }
  }
  options.sort((a, b) => b.d - a.d);
  if (options.length) { e.x = options[0].nx; e.y = options[0].ny; return true; }
  return false;
}

function enemyAttack(e) {
  e.facing = player.x >= e.x ? 1 : -1;
  damagePlayer(e.atk + rng.int(-1, 2), e);
}

function enemiesTurn() {
  // Resolve last turn's boss slam first.
  if (telegraphs.length) {
    const hit = telegraphs.some((t) => t.x === player.x && t.y === player.y);
    for (const t of telegraphs) burst(t.x, t.y, '#c9a2ff', 12, 160);
    telegraphs = [];
    shake = Math.max(shake, 9);
    sfx.slam();
    if (hit) { log('The Warden\'s slam catches you!', '#c9a2ff'); damagePlayer(14, bossRef); }
    else log('The floor cracks where you stood!', '#c9a2ff');
    if (scene !== 'game') return;
  }
  for (const e of [...enemies]) {
    if (!enemies.includes(e) || scene !== 'game') continue;
    e.turnsAlive++;
    const d = dist(e, player);
    const canSee = d <= 9 && hasLos(dungeon, e.x, e.y, player.x, player.y);
    if (!canSee && !e.seen) continue;
    if (canSee) e.seen = true;
    e.moveBank += e.speed;
    while (e.moveBank >= 1) {
      e.moveBank -= 1;
      actEnemy(e);
      if (scene !== 'game') return;
      if (!enemies.includes(e)) break;
    }
  }
}

function actEnemy(e) {
  const d = dist(e, player);
  const los = hasLos(dungeon, e.x, e.y, player.x, player.y);
  if (e.kind === 'boss') return actBoss(e, d, los);
  if (e.kind === 'thief') {
    if (e.stolen > 0) { stepAway(e); return; }
    if (d === 1) {
      const steal = Math.min(player.gold, rng.int(6, 16));
      if (steal > 0) {
        player.gold -= steal;
        e.stolen += steal;
        floatText(player.x, player.y, `-${steal} gold!`, '#ffd24d', true);
        log(`The Coin Goblin snatches ${steal} gold and flees!`, '#ffd24d');
        sfx.steal();
      } else enemyAttack(e);
      return;
    }
    stepToward(e, player.x, player.y);
    return;
  }
  if (e.kind === 'ranged') {
    if (los && d >= 2 && d <= 6) {
      e.facing = player.x >= e.x ? 1 : -1;
      projectiles.push({
        x: e.x, y: e.y, tx: player.x, ty: player.y, t: 0,
        color: e.type === 'cultist' ? '#c9a2ff' : '#f2ecd8',
        kind: e.type === 'cultist' ? 'bolt' : 'arrow',
      });
      sfx.shoot();
      damagePlayer(e.atk + rng.int(-1, 2), e);
      return;
    }
    if (d === 1) { if (!stepAway(e)) enemyAttack(e); return; }
    stepToward(e, player.x, player.y);
    return;
  }
  // chaser / tank / phaser
  if (d === 1 || (e.kind === 'phaser' && Math.abs(e.x - player.x) <= 1 && Math.abs(e.y - player.y) <= 1)) {
    enemyAttack(e);
    return;
  }
  stepToward(e, player.x, player.y, e.kind === 'phaser');
}

function actBoss(e, d, los) {
  // Summoning thresholds.
  const frac = e.hp / e.maxHp;
  while (e.summonedAt.length && frac <= e.summonedAt[0]) {
    e.summonedAt.shift();
    log('The Warden calls the vault dead to its side!', '#c9a2ff');
    burst(e.x, e.y, '#c9a2ff', 36, 220);
    for (const [dx, dy] of [[-2, 0], [2, 0]]) {
      const x = e.x + dx, y = e.y + dy;
      if (isFloor(dungeon, x, y) && !enemyAt(x, y)) spawnEnemy(rng.pick(['skeleton', 'wraith']), { x, y });
    }
    sfx.slam();
  }
  if (e.turnsAlive % 4 === 3 && d <= 5) {
    telegraphs = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = player.x + dx, y = player.y + dy;
      if (isFloor(dungeon, x, y)) telegraphs.push({ x, y });
    }
    log('The Warden raises its lantern-mace — MOVE!', '#ff9a8a');
    floatText(e.x, e.y - 0.6, 'SLAM INCOMING', '#ff9a8a', true);
    return;
  }
  if (los && d >= 3 && d <= 6 && e.turnsAlive % 3 === 0) {
    projectiles.push({ x: e.x, y: e.y, tx: player.x, ty: player.y, t: 0, color: '#c9a2ff', kind: 'bolt' });
    log('Violet fire streaks from the Warden\'s lantern!', '#c9a2ff');
    sfx.shoot();
    damagePlayer(e.atk - 2, e);
    return;
  }
  if (d === 1) { enemyAttack(e); return; }
  stepToward(e, player.x, player.y);
}

// ---------- drawing helpers ----------
function text(str, x, y, { size = 16, color = '#e8ecf4', align = 'left', bold = false, font = 'Georgia, serif', alpha = 1 } = {}) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.globalAlpha = 1;
}
function panel(x, y, w, h, { fill = 'rgba(16,20,32,0.92)', stroke = 'rgba(255,217,138,0.35)', r = 12 } = {}) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke();
}
function bar(x, y, w, h, frac, color, label) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 2) {
    rr(ctx, x + 2, y + 2, fw, h - 4, (h - 4) / 2);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, shade(color.startsWith('#') ? color : '#888888', 45));
    grad.addColorStop(1, color);
    ctx.fillStyle = grad; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
  if (label) text(label, x + w / 2, y + h / 2 + 0.5, { size: 12.5, bold: true, align: 'center', color: '#ffffff' });
}
function button(x, y, w, h, label, action, { primary = false, size = 17, disabled = false } = {}) {
  const hover = !disabled && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  rr(ctx, x, y, w, h, 10);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (primary) {
    grad.addColorStop(0, hover ? '#ffdf9e' : '#f2c96b');
    grad.addColorStop(1, hover ? '#e8b34d' : '#c9971f');
  } else {
    grad.addColorStop(0, hover ? '#33405c' : '#232d44');
    grad.addColorStop(1, hover ? '#27334d' : '#182136');
  }
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = primary ? '#ffe9b0' : 'rgba(255,217,138,0.4)';
  ctx.lineWidth = hover ? 2.2 : 1.4; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, {
    size, bold: true, align: 'center',
    color: disabled ? '#77808f' : primary ? '#3a2a08' : '#e8ecf4',
  });
  if (!disabled) buttons.push({ x, y, w, h, action });
  return hover;
}

// ---------- world rendering ----------
function tileToScreen(tx, ty) {
  return {
    x: (tx - camX) * TILE + VIEW_W / 2 - TILE / 2,
    y: (ty - camY) * TILE + H / 2 - TILE / 2,
  };
}

function drawWorld(t, { backdrop = false } = {}) {
  const th = theme();
  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, VIEW_W, H);
  const shakeX = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const shakeY = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  const x0 = Math.max(0, Math.floor(camX - VIEW_W / TILE / 2) - 1);
  const x1 = Math.min(MAP_W - 1, Math.ceil(camX + VIEW_W / TILE / 2) + 1);
  const y0 = Math.max(0, Math.floor(camY - H / TILE / 2) - 1);
  const y1 = Math.min(MAP_H - 1, Math.ceil(camY + H / TILE / 2) + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const k = key(x, y);
      if (!backdrop && !explored.has(k)) continue;
      const { x: px, y: py } = tileToScreen(x, y);
      if (dungeon.grid[y][x] === WALL) {
        const below = y + 1 < MAP_H && dungeon.grid[y + 1][x] !== WALL;
        drawWallTile(ctx, px, py, TILE, th, x, y, below, dungeon.decor.get(k), t);
      } else {
        drawFloorTile(ctx, px, py, TILE, th, x, y, dungeon.decor.get(k), t);
      }
    }
  }
  // Stairs, chests, loot
  if (depth < 5 && (backdrop || explored.has(key(dungeon.stairs.x, dungeon.stairs.y)))) {
    const { x: px, y: py } = tileToScreen(dungeon.stairs.x, dungeon.stairs.y);
    drawStairs(ctx, px, py, TILE, th, t);
  }
  for (const c of chests) {
    if (!backdrop && !explored.has(key(c.x, c.y))) continue;
    const { x: px, y: py } = tileToScreen(c.x, c.y);
    drawChest(ctx, px + TILE / 2, py + TILE / 2, TILE, c.opened, t);
  }
  for (const f of floorItems) {
    if (!backdrop && !visible.has(key(f.x, f.y))) continue;
    const { x: px, y: py } = tileToScreen(f.x, f.y);
    const bob = Math.sin(t * 3 + f.x * 1.3 + f.y) * 2;
    circle(ctx, px + TILE / 2, py + TILE / 2 + bob, 13, 'rgba(255,217,138,0.14)');
    drawItemIcon(ctx, px + TILE / 2, py + TILE / 2 + bob, 11, f.item);
  }
  // Boss slam telegraphs
  for (const tg of telegraphs) {
    const { x: px, y: py } = tileToScreen(tg.x, tg.y);
    ctx.fillStyle = `rgba(255,70,70,${0.24 + Math.sin(t * 10) * 0.1})`;
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.strokeStyle = 'rgba(255,120,120,0.8)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  // Hover path preview
  if (!backdrop && scene === 'game' && !overlay && hoverTile && isFloor(dungeon, hoverTile.x, hoverTile.y)) {
    const path = findPath(dungeon, player.x, player.y, hoverTile.x, hoverTile.y,
      (x, y) => !!enemyAt(x, y));
    if (path) {
      for (const [x, y] of path.slice(0, 24)) {
        const { x: px, y: py } = tileToScreen(x, y);
        circle(ctx, px + TILE / 2, py + TILE / 2, 3.4, 'rgba(255,233,176,0.75)');
      }
    }
    const { x: px, y: py } = tileToScreen(hoverTile.x, hoverTile.y);
    ctx.strokeStyle = 'rgba(255,233,176,0.85)'; ctx.lineWidth = 2;
    rr(ctx, px + 2, py + 2, TILE - 4, TILE - 4, 6); ctx.stroke();
  }
  // Entities sorted by depth
  const drawables = [];
  for (const e of enemies) {
    if (backdrop || visible.has(key(e.x, e.y))) drawables.push({ y: e.py, kind: 'enemy', e });
  }
  drawables.push({ y: player.py, kind: 'hero' });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    if (d.kind === 'hero') {
      const { x: px, y: py } = tileToScreen(player.px, player.py);
      drawHero(ctx, px + TILE / 2, py + TILE / 2, TILE, t, player.flash, player.facing, meta.goldenLantern);
    } else {
      const e = d.e;
      const { x: px, y: py } = tileToScreen(e.px, e.py);
      const scale = e.type === 'warden' ? TILE * 1.55 : e.type === 'ogre' ? TILE * 1.18 : TILE;
      drawCreature(ctx, px + TILE / 2, py + TILE / 2, scale, e.type, t, e.flash, e.facing);
      if (e.hp < e.maxHp) {
        const bw = e.type === 'warden' ? 64 : 34;
        bar(px + TILE / 2 - bw / 2, py - (e.type === 'warden' ? 22 : 4), bw, 6, e.hp / e.maxHp, '#e84a5f');
      }
      if (e.stolen > 0) text(`${e.stolen}g`, px + TILE / 2, py - 12, { size: 12, bold: true, align: 'center', color: '#ffd24d' });
    }
  }
  // Projectiles
  for (const p of projectiles) {
    const ix = p.x + (p.tx - p.x) * p.t;
    const iy = p.y + (p.ty - p.y) * p.t;
    const { x: px, y: py } = tileToScreen(ix, iy);
    const cx = px + TILE / 2, cy = py + TILE / 2;
    circle(ctx, cx, cy, p.kind === 'bolt' ? 9 : 5, p.color + '55');
    circle(ctx, cx, cy, p.kind === 'bolt' ? 4.6 : 2.6, p.color);
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.ty - p.y, p.tx - p.x);
      ctx.strokeStyle = '#d8c69a'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * 9, cy - Math.sin(ang) * 9);
      ctx.lineTo(cx + Math.cos(ang) * 7, cy + Math.sin(ang) * 7);
      ctx.stroke();
    }
  }
  // Particles (world-space pixels relative to camera origin tile)
  const origin = tileToScreen(0, 0);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    circle(ctx, origin.x + p.x, origin.y + p.y, p.size, p.color);
  }
  ctx.globalAlpha = 1;
  // Fog of war + torchlight
  if (!backdrop) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = key(x, y);
        const { x: px, y: py } = tileToScreen(x, y);
        if (!explored.has(k)) {
          ctx.fillStyle = '#04060a';
          ctx.fillRect(px, py, TILE, TILE);
        } else if (!visible.has(k)) {
          ctx.fillStyle = th.fog + '0.62)';
          ctx.fillRect(px, py, TILE, TILE);
        } else {
          const d = Math.hypot(x - player.px, y - player.py);
          const dim = Math.max(0, (d - lanternRadius() * 0.55) / (lanternRadius() * 0.75)) * 0.36;
          if (dim > 0.02) {
            ctx.fillStyle = th.fog + dim.toFixed(3) + ')';
            ctx.fillRect(px, py, TILE, TILE);
          }
        }
      }
    }
    // Warm lantern glow around the hero (flickering)
    const heroPos = tileToScreen(player.px, player.py);
    const hx = heroPos.x + TILE / 2, hy = heroPos.y + TILE / 2;
    const flick = Math.sin(t * 11) * 6 + Math.sin(t * 23 + 1) * 3;
    const grad = ctx.createRadialGradient(hx, hy, 10, hx, hy, lanternRadius() * TILE * 0.92 + flick);
    grad.addColorStop(0, 'rgba(255,214,140,0.20)');
    grad.addColorStop(0.55, 'rgba(255,180,90,0.08)');
    grad.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, H);
  }
  // Floating combat text (above fog so hits always read)
  for (const f of floats) {
    const rise = f.t * 46;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.05);
    text(f.text, origin.x + f.x, origin.y + f.y - rise, {
      size: f.big ? 21 : 16, bold: true, align: 'center', color: f.color,
    });
  }
  ctx.globalAlpha = 1;
  // Ambient motes drifting in the lantern light
  for (let i = 0; i < 42; i++) {
    const mx = (tileHash(i, 7) * VIEW_W + t * (6 + tileHash(i, 8) * 10)) % VIEW_W;
    const my = (tileHash(i, 9) * H + Math.sin(t * 0.7 + i) * 14 + H) % H;
    ctx.globalAlpha = 0.1 + tileHash(i, 10) * 0.22;
    circle(ctx, mx, my, 1.4, '#ffe9b0');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Vignette
  const vig = ctx.createRadialGradient(VIEW_W / 2, H / 2, H * 0.42, VIEW_W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, H);
}

// ---------- side panel / HUD ----------
function drawMinimap(x, y, w) {
  const scale = w / MAP_W;
  const h = MAP_H * scale;
  panel(x - 6, y - 6, w + 12, h + 12, { fill: 'rgba(8,11,18,0.9)', r: 8 });
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (!explored.has(key(tx, ty))) continue;
      ctx.fillStyle = dungeon.grid[ty][tx] === WALL ? '#39445c' : '#8fa3c4';
      ctx.fillRect(x + tx * scale, y + ty * scale, scale - 0.4, scale - 0.4);
    }
  }
  if (depth < 5 && explored.has(key(dungeon.stairs.x, dungeon.stairs.y))) {
    circle(ctx, x + (dungeon.stairs.x + 0.5) * scale, y + (dungeon.stairs.y + 0.5) * scale, 3.6, theme().accent);
  }
  for (const e of enemies) {
    if (visible.has(key(e.x, e.y))) {
      circle(ctx, x + (e.x + 0.5) * scale, y + (e.y + 0.5) * scale, e.type === 'warden' ? 4.4 : 2.8, '#ff5a6e');
    }
  }
  const pulse = 3.4 + Math.sin(elapsed * 5) * 0.8;
  circle(ctx, x + (player.x + 0.5) * scale, y + (player.y + 0.5) * scale, pulse + 2.4, 'rgba(255,217,138,0.4)');
  circle(ctx, x + (player.x + 0.5) * scale, y + (player.y + 0.5) * scale, pulse, '#ffd98a');
  return h;
}

function drawHud(t) {
  const x = VIEW_W;
  const grad = ctx.createLinearGradient(x, 0, W, 0);
  grad.addColorStop(0, '#141b2c');
  grad.addColorStop(1, '#0d1220');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, W - x, H);
  ctx.fillStyle = theme().accent;
  ctx.fillRect(x, 0, 3, H);
  const px = x + 20;
  const pw = W - x - 40;
  text('LANTERN DEEP II', px, 26, { size: 19, bold: true, color: '#ffd98a' });
  text(`${mode.name} · seed ${runSeed}`, px + pw, 26, { size: 12.5, align: 'right', color: '#8fa3c4' });
  text(`Depth ${depth} / 5 — ${theme().name}`, px, 52, { size: 16.5, bold: true, color: theme().accent });
  // HP / XP
  drawGlyphAt('heart', px + 9, 80, 8, '#ff7a8a');
  bar(px + 24, 70, pw - 24, 20, player.hp / player.maxHp, player.hp / player.maxHp > 0.3 ? '#d84a5f' : '#ff2e4d',
    `${Math.ceil(player.hp)} / ${player.maxHp} HP`);
  drawGlyphAt('star', px + 9, 108, 8, '#a8e6ff');
  bar(px + 24, 99, pw - 24, 17, player.xp / player.xpNext, '#4d8fd8',
    `Lv ${player.level} · ${player.xp} / ${player.xpNext} XP`);
  // Stats row
  const statsLine = [
    ['sword', `${playerAtk()} ATK`, '#cfd6e4'],
    ['shield', `${playerDef()} DEF`, '#cfd6e4'],
    ['coin', `${player.gold}`, '#ffd98a'],
    ['flame', `${lanternRadius()}`, '#ff9a4d'],
  ];
  statsLine.forEach(([glyph, label, color], i) => {
    const sx = px + i * (pw / 4);
    drawGlyphAt(glyph, sx + 9, 136, 8, color);
    text(label, sx + 22, 137, { size: 15, bold: true, color });
  });
  text(`Score ${score().toLocaleString()} · Turn ${turnCount} · Kills ${stats.kills}`, px, 160, { size: 13, color: '#8fa3c4' });
  // Minimap
  const mapH = drawMinimap(px + (pw - 236) / 2, 176, 236);
  let cy = 176 + mapH + 22;
  // Equipment
  text('⚔ ' + player.weapon.name, px, cy, { size: 14.5, color: '#ffe9b0' });
  text('🛡 ' + player.armor.name, px + pw, cy, { size: 14.5, align: 'right', color: '#bcd2ea' });
  cy += 20;
  // Inventory
  text('PACK — click to use / equip · keys 1–8', px, cy, { size: 12, bold: true, color: '#8fa3c4' });
  cy += 10;
  invCells = [];
  const cell = 53, gap = 6, cols = 6;
  for (let i = 0; i < 12; i++) {
    const cx = px + (i % cols) * (cell + gap);
    const cyy = cy + Math.floor(i / cols) * (cell + gap);
    rr(ctx, cx, cyy, cell, cell, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.22)'; ctx.lineWidth = 1.2; ctx.stroke();
    const item = player.inventory[i];
    if (item) {
      drawItemIcon(ctx, cx + cell / 2, cyy + cell / 2 - 3, 15, item);
      text(item.kind === 'weapon' ? `+${item.atk}` : item.kind === 'armor' ? `+${item.def}` : '',
        cx + cell - 5, cyy + cell - 9, { size: 11.5, bold: true, align: 'right', color: '#ffd98a' });
      invCells.push({ x: cx, y: cyy, w: cell, h: cell, index: i });
    }
    if (i < 8) text(`${i + 1}`, cx + 8, cyy + 10, { size: 10.5, color: '#66738c' });
  }
  cy += 2 * (cell + gap) + 8;
  // Relics
  if (player.relics.length) {
    text('RELICS', px, cy, { size: 12, bold: true, color: '#8fa3c4' });
    player.relics.forEach((id, i) => {
      const relic = RELICS.find((r) => r.id === id);
      const rx = px + 62 + i * 40;
      circle(ctx, rx, cy, 15, 'rgba(255,217,138,0.12)');
      drawItemIcon(ctx, rx, cy, 11, { kind: 'relic', ...relic });
    });
    cy += 24;
  }
  // Log (fixed slot above the hint so it can never overlap)
  const logTop = H - 176;
  panel(px - 6, logTop - 8, pw + 12, 100, { fill: 'rgba(8,11,18,0.75)', stroke: 'rgba(255,255,255,0.09)', r: 9 });
  logLines.slice(-5).forEach((line, i) => {
    text(line.msg, px + 4, logTop + 8 + i * 19, { size: 13.5, color: line.color, alpha: 0.45 + i * 0.14 });
  });
  // Tooltip / hint
  let hint = 'WASD move · bump to attack · Q potion · Space wait';
  const hoverCell = invCells.find((c) => mouse.x >= c.x && mouse.x <= c.x + c.w && mouse.y >= c.y && mouse.y <= c.y + c.h);
  if (hoverCell) hint = describeItem(player.inventory[hoverCell.index]);
  else if (hoverTile) {
    const foe = enemyAt(hoverTile.x, hoverTile.y);
    if (foe && visible.has(key(foe.x, foe.y))) hint = `${foe.name} — HP ${Math.ceil(foe.hp)}/${foe.maxHp} · ATK ${foe.atk} · DEF ${foe.def}`;
    else if (depth < 5 && hoverTile.x === dungeon.stairs.x && hoverTile.y === dungeon.stairs.y) hint = 'Stairs down ▼ — step on them to descend';
  }
  text(hint, px, H - 52, { size: 13, color: '#ffe9b0' });
  // Buttons
  const bw = (pw - 16) / 3;
  button(px, H - 40, bw, 32, '❓ Help (H)', () => { overlay = 'help'; sfx.ui(); }, { size: 14 });
  button(px + bw + 8, H - 40, bw, 32, '⏸ Pause (P)', () => { overlay = 'pause'; sfx.ui(); }, { size: 14 });
  button(px + 2 * (bw + 8), H - 40, bw, 32, sfx.muted ? '🔇 Muted (M)' : '🔊 Sound (M)',
    () => { sfx.toggleMute(); }, { size: 14 });
  // Boss bar over the playfield
  if (bossRef && enemies.includes(bossRef) && visible.has(key(bossRef.x, bossRef.y))) {
    panel(VIEW_W / 2 - 270, 16, 540, 52, { fill: 'rgba(20,12,34,0.88)', stroke: 'rgba(201,162,255,0.6)' });
    text('☠ THE VAULT WARDEN ☠', VIEW_W / 2, 32, { size: 16, bold: true, align: 'center', color: '#e3ccff' });
    bar(VIEW_W / 2 - 250, 44, 500, 15, bossRef.hp / bossRef.maxHp, '#9a5fd0',
      `${Math.ceil(bossRef.hp)} / ${bossRef.maxHp}`);
  }
  // Depth banner
  if (banner && banner.t < 2.6) {
    const a = banner.t < 0.35 ? banner.t / 0.35 : banner.t > 2.1 ? (2.6 - banner.t) / 0.5 : 1;
    ctx.globalAlpha = a;
    panel(VIEW_W / 2 - 280, H / 2 - 64, 560, 104, { fill: 'rgba(10,13,22,0.82)' });
    text(banner.title, VIEW_W / 2, H / 2 - 32, { size: 36, bold: true, align: 'center', color: '#ffd98a' });
    text(banner.sub, VIEW_W / 2, H / 2 + 8, { size: 16.5, align: 'center', color: theme().accent });
    ctx.globalAlpha = 1;
  }
}
function drawGlyphAt(glyph, cx, cy, r, color) {
  ctx.save(); ctx.translate(cx, cy); drawGlyph(ctx, glyph, r, color); ctx.restore();
}

// ---------- scenes ----------
function drawTitleBackdrop(t) {
  if (!titleDungeon) titleDungeon = generateDungeon(makeRng(SEED ^ 0x9e3779b9), 4);
  const th = DEPTHS[4];
  const d = titleDungeon;
  const focus = d.rooms[Math.floor(d.rooms.length / 2)];
  const camTx = focus.cx + Math.sin(t * 0.1) * 4;
  const camTy = focus.cy + Math.cos(t * 0.08) * 2.5;
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, W, H);
  const x0 = Math.max(0, Math.floor(camTx - W / TILE / 2) - 1);
  const x1 = Math.min(MAP_W - 1, Math.ceil(camTx + W / TILE / 2) + 1);
  const y0 = Math.max(0, Math.floor(camTy - H / TILE / 2) - 1);
  const y1 = Math.min(MAP_H - 1, Math.ceil(camTy + H / TILE / 2) + 1);
  const toPx = (tx, ty) => ({
    x: (tx - camTx) * TILE + W / 2 - TILE / 2,
    y: (ty - camTy) * TILE + H / 2 - TILE / 2,
  });
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const { x: px, y: py } = toPx(x, y);
      if (d.grid[y][x] === WALL) {
        const below = y + 1 < MAP_H && d.grid[y + 1][x] !== WALL;
        drawWallTile(ctx, px, py, TILE, th, x, y, below, d.decor.get(key(x, y)), t);
      } else {
        drawFloorTile(ctx, px, py, TILE, th, x, y, d.decor.get(key(x, y)), t);
      }
    }
  }
  // A little staged tableau: hero facing the Warden across the vault.
  const heroAt = toPx(focus.cx - 3, focus.cy + 1);
  const bossAt = toPx(focus.cx + 3, focus.cy);
  const chestAt = toPx(focus.cx - 1, focus.cy + 2);
  drawChest(ctx, chestAt.x + TILE / 2, chestAt.y + TILE / 2, TILE, false, t);
  drawCreature(ctx, bossAt.x + TILE / 2, bossAt.y + TILE / 2, TILE * 1.55, 'warden', t, 0, -1);
  drawCreature(ctx, heroAt.x + TILE * 1.6, heroAt.y + TILE * 1.4, TILE, 'goblin', t, 0, 1);
  drawHero(ctx, heroAt.x + TILE / 2, heroAt.y + TILE / 2, TILE, t, 0, 1, meta.goldenLantern);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(5,7,14,0.66)');
  grad.addColorStop(0.45, 'rgba(5,7,14,0.38)');
  grad.addColorStop(1, 'rgba(5,7,14,0.8)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const mx = (tileHash(i, 7) * W + t * (6 + tileHash(i, 8) * 10)) % W;
    const my = (tileHash(i, 9) * H + Math.sin(t * 0.7 + i) * 14 + H) % H;
    ctx.globalAlpha = 0.12 + tileHash(i, 10) * 0.24;
    circle(ctx, mx, my, 1.5, '#ffe9b0');
  }
  ctx.globalAlpha = 1;
}

function drawTitle(t) {
  drawTitleBackdrop(t);
  const cx = W / 2;
  // Lantern emblem
  drawTorch(ctx, cx, 74, t, 3);
  text('LANTERN DEEP II', cx, 138, { size: 74, bold: true, align: 'center', color: '#ffd98a' });
  text('— THE SUNKEN VAULT —', cx, 188, { size: 27, bold: true, align: 'center', color: '#c9a2ff' });
  text('Five depths. One lantern. The Warden keeps the last light — take it back.',
    cx, 224, { size: 17.5, align: 'center', color: '#d8e2f2' });
  // Mode cards
  MODES.forEach((m, i) => {
    const x = cx - 390 + i * 268, y = 258, w = 244, h = 104;
    const selected = selectedMode === m.id;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    panel(x, y, w, h, {
      fill: selected ? 'rgba(66,50,16,0.94)' : 'rgba(16,20,32,0.9)',
      stroke: selected ? '#ffd98a' : hover ? 'rgba(255,217,138,0.65)' : 'rgba(255,255,255,0.18)',
    });
    text(m.name, x + w / 2, y + 30, { size: 23, bold: true, align: 'center', color: selected ? '#ffd98a' : '#e8ecf4' });
    text(m.desc, x + w / 2, y + 58, { size: 14.5, align: 'center', color: '#b9c6da' });
    text(`score ×${m.scoreMul}`, x + w / 2, y + 82, { size: 13, align: 'center', color: '#8fa3c4' });
    buttons.push({ x, y, w, h, action: () => { selectedMode = m.id; sfx.ui(); } });
  });
  button(cx - 170, 392, 340, 60, '🏮  DESCEND', () => startRun(selectedMode), { primary: true, size: 25 });
  button(cx - 330, 472, 315, 48, '📖  How to Play', () => { scene = 'help'; sfx.ui(); }, { size: 18 });
  button(cx + 15, 472, 315, 48, '👹  Bestiary & Relics', () => { scene = 'bestiary'; sfx.ui(); }, { size: 18 });
  const metaLine = meta.runs
    ? `Runs ${meta.runs} · Victories ${meta.wins} · Best depth ${meta.bestDepth}/5 · Best score ${meta.bestScore.toLocaleString()}${meta.goldenLantern ? ' · 🏆 Golden Lantern unlocked' : ''}`
    : 'Your legend is unwritten. Best depth, victories and the Golden Lantern await.';
  text(metaLine, cx, 556, { size: 15.5, align: 'center', color: '#ffe9b0' });
  text(`WASD / arrows / click to move · bump to attack · seed ${SEED} (add ?seed=N to replay a dungeon)`,
    cx, 588, { size: 14.5, align: 'center', color: '#9fb4cc' });
  text(sfx.muted ? '🔇 sound off (M)' : '🔊 sound on (M)', cx, 618, { size: 13.5, align: 'center', color: '#7788a4' });
  buttons.push({ x: cx - 90, y: 604, w: 180, h: 28, action: () => sfx.toggleMute() });
}

const HELP_LINES = [
  ['GOAL', 'Descend five themed depths and defeat the Vault Warden on Depth V. Death is permanent; your best depth, victories and score are remembered.'],
  ['MOVE', 'WASD / arrow keys, or click a tile to pathfind there. Click a foe to walk up and strike. Space waits a turn. Every step, the dungeon moves too.'],
  ['FIGHT', 'Bump into an enemy to attack. Archers and acolytes shoot from range — break line of sight or close in. Coin Goblins steal gold and flee; chase them down. Wraiths drift diagonally. Ogres are slow walls of muscle.'],
  ['LOOT', 'Walk over gold, weapons, armor, potions and scrolls. Click pack items (or press 1–8) to equip/use. Q drinks a potion. Chests hold gold plus a prize. Relics grant permanent powers for the run.'],
  ['LEVEL UP', 'Kills grant XP. Each level, choose one of three blessings — vitality, power, guard, dodging, greed, flame, leech or keen edge. They stack.'],
  ['THE WARDEN', 'On Depth V the boss slams a 3×3 area (red tiles — move!), hurls violet fire, and summons the dead at ⅔ and ⅓ health. Bring potions.'],
  ['KEYS', 'H help · P/Esc pause · M mute · Q potion · 1–8 use pack item · Space wait. Add ?seed=N to the URL for a reproducible dungeon.'],
];
function drawHelp(fromGame) {
  if (fromGame) { drawWorld(elapsed); drawHud(elapsed); }
  else drawTitleBackdrop(elapsed);
  ctx.fillStyle = 'rgba(4,6,11,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(150, 56, W - 300, H - 112, { fill: 'rgba(13,17,28,0.97)' });
  text('📖  How to Play', W / 2, 96, { size: 34, bold: true, align: 'center', color: '#ffd98a' });
  let y = 140;
  for (const [head, body] of HELP_LINES) {
    text(head, 205, y, { size: 16, bold: true, color: '#c9a2ff' });
    wrapText(body, 330, y, W - 330 - 195, 20, 15.5, '#d8e2f2');
    y += body.length > 170 ? 74 : 56;
  }
  button(W / 2 - 110, H - 116, 220, 46, '← Back', () => {
    if (fromGame) overlay = null; else scene = 'title';
    sfx.ui();
  }, { primary: true, size: 18 });
}
function wrapText(str, x, y, maxW, lineH, size, color) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(line.trim(), x, cy, { size, color });
      line = ''; cy += lineH;
    }
    line += word + ' ';
  }
  if (line.trim()) text(line.trim(), x, cy, { size, color });
}

function drawBestiary(t) {
  drawTitleBackdrop(t);
  ctx.fillStyle = 'rgba(4,6,11,0.74)';
  ctx.fillRect(0, 0, W, H);
  panel(70, 40, W - 140, H - 80, { fill: 'rgba(13,17,28,0.97)' });
  text('👹  Bestiary & Relics', W / 2, 78, { size: 32, bold: true, align: 'center', color: '#ffd98a' });
  const types = Object.keys(ENEMIES);
  types.forEach((type, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 100 + col * 272, y = 108 + row * 196, w = 256, h = 182;
    panel(x, y, w, h, { fill: 'rgba(255,255,255,0.04)', stroke: 'rgba(255,255,255,0.14)', r: 10 });
    drawCreature(ctx, x + 52, y + 58, type === 'warden' ? 62 : 52, type, t, 0, 1);
    text(ENEMIES[type].name, x + 96, y + 34, { size: 16.5, bold: true, color: ENEMIES[type].color });
    text(`HP ${ENEMIES[type].hp} · ATK ${ENEMIES[type].atk} · DEF ${ENEMIES[type].def}`,
      x + 96, y + 58, { size: 13, color: '#b9c6da' });
    text(ENEMIES[type].kind.toUpperCase(), x + 96, y + 79, { size: 11.5, bold: true, color: '#8fa3c4' });
    wrapText(ENEMIES[type].desc, x + 16, y + 112, w - 32, 18, 13.5, '#cfd6e4');
  });
  // Relics strip
  const ry = 108 + 2 * 196 + 6;
  text('RELICS OF THE VAULT', 100, ry + 14, { size: 14, bold: true, color: '#ffd98a' });
  RELICS.forEach((relic, i) => {
    const x = 100 + i * 182;
    drawItemIcon(ctx, x + 16, ry + 44, 13, { kind: 'relic', ...relic });
    text(relic.name, x + 36, ry + 36, { size: 13.5, bold: true, color: relic.color });
    text(relic.desc, x + 36, ry + 55, { size: 11.5, color: '#b9c6da' });
  });
  button(W / 2 - 110, H - 92, 220, 44, '← Back', () => { scene = 'title'; sfx.ui(); }, { primary: true, size: 18 });
}

function drawLevelUp(t) {
  drawWorld(t);
  drawHud(t);
  ctx.fillStyle = 'rgba(4,6,11,0.66)';
  ctx.fillRect(0, 0, VIEW_W, H);
  text(`⭐ LEVEL ${player.level} ⭐`, VIEW_W / 2, 150, { size: 44, bold: true, align: 'center', color: '#a8e6ff' });
  text('Choose a blessing of the lantern', VIEW_W / 2, 196, { size: 19, align: 'center', color: '#d8e2f2' });
  levelChoices.forEach((skill, i) => {
    const x = VIEW_W / 2 - 390 + i * 268, y = 250, w = 244, h = 230;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    panel(x, y + (hover ? -8 : 0), w, h, {
      fill: hover ? 'rgba(30,44,68,0.97)' : 'rgba(16,22,38,0.95)',
      stroke: hover ? '#a8e6ff' : 'rgba(168,230,255,0.4)',
    });
    const cy = y + (hover ? -8 : 0);
    circle(ctx, x + w / 2, cy + 62, 40, 'rgba(168,230,255,0.13)');
    drawGlyphAt(skill.icon, x + w / 2, cy + 62, 26, '#a8e6ff');
    text(skill.name, x + w / 2, cy + 128, { size: 21, bold: true, align: 'center', color: '#ffffff' });
    wrapText(skill.desc, x + 24, cy + 158, w - 48, 20, 15, '#b9c6da');
    const owned = player.skills[skill.id] || 0;
    text(owned ? `owned ×${owned} — stacks!` : `press ${i + 1}`, x + w / 2, cy + h - 24,
      { size: 13, align: 'center', color: '#8fa3c4' });
    buttons.push({ x, y, w, h, action: () => chooseSkill(i) });
  });
}

function drawPause(t) {
  drawWorld(t);
  drawHud(t);
  ctx.fillStyle = 'rgba(4,6,11,0.66)';
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 230, 170, 460, 380, { fill: 'rgba(13,17,28,0.97)' });
  text('⏸ Paused', W / 2, 222, { size: 38, bold: true, align: 'center', color: '#ffd98a' });
  text(`${theme().name} · Depth ${depth} · Score ${score().toLocaleString()}`,
    W / 2, 262, { size: 16, align: 'center', color: '#b9c6da' });
  button(W / 2 - 150, 296, 300, 50, '▶ Resume', () => { overlay = null; sfx.ui(); }, { primary: true, size: 19 });
  button(W / 2 - 150, 358, 300, 50, '📖 How to Play', () => { overlay = 'help'; sfx.ui(); }, { size: 18 });
  button(W / 2 - 150, 420, 300, 50, sfx.muted ? '🔇 Unmute (M)' : '🔊 Mute (M)',
    () => sfx.toggleMute(), { size: 18 });
  button(W / 2 - 150, 482, 300, 50, '🏠 Abandon Run', () => { overlay = null; scene = 'title'; sfx.ui(); }, { size: 18 });
}

function drawEnd(t, won) {
  drawWorld(t);
  ctx.fillStyle = '#0d1220';
  ctx.fillRect(VIEW_W, 0, W - VIEW_W, H);
  ctx.fillStyle = won ? 'rgba(20,14,4,0.55)' : 'rgba(14,4,8,0.68)';
  ctx.fillRect(0, 0, W, H);
  if (won) {
    for (let i = 0; i < 26; i++) {
      const rx = (tileHash(i, 31) * W + t * 24) % W;
      const ry = (tileHash(i, 32) * H - t * 36 % H + H) % H;
      ctx.globalAlpha = 0.35 + tileHash(i, 33) * 0.5;
      drawGlyphAt('star', rx, ry, 5 + tileHash(i, 34) * 6, '#ffd98a');
    }
    ctx.globalAlpha = 1;
  }
  panel(W / 2 - 320, 96, 640, 500, { fill: 'rgba(13,17,28,0.96)', stroke: won ? '#ffd98a' : 'rgba(255,122,138,0.55)' });
  if (won) drawHero(ctx, W / 2, 196, 92, t, 0, 1, true);
  else drawCreature(ctx, W / 2, 196, 84, 'wraith', t, 0, 1);
  text(won ? '🏆 THE VAULT IS LIT AGAIN' : '💀 THE LANTERN GOES OUT',
    W / 2, 276, { size: 36, bold: true, align: 'center', color: won ? '#ffd98a' : '#ff8a9a' });
  text(won
    ? 'The Warden crumbles. Dawn spills down the stairs to meet you.'
    : `You fell on Depth ${depth} — ${theme().name}. The dark keeps your gold.`,
    W / 2, 312, { size: 16.5, align: 'center', color: '#d8e2f2' });
  const rows = [
    ['Score', score().toLocaleString()],
    ['Depth reached', `${depth} / 5`],
    ['Level', `${player.level}`],
    ['Foes defeated', `${stats.kills}`],
    ['Gold gathered', `${stats.goldEarned}`],
    ['Chests opened', `${stats.chests}`],
    ['Turns taken', `${turnCount}`],
    ['Best score', meta.bestScore.toLocaleString()],
  ];
  rows.forEach(([label, value], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = W / 2 - 270 + col * 290, y = 352 + row * 36;
    text(label, x, y, { size: 15.5, color: '#8fa3c4' });
    text(value, x + 240, y, { size: 16.5, bold: true, align: 'right', color: '#ffffff' });
  });
  if (won) text('🏮 Golden Lantern unlocked — your hero now shines gold.',
    W / 2, 508, { size: 15, align: 'center', color: '#ffe9b0' });
  button(W / 2 - 310, 528, 300, 52, '🔁 Descend Again', () => startRun(selectedMode, Math.floor(Math.random() * 1e9)),
    { primary: true, size: 19 });
  button(W / 2 + 10, 528, 300, 52, '🏠 Title Screen', () => { scene = 'title'; sfx.ui(); }, { size: 19 });
}

// ---------- input ----------
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * W / rect.width,
    y: (evt.clientY - rect.top) * H / rect.height,
  };
}
canvas.addEventListener('mousemove', (evt) => {
  mouse = canvasPos(evt);
  if (scene === 'game' && mouse.x < VIEW_W) {
    hoverTile = {
      x: Math.round((mouse.x - VIEW_W / 2) / TILE + camX),
      y: Math.round((mouse.y - H / 2) / TILE + camY),
    };
  } else hoverTile = null;
});
canvas.addEventListener('click', (evt) => {
  mouse = canvasPos(evt);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) {
      b.action();
      return;
    }
  }
  if (scene !== 'game' || overlay) return;
  const cell = invCells.find((c) => mouse.x >= c.x && mouse.x <= c.x + c.w && mouse.y >= c.y && mouse.y <= c.y + c.h);
  if (cell) { useInventory(cell.index); return; }
  if (mouse.x >= VIEW_W) return;
  const tx = Math.round((mouse.x - VIEW_W / 2) / TILE + camX);
  const ty = Math.round((mouse.y - H / 2) / TILE + camY);
  if (!isFloor(dungeon, tx, ty)) return;
  const foe = enemyAt(tx, ty);
  pathTarget = foe || null;
  const path = findPath(dungeon, player.x, player.y, tx, ty, (x, y) => !!enemyAt(x, y));
  if (path) {
    pathQueue = foe ? path.slice(0, -1) : path;
    pathTimer = 1; // step immediately
    if (foe && dist(player, foe) === 1) {
      playerAttack(foe);
      endPlayerTurn();
      pathQueue = [];
    }
  }
});

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
addEventListener('keydown', (evt) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(evt.code)) evt.preventDefault();
  if (evt.code === 'KeyM') { sfx.toggleMute(); return; }
  if (scene === 'title') {
    if (evt.code === 'Enter' || evt.code === 'Space') startRun(selectedMode);
    if (evt.code === 'KeyH') scene = 'help';
    if (evt.code === 'Digit1') selectedMode = 'story';
    if (evt.code === 'Digit2') selectedMode = 'expedition';
    if (evt.code === 'Digit3') selectedMode = 'nightmare';
    return;
  }
  if (scene === 'help' || scene === 'bestiary') {
    if (evt.code === 'Escape' || evt.code === 'Enter') scene = 'title';
    return;
  }
  if (scene === 'dead' || scene === 'victory') {
    if (evt.code === 'Enter') startRun(selectedMode, Math.floor(Math.random() * 1e9));
    if (evt.code === 'Escape') scene = 'title';
    return;
  }
  if (scene === 'levelup') {
    const n = { Digit1: 0, Digit2: 1, Digit3: 2 }[evt.code];
    if (n !== undefined) chooseSkill(n);
    return;
  }
  if (scene === 'game') {
    if (overlay === 'help') {
      if (evt.code === 'Escape' || evt.code === 'KeyH' || evt.code === 'Enter') overlay = null;
      return;
    }
    if (overlay === 'pause') {
      if (evt.code === 'Escape' || evt.code === 'KeyP' || evt.code === 'Enter') overlay = null;
      return;
    }
    if (evt.code === 'KeyH') { overlay = 'help'; return; }
    if (evt.code === 'KeyP' || evt.code === 'Escape') { overlay = 'pause'; pathQueue = []; return; }
    if (MOVE_KEYS[evt.code]) {
      pathQueue = [];
      tryPlayerStep(...MOVE_KEYS[evt.code]);
      return;
    }
    if (evt.code === 'Space' || evt.code === 'Period') { pathQueue = []; waitTurn(); return; }
    if (evt.code === 'KeyQ') {
      const idx = player.inventory.findIndex((i) => i.id === 'potion' || i.id === 'elixir');
      if (idx >= 0) useInventory(idx);
      else log('No potion in your pack!', '#ff9a8a');
      return;
    }
    const digit = evt.code.match(/^Digit([1-8])$/);
    if (digit) useInventory(Number(digit[1]) - 1);
  }
});

// ---------- main loop ----------
let lastTime = performance.now();
let frames = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;
  buttons = [];
  // Smooth entity + camera motion toward logical tiles.
  if (player && dungeon && scene !== 'title') {
    const lerp = Math.min(1, dt * 11);
    player.px += (player.x - player.px) * lerp;
    player.py += (player.y - player.py) * lerp;
    player.flash = Math.max(0, player.flash - dt);
    for (const e of enemies) {
      e.px += (e.x - e.px) * lerp;
      e.py += (e.y - e.py) * lerp;
      e.flash = Math.max(0, e.flash - dt);
    }
    camX += (player.px - camX) * Math.min(1, dt * 6);
    camY += (player.py - camY) * Math.min(1, dt * 6);
  }
  // Click-to-move stepping.
  if (scene === 'game' && !overlay && pathQueue.length) {
    pathTimer += dt;
    if (pathTimer >= 0.13) {
      pathTimer = 0;
      const [nx, ny] = pathQueue[0];
      const dx = Math.sign(nx - player.x), dy = Math.sign(ny - player.y);
      if (Math.abs(nx - player.x) + Math.abs(ny - player.y) !== 1) pathQueue = [];
      else if (tryPlayerStep(dx, dy)) pathQueue.shift();
      else pathQueue = [];
      if (!pathQueue.length && pathTarget && enemies.includes(pathTarget) && dist(player, pathTarget) === 1) {
        playerAttack(pathTarget);
        endPlayerTurn();
        pathTarget = null;
      }
      if (scene !== 'game') pathQueue = [];
    }
  }
  // Effects update.
  for (const p of particles) {
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  particles = particles.filter((p) => p.t < p.life);
  for (const f of floats) f.t += dt;
  floats = floats.filter((f) => f.t < 1.05);
  for (const p of projectiles) p.t += dt * 4.2;
  projectiles = projectiles.filter((p) => p.t < 1);
  shake = Math.max(0, shake - dt * 26);
  if (banner) banner.t += dt;

  ctx.clearRect(0, 0, W, H);
  if (scene === 'title') drawTitle(elapsed);
  else if (scene === 'help') drawHelp(false);
  else if (scene === 'bestiary') drawBestiary(elapsed);
  else if (scene === 'levelup') drawLevelUp(elapsed);
  else if (scene === 'dead') drawEnd(elapsed, false);
  else if (scene === 'victory') drawEnd(elapsed, true);
  else if (overlay === 'help') drawHelp(true);
  else if (overlay === 'pause') drawPause(elapsed);
  else { drawWorld(elapsed); drawHud(elapsed); }

  frames++;
  if (SHOT && frames >= 4) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// ---------- staged screenshot scenes (real game state) ----------
function stageHero(level, weaponTier, armorTier, gold) {
  player.level = level;
  player.maxHp = 42 + (level - 1) * 8;
  player.hp = Math.round(player.maxHp * 0.78);
  player.xpNext = Math.round(30 * Math.pow(1.45, level - 1));
  player.xp = Math.round(player.xpNext * 0.55);
  player.weapon = { kind: 'weapon', ...WEAPONS[weaponTier] };
  player.armor = { kind: 'armor', ...ARMORS[armorTier] };
  player.gold = gold;
  player.inventory = [
    { kind: 'consumable', ...CONSUMABLES[0] },
    { kind: 'consumable', ...CONSUMABLES[2] },
    { kind: 'weapon', ...WEAPONS[weaponTier + 1] },
    { kind: 'consumable', ...CONSUMABLES[3] },
    { kind: 'armor', ...ARMORS[armorTier + 1] },
  ];
  player.skills = { power: 1, flame: 1 };
}
function placeInRoom(room, dx = 0, dy = 0) {
  player.x = room.cx + dx; player.y = room.cy + dy;
  player.px = player.x; player.py = player.y;
  camX = player.x; camY = player.y;
  updateVisibility();
}
// Walk the hero around a room (real visibility updates) so staged scenes
// show an explored area, then return to the staging spot.
function exploreTour(room, homeX, homeY) {
  const spots = [
    [room.x + 1, room.y + 1], [room.x + room.w - 2, room.y + 1],
    [room.x + 1, room.y + room.h - 2], [room.x + room.w - 2, room.y + room.h - 2],
    [room.cx, room.y], [room.cx, room.y + room.h - 1],
  ];
  for (const [x, y] of spots) {
    if (!isFloor(dungeon, x, y)) continue;
    player.x = x; player.y = y;
    updateVisibility();
  }
  player.x = homeX; player.y = homeY;
  player.px = homeX; player.py = homeY;
  camX = homeX; camY = homeY;
  updateVisibility();
}
function stageShot(name) {
  if (name === 'title') {
    meta = { runs: 12, wins: 2, bestDepth: 5, bestScore: 18450, goldenLantern: true };
    scene = 'title';
    return;
  }
  startRun('expedition', SEED);
  banner = null;
  if (name === 'cover') {
    enterDepth(2);
    banner = null;
    stageHero(4, 2, 1, 137);
    player.relics = ['lens'];
    const room = dungeon.rooms.reduce((a, b) => (a.w * a.h > b.w * b.h ? a : b));
    enemies = enemies.filter((e) => dist(e, { x: room.cx, y: room.cy }) > 7);
    placeInRoom(room, -1, 0);
    exploreTour(room, player.x, player.y);
    const spots = [[2, -1, 'skeleton'], [3, 1, 'cultist'], [1, 2, 'slime'], [-3, 1, 'goblin'], [4, -2, 'rat']];
    for (const [dx, dy, type] of spots) {
      const x = player.x + dx, y = player.y + dy;
      if (isFloor(dungeon, x, y) && !enemyAt(x, y)) {
        const e = spawnEnemy(type, { x, y });
        if (e) { e.hp = Math.round(e.maxHp * 0.62); e.seen = true; }
      }
    }
    chests.push({ x: player.x - 2, y: player.y - 2, opened: false });
    floorItems.push({ x: player.x + 1, y: player.y - 1, item: { kind: 'gold', name: 'Gold Pile', amount: 24 } });
    floorItems.push({ x: player.x - 1, y: player.y + 2, item: { kind: 'consumable', ...CONSUMABLES[0] } });
    floorItems.push({ x: player.x + 2, y: player.y + 2, item: { kind: 'relic', ...RELICS[2] } });
    stats.kills = 17; turnCount = 96;
    logLines = [];
    log('You descend into The Flooded Crypt.', '#ffd98a');
    log('Picked up Crimson Potion.', '#cfd6e4');
    updateVisibility();
    const foe = enemies[enemies.length - 1];
    if (foe) { floatText(foe.x, foe.y, '14!', '#ffd24d', true); burst(foe.x, foe.y, '#ffd24d', 16); }
    floatText(player.x, player.y, '+24 gold', '#ffd98a');
    log('Critical hit on Crypt Archer for 14!', '#ffd24d');
    log('Relic glimmers nearby…', '#ffd98a');
    projectiles.push({ x: player.x + 3, y: player.y + 1, tx: player.x, ty: player.y, t: 0.45, color: '#c9a2ff', kind: 'bolt' });
  } else if (name === 'boss') {
    enterDepth(5);
    banner = null;
    stageHero(7, 4, 3, 342);
    player.relics = ['lens', 'vamp'];
    player.hp = Math.round(player.maxHp * 0.66);
    const br = dungeon.bossRoom;
    enemies = enemies.filter((e) => e.type === 'warden' || dist(e, { x: br.cx, y: br.cy }) > 8);
    placeInRoom(br, -3, 1);
    exploreTour(br, player.x, player.y);
    if (bossRef) { bossRef.hp = Math.round(bossRef.maxHp * 0.58); bossRef.seen = true; }
    for (const [dx, dy, type] of [[1, -2, 'wraith'], [2, 2, 'skeleton']]) {
      const x = br.cx + dx, y = br.cy + dy;
      if (isFloor(dungeon, x, y) && !enemyAt(x, y)) spawnEnemy(type, { x, y });
    }
    telegraphs = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = player.x + dx, y = player.y + dy;
      if (isFloor(dungeon, x, y)) telegraphs.push({ x, y });
    }
    stats.kills = 58; turnCount = 412;
    logLines = [];
    log('Something vast is breathing in the dark…', '#c9a2ff');
    log('The Warden calls the vault dead to its side!', '#c9a2ff');
    updateVisibility();
    log('The Warden raises its lantern-mace — MOVE!', '#ff9a8a');
    log('Violet fire streaks from the Warden\'s lantern!', '#c9a2ff');
    if (bossRef) floatText(bossRef.x, bossRef.y - 0.6, 'SLAM INCOMING', '#ff9a8a', true);
    burst(player.x + 2, player.y - 1, '#c9a2ff', 18);
  } else if (name === 'victory' || name === 'death') {
    enterDepth(name === 'victory' ? 5 : 3);
    banner = null;
    stageHero(7, 4, 3, 492);
    const room = dungeon.bossRoom;
    placeInRoom(room, -2, 0);
    stats.kills = 63; stats.goldEarned = 812; stats.chests = 7; turnCount = 438;
    updateVisibility();
    if (name === 'victory') { enemies = enemies.filter((e) => e.type !== 'warden'); bossRef = null; winRun(); }
    else { player.hp = 0; dieRun(); }
  }
}

// Test/debug hooks (also handy for curious players in the console).
window.__game = {
  get scene() { return scene; },
  get overlay() { return overlay; },
  snapshot() {
    return {
      scene, overlay, depth, turnCount,
      player: player && {
        x: player.x, y: player.y, hp: player.hp, maxHp: player.maxHp,
        level: player.level, gold: player.gold, inventory: player.inventory.length,
        relics: [...player.relics],
      },
      enemies: enemies.length,
      bossHp: bossRef ? bossRef.hp : null,
      score: player ? score() : 0,
      explored: explored.size,
      meta: { ...meta },
    };
  },
  start: (modeId = 'expedition', seed = SEED) => startRun(modeId, seed),
  step: (dx, dy) => tryPlayerStep(dx, dy),
  wait: () => waitTurn(),
  useItem: (i) => useInventory(i),
  chooseSkill: (i) => chooseSkill(i),
  gotoStairs() {
    player.x = dungeon.stairs.x; player.y = dungeon.stairs.y;
    player.px = player.x; player.py = player.y;
    updateVisibility();
  },
  descendNow: () => descend(),
  hurt: (n) => damagePlayer(n),
  healFull() { player.hp = player.maxHp; },
  giveXp: (n) => { gainXp(n); if (pendingLevels > 0 && scene === 'game') openLevelUp(); },
  gotoBoss() {
    if (depth < 5) enterDepth(5);
    const br = dungeon.bossRoom;
    player.x = br.cx - 2; player.y = br.cy;
    player.px = player.x; player.py = player.y;
    camX = player.x; camY = player.y;
    updateVisibility();
  },
  slayBoss() { if (bossRef) damageEnemy(bossRef, 99999, { source: 'debug' }); },
  setScene(s) { scene = s; },
};

if (SHOT) stageShot(SHOT);
requestAnimationFrame(frame);
