// Static game data: depth themes, bestiary, loot tables, skills and relics.
// Everything is original; all art is drawn from these palettes in art.js.

export const DEPTHS = [
  {
    name: 'The Mossy Gate', sub: 'Depth I — where the lantern first wakes',
    floor: '#39445a', floorAlt: '#414f68', wall: '#57637e', wallTop: '#74829f',
    accent: '#7fd08a', decor: 'moss', fog: 'rgba(4,8,10,', glow: '#ffd98a',
    enemies: ['rat', 'rat', 'slime', 'goblin'],
  },
  {
    name: 'The Flooded Crypt', sub: 'Depth II — coffins adrift on black water',
    floor: '#334655', floorAlt: '#3b5266', wall: '#4d657c', wallTop: '#6a8dab',
    accent: '#6fc3df', decor: 'water', fog: 'rgba(3,7,12,', glow: '#ffe2a0',
    enemies: ['rat', 'slime', 'skeleton', 'goblin', 'cultist'],
  },
  {
    name: 'The Ember Forge', sub: 'Depth III — anvils still warm, nobody home',
    floor: '#4d3a36', floorAlt: '#59423c', wall: '#735046', wallTop: '#9a6f5a',
    accent: '#ff9a4d', decor: 'lava', fog: 'rgba(12,4,3,', glow: '#ffc46b',
    enemies: ['slime', 'skeleton', 'cultist', 'ogre', 'goblin'],
  },
  {
    name: 'The Frost Reliquary', sub: 'Depth IV — saints frozen mid-prayer',
    floor: '#394963', floorAlt: '#435672', wall: '#5d7399', wallTop: '#89a5c7',
    accent: '#a8e6ff', decor: 'ice', fog: 'rgba(4,8,16,', glow: '#ffe9b0',
    enemies: ['skeleton', 'wraith', 'cultist', 'ogre', 'goblin'],
  },
  {
    name: 'The Sunken Vault', sub: 'Depth V — the Warden keeps the last light',
    floor: '#443a5c', floorAlt: '#50446b', wall: '#675a89', wallTop: '#8d7ab0',
    accent: '#c9a2ff', decor: 'rune', fog: 'rgba(7,4,14,', glow: '#ffd98a',
    enemies: ['wraith', 'cultist', 'ogre', 'skeleton'],
  },
];

// kind drives AI: chaser / ranged / tank / thief / phaser / boss
export const ENEMIES = {
  rat:      { name: 'Gloom Rat',      kind: 'chaser', hp: 8,  atk: 3, def: 0, xp: 6,  gold: [1, 5],   speed: 1, color: '#9a8f7d', desc: 'Fast, cowardly in packs of one, brave in packs of many.' },
  slime:    { name: 'Vault Slime',    kind: 'tank',   hp: 20, atk: 4, def: 1, xp: 10, gold: [2, 8],   speed: 0.6, color: '#69c46a', desc: 'Slow as spilled honey, and just as hard to argue with.' },
  goblin:   { name: 'Coin Goblin',    kind: 'thief',  hp: 12, atk: 3, def: 0, xp: 12, gold: [10, 26], speed: 1, color: '#d8b24a', desc: 'Steals your gold, then runs for the stairs. Catch it!' },
  skeleton: { name: 'Crypt Archer',   kind: 'ranged', hp: 13, atk: 5, def: 0, xp: 14, gold: [4, 12],  speed: 1, color: '#e8e2d0', desc: 'Keeps its distance and lets the arrows do the talking.' },
  cultist:  { name: 'Drowned Acolyte',kind: 'ranged', hp: 15, atk: 6, def: 1, xp: 18, gold: [6, 16],  speed: 1, color: '#7a5fd0', desc: 'Hurls bolts of cold violet fire from the dark.' },
  wraith:   { name: 'Pale Wraith',    kind: 'phaser', hp: 17, atk: 7, def: 0, xp: 22, gold: [8, 20],  speed: 1, color: '#bfe8ff', desc: 'Drifts diagonally through the gloom; walls barely slow it.' },
  ogre:     { name: 'Forge Ogre',     kind: 'tank',   hp: 36, atk: 8, def: 2, xp: 30, gold: [12, 30], speed: 0.7, color: '#c46a4d', desc: 'A walking door with a grudge. Hits like a falling portcullis.' },
  warden:   { name: 'The Vault Warden', kind: 'boss', hp: 118, atk: 11, def: 3, xp: 200, gold: [150, 150], speed: 1, color: '#c9a2ff', desc: 'Keeper of the last light. Slams the floor, calls the dead, and hates your lantern.' },
};

export const WEAPONS = [
  { name: 'Rusty Shortsword', atk: 3, tier: 1 }, { name: 'Lantern Mace', atk: 5, tier: 1 },
  { name: 'Crypt Blade', atk: 7, tier: 2 }, { name: 'Emberbrand', atk: 9, tier: 3 },
  { name: 'Frostbite Rapier', atk: 11, tier: 4 }, { name: 'Dawnbreaker', atk: 14, tier: 5 },
];
export const ARMORS = [
  { name: 'Padded Coat', def: 1, tier: 1 }, { name: 'Chainmail', def: 2, tier: 2 },
  { name: 'Forge Plate', def: 4, tier: 3 }, { name: 'Reliquary Aegis', def: 5, tier: 4 },
  { name: 'Wardenbane Mail', def: 7, tier: 5 },
];
export const CONSUMABLES = [
  { id: 'potion', name: 'Crimson Potion', desc: 'Heal 18 HP' },
  { id: 'elixir', name: 'Golden Elixir', desc: 'Heal fully + cleanse' },
  { id: 'fire', name: 'Scroll of Embers', desc: '12 fire to all in sight' },
  { id: 'storm', name: 'Scroll of Storms', desc: '16 lightning to nearest foe' },
  { id: 'blink', name: 'Scroll of Blink', desc: 'Teleport to a random room' },
];

export const SKILLS = [
  { id: 'vitality', name: 'Lantern Heart', icon: 'heart', desc: '+14 max HP and heal 14' },
  { id: 'power', name: 'Heavy Hand', icon: 'sword', desc: '+2 attack, always' },
  { id: 'guard', name: 'Stone Skin', icon: 'shield', desc: '+1 defense, always' },
  { id: 'swift', name: 'Quick Step', icon: 'boot', desc: '12% chance to dodge any hit' },
  { id: 'greed', name: 'Gilded Eye', icon: 'coin', desc: '+50% gold from every source' },
  { id: 'flame', name: 'Bright Flame', icon: 'flame', desc: 'Lantern radius +1, foes take 1 burn' },
  { id: 'leech', name: 'Ember Leech', icon: 'drop', desc: 'Heal 1 HP on every kill' },
  { id: 'crit', name: 'Keen Edge', icon: 'star', desc: '+12% critical chance (double damage)' },
];

export const RELICS = [
  { id: 'lens', name: 'Sun Lens', desc: 'Lantern radius +2', color: '#ffd98a' },
  { id: 'thorns', name: 'Thorn Circlet', desc: 'Attackers take 2 damage', color: '#7fd08a' },
  { id: 'vamp', name: 'Vampire Chalice', desc: 'Heal 15% of damage dealt', color: '#ff7a8a' },
  { id: 'boots', name: 'Pilgrim Boots', desc: 'Every 6th step is free', color: '#6fc3df' },
  { id: 'bell', name: 'Drowned Bell', desc: 'Scrolls hit 50% harder', color: '#c9a2ff' },
  { id: 'heart', name: 'Second Heart', desc: 'Survive one fatal blow at 1 HP', color: '#ff9a4d' },
];

export const MODES = [
  { id: 'story', name: 'Story', desc: 'Gentler foes, generous potions', hpMul: 0.75, atkMul: 0.8, scoreMul: 1 },
  { id: 'expedition', name: 'Expedition', desc: 'The intended descent', hpMul: 1, atkMul: 1, scoreMul: 2 },
  { id: 'nightmare', name: 'Nightmare', desc: 'Cruel foes, double glory', hpMul: 1.35, atkMul: 1.3, scoreMul: 4 },
];
