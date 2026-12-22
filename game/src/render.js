// All drawing: a pre-rendered world layer (grass, lake, sand, shortcut, kerbs, asphalt,
// markings, start grid and decorations), then each frame the skid marks, item boxes, karts,
// items and particles under a following camera, then the HUD and the title / countdown /
// results screens. Nothing here changes the race; it only reads it.

import { FONT, ITEMS, KART, PALETTE, RACE, RACERS, TRACK, VIEW } from './config.js';
import { formatTime, ordinal } from './race.js';
import { gridSlots } from './track.js';

const W = VIEW.width;
const H = VIEW.height;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function panel(ctx, x, y, w, h, r, fill, border) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill || 'rgba(9, 13, 21, 0.74)';
  ctx.fill();
  if (border !== false) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function label(ctx, text, x, y, size, colour, weight, align, stroke) {
  ctx.font = `${weight || 700} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  if (stroke) {
    ctx.lineWidth = stroke;
    ctx.strokeStyle = 'rgba(6, 9, 15, 0.85)';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = colour || '#ffffff';
  ctx.fillText(text, x, y);
}

// ---------------------------------------------------------------------------------------------
// The static world layer
// ---------------------------------------------------------------------------------------------

function drawTree(g, x, y, r, random, palm) {
  g.save();
  g.fillStyle = 'rgba(16, 38, 20, 0.22)';
  g.beginPath();
  g.ellipse(x + 7, y + 8, r * 1.05, r * 0.85, 0, 0, Math.PI * 2);
  g.fill();
  if (palm) {
    g.strokeStyle = '#8a6238';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y + r * 0.4);
    g.lineTo(x + 2, y - r * 0.2);
    g.stroke();
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 7) * Math.PI * 2 + 0.3;
      g.save();
      g.translate(x + 2, y - r * 0.2);
      g.rotate(a);
      g.fillStyle = k % 2 ? '#2f8a44' : '#3fa455';
      g.beginPath();
      g.ellipse(r * 0.62, 0, r * 0.68, r * 0.26, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(20, 60, 30, 0.5)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(r * 0.15, 0);
      g.lineTo(r * 1.12, 0);
      g.stroke();
      g.restore();
    }
  } else {
    g.fillStyle = '#7a5230';
    g.beginPath();
    g.arc(x, y, r * 0.28, 0, Math.PI * 2);
    g.fill();
    const blobs = [
      [0, 0, r],
      [-r * 0.55, r * 0.22, r * 0.7],
      [r * 0.52, r * 0.25, r * 0.72],
      [r * 0.1, -r * 0.45, r * 0.68],
    ];
    g.fillStyle = '#2c7a3e';
    for (const [dx, dy, br] of blobs) {
      g.beginPath();
      g.arc(x + dx, y + dy, br, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#48a55a';
    g.beginPath();
    g.arc(x - r * 0.25, y - r * 0.25, r * 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(190, 240, 170, 0.35)';
    g.beginPath();
    g.arc(x - r * 0.35, y - r * 0.38, r * 0.22, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function drawRock(g, x, y, r, random) {
  g.save();
  g.fillStyle = 'rgba(0, 0, 0, 0.16)';
  g.beginPath();
  g.ellipse(x + 4, y + 5, r * 1.05, r * 0.7, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  const n = 7;
  for (let k = 0; k < n; k += 1) {
    const a = (k / n) * Math.PI * 2;
    const rad = r * (0.75 + random.next() * 0.35);
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad * 0.8;
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = '#8a8f99';
  g.fill();
  g.strokeStyle = 'rgba(40, 44, 52, 0.45)';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = 'rgba(220, 226, 235, 0.45)';
  g.beginPath();
  g.ellipse(x - r * 0.25, y - r * 0.22, r * 0.42, r * 0.25, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function buildTrackLayer(track, random) {
  const b = track.bounds;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(b.width);
  canvas.height = Math.ceil(b.height);
  const g = canvas.getContext('2d');
  g.translate(-b.minX, -b.minY);

  // --- grass ---
  const grassGrad = g.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
  grassGrad.addColorStop(0, '#5ab45c');
  grassGrad.addColorStop(0.5, '#4ea452');
  grassGrad.addColorStop(1, '#3f8e46');
  g.fillStyle = grassGrad;
  g.fillRect(b.minX - 20, b.minY - 20, b.width + 40, b.height + 40);
  // mown stripes
  for (let x = Math.floor(b.minX / 96) * 96; x < b.maxX; x += 96) {
    g.fillStyle = (Math.round(x / 96) % 2 === 0) ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.035)';
    g.fillRect(x, b.minY - 20, 96, b.height + 40);
  }
  // grass speckles
  for (let i = 0; i < 900; i += 1) {
    const x = random.range(b.minX, b.maxX);
    const y = random.range(b.minY, b.maxY);
    g.fillStyle = random.next() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(20,60,25,0.10)';
    g.beginPath();
    g.arc(x, y, random.range(1, 2.6), 0, Math.PI * 2);
    g.fill();
  }

  // --- lake ---
  const lake = track.lake;
  g.save();
  g.fillStyle = '#e3d093';
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx + 24, lake.ry + 22, -0.12, 0, Math.PI * 2);
  g.fill();
  const water = g.createRadialGradient(lake.x - 40, lake.y - 40, 20, lake.x, lake.y, lake.rx + 10);
  water.addColorStop(0, '#84d7ef');
  water.addColorStop(0.55, '#3fa4d8');
  water.addColorStop(1, '#2b7fb4');
  g.fillStyle = water;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx, lake.ry, -0.12, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx - 6, lake.ry - 6, -0.12, 0, Math.PI * 2);
  g.stroke();
  // ripples
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 3;
  for (let k = 0; k < 5; k += 1) {
    const rx2 = lake.x + random.range(-90, 70);
    const ry2 = lake.y + random.range(-55, 55);
    g.beginPath();
    g.arc(rx2, ry2, random.range(14, 34), Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
  // lily pads
  for (let k = 0; k < 7; k += 1) {
    const a = random.range(0, Math.PI * 2);
    const d = Math.sqrt(random.next());
    const px = lake.x + Math.cos(a) * lake.rx * 0.72 * d;
    const py = lake.y + Math.sin(a) * lake.ry * 0.72 * d;
    g.fillStyle = '#3f9a4e';
    g.beginPath();
    g.arc(px, py, random.range(7, 11), 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#63b86a';
    g.beginPath();
    g.arc(px - 2, py - 2, 4, 0, Math.PI * 2);
    g.fill();
  }
  label(g, 'LILY LAGOON', lake.x, lake.y + 6, 22, 'rgba(255,255,255,0.4)', 800, 'center');
  g.restore();

  // --- sand trap in the infield ---
  g.save();
  g.fillStyle = '#e6d193';
  g.beginPath();
  g.ellipse(1700, 640, 190, 128, 0.15, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(160, 130, 60, 0.45)';
  g.lineWidth = 7;
  g.beginPath();
  g.ellipse(1700, 640, 176, 114, 0.15, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 70; i += 1) {
    const a = random.range(0, Math.PI * 2);
    const d = Math.sqrt(random.next());
    g.fillStyle = random.next() < 0.5 ? 'rgba(255,250,220,0.6)' : 'rgba(170,140,70,0.45)';
    g.beginPath();
    g.arc(1840 + Math.cos(a) * 160 * d, 780 + Math.sin(a) * 104 * d, random.range(1.5, 3.5), 0, Math.PI * 2);
    g.fill();
  }
  label(g, 'SAND TRAP', 1840, 786, 24, 'rgba(140, 105, 40, 0.55)', 800, 'center');
  g.restore();

  // --- shortcut dirt lane ---
  const sc = track.shortcut;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = '#a97c3f';
  g.lineWidth = sc.halfWidth * 2 + 18;
  g.beginPath();
  g.moveTo(sc.ax, sc.ay);
  g.lineTo(sc.bx, sc.by);
  g.stroke();
  g.strokeStyle = PALETTE.dirt;
  g.lineWidth = sc.halfWidth * 2;
  g.beginPath();
  g.moveTo(sc.ax, sc.ay);
  g.lineTo(sc.bx, sc.by);
  g.stroke();
  // worn ruts
  g.strokeStyle = 'rgba(120, 85, 35, 0.35)';
  g.lineWidth = 7;
  g.setLineDash([26, 22]);
  for (const side of [-1, 1]) {
    const ox = -sc.ty * side * 20;
    const oy = sc.tx * side * 20;
    g.beginPath();
    g.moveTo(sc.ax + ox, sc.ay + oy);
    g.lineTo(sc.bx + ox, sc.by + oy);
    g.stroke();
  }
  g.setLineDash([]);
  // chevrons pointing along the lane
  const midAngle = Math.atan2(sc.ty, sc.tx);
  for (let d = 60; d < sc.length - 40; d += 110) {
    const px = sc.ax + sc.tx * d;
    const py = sc.ay + sc.ty * d;
    g.save();
    g.translate(px, py);
    g.rotate(midAngle);
    g.strokeStyle = 'rgba(255, 246, 220, 0.55)';
    g.lineWidth = 7;
    g.lineCap = 'round';
    for (const off of [-14, 8]) {
      g.beginPath();
      g.moveTo(off - 12, -16);
      g.lineTo(off + 6, 0);
      g.lineTo(off - 12, 16);
      g.stroke();
    }
    g.restore();
  }
  g.save();
  g.translate((sc.ax + sc.bx) / 2, (sc.ay + sc.by) / 2);
  g.rotate(midAngle);
  label(g, 'SHORTCUT', 0, 8, 26, 'rgba(90, 58, 18, 0.65)', 800, 'center');
  g.restore();
  g.restore();

  // --- road ---
  const pts = track.points;
  const n = pts.length;
  const hw = track.halfWidth;
  const kw = track.kerbWidth;

  function tracePath() {
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i += 1) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
  }

  g.lineJoin = 'round';
  g.lineCap = 'round';
  // soft verge shadow
  tracePath();
  g.strokeStyle = 'rgba(18, 40, 22, 0.22)';
  g.lineWidth = (hw + kw) * 2 + 26;
  g.stroke();
  // kerb base
  tracePath();
  g.strokeStyle = PALETTE.kerbWhite;
  g.lineWidth = (hw + kw) * 2;
  g.stroke();
  // alternating kerb blocks on both edges
  const chunk = 6;
  for (let start = 0; start < n; start += chunk) {
    const isRed = (Math.floor(start / chunk) % 2) === 0;
    g.fillStyle = isRed ? PALETTE.kerbRed : PALETTE.kerbWhite;
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let k = 0; k <= chunk; k += 1) {
        const p = pts[(start + k) % n];
        const off = side * hw;
        const x = p.x + p.nx * off;
        const y = p.y + p.ny * off;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      for (let k = chunk; k >= 0; k -= 1) {
        const p = pts[(start + k) % n];
        const off = side * (hw + kw);
        g.lineTo(p.x + p.nx * off, p.y + p.ny * off);
      }
      g.closePath();
      g.fill();
    }
  }
  // asphalt
  tracePath();
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = hw * 2;
  g.stroke();
  // faint racing groove
  tracePath();
  g.strokeStyle = 'rgba(255,255,255,0.045)';
  g.lineWidth = hw * 2 - 44;
  g.stroke();
  // white edge lines
  for (const side of [-1, 1]) {
    g.beginPath();
    for (let i = 0; i <= n; i += 1) {
      const p = pts[i % n];
      const x = p.x + p.nx * side * (hw - 7);
      const y = p.y + p.ny * side * (hw - 7);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    g.lineWidth = 4;
    g.stroke();
  }
  // dashed centre line
  tracePath();
  g.setLineDash([26, 34]);
  g.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  g.lineWidth = 5;
  g.stroke();
  g.setLineDash([]);

  // direction chevrons painted on the tarmac
  for (let i = 30; i < n; i += 74) {
    const p = pts[i];
    g.save();
    g.translate(p.x + p.nx * p.line * 0.5, p.y + p.ny * p.line * 0.5);
    g.rotate(p.heading);
    g.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-16, -15);
    g.lineTo(4, 0);
    g.lineTo(-16, 15);
    g.stroke();
    g.beginPath();
    g.moveTo(4, -15);
    g.lineTo(24, 0);
    g.lineTo(4, 15);
    g.stroke();
    g.restore();
  }

  // start / finish chequered band at s = 0
  const s0 = track.sampleAt(0);
  const cellAlong = 26;
  const cellAcross = 12;
  const totalAcross = hw * 2;
  const rowsAcross = Math.round(totalAcross / cellAcross);
  for (let col = 0; col < 2; col += 1) {
    for (let row = 0; row < rowsAcross; row += 1) {
      const a0 = -cellAlong + col * cellAlong;
      const a1 = a0 + cellAlong;
      const l0 = -hw + row * (totalAcross / rowsAcross);
      const l1 = l0 + totalAcross / rowsAcross;
      const corners = [
        [s0.x + s0.tx * a0 + s0.nx * l0, s0.y + s0.ty * a0 + s0.ny * l0],
        [s0.x + s0.tx * a1 + s0.nx * l0, s0.y + s0.ty * a1 + s0.ny * l0],
        [s0.x + s0.tx * a1 + s0.nx * l1, s0.y + s0.ty * a1 + s0.ny * l1],
        [s0.x + s0.tx * a0 + s0.nx * l1, s0.y + s0.ty * a0 + s0.ny * l1],
      ];
      g.beginPath();
      g.moveTo(corners[0][0], corners[0][1]);
      for (let k = 1; k < 4; k += 1) g.lineTo(corners[k][0], corners[k][1]);
      g.closePath();
      g.fillStyle = (col + row) % 2 === 0 ? '#f7f4ea' : '#15171c';
      g.fill();
    }
  }
  // "FINISH" painted just past the line
  const sf = track.sampleAt(78);
  g.save();
  g.translate(sf.x, sf.y);
  g.rotate(Math.atan2(sf.ty, sf.tx));
  label(g, 'FINISH', 0, 12, 38, 'rgba(255,255,255,0.45)', 900, 'center');
  g.restore();

  // starting grid brackets
  const slots = gridSlots(track);
  for (const slot of slots) {
    const p = track.offsetPoint(slot.s, slot.lateral);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.heading);
    g.strokeStyle = 'rgba(255, 255, 255, 0.62)';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(20, -14);
    g.lineTo(-20, -14);
    g.lineTo(-20, 14);
    g.lineTo(20, 14);
    g.stroke();
    g.restore();
  }

  // grandstand beside the start straight
  const gx = 388;
  const gy = 690;
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath();
  g.roundRect(gx + 8, gy + 10, 100, 286, 14);
  g.fill();
  g.fillStyle = '#e9dcc0';
  g.beginPath();
  g.roundRect(gx, gy, 98, 286, 12);
  g.fill();
  for (let row = 0; row < 5; row += 1) {
    g.fillStyle = row % 2 ? '#d8c9a5' : '#f2e8d0';
    g.fillRect(gx + 8, gy + 12 + row * 52, 82, 42);
    for (let c = 0; c < 9; c += 1) {
      const cx2 = gx + 18 + c * 8.5;
      const cy2 = gy + 22 + row * 52 + ((c * 7 + row * 3) % 5) * 5;
      g.fillStyle = ['#e63946', '#2f7df6', '#ffd23f', '#58c43b', '#ff5fa2', '#9b5de5', '#19c6d6'][(c + row * 2) % 7];
      g.beginPath();
      g.arc(cx2, cy2, 3.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = '#e0413b';
  g.fillRect(gx - 4, gy - 6, 12, 292);
  g.fillStyle = '#f5f1e6';
  for (let k = 0; k < 8; k += 1) g.fillRect(gx - 4, gy + k * 36, 12, 18);
  g.save();
  g.translate(gx - 20, gy + 144);
  g.rotate(-Math.PI / 2);
  label(g, 'COCO COVE GRANDSTAND', 0, 6, 20, 'rgba(60, 42, 20, 0.7)', 800, 'center');
  g.restore();
  g.restore();

  // --- decorations scattered on the grass ---
  const placed = [];
  const inLake = (x, y, pad) => ((x - lake.x) / (lake.rx + pad)) ** 2 + ((y - lake.y) / (lake.ry + pad)) ** 2 < 1;
  const inSand = (x, y, pad) => ((x - 1840) / (180 + pad)) ** 2 + ((y - 780) / (120 + pad)) ** 2 < 1;
  const inStand = (x, y, pad) => x > 388 - pad && x < 490 + pad && y > 690 - pad && y < 980 + pad;
  function freeSpot(x, y, pad) {
    if (x < b.minX + 24 || x > b.maxX - 24 || y < b.minY + 24 || y > b.maxY - 24) return false;
    const nr = track.nearest(x, y, null);
    if (nr.dist < hw + kw + pad) return false;
    const scInfo = track.shortcutInfo(x, y);
    if (scInfo.inside && scInfo.dist < sc.halfWidth + pad) return false;
    if (inLake(x, y, pad)) return false;
    if (inSand(x, y, pad)) return false;
    if (inStand(x, y, pad)) return false;
    for (const p of placed) if (Math.hypot(p.x - x, p.y - y) < p.r + pad * 0.5) return false;
    return true;
  }
  function scatter(count, radiusMin, radiusMax, pad, draw) {
    let tries = 0;
    let made = 0;
    while (made < count && tries < count * 40) {
      tries += 1;
      const x = random.range(b.minX, b.maxX);
      const y = random.range(b.minY, b.maxY);
      if (!freeSpot(x, y, pad)) continue;
      const r = random.range(radiusMin, radiusMax);
      placed.push({ x, y, r });
      draw(x, y, r);
      made += 1;
    }
  }
  scatter(46, 15, 24, 18, (x, y, r) => drawTree(g, x, y, r, random, false));
  scatter(14, 16, 22, 16, (x, y, r) => drawTree(g, x, y, r, random, true));
  scatter(24, 9, 14, 12, (x, y, r) => {
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.beginPath();
    g.ellipse(x + 4, y + 4, r * 1.1, r * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3f9450';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5cba68';
    g.beginPath();
    g.arc(x - r * 0.28, y - r * 0.28, r * 0.55, 0, Math.PI * 2);
    g.fill();
  });
  scatter(16, 10, 18, 14, (x, y, r) => drawRock(g, x, y, r, random));
  scatter(80, 2, 4, 8, (x, y, r) => {
    const colours = ['#ffffff', '#ffd23f', '#ff8fb8', '#ffb347'];
    g.fillStyle = colours[Math.floor(random.next() * colours.length)];
    for (let k = 0; k < 4; k += 1) {
      g.beginPath();
      g.arc(x + random.range(-6, 6), y + random.range(-6, 6), random.range(1.8, 3), 0, Math.PI * 2);
      g.fill();
    }
  });

  return { canvas, minX: b.minX, minY: b.minY };
}

// ---------------------------------------------------------------------------------------------
// Dynamic world pieces
// ---------------------------------------------------------------------------------------------

function drawSkids(ctx, race) {
  for (const s of race.skids) {
    const alpha = s.dark * (s.life / s.max);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = `rgba(18, 20, 26, ${alpha})`;
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
}

function drawItemBoxes(ctx, race, time) {
  for (const box of race.items.boxes) {
    if (!box.active) continue;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + box.phase);
    ctx.save();
    ctx.translate(box.x, box.y);
    // glow
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34 + pulse * 6);
    glow.addColorStop(0, 'rgba(255, 210, 63, 0.55)');
    glow.addColorStop(1, 'rgba(255, 210, 63, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 17, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // rotating rounded cube
    ctx.save();
    ctx.rotate(box.phase * 0.5 + Math.sin(time * 2 + box.phase) * 0.15);
    const grad = ctx.createLinearGradient(-16, -16, 16, 16);
    grad.addColorStop(0, '#ffe26a');
    grad.addColorStop(0.55, '#ffb52e');
    grad.addColorStop(1, '#f08a1d');
    rr(ctx, -16, -16, 32, 32, 8);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 62, 8, 0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, -12, -12, 12, 6, 3);
    ctx.fill();
    ctx.restore();
    label(ctx, '?', 0, 8, 22, '#5b2c05', 900, 'center');
    ctx.restore();
  }
}

function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 21, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createRadialGradient(-5, -5, 2, 0, 0, 20);
  grad.addColorStop(0, '#c9a4ff');
  grad.addColorStop(0.5, '#7b3fe0');
  grad.addColorStop(1, '#3d1e7a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 13, slick.spin + Math.sin(time * 2 + slick.spin) * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 214, 255, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-6, -4, 5, 3, -0.4, 0, Math.PI * 2);
  ctx.fill();
  const age = Math.min(1, slick.life / 2);
  ctx.globalAlpha = age < 0.35 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 14)) : 1;
  ctx.restore();
}

function drawBolts(ctx, race, time) {
  for (const bolt of race.items.bolts) {
    ctx.save();
    // trail
    for (let k = 5; k >= 1; k -= 1) {
      const px = bolt.x - Math.cos(bolt.dir) * k * 11;
      const py = bolt.y - Math.sin(bolt.dir) * k * 11;
      ctx.fillStyle = `rgba(56, 214, 255, ${0.32 - k * 0.045})`;
      ctx.beginPath();
      ctx.arc(px, py, 10 - k, 0, Math.PI * 2);
      ctx.fill();
    }
    const glow = ctx.createRadialGradient(bolt.x, bolt.y, 2, bolt.x, bolt.y, 26);
    glow.addColorStop(0, 'rgba(190, 250, 255, 0.9)');
    glow.addColorStop(0.5, 'rgba(56, 214, 255, 0.5)');
    glow.addColorStop(1, 'rgba(56, 214, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bolt.x, bolt.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(bolt.x, bolt.y);
    ctx.rotate(bolt.dir + Math.sin(time * 26) * 0.15);
    ctx.fillStyle = '#e9fbff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b7ea8';
    ctx.beginPath();
    ctx.moveTo(-6, -1);
    ctx.lineTo(1, -6);
    ctx.lineTo(0, 0);
    ctx.lineTo(6, -1);
    ctx.lineTo(-2, 6);
    ctx.lineTo(-1, 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.save();
    if (p.kind === 'confetti') {
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.x * 0.03 + p.life * 6);
      ctx.fillStyle = p.colour;
      ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
    } else if (p.kind === 'smoke') {
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = Math.min(1, a * 1.3);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloaters(ctx, race) {
  for (const f of race.floaters) {
    const a = Math.min(1, f.life / (f.max * 0.5));
    ctx.save();
    ctx.globalAlpha = a;
    label(ctx, f.text, f.x, f.y, 18, f.colour, 900, 'center', 5);
    ctx.restore();
  }
}

function drawKart(ctx, kart, time) {
  const spin = kart.spinTimer > 0 ? kart.spinAngle : 0;
  const angle = kart.heading + kart.driftVisual + spin;
  const boosting = kart.boostTimer > 0;

  ctx.save();
  // ground shadow (stays aligned with travel direction)
  ctx.save();
  ctx.translate(kart.x + 4, kart.y + 5);
  ctx.rotate(kart.heading);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.translate(kart.x, kart.y);
  ctx.rotate(angle);

  // boost flames out of the back
  if (boosting) {
    const flick = 0.75 + 0.25 * Math.sin(time * 40 + kart.index);
    for (const side of [-7, 7]) {
      const len = (34 + 14 * Math.sin(time * 33 + side)) * flick;
      const grad = ctx.createLinearGradient(-16, 0, -16 - len, 0);
      grad.addColorStop(0, 'rgba(255, 246, 180, 0.95)');
      grad.addColorStop(0.35, 'rgba(255, 170, 40, 0.9)');
      grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-14, side - 4);
      ctx.quadraticCurveTo(-16 - len * 0.6, side - 5, -16 - len, side);
      ctx.quadraticCurveTo(-16 - len * 0.6, side + 5, -14, side + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  // wheels
  ctx.fillStyle = '#16181d';
  const steerAngle = kart.steerVisual * 0.42;
  for (const side of [-12, 12]) {
    ctx.save();
    ctx.translate(11, side);
    ctx.rotate(steerAngle);
    rr(ctx, -5, -3.5, 10, 7, 2.5);
    ctx.fill();
    ctx.restore();
    rr(ctx, -16, side - 4, 11, 8, 3);
    ctx.fill();
  }

  // rear spoiler
  ctx.fillStyle = '#1d2027';
  rr(ctx, -20, -13, 5, 26, 2);
  ctx.fill();
  // chassis
  const grad = ctx.createLinearGradient(0, -10, 0, 10);
  grad.addColorStop(0, kart.colour);
  grad.addColorStop(0.55, kart.colour);
  grad.addColorStop(1, 'rgba(0,0,0,0.35)');
  rr(ctx, -15, -10, 29, 20, 6);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // nose cone
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(13, -7);
  ctx.lineTo(21, 0);
  ctx.lineTo(13, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 12, 18, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // side stripe
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  rr(ctx, -9, -8, 12, 3, 1.5);
  ctx.fill();
  // number roundel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-8, 0, 5.6, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, String(kart.number), -8, 3.4, 9, '#16181d', 900, 'center');
  // cockpit and helmet
  ctx.fillStyle = '#15171d';
  ctx.beginPath();
  ctx.ellipse(-1, 0, 6.6, 7.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.arc(-0.5, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c2330';
  ctx.beginPath();
  ctx.arc(1.6, 0, 3.4, -1.15, 1.15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.arc(-1.8, -1.6, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // spin stars
  if (kart.spinTimer > 0) {
    ctx.rotate(-spin);
    ctx.strokeStyle = 'rgba(255, 210, 63, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // player's marker: a bouncing gold chevron and a YOU tag
  if (kart.isPlayer) {
    const bob = Math.sin(time * 6) * 3;
    const ax = kart.x;
    const ay = kart.y - 34 + bob;
    ctx.save();
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(20, 16, 4, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ax, ay + 10);
    ctx.lineTo(ax - 9, ay - 4);
    ctx.lineTo(ax + 9, ay - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    label(ctx, 'YOU', ax, ay - 10, 13, '#ffd23f', 900, 'center', 4);
    ctx.restore();
  }
}

function drawItemIcon(ctx, id, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 64;
  ctx.scale(s, s);
  if (id === 'turbo') {
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#ffe06a');
    grad.addColorStop(0.5, '#ff9d2e');
    grad.addColorStop(1, '#e8541d');
    rr(ctx, -26, -26, 52, 52, 14);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90, 38, 4, 0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fff8d6';
    ctx.beginPath();
    ctx.moveTo(-2, -20);
    ctx.lineTo(14, -2);
    ctx.lineTo(4, -2);
    ctx.lineTo(12, 20);
    ctx.lineTo(-6, 0);
    ctx.lineTo(3, 0);
    ctx.lineTo(-14, -20);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'bolt') {
    const grad = ctx.createRadialGradient(-10, -12, 4, 0, 0, 32);
    grad.addColorStop(0, '#c8fbff');
    grad.addColorStop(0.5, '#38d6ff');
    grad.addColorStop(1, '#0b6f9c');
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 50, 78, 0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#06344d';
    ctx.beginPath();
    ctx.moveTo(4, -20);
    ctx.lineTo(-12, 3);
    ctx.lineTo(-1, 3);
    ctx.lineTo(-6, 20);
    ctx.lineTo(13, -4);
    ctx.lineTo(2, -4);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'slick') {
    const grad = ctx.createRadialGradient(-10, -10, 3, 0, 0, 30);
    grad.addColorStop(0, '#d3b4ff');
    grad.addColorStop(0.55, '#8b4cf0');
    grad.addColorStop(1, '#3d1e7a');
    ctx.beginPath();
    ctx.ellipse(0, 4, 26, 21, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 12, 66, 0.9)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-8, -6, 8, 4.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1257';
    ctx.beginPath();
    ctx.arc(-7, 6, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(8, 9, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// HUD and overlays
// ---------------------------------------------------------------------------------------------

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 14, 'rgba(9, 13, 21, 0.7)');
  const track = race.track;
  const b = track.bounds;
  const pad = 12;
  const scale = Math.min((w - pad * 2) / b.width, (h - pad * 2) / b.height);
  const ox = x + (w - b.width * scale) / 2;
  const oy = y + (h - b.height * scale) / 2;
  const toX = (px) => ox + (px - b.minX) * scale;
  const toY = (py) => oy + (py - b.minY) * scale;
  // track ribbon
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const pts = track.points;
  for (let i = 0; i < pts.length; i += 3) {
    const p = pts[i];
    if (i === 0) ctx.moveTo(toX(p.x), toY(p.y));
    else ctx.lineTo(toX(p.x), toY(p.y));
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(230, 238, 250, 0.85)';
  ctx.lineWidth = Math.max(4, track.halfWidth * 2 * scale);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(70, 78, 96, 0.9)';
  ctx.lineWidth = Math.max(2, track.halfWidth * 1.2 * scale);
  ctx.stroke();
  // shortcut
  const sc = track.shortcut;
  ctx.strokeStyle = 'rgba(230, 190, 110, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(toX(sc.ax), toY(sc.ay));
  ctx.lineTo(toX(sc.bx), toY(sc.by));
  ctx.stroke();
  ctx.setLineDash([]);
  // start line tick
  const s0 = track.sampleAt(0);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(toX(s0.x + s0.nx * track.halfWidth), toY(s0.y + s0.ny * track.halfWidth));
  ctx.lineTo(toX(s0.x - s0.nx * track.halfWidth), toY(s0.y - s0.ny * track.halfWidth));
  ctx.stroke();
  // karts
  for (const kart of race.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.colour;
    ctx.beginPath();
    ctx.arc(toX(kart.x), toY(kart.y), 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const p = race.player;
  ctx.fillStyle = p.colour;
  ctx.beginPath();
  ctx.arc(toX(p.x), toY(p.y), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawHud(ctx, race, time, bestRecord) {
  const snap = race.snapshot();
  const player = race.player;
  const raceLive = race.mode === 'racing' || race.mode === 'finished';

  // --- lap / time (top-left) ---
  panel(ctx, 22, 18, 262, 96, 16);
  label(ctx, 'LAP', 42, 48, 15, PALETTE.muted, 800);
  label(ctx, `${snap.lap}/${race.laps}`, 42, 92, 42, '#ffffff', 900);
  const shownTime = race.mode === 'finished' && player.finishTime !== null ? player.finishTime : race.elapsed;
  label(ctx, 'TIME', 150, 48, 13, PALETTE.muted, 800);
  label(ctx, formatTime(raceLive || race.mode === 'finished' ? shownTime : 0), 150, 74, 24, '#ffffff', 800);
  const best = player.bestLap !== null ? player.bestLap : bestRecord;
  label(ctx, `BEST ${formatTime(best)}`, 150, 96, 13, best !== null && best !== undefined ? PALETTE.gold : PALETTE.muted, 700);

  // --- track name (top-centre) ---
  const pillW = 292;
  panel(ctx, W / 2 - pillW / 2, 18, pillW, 36, 18, 'rgba(9, 13, 21, 0.62)');
  label(ctx, TRACK.name.toUpperCase(), W / 2, 42, 15, '#ffffff', 800, 'center');

  // --- position (top-right) ---
  panel(ctx, 1002, 18, 256, 96, 16);
  const placeColour = player.rank === 1 ? PALETTE.gold : '#ffffff';
  label(ctx, ordinal(player.rank), 1024, 82, 46, placeColour, 900);
  label(ctx, `/${race.karts.length}`, 1024 + ctx.measureText(ordinal(player.rank)).width + 6, 82, 22, PALETTE.muted, 800);
  label(ctx, 'POSITION', 1238, 44, 13, PALETTE.muted, 800, 'right');
  label(ctx, race.mode === 'finished' ? 'FINISHED' : 'RACE', 1238, 68, 14, PALETTE.muted, 700, 'right');

  drawMinimap(ctx, race, 1002, 124, 256, 150);

  // --- item slot (bottom-left) ---
  panel(ctx, 22, 610, 274, 92, 16);
  const held = player.heldItem;
  const activeBoost = !held && player.boostTimer > 0.05;
  const shownItem = held || (activeBoost ? 'turbo' : null);
  rr(ctx, 38, 624, 64, 64, 14);
  ctx.fillStyle = shownItem ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.setLineDash(shownItem ? [] : [6, 5]);
  ctx.strokeStyle = shownItem ? ITEMS[shownItem].colour : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.setLineDash([]);
  if (activeBoost) {
    drawItemIcon(ctx, 'turbo', 70, 656, 52);
    label(ctx, ITEMS.turbo.name, 118, 648, 20, '#ffffff', 900);
    label(ctx, 'ACTIVE — burning rubber!', 118, 668, 12, ITEMS.turbo.colour, 700);
    label(ctx, 'BOOST', 118, 688, 12, '#ffd23f', 900);
  } else if (held) {
    const pop = race.flash && race.flash.item === held ? 1 + race.flash.life * 0.08 : 1;
    drawItemIcon(ctx, held, 70, 656, 52 * pop);
    label(ctx, ITEMS[held].name, 118, 648, 20, '#ffffff', 900);
    label(ctx, ITEMS[held].blurb, 118, 668, 12, PALETTE.muted, 600);
    label(ctx, 'SHIFT / E — USE', 118, 688, 12, ITEMS[held].colour, 800);
  } else {
    label(ctx, '?', 70, 667, 34, 'rgba(255,255,255,0.3)', 900, 'center');
    label(ctx, 'NO ITEM', 118, 648, 18, PALETTE.muted, 800);
    label(ctx, 'Drive through a ? box', 118, 668, 12, PALETTE.muted, 600);
    label(ctx, 'to pick one up', 118, 684, 12, PALETTE.muted, 600);
  }

  // --- speed and drift charge (bottom-right) ---
  panel(ctx, 1010, 610, 248, 92, 16);
  label(ctx, String(snap.speedKmh), 1134, 668, 44, snap.boost ? PALETTE.gold : '#ffffff', 900, 'right');
  label(ctx, 'km/h', 1142, 668, 15, PALETTE.muted, 700);
  const barX = 1028, barY = 682, barW = 212, barH = 10;
  rr(ctx, barX, barY, barW, barH, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  if (snap.boost) {
    rr(ctx, barX, barY, barW * Math.min(1, player.boostTimer / RACE.countdown * 2 + 0.4), barH, 5);
    ctx.fillStyle = '#ff9d2e';
    ctx.fill();
    label(ctx, 'BOOST!', 1028, 638, 15, '#ff9d2e', 900);
  } else if (player.drifting) {
    rr(ctx, barX, barY, barW * Math.min(1, player.driftCharge), barH, 5);
    ctx.fillStyle = player.driftCharge >= 0.55 ? '#ffd23f' : '#ff8c1a';
    ctx.fill();
    label(ctx, 'DRIFTING', 1028, 638, 15, '#ffd23f', 900);
  } else {
    label(ctx, 'DRIFT CHARGE', 1028, 638, 13, PALETTE.muted, 700);
    if (player.driftCharge > 0.02) {
      rr(ctx, barX, barY, barW * player.driftCharge, barH, 5);
      ctx.fillStyle = '#ff8c1a';
      ctx.fill();
    }
  }
  label(ctx, 'SPEED', 1240, 638, 12, PALETTE.muted, 800, 'right');

  // --- early-race control hint ---
  if (race.mode === 'racing' && race.elapsed < 7 && race.elapsed > 0.4) {
    const alpha = Math.min(1, (7 - race.elapsed) / 1.5);
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    panel(ctx, W / 2 - 250, 650, 500, 42, 21, 'rgba(9, 13, 21, 0.72)');
    label(ctx, 'Hold SPACE while steering to drift — release to boost', W / 2, 677, 15, '#ffffff', 700, 'center');
    ctx.restore();
  }
}

function drawCountdown(ctx, race) {
  const n = Math.max(1, Math.ceil(race.countdownLeft - 0.2));
  const frac = 1 - ((race.countdownLeft - 0.2) % 1 || 0);
  ctx.save();
  const grad = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 420);
  grad.addColorStop(0, 'rgba(6, 10, 18, 0.35)');
  grad.addColorStop(1, 'rgba(6, 10, 18, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  label(ctx, 'GET READY', W / 2, 132, 26, '#ffd23f', 900, 'center', 6);
  const scale = 1 + (1 - Math.min(1, frac)) * 0.1;
  ctx.save();
  ctx.translate(W / 2, 430);
  ctx.scale(scale, scale);
  label(ctx, String(n), 0, 60, 190, '#ffffff', 900, 'center', 14);
  ctx.restore();
  label(ctx, '8 KARTS · 3 LAPS · ONE COVE', W / 2, 520, 20, '#ffffff', 800, 'center', 5);
  label(ctx, 'Karts are on the grid — grab the ? boxes ahead', W / 2, 556, 16, PALETTE.muted, 600, 'center', 4);
  ctx.restore();
}

function drawTitle(ctx, race, time) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(8, 12, 22, 0.78)');
  grad.addColorStop(0.55, 'rgba(8, 12, 22, 0.56)');
  grad.addColorStop(1, 'rgba(8, 12, 22, 0.86)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // title block
  label(ctx, 'COCO COVE', W / 2, 168, 92, '#ffffff', 900, 'center', 16);
  const grad2 = ctx.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0);
  grad2.addColorStop(0, '#ffb52e');
  grad2.addColorStop(0.5, '#ffd23f');
  grad2.addColorStop(1, '#ff8c1a');
  ctx.font = `900 62px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(40, 20, 4, 0.9)';
  ctx.strokeText('KART RALLY', W / 2, 240);
  ctx.fillStyle = grad2;
  ctx.fillText('KART RALLY', W / 2, 240);
  label(ctx, 'An original 8-kart, 3-lap sprint around a tropical cove', W / 2, 286, 19, PALETTE.muted, 600, 'center', 5);

  // controls card
  const cardW = 470;
  const cardX = W / 2 - cardW / 2;
  panel(ctx, cardX, 318, cardW, 250, 20, 'rgba(9, 13, 21, 0.78)');
  const rows = [
    ['↑ / W', 'Accelerate'],
    ['↓ / S', 'Brake · reverse'],
    ['← → / A D', 'Steer'],
    ['SPACE (hold)', 'Drift — release to mini-turbo'],
    ['SHIFT / E', 'Use your item'],
  ];
  rows.forEach((row, i) => {
    const y = 358 + i * 38;
    rr(ctx, cardX + 26, y - 22, 148, 30, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    label(ctx, row[0], cardX + 100, y, 15, '#ffd23f', 800, 'center');
    label(ctx, row[1], cardX + 190, y, 16, '#ffffff', 600);
  });
  label(ctx, 'Grab ? boxes · find the dirt shortcut across the Dip · cross the flag first', W / 2, 600, 15, PALETTE.muted, 600, 'center', 4);

  const pulse = 0.65 + 0.35 * Math.sin(time * 4);
  ctx.globalAlpha = pulse;
  label(ctx, 'ENTER / CLICK — START RACE', W / 2, 660, 30, '#ffd23f', 900, 'center', 8);
  ctx.globalAlpha = 1;
  drawMinimap(ctx, race, 24, 24, 220, 128);
  label(ctx, 'COCO COVE CIRCUIT', 134, 172, 12, PALETTE.muted, 800, 'center');
  ctx.restore();
}

function drawFinish(ctx, race, time) {
  const player = race.player;
  ctx.save();
  // results panel on the right, leaving the finish line and the winning kart visible on the left
  const px = 742, py = 60, pw = 510, ph = 606;
  panel(ctx, px, py, pw, ph, 24, 'rgba(9, 13, 21, 0.9)');
  const place = race.playerPlace || player.finishOrder || 1;
  label(ctx, 'FINISH!', px + 36, py + 76, 58, '#ffffff', 900, 'left', 8);
  label(ctx, `${ordinal(place).toUpperCase()} PLACE`, px + 36, py + 136, 46, place === 1 ? PALETTE.gold : '#ffffff', 900, 'left', 6);
  label(ctx, place === 1 ? 'You crossed the flag first — the cove is yours!' : 'Strong run — chase the top step next time', px + 36, py + 172, 16, PALETTE.muted, 600);

  // stat chips
  const chipY = py + 196;
  rr(ctx, px + 36, chipY, 132, 62, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  label(ctx, 'YOUR TIME', px + 50, chipY + 22, 11, PALETTE.muted, 800);
  label(ctx, formatTime(player.finishTime), px + 50, chipY + 48, 22, '#ffffff', 800);
  rr(ctx, px + 180, chipY, 132, 62, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  label(ctx, 'BEST LAP', px + 194, chipY + 22, 11, PALETTE.muted, 800);
  label(ctx, formatTime(player.bestLap), px + 194, chipY + 48, 22, PALETTE.gold, 800);
  rr(ctx, px + 324, chipY, 150, 62, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  label(ctx, 'TOP SPEED', px + 338, chipY + 22, 11, PALETTE.muted, 800);
  label(ctx, `${Math.round(KART.boostSpeed * 0.45)} km/h`, px + 338, chipY + 48, 22, '#ffffff', 800);

  // standings
  const listY = py + 288;
  label(ctx, 'RACE RESULT', px + 36, listY, 14, PALETTE.muted, 800);
  label(ctx, 'LAPS 3/3', px + 474, listY, 13, PALETTE.muted, 700, 'right');
  race.order.forEach((kart, i) => {
    const y = listY + 34 + i * 34;
    if (kart.isPlayer) {
      rr(ctx, px + 28, y - 22, pw - 56, 31, 9);
      ctx.fillStyle = 'rgba(255, 210, 63, 0.16)';
      ctx.fill();
    }
    label(ctx, String(i + 1), px + 48, y, 16, i === 0 ? PALETTE.gold : '#ffffff', 900);
    ctx.fillStyle = kart.colour;
    ctx.beginPath();
    ctx.arc(px + 76, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    label(ctx, kart.name, px + 94, y, 16, kart.isPlayer ? PALETTE.gold : '#ffffff', kart.isPlayer ? 900 : 700);
    const result = kart.finishTime !== null ? formatTime(kart.finishTime) : `LAP ${Math.min(race.laps, Math.max(1, kart.lap))}/${race.laps}`;
    label(ctx, result, px + 474, y, 15, kart.finishTime !== null && i === 0 ? PALETTE.gold : PALETTE.muted, 700, 'right');
  });

  const pulse = 0.65 + 0.35 * Math.sin(time * 4);
  ctx.globalAlpha = pulse;
  label(ctx, 'ENTER / CLICK — RACE AGAIN', px + pw / 2, py + ph - 26, 22, '#ffd23f', 900, 'center', 6);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawBanners(ctx, race) {
  let y = 150;
  for (let i = race.banners.length - 1; i >= 0; i -= 1) {
    const b = race.banners[i];
    if (b.big) continue;
    const a = Math.min(1, b.life / 0.4);
    ctx.save();
    ctx.globalAlpha = Math.min(1, a) * 0.95;
    label(ctx, b.text, W / 2, y, 44, b.colour, 900, 'center', 10);
    if (b.sub) label(ctx, b.sub, W / 2, y + 28, 17, PALETTE.muted, 600, 'center', 4);
    ctx.restore();
    y += 74;
  }
  const big = race.banners.find((b) => b.big);
  if (big) {
    const a = Math.min(1, big.life / 0.5);
    ctx.save();
    ctx.globalAlpha = a;
    const yPos = 190;
    label(ctx, big.text, W / 2, yPos, 84, big.colour, 900, 'center', 16);
    if (big.sub) label(ctx, big.sub, W / 2, yPos + 42, 26, '#ffffff', 800, 'center', 6);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------
// The renderer
// ---------------------------------------------------------------------------------------------

export function createRendererFor(race, layerRandom) {
  const canvas = race.canvas || document.getElementById('game');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const layer = buildTrackLayer(race.track, layerRandom || race.random);
  let bestRecord = null;

  function draw(raceObj, time, record) {
    bestRecord = record;
    const cam = raceObj.camera;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#3f8b42';
    ctx.fillRect(0, 0, W, H);

    const shakeX = cam.shake > 0.1 ? (Math.sin(time * 91) + Math.sin(time * 57)) * cam.shake * 0.5 : 0;
    const shakeY = cam.shake > 0.1 ? (Math.cos(time * 83) + Math.sin(time * 67)) * cam.shake * 0.5 : 0;

    ctx.save();
    ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // world layer
    ctx.drawImage(layer.canvas, layer.minX, layer.minY);

    drawSkids(ctx, raceObj);
    drawSlicks(ctx, raceObj, time);
    drawItemBoxes(ctx, raceObj, time);
    drawBolts(ctx, raceObj, time);
    drawParticles(ctx, raceObj);

    // karts: rivals first, then the player on top
    const karts = raceObj.karts.slice().sort((a, b) => {
      if (a.isPlayer) return 1;
      if (b.isPlayer) return -1;
      return a.y - b.y;
    });
    for (const kart of karts) drawKart(ctx, kart, time);
    drawFloaters(ctx, raceObj);

    ctx.restore();

    // vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    if (raceObj.mode === 'title') {
      drawTitle(ctx, raceObj, time);
      return;
    }

    drawHud(ctx, raceObj, time, bestRecord);
    if (raceObj.mode === 'countdown') drawCountdown(ctx, raceObj);
    drawBanners(ctx, raceObj);
    if (raceObj.mode === 'finished') drawFinish(ctx, raceObj, time);
  }

  return { draw, layer };
}

function drawSlicks(ctx, race, time) {
  for (const slick of race.items.slicks) drawSlick(ctx, slick, time);
}
