// Pick-ups and what they do: glowing item boxes on the track, the roulette that favours the
// karts further back, and the three original items — Fizz Turbo (boost), Zap Bolt (a homing
// shot that spins out the first kart it reaches) and Slick Pod (a hazard dropped behind you).
// The system never mutates karts' race state directly beyond calling spinOut, and records what
// happened in `events` for the effects and sound layers to read.

import { ITEMS, ITEM_LANES, ITEM_ROWS, KART, RACE } from './config.js';
import { spinOut } from './kart.js';

const BOX_RADIUS = 17;
const PICKUP_RADIUS = 27;

/** Weighted item roll by race position: the leader gets defence, the back of the pack gets speed. */
function rollItem(rank, total, random) {
  let weights;
  if (rank <= 1) weights = { turbo: 10, bolt: 45, slick: 45 };
  else if (rank <= 3) weights = { turbo: 28, bolt: 40, slick: 32 };
  else if (rank <= total - 2) weights = { turbo: 42, bolt: 30, slick: 28 };
  else weights = { turbo: 64, bolt: 20, slick: 16 };
  const ids = Object.keys(weights);
  let sum = 0;
  for (const id of ids) sum += weights[id];
  let roll = random.next() * sum;
  for (const id of ids) {
    roll -= weights[id];
    if (roll <= 0) return id;
  }
  return ids[ids.length - 1];
}

export function createItems(track, random) {
  const boxes = [];
  for (const fraction of ITEM_ROWS) {
    for (const lane of ITEM_LANES) {
      const s = track.wrap(track.length * fraction, track.length);
      const p = track.offsetPoint(s, lane);
      boxes.push({ s, lateral: lane, x: p.x, y: p.y, active: true, timer: 0, phase: (s * 0.013) % (Math.PI * 2) });
    }
  }
  const bolts = [];
  const slicks = [];
  const events = [];

  function reset() {
    for (const box of boxes) {
      box.active = true;
      box.timer = 0;
    }
    bolts.length = 0;
    slicks.length = 0;
    events.length = 0;
  }

  function spawnBolt(kart) {
    bolts.push({
      x: kart.x + Math.cos(kart.heading) * 30,
      y: kart.y + Math.sin(kart.heading) * 30,
      dir: kart.heading,
      owner: kart,
      speed: 640,
      life: 3.4,
      age: 0,
    });
  }

  function spawnSlick(kart) {
    slicks.push({
      x: kart.x - Math.cos(kart.heading) * 36,
      y: kart.y - Math.sin(kart.heading) * 36,
      owner: kart,
      life: 30,
      age: 0,
      spin: random.next() * Math.PI * 2,
    });
  }

  /** Spend a kart's held item. Returns the item id used, or null. */
  function useItem(kart) {
    if (!kart.heldItem || kart.spinTimer > 0) return null;
    const id = kart.heldItem;
    kart.heldItem = null;
    if (id === 'turbo') {
      kart.boostTimer = Math.max(kart.boostTimer, KART.boostTime);
    } else if (id === 'bolt') {
      spawnBolt(kart);
    } else if (id === 'slick') {
      spawnSlick(kart);
    }
    events.push({ type: 'use', kart, item: id });
    return id;
  }

  function update(dt, karts) {
    // Item boxes: respawn timers, spin, and pick-ups.
    for (const box of boxes) {
      box.phase += dt * 2.2;
      if (!box.active) {
        box.timer -= dt;
        if (box.timer <= 0) box.active = true;
        continue;
      }
      for (const kart of karts) {
        if (kart.heldItem !== null || kart.itemCooldown > 0 || kart.finishOrder !== null) continue;
        const dx = kart.x - box.x;
        const dy = kart.y - box.y;
        if (dx * dx + dy * dy <= PICKUP_RADIUS * PICKUP_RADIUS) {
          const item = rollItem(kart.rank, karts.length, random);
          kart.heldItem = item;
          kart.itemCooldown = 0.4;
          box.active = false;
          box.timer = RACE.itemRespawn;
          events.push({ type: 'pickup', kart, item, x: box.x, y: box.y });
          break;
        }
      }
    }

    // Zap Bolts: fly forward, gently home on a kart ahead, spin out the first kart they touch.
    for (let i = bolts.length - 1; i >= 0; i -= 1) {
      const bolt = bolts[i];
      bolt.life -= dt;
      bolt.age += dt;
      if (bolt.life <= 0) {
        bolts.splice(i, 1);
        continue;
      }
      let target = null;
      let bestDist = 600;
      for (const kart of karts) {
        if (kart === bolt.owner || kart.finishOrder !== null) continue;
        const dx = kart.x - bolt.x;
        const dy = kart.y - bolt.y;
        const dist = Math.hypot(dx, dy);
        if (dist > bestDist) continue;
        const to = Math.atan2(dy, dx);
        let diff = to - bolt.dir;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > 1.15) continue;
        bestDist = dist;
        target = { kart, angle: to };
      }
      if (target) {
        let diff = target.angle - bolt.dir;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = 3.4 * dt;
        bolt.dir += Math.max(-maxTurn, Math.min(maxTurn, diff));
      }
      bolt.x += Math.cos(bolt.dir) * bolt.speed * dt;
      bolt.y += Math.sin(bolt.dir) * bolt.speed * dt;

      let hit = false;
      for (const kart of karts) {
        if (kart === bolt.owner) continue;
        const dx = kart.x - bolt.x;
        const dy = kart.y - bolt.y;
        if (dx * dx + dy * dy <= 25 * 25) {
          const spun = spinOut(kart);
          events.push({ type: 'hit', kart, by: bolt.owner, item: 'bolt', x: kart.x, y: kart.y, spun });
          bolt.life = 0;
          hit = true;
          break;
        }
      }
      if (hit) bolts.splice(i, 1);
    }

    // Slick Pods: sit on the road until someone else runs over them.
    for (let i = slicks.length - 1; i >= 0; i -= 1) {
      const slick = slicks[i];
      slick.life -= dt;
      slick.age += dt;
      if (slick.life <= 0) {
        slicks.splice(i, 1);
        continue;
      }
      let hit = false;
      for (const kart of karts) {
        if (kart === slick.owner || kart.finishOrder !== null) continue;
        const dx = kart.x - slick.x;
        const dy = kart.y - slick.y;
        if (dx * dx + dy * dy <= 22 * 22) {
          const spun = spinOut(kart);
          events.push({ type: 'hit', kart, by: slick.owner, item: 'slick', x: slick.x, y: slick.y, spun });
          hit = true;
          break;
        }
      }
      if (hit) slicks.splice(i, 1);
    }
  }

  return { boxes, bolts, slicks, events, reset, update, useItem, BOX_RADIUS, rollItem };
}

export { ITEMS };
