// The circuit: a closed Catmull-Rom loop sampled every few pixels into a centreline with a
// tangent, a right-hand normal, curvature and a racing line. Everything else (kart physics,
// item boxes, off-road checks, the minimap, the painted track layer) asks this module where
// the road is.

import { TRACK } from './config.js';

const SUB = 48;

function wrap(value, length) {
  return ((value % length) + length) % length;
}

/** Signed shortest angle from a to b, in radians. */
function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createTrack() {
  const ctrl = TRACK.control;
  const count = ctrl.length;
  const points = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = ctrl[(i - 1 + count) % count];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % count];
    const p3 = ctrl[(i + 2) % count];
    for (let j = 0; j < SUB; j += 1) {
      const t = j / SUB;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      points.push({ x, y });
    }
  }

  const n = points.length;
  // Cumulative arc length along the centreline.
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const prev = points[(i - 1 + n) % n];
    const here = points[i];
    if (i > 0) length += Math.hypot(here.x - prev.x, here.y - prev.y);
    here.s = length;
  }
  length += Math.hypot(points[0].x - points[n - 1].x, points[0].y - points[n - 1].y);

  // Tangents (central difference, smoothed over two neighbours) and right-hand normals.
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    const p = points[i];
    p.tx = dx / m;
    p.ty = dy / m;
    p.nx = -p.ty;
    p.ny = p.tx;
    p.heading = Math.atan2(p.ty, p.tx);
  }

  // Signed curvature (positive = turning toward the right-hand normal), then a moving average.
  const raw = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 3 + n) % n];
    const b = points[(i + 3) % n];
    let ds = 0;
    for (let k = 0; k < 3; k += 1) {
      const p = points[(i + k) % n];
      const q = points[(i + k + 1) % n];
      ds += Math.hypot(q.x - p.x, q.y - p.y);
    }
    raw[i] = ds > 0 ? angleDelta(a.heading, b.heading) / ds : 0;
  }
  for (let i = 0; i < n; i += 1) {
    let sum = 0;
    let w = 0;
    for (let k = -9; k <= 9; k += 1) {
      const weight = 1 - Math.abs(k) / 10;
      sum += raw[(i + k + n) % n] * weight;
      w += weight;
    }
    points[i].curv = sum / w;
  }

  // The racing line: drift to the inside of a bend by the smoothed curvature.
  const maxOffset = TRACK.halfWidth - 40;
  for (let i = 0; i < n; i += 1) {
    points[i].line = Math.max(-maxOffset, Math.min(maxOffset, points[i].curv * 16000));
  }

  const halfWidth = TRACK.halfWidth;

  // The shortcut runs straight between two points on the road; use the nearest samples.
  const shortcutFrom = nearestOnPoints(points, TRACK.shortcut.from[0], TRACK.shortcut.from[1]);
  const shortcutTo = nearestOnPoints(points, TRACK.shortcut.to[0], TRACK.shortcut.to[1]);
  const shortcut = {
    ax: points[shortcutFrom].x,
    ay: points[shortcutFrom].y,
    bx: points[shortcutTo].x,
    by: points[shortcutTo].y,
    halfWidth: TRACK.shortcut.halfWidth,
  };
  const sdx = shortcut.bx - shortcut.ax;
  const sdy = shortcut.by - shortcut.ay;
  shortcut.length = Math.hypot(sdx, sdy);
  shortcut.tx = sdx / shortcut.length;
  shortcut.ty = sdy / shortcut.length;

  function nearestOnPoints(list, x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < list.length; i += 1) {
      const d = (list[i].x - x) ** 2 + (list[i].y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Interpolated centreline sample at arc length s. */
  function sampleAt(s) {
    const t = wrap(s, length);
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (points[mid].s <= t) lo = mid;
      else hi = mid - 1;
    }
    const a = points[lo];
    const b = points[(lo + 1) % n];
    const span = (b.s > a.s ? b.s - a.s : length - a.s + b.s) || 1;
    const f = Math.max(0, Math.min(1, (t - a.s) / span));
    const x = a.x + (b.x - a.x) * f;
    const y = a.y + (b.y - a.y) * f;
    const tx = a.tx + (b.tx - a.tx) * f;
    const ty = a.ty + (b.ty - a.ty) * f;
    const m = Math.hypot(tx, ty) || 1;
    return {
      x,
      y,
      tx: tx / m,
      ty: ty / m,
      nx: -ty / m,
      ny: tx / m,
      curv: a.curv + (b.curv - a.curv) * f,
      line: a.line + (b.line - a.line) * f,
      index: lo,
    };
  }

  /** A point at arc length s, shifted `lateral` pixels toward the right-hand normal. */
  function offsetPoint(s, lateral) {
    const p = sampleAt(s);
    return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, heading: Math.atan2(p.ty, p.tx) };
  }

  /** The sample nearest (x, y), searching around a hint index (or the whole loop with null). */
  function nearest(x, y, hint) {
    let best = 0;
    let bestD = Infinity;
    if (hint === null || hint === undefined) {
      for (let i = 0; i < n; i += 1) {
        const d = (points[i].x - x) ** 2 + (points[i].y - y) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      for (let k = -42; k <= 42; k += 1) {
        const i = (hint + k + n) % n;
        const d = (points[i].x - x) ** 2 + (points[i].y - y) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    const p = points[best];
    const dx = x - p.x;
    const dy = y - p.y;
    const along = dx * p.tx + dy * p.ty;
    return {
      index: best,
      s: wrap(p.s + along, length),
      lateral: dx * p.nx + dy * p.ny,
      dist: Math.sqrt(bestD),
    };
  }

  /** How far (x, y) is from the shortcut lane, and the side of it. */
  function shortcutInfo(x, y) {
    const dx = x - shortcut.ax;
    const dy = y - shortcut.ay;
    const along = dx * shortcut.tx + dy * shortcut.ty;
    const across = -dx * shortcut.ty + dy * shortcut.tx;
    const inside = along >= -shortcut.halfWidth * 0.6 && along <= shortcut.length + shortcut.halfWidth * 0.6;
    return { along, across, inside, dist: Math.abs(across) };
  }

  function onShortcut(x, y) {
    const info = shortcutInfo(x, y);
    return info.inside && info.dist <= shortcut.halfWidth;
  }

  /** 'road', 'dirt' (the shortcut) or 'grass'. Also returns the nearest-sample info. */
  function surfaceAt(x, y, hint) {
    const nr = nearest(x, y, hint === undefined ? null : hint);
    let surface = 'grass';
    if (Math.abs(nr.lateral) <= halfWidth) surface = 'road';
    else if (onShortcut(x, y)) surface = 'dirt';
    return { surface, info: nr };
  }

  // World bounds with a margin of beach and trees around the circuit.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const margin = 210;
  const bounds = { minX: minX - margin, minY: minY - margin, maxX: maxX + margin, maxY: maxY + margin };
  bounds.width = bounds.maxX - bounds.minX;
  bounds.height = bounds.maxY - bounds.minY;

  return {
    points,
    length,
    halfWidth,
    kerbWidth: TRACK.kerbWidth,
    shortcut,
    bounds,
    lake: TRACK.lake,
    sampleAt,
    offsetPoint,
    nearest,
    shortcutInfo,
    onShortcut,
    surfaceAt,
    wrap,
  };
}

/** The 8 starting grid slots, pole first, behind the start/finish line. */
export function gridSlots(track) {
  const slots = [];
  for (let i = 0; i < 8; i += 1) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const back = 88 + row * 60 + col * 22;
    const s = track.wrap(track.length - back, track.length);
    const lateral = col === 0 ? 42 : -42;
    const p = track.offsetPoint(s, lateral);
    slots.push({ index: i, s, lateral, x: p.x, y: p.y, heading: p.heading });
  }
  return slots;
}
