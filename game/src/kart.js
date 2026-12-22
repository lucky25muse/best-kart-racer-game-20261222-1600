// Kart state and the arcade driving model: throttle and brake, speed-sensitive steering,
// a hold-to-drift that charges a mini-boost, and the one spin-out a hit causes. Position and
// lap tracking against the track live here too, so the race module only has to sequence them.

import { KART, RACE } from './config.js';

export function createKart(def, slot, index) {
  return {
    index,
    name: def.name,
    colour: def.colour,
    trim: def.trim,
    number: def.number,
    isPlayer: Boolean(def.player),
    speedMul: def.skill ?? 1,
    skill: def.skill ?? 1,
    slotIndex: slot.index,
    x: slot.x,
    y: slot.y,
    heading: slot.heading,
    speed: 0,
    steerVisual: 0,
    driftVisual: 0,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    boostTimer: 0,
    spinTimer: 0,
    spinAngle: 0,
    invuln: 0,
    trackIndex: null,
    s: slot.s,
    lateral: slot.lateral,
    surface: 'road',
    lap: 0,
    progress: slot.s,
    heldItem: null,
    itemCooldown: 0,
    spinOuts: 0,
    finishTime: null,
    finishOrder: null,
    lapStart: 0,
    lastLapTime: null,
    bestLap: null,
    wrongWay: false,
    offRoad: false,
    smokeClock: 0,
    rank: index + 1,
  };
}

/** Put a kart back on a starting slot (between races). */
export function placeKart(kart, slot, track, totalLaps) {
  kart.x = slot.x;
  kart.y = slot.y;
  kart.heading = slot.heading;
  kart.speed = 0;
  kart.steerVisual = 0;
  kart.driftVisual = 0;
  kart.drifting = false;
  kart.driftDir = 0;
  kart.driftCharge = 0;
  kart.boostTimer = 0;
  kart.spinTimer = 0;
  kart.spinAngle = 0;
  kart.invuln = 0;
  kart.trackIndex = null;
  kart.s = slot.s;
  kart.lateral = slot.lateral;
  kart.surface = 'road';
  kart.lap = 0;
  kart.progress = slot.s;
  kart.heldItem = null;
  kart.itemCooldown = 0;
  kart.spinOuts = 0;
  kart.finishTime = null;
  kart.finishOrder = null;
  kart.lapStart = 0;
  kart.lastLapTime = null;
  kart.bestLap = null;
  kart.wrongWay = false;
  kart.offRoad = false;
  kart.rank = kart.slotIndex + 1;
  kart.totalLaps = totalLaps;
  const info = track.nearest(kart.x, kart.y, null);
  kart.trackIndex = info.index;
  kart.s = info.s;
  kart.progress = info.s;
}

export function speedLimitFor(surface, boosting) {
  if (surface === 'grass') return boosting ? 220 : KART.grassSpeed;
  if (surface === 'dirt') return boosting ? 340 : KART.dirtSpeed;
  return boosting ? KART.boostSpeed : KART.maxSpeed;
}

/**
 * Advance one kart by dt with the given controls: { throttle (-1..1), steer (-1..1),
 * drift (bool), useItem (bool) }. Returns the events that happened this step.
 */
export function stepKart(kart, dt, controls, track) {
  const events = { lap: false, lapBack: false };
  const prevS = kart.s;

  if (kart.invuln > 0) kart.invuln = Math.max(0, kart.invuln - dt);
  if (kart.boostTimer > 0) kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  if (kart.itemCooldown > 0) kart.itemCooldown = Math.max(0, kart.itemCooldown - dt);

  // A spun-out kart loses its grip, stops steering and turns twice on the spot: one hit, one spin.
  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    kart.spinAngle += dt * 13;
    kart.speed *= Math.exp(-2.6 * dt);
    kart.drifting = false;
    kart.driftCharge = 0;
    kart.driftVisual += (0 - kart.driftVisual) * Math.min(1, dt * 10);
    kart.x += Math.cos(kart.heading) * kart.speed * dt;
    kart.y += Math.sin(kart.heading) * kart.speed * dt;
  } else {
    const throttle = Math.max(-1, Math.min(1, controls.throttle || 0));
    const steer = Math.max(-1, Math.min(1, controls.steer || 0));
    const boosting = kart.boostTimer > 0;
    const limit = speedLimitFor(kart.surface, boosting) * kart.speedMul;

    // Throttle, brake and reverse.
    if (throttle > 0) {
      const accel = boosting ? KART.boostAccel : KART.accel * (kart.surface === 'grass' ? 0.6 : 1);
      kart.speed += accel * throttle * dt * (1 - 0.45 * Math.min(1, Math.max(0, kart.speed) / limit));
    } else if (throttle < 0) {
      if (kart.speed > 20) kart.speed += KART.brake * throttle * dt;
      else kart.speed = Math.max(-KART.reverseSpeed, kart.speed + KART.accel * 0.55 * throttle * dt);
    } else {
      kart.speed *= Math.exp(-KART.drag * 1.4 * dt);
    }
    // Speed above the surface limit bleeds off quickly (e.g. running onto grass mid-boost).
    if (kart.speed > limit) kart.speed += (limit - kart.speed) * Math.min(1, dt * (kart.surface === 'road' ? 2.4 : 5.5));
    if (kart.speed < -KART.reverseSpeed) kart.speed = -KART.reverseSpeed;

    // Drift: hold the drift key while steering into a bend at speed. Charge it for a mini-boost.
    const canDrift = controls.drift && Math.abs(steer) > 0.25 && kart.speed > KART.driftMinSpeed && throttle >= 0;
    if (canDrift) {
      if (!kart.drifting) {
        kart.drifting = true;
        kart.driftDir = Math.sign(steer);
        kart.driftCharge = 0;
      }
      kart.driftCharge = Math.min(1, kart.driftCharge + dt / KART.driftCharge);
      kart.speed *= Math.exp(-0.3 * dt);
    } else if (kart.drifting) {
      if (kart.driftCharge >= 0.55) kart.boostTimer = Math.max(kart.boostTimer, KART.miniBoost);
      kart.drifting = false;
      kart.driftCharge = 0;
    }

    // Steering: sharper at speed, reversed when backing up, stronger while drifting.
    const speedFactor = 0.42 + 0.58 * Math.min(1, Math.abs(kart.speed) / 300);
    let turn = KART.turnRate * speedFactor;
    if (kart.drifting) turn *= KART.driftTurn;
    if (kart.surface === 'grass') turn *= 0.8;
    const direction = kart.speed >= 0 ? 1 : -1;
    kart.heading += steer * turn * direction * dt;

    kart.x += Math.cos(kart.heading) * kart.speed * dt;
    kart.y += Math.sin(kart.heading) * kart.speed * dt;

    const slip = kart.drifting ? kart.driftDir * 0.34 : 0;
    kart.driftVisual += (slip - kart.driftVisual) * Math.min(1, dt * 9);
  }

  kart.steerVisual += ((controls.steer || 0) - kart.steerVisual) * Math.min(1, dt * 12);

  // Keep karts inside the world and on the map.
  const b = track.bounds;
  kart.x = Math.max(b.minX + 12, Math.min(b.maxX - 12, kart.x));
  kart.y = Math.max(b.minY + 12, Math.min(b.maxY - 12, kart.y));

  // Where on the track is the kart now?
  const nr = track.nearest(kart.x, kart.y, kart.trackIndex);
  kart.trackIndex = nr.index;
  kart.s = nr.s;
  kart.lateral = nr.lateral;
  let surface = 'grass';
  if (Math.abs(nr.lateral) <= track.halfWidth) surface = 'road';
  else if (track.onShortcut(kart.x, kart.y)) surface = 'dirt';
  kart.surface = surface;
  kart.offRoad = surface !== 'road';

  // Lap line: the start/finish sits at s = 0, so a forward crossing wraps s from near L to near 0.
  const L = track.length;
  if (prevS > L * 0.72 && kart.s < L * 0.28) {
    kart.lap += 1;
    events.lap = true;
  } else if (prevS < L * 0.28 && kart.s > L * 0.72 && kart.speed < 0) {
    kart.lap -= 1;
    events.lapBack = true;
  }
  kart.progress = kart.lap * L + kart.s;

  // Facing the wrong way along the track?
  const cp = track.sampleAt(kart.s);
  const facing = Math.cos(kart.heading) * cp.tx + Math.sin(kart.heading) * cp.ty;
  kart.wrongWay = facing < -0.35 && Math.abs(kart.speed) > 40;

  return events;
}

/** Cause a hit: the first hit spins a kart out exactly once; the invulnerability window absorbs repeats. */
export function spinOut(kart) {
  if (kart.spinTimer > 0 || kart.invuln > 0 || kart.finishOrder !== null) return false;
  kart.spinTimer = KART.spinTime;
  kart.invuln = KART.spinInvuln;
  kart.spinAngle = 0;
  kart.speed *= 0.22;
  kart.boostTimer = 0;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.spinOuts += 1;
  return true;
}
