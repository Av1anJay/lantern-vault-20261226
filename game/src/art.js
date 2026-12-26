// All vector art: tiles, creatures, the lantern-bearer, item icons.
// Drawn fresh each frame from primitives — no image assets anywhere.
import { tileHash } from './rng.js';

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
export function circle(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export function drawFloorTile(ctx, px, py, s, theme, x, y, decorKind, t) {
  const h = tileHash(x, y);
  ctx.fillStyle = h > 0.5 ? theme.floor : theme.floorAlt;
  ctx.fillRect(px, py, s, s);
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
  // Stone speckle + occasional crack, stable per tile.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(px + 4 + h * (s - 12), py + 5 + tileHash(y, x, 3) * (s - 12), 3, 2);
  if (h > 0.86) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.moveTo(px + s * 0.2, py + s * 0.7);
    ctx.lineTo(px + s * 0.45, py + s * 0.45);
    ctx.lineTo(px + s * 0.7, py + s * 0.55);
    ctx.stroke();
  }
  if (decorKind === 'rug') {
    ctx.fillStyle = shade(theme.accent, -70);
    ctx.globalAlpha = 0.5;
    ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = theme.accent; ctx.globalAlpha = 0.35;
    ctx.strokeRect(px + 5.5, py + 5.5, s - 11, s - 11);
    ctx.globalAlpha = 1;
  } else if (decorKind === 'feature') {
    drawFeature(ctx, px, py, s, theme, x, y, t);
  }
}

function drawFeature(ctx, px, py, s, theme, x, y, t) {
  const cx = px + s / 2, cy = py + s / 2;
  const ph = tileHash(x, y, 9) * Math.PI * 2;
  if (theme.decor === 'moss') {
    ctx.fillStyle = 'rgba(110,190,110,0.5)';
    for (let i = 0; i < 5; i++) circle(ctx, px + 7 + tileHash(x + i, y) * (s - 14), py + 7 + tileHash(x, y + i) * (s - 14), 2.6, 'rgba(110,190,110,0.45)');
    circle(ctx, cx + 6, cy - 4, 2.2, '#a8e6a0');
  } else if (theme.decor === 'water') {
    ctx.fillStyle = 'rgba(70,150,200,0.35)';
    rr(ctx, px + 3, py + 6, s - 6, s - 12, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(170,225,255,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    const wob = Math.sin(t * 2 + ph) * 2;
    ctx.moveTo(px + 8, cy + wob); ctx.quadraticCurveTo(cx, cy - 4 + wob, px + s - 8, cy + wob);
    ctx.stroke();
  } else if (theme.decor === 'lava') {
    ctx.fillStyle = 'rgba(255,110,40,0.8)';
    rr(ctx, px + 5, py + 9, s - 10, s - 18, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,90,0.9)';
    circle(ctx, cx + Math.sin(t * 3 + ph) * 4, cy, 3.4 + Math.sin(t * 5 + ph) * 1.2, 'rgba(255,210,110,0.95)');
  } else if (theme.decor === 'ice') {
    ctx.strokeStyle = 'rgba(190,235,255,0.75)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const a = ph + i * 2.1;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11); ctx.stroke();
    }
    circle(ctx, cx, cy, 2.4, '#dff6ff');
  } else { // rune
    ctx.strokeStyle = 'rgba(201,162,255,0.8)'; ctx.lineWidth = 1.6;
    const pulse = 8 + Math.sin(t * 2.4 + ph) * 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = ph + t * 0.4 + i * (Math.PI * 2 / 3);
      const vx = cx + Math.cos(a) * pulse, vy = cy + Math.sin(a) * pulse;
      if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath(); ctx.stroke();
  }
}

export function drawWallTile(ctx, px, py, s, theme, x, y, floorBelow, decorKind, t) {
  const h = tileHash(x, y, 5);
  ctx.fillStyle = shade(theme.wall, Math.floor((h - 0.5) * 14));
  ctx.fillRect(px, py, s, s);
  // Brick courses.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py + s / 3); ctx.lineTo(px + s, py + s / 3);
  ctx.moveTo(px, py + 2 * s / 3); ctx.lineTo(px + s, py + 2 * s / 3);
  const off = (y % 2) * s / 2;
  ctx.moveTo(px + ((off + s / 2) % s), py); ctx.lineTo(px + ((off + s / 2) % s), py + s / 3);
  ctx.moveTo(px + off % s, py + s / 3); ctx.lineTo(px + off % s, py + 2 * s / 3);
  ctx.stroke();
  if (floorBelow) { // lit top face + shadow lip gives the wall height
    ctx.fillStyle = theme.wallTop;
    ctx.fillRect(px, py, s, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(px, py, s, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(px, py + s - 5, s, 5);
  }
  if (decorKind === 'torch') drawTorch(ctx, px + s / 2, py + s * 0.55, t, x * 1.7 + y);
}

export function drawTorch(ctx, cx, cy, t, phase = 0) {
  const flick = Math.sin(t * 11 + phase) * 1.4 + Math.sin(t * 23 + phase * 2) * 0.8;
  ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy + 9); ctx.lineTo(cx, cy - 2); ctx.stroke();
  const grad = ctx.createRadialGradient(cx, cy - 6, 1, cx, cy - 6, 16 + flick);
  grad.addColorStop(0, 'rgba(255,230,160,0.95)');
  grad.addColorStop(0.45, 'rgba(255,160,60,0.75)');
  grad.addColorStop(1, 'rgba(255,110,30,0)');
  circle(ctx, cx, cy - 6, 16 + flick, grad);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 15 - flick);
  ctx.quadraticCurveTo(cx + 4.5, cy - 6, cx, cy - 1);
  ctx.quadraticCurveTo(cx - 4.5, cy - 6, cx, cy - 15 - flick);
  ctx.fill();
}

export function drawStairs(ctx, px, py, s, theme, t) {
  const glow = 0.55 + Math.sin(t * 2.6) * 0.2;
  ctx.fillStyle = '#10131f';
  rr(ctx, px + 3, py + 3, s - 6, s - 6, 5); ctx.fill();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = shade(theme.wallTop, -i * 16);
    ctx.fillRect(px + 6 + i * 3, py + 6 + i * 7, s - 12 - i * 6, 5);
  }
  ctx.strokeStyle = theme.accent; ctx.globalAlpha = glow; ctx.lineWidth = 2;
  rr(ctx, px + 3, py + 3, s - 6, s - 6, 5); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.accent;
  ctx.font = `bold ${s * 0.34}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('▼', px + s / 2, py + s * 0.42);
}

export function drawChest(ctx, cx, cy, s, opened, t) {
  const w = s * 0.72, h = s * 0.52;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.55, w * 0.52, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = opened ? '#6b4a2e' : '#8a5f36';
  rr(ctx, cx - w / 2, cy - h / 2, w, h, 4); ctx.fill();
  ctx.fillStyle = opened ? '#7d5836' : '#a06c3e';
  rr(ctx, cx - w / 2, cy - h / 2, w, h * 0.42, 4); ctx.fill();
  ctx.fillStyle = '#e8c15a';
  ctx.fillRect(cx - 2.5, cy - h / 2, 5, h);
  circle(ctx, cx, cy, 4.6, opened ? '#9a9a9a' : '#ffd98a');
  if (!opened) {
    const tw = 0.5 + Math.sin(t * 4 + cx) * 0.5;
    ctx.globalAlpha = tw; circle(ctx, cx + w * 0.32, cy - h * 0.4, 2.2, '#fff6d8'); ctx.globalAlpha = 1;
  }
}

// Item icons drawn in a box centred at (cx,cy) of half-size r.
export function drawItemIcon(ctx, cx, cy, r, item) {
  ctx.save();
  ctx.translate(cx, cy);
  const kind = item.kind;
  if (kind === 'gold') {
    circle(ctx, -r * 0.35, r * 0.3, r * 0.5, '#c9971f');
    circle(ctx, r * 0.35, r * 0.3, r * 0.5, '#e8c15a');
    circle(ctx, 0, -r * 0.25, r * 0.55, '#ffd98a');
    ctx.fillStyle = '#a87818'; ctx.font = `bold ${r}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('◉', 0, -r * 0.22);
  } else if (kind === 'weapon') {
    ctx.rotate(-0.7);
    ctx.fillStyle = item.tier >= 4 ? '#bfe8ff' : '#cfd6e4';
    ctx.beginPath(); ctx.moveTo(0, -r * 1.05); ctx.lineTo(r * 0.22, -r * 0.2); ctx.lineTo(-r * 0.22, -r * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillRect(-r * 0.14, -r * 0.2, r * 0.28, r * 0.75);
    ctx.fillStyle = '#e8c15a'; ctx.fillRect(-r * 0.55, r * 0.5, r * 1.1, r * 0.2);
    ctx.fillStyle = '#6b4a2e'; ctx.fillRect(-r * 0.13, r * 0.7, r * 0.26, r * 0.42);
  } else if (kind === 'armor') {
    ctx.fillStyle = item.tier >= 4 ? '#8fb8d8' : '#93a3b8';
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, -r * 0.6); ctx.lineTo(r * 0.7, r * 0.45);
    ctx.quadraticCurveTo(0, r * 1.05, -r * 0.7, r * 0.45); ctx.lineTo(-r * 0.8, -r * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8c15a'; ctx.lineWidth = 2; ctx.stroke();
    circle(ctx, 0, -r * 0.1, r * 0.28, '#ffd98a');
  } else if (kind === 'relic') {
    circle(ctx, 0, 0, r * 0.95, 'rgba(255,217,138,0.18)');
    ctx.strokeStyle = item.color || '#ffd98a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    drawGlyph(ctx, 'star', r * 0.55, item.color || '#ffd98a');
  } else { // consumable
    const colors = { potion: '#e84a5f', elixir: '#e8c15a', fire: '#ff7a3c', storm: '#6fc3df', blink: '#c9a2ff' };
    const c = colors[item.id] || '#cccccc';
    if (item.id === 'potion' || item.id === 'elixir') {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(0, r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-r * 0.18, -r * 0.85, r * 0.36, r * 0.6);
      ctx.fillStyle = '#a8785a'; ctx.fillRect(-r * 0.24, -r * 1.0, r * 0.48, r * 0.24);
      circle(ctx, -r * 0.22, r * 0.12, r * 0.16, 'rgba(255,255,255,0.65)');
    } else {
      ctx.fillStyle = '#efe3c2'; rr(ctx, -r * 0.62, -r * 0.85, r * 1.24, r * 1.7, 3); ctx.fill();
      ctx.fillStyle = '#d8c69a'; ctx.fillRect(-r * 0.62, -r * 0.85, r * 1.24, r * 0.3);
      drawGlyph(ctx, item.id === 'fire' ? 'flame' : item.id === 'storm' ? 'bolt' : 'star', r * 0.55, c);
    }
  }
  ctx.restore();
}

export function drawGlyph(ctx, glyph, r, color) {
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = color;
  if (glyph === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.85);
    ctx.bezierCurveTo(-r * 1.2, -r * 0.1, -r * 0.55, -r * 1.05, 0, -r * 0.4);
    ctx.bezierCurveTo(r * 0.55, -r * 1.05, r * 1.2, -r * 0.1, 0, r * 0.85);
    ctx.fill();
  } else if (glyph === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.8, -r * 0.1, r * 0.45, r * 0.6);
    ctx.quadraticCurveTo(r * 0.2, r, 0, r);
    ctx.quadraticCurveTo(-r * 0.6, r, -r * 0.45, r * 0.35);
    ctx.quadraticCurveTo(-r * 0.35, -r * 0.25, 0, -r);
    ctx.fill();
  } else if (glyph === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(r * 0.35, -r); ctx.lineTo(-r * 0.55, r * 0.25); ctx.lineTo(-r * 0.05, r * 0.25);
    ctx.lineTo(-r * 0.35, r); ctx.lineTo(r * 0.6, -r * 0.2); ctx.lineTo(r * 0.08, -r * 0.2);
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rad = i % 2 ? r * 0.45 : r;
      const vx = Math.cos(a) * rad, vy = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'shield') {
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, -r * 0.6); ctx.lineTo(r * 0.65, r * 0.4);
    ctx.quadraticCurveTo(0, r, -r * 0.65, r * 0.4); ctx.lineTo(-r * 0.8, -r * 0.6);
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'sword') {
    ctx.rotate(0.7);
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.2, r * 0.3); ctx.lineTo(-r * 0.2, r * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillRect(-r * 0.5, r * 0.42, r, r * 0.18);
    ctx.fillRect(-r * 0.1, r * 0.6, r * 0.2, r * 0.4);
  } else if (glyph === 'coin') {
    circle(ctx, 0, 0, r * 0.85, color);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.font = `bold ${r * 1.1}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('◉', 0, 1);
  } else if (glyph === 'boot') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r); ctx.lineTo(r * 0.35, -r); ctx.lineTo(r * 0.35, r * 0.35);
    ctx.lineTo(r * 0.9, r * 0.65); ctx.lineTo(r * 0.9, r); ctx.lineTo(-r * 0.4, r);
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'drop') {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.75, r * 0.15, r * 0.5, r * 0.55);
    ctx.quadraticCurveTo(0, r * 1.05, -r * 0.5, r * 0.55);
    ctx.quadraticCurveTo(-r * 0.75, r * 0.15, 0, -r);
    ctx.fill();
  }
  ctx.restore();
}

function shadow(ctx, cx, cy, w) {
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(cx, cy, w, w * 0.32, 0, 0, Math.PI * 2); ctx.fill();
}
function eyes(ctx, cx, cy, gap, r, color) {
  circle(ctx, cx - gap, cy, r, color);
  circle(ctx, cx + gap, cy, r, color);
}

// Creature portraits/sprites. `s` is tile size; boss drawn larger by caller scale.
export function drawCreature(ctx, cx, cy, s, type, t, flash = 0, facing = 1) {
  const u = s / 40;
  const bob = Math.sin(t * 3.2 + cx * 0.05 + cy * 0.03) * 1.6 * u;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(facing * u, u);
  shadow(ctx, 0, 16 - bob / u, type === 'warden' ? 22 : 13);
  const F = (c) => (flash > 0 ? '#ffffff' : c);
  if (type === 'rat') {
    ctx.strokeStyle = F('#c9a0a0'); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-12, 8); ctx.quadraticCurveTo(-22, 12, -24, 2 + Math.sin(t * 6) * 3); ctx.stroke();
    ctx.fillStyle = F('#8a7d68');
    ctx.beginPath(); ctx.ellipse(-2, 6, 14, 9, 0, 0, Math.PI * 2); ctx.fill();
    circle(ctx, 11, 1, 7.5, F('#9a8f7d'));
    circle(ctx, 7, -6, 4, F('#7d7060')); circle(ctx, 7, -6, 2, F('#d8a8b0'));
    circle(ctx, 14, -1, 1.8, '#ff5a5a');
    ctx.fillStyle = F('#e8e2d0'); ctx.fillRect(16, 4, 3.4, 4);
    ctx.strokeStyle = F('#d8cfc0'); ctx.lineWidth = 1;
    for (const dy of [-2, 1, 4]) { ctx.beginPath(); ctx.moveTo(16, 2 + dy); ctx.lineTo(23, dy); ctx.stroke(); }
  } else if (type === 'slime') {
    const squash = 1 + Math.sin(t * 4.4 + cx) * 0.09;
    ctx.scale(2 - squash > 1.15 ? 1.08 : squash, 2 - squash);
    ctx.fillStyle = F('rgba(90,200,110,0.88)');
    ctx.beginPath();
    ctx.moveTo(-15, 14);
    ctx.quadraticCurveTo(-16, -8, 0, -12);
    ctx.quadraticCurveTo(16, -8, 15, 14);
    ctx.quadraticCurveTo(0, 18, -15, 14);
    ctx.fill();
    circle(ctx, -5, -4, 4.5, F('rgba(190,255,200,0.8)'));
    eyes(ctx, 1, 2, 5.5, 2.4, '#173d1e');
    ctx.strokeStyle = '#173d1e'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(1, 7, 4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    circle(ctx, 7, 9, 2.6, F('rgba(230,255,235,0.7)'));
  } else if (type === 'goblin') {
    ctx.fillStyle = F('#7fae4c');
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(-17, -14); ctx.lineTo(-8, -1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(17, -14); ctx.lineTo(8, -1); ctx.closePath(); ctx.fill();
    circle(ctx, 0, -4, 9.5, F('#93c25a'));
    ctx.fillStyle = F('#6b4a2e'); rr(ctx, -8, 4, 16, 12, 4); ctx.fill();
    ctx.fillStyle = F('#e8c15a'); ctx.fillRect(-8, 9, 16, 3);
    circle(ctx, 11, 10, 6, F('#a8783a')); // coin sack
    circle(ctx, 11, 5, 3, F('#e8c15a'));
    eyes(ctx, 0, -5, 3.6, 1.9, '#201a08');
    ctx.strokeStyle = '#201a08'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 1, 4.5, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(-3, 3.4, 2.4, 3.4); ctx.fillRect(1.4, 3.4, 2.4, 3.4);
  } else if (type === 'skeleton') {
    ctx.strokeStyle = F('#e8e2d0'); ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 12); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 3 + i * 3.6, 6.5 - i, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(-6, 17); ctx.moveTo(0, 12); ctx.lineTo(6, 17); ctx.stroke();
    circle(ctx, 0, -7, 8.5, F('#f2ecd8'));
    ctx.fillStyle = F('#d8d0b8'); ctx.fillRect(-4.5, 0, 9, 4);
    eyes(ctx, 0, -8, 3.4, 2.3, '#14100a');
    circle(ctx, -3.4, -8, 1, '#6fc3df'); circle(ctx, 3.4, -8, 1, '#6fc3df');
    // bow
    ctx.strokeStyle = F('#8a5f36'); ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(13, 2, 11, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,240,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(13 + Math.cos(-1.25) * 11, 2 + Math.sin(-1.25) * 11);
    ctx.lineTo(13 + Math.cos(1.25) * 11, 2 + Math.sin(1.25) * 11); ctx.stroke();
  } else if (type === 'cultist') {
    ctx.fillStyle = F('#4a3577');
    ctx.beginPath();
    ctx.moveTo(0, -16); ctx.quadraticCurveTo(13, -6, 11, 16); ctx.lineTo(-11, 16);
    ctx.quadraticCurveTo(-13, -6, 0, -16); ctx.fill();
    ctx.fillStyle = F('#5d4396');
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.quadraticCurveTo(9, -8, 7, 2); ctx.lineTo(-7, 2);
    ctx.quadraticCurveTo(-9, -8, 0, -16); ctx.fill();
    circle(ctx, 0, -4, 6, F('#191024'));
    eyes(ctx, 0, -5, 2.6, 1.6, '#c9a2ff');
    ctx.strokeStyle = F('#8a6a45'); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, 15); ctx.lineTo(14, -12); ctx.stroke();
    const pulse = 3.6 + Math.sin(t * 5 + cx) * 0.9;
    circle(ctx, 14, -14, pulse + 3, 'rgba(160,110,255,0.35)');
    circle(ctx, 14, -14, pulse, F('#c9a2ff'));
    ctx.fillStyle = F('#c9a2ff');
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(3.4, 13); ctx.lineTo(-3.4, 13); ctx.closePath(); ctx.fill();
  } else if (type === 'wraith') {
    ctx.globalAlpha = 0.88;
    const wave = Math.sin(t * 3 + cx * 0.1) * 2;
    ctx.fillStyle = F('rgba(190,232,255,0.92)');
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.quadraticCurveTo(12, -12, 11, 4);
    ctx.lineTo(7, 15 + wave); ctx.lineTo(3, 9); ctx.lineTo(-1, 16 - wave);
    ctx.lineTo(-5, 9); ctx.lineTo(-9, 15 + wave); ctx.lineTo(-11, 3);
    ctx.quadraticCurveTo(-12, -12, 0, -15);
    ctx.fill();
    ctx.globalAlpha = 1;
    circle(ctx, 0, -6, 6.5, F('rgba(240,252,255,0.95)'));
    eyes(ctx, 0, -7, 2.8, 2, '#10344d');
    ctx.fillStyle = '#10344d';
    ctx.beginPath(); ctx.ellipse(0, -1.5, 2.2, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = F('rgba(190,232,255,0.9)'); ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.quadraticCurveTo(-17, 4 + wave, -15, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(17, 4 - wave, 15, 10); ctx.stroke();
  } else if (type === 'ogre') {
    ctx.fillStyle = F('#a8573c');
    rr(ctx, -13, -2, 26, 19, 8); ctx.fill();
    circle(ctx, 0, -9, 10.5, F('#c46a4d'));
    ctx.fillStyle = F('#8a4630');
    ctx.beginPath(); ctx.moveTo(-9, -15); ctx.lineTo(-15, -22); ctx.lineTo(-4, -18); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(9, -15); ctx.lineTo(15, -22); ctx.lineTo(4, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = F('#5a4030'); ctx.fillRect(-13, 9, 26, 5);
    circle(ctx, 0, 11.5, 3.4, F('#e8c15a'));
    eyes(ctx, 0, -10, 4, 2.1, '#2a1408');
    ctx.fillStyle = '#fff'; ctx.fillRect(-5, -3, 3, 5); ctx.fillRect(2.4, -3, 3, 5);
    ctx.strokeStyle = F('#7d4a2a'); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(13, 2); ctx.lineTo(20, -10); ctx.stroke();
    circle(ctx, 21, -13, 6.5, F('#6b4a2e'));
    ctx.fillStyle = F('#9a9a9a');
    for (const [dx, dy] of [[-4, -4], [4, -4], [0, -7]]) circle(ctx, 21 + dx, -13 + dy, 1.8, F('#c8ccd4'));
  } else if (type === 'warden') {
    // Armored keeper with horned helm, violet cape and a great lantern-mace.
    ctx.fillStyle = F('#3d2b5c');
    ctx.beginPath();
    ctx.moveTo(-14, -12); ctx.quadraticCurveTo(-24, 8, -18, 22); ctx.lineTo(18, 22);
    ctx.quadraticCurveTo(24, 8, 14, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = F('#5d4a86'); rr(ctx, -14, -6, 28, 26, 7); ctx.fill();
    ctx.strokeStyle = F('#c9a2ff'); ctx.lineWidth = 2;
    rr(ctx, -14, -6, 28, 26, 7); ctx.stroke();
    circle(ctx, 0, 5, 6.5, F('#2a1e45'));
    drawGlyph(ctx, 'flame', 4.6, flash > 0 ? '#fff' : '#ffd98a');
    ctx.fillStyle = F('#6d5a9e'); rr(ctx, -10, -24, 20, 19, 6); ctx.fill();
    ctx.fillStyle = F('#e8e2f4');
    ctx.beginPath(); ctx.moveTo(-9, -21); ctx.quadraticCurveTo(-20, -30, -21, -18); ctx.quadraticCurveTo(-14, -17, -9, -15); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(9, -21); ctx.quadraticCurveTo(20, -30, 21, -18); ctx.quadraticCurveTo(14, -17, 9, -15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#140d24'; rr(ctx, -7.5, -16, 15, 6.5, 3); ctx.fill();
    eyes(ctx, 0, -12.8, 3.8, 2, '#ffcf5e');
    ctx.strokeStyle = F('#8a6a45'); ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(15, 12); ctx.lineTo(23, -12); ctx.stroke();
    const pulse = 5 + Math.sin(t * 4.4) * 1.1;
    circle(ctx, 24, -16, pulse + 6, 'rgba(201,162,255,0.3)');
    circle(ctx, 24, -16, pulse, F('#e3ccff'));
    ctx.strokeStyle = F('#c9a2ff'); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(24, -16, pulse + 2.4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

export function drawHero(ctx, cx, cy, s, t, flash = 0, facing = 1, golden = false) {
  const u = s / 40;
  const bob = Math.sin(t * 3.6) * 1.4 * u;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(facing * u, u);
  shadow(ctx, 0, 16 - bob / u, 12.5);
  const F = (c) => (flash > 0 ? '#ffffff' : c);
  // Cloak
  ctx.fillStyle = F(golden ? '#8a6a1f' : '#2e5d6e');
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.quadraticCurveTo(12, -6, 10.5, 16); ctx.lineTo(-10.5, 16);
  ctx.quadraticCurveTo(-12, -6, 0, -13); ctx.fill();
  ctx.fillStyle = F(golden ? '#c9971f' : '#3d7d8f');
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.quadraticCurveTo(8, -7, 6.5, 4); ctx.lineTo(-6.5, 4);
  ctx.quadraticCurveTo(-8, -7, 0, -13); ctx.fill();
  // Face + hood rim
  circle(ctx, 0, -6, 7, F('#f2c79b'));
  ctx.strokeStyle = F(golden ? '#e8c15a' : '#ffd98a'); ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, -6.5, 7.6, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  eyes(ctx, 0, -6.5, 2.7, 1.55, '#26303d');
  ctx.strokeStyle = '#a86a4a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, -3.4, 2.6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Belt + sword
  ctx.fillStyle = F('#6b4a2e'); ctx.fillRect(-8, 7, 16, 3.6);
  circle(ctx, 0, 8.8, 2.2, F('#ffd98a'));
  ctx.strokeStyle = F('#cfd6e4'); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-10, 3); ctx.lineTo(-16, -7); ctx.stroke();
  ctx.strokeStyle = F('#e8c15a'); ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-12.5, 0.5); ctx.lineTo(-8.5, 4.5); ctx.stroke();
  // Lantern in the leading hand, flame flickering
  const flick = Math.sin(t * 12) * 0.9 + Math.sin(t * 27) * 0.5;
  ctx.strokeStyle = F('#8a6a45'); ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(8, 2); ctx.lineTo(14, 5); ctx.stroke();
  const grad = ctx.createRadialGradient(15, 10, 1, 15, 10, 17 + flick * 2);
  grad.addColorStop(0, 'rgba(255,236,175,0.95)');
  grad.addColorStop(0.5, 'rgba(255,180,80,0.45)');
  grad.addColorStop(1, 'rgba(255,150,50,0)');
  circle(ctx, 15, 10, 17 + flick * 2, grad);
  ctx.fillStyle = F('#3a3f4d'); rr(ctx, 10.5, 4.5, 9, 12, 2); ctx.fill();
  ctx.fillStyle = F('#ffe9b0'); rr(ctx, 12.2, 6.4, 5.6, 8.2, 1.6); ctx.fill();
  ctx.fillStyle = '#fff8e0';
  ctx.beginPath();
  ctx.moveTo(15, 6.8 - flick * 0.6);
  ctx.quadraticCurveTo(17.4, 10.4, 15, 13.6);
  ctx.quadraticCurveTo(12.6, 10.4, 15, 6.8 - flick * 0.6);
  ctx.fill();
  ctx.restore();
}
