// Driver brains: the seven rival karts, and the same logic reused as an autopilot for the
// staged screenshots and for a finished player's cool-down lap. A brain reads the track ahead
// of its kart, steers for the racing line (or for an item box when it has no item), brakes for
// bends, drifts through the tighter ones and spends its item when the moment looks right.

import { KART } from './config.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function curvatureAt(track, s) {
  let sum = 0;
  for (let k = 0; k < 3; k += 1) sum += track.sampleAt(s + k * 45).curv;
  return sum / 3;
}

/** An item box coming up that this kart could grab, if it has no item yet. */
function upcomingBox(kart, race, track) {
  if (kart.heldItem !== null) return null;
  let best = null;
  let bestGap = Infinity;
  for (const box of race.items.boxes) {
    if (!box.active) continue;
    let gap = box.s - kart.s;
    if (gap < -track.length / 2) gap += track.length;
    if (gap < 24 || gap > 330) continue;
    const laneCost = Math.abs(box.lateral - kart.lateral) * 0.35;
    const cost = gap + laneCost;
    if (cost < bestGap) {
      bestGap = cost;
      best = box;
    }
  }
  return best;
}

export function createBrain(kart, track, random) {
  const state = {
    lineBias: kart.isPlayer ? 0 : random.range(-14, 14),
    itemTimer: 0,
    hadItem: null,
    stuckTime: 0,
  };

  function decide(race, dt, cruise) {
    const speed = Math.max(0, kart.speed);
    const look = 90 + speed * 0.27;
    const aim = track.sampleAt(kart.s + look);

    // Where across the road to aim: the racing line by preference, a box lane when
    // empty-handed and a box is close, or a pass to the side of a rival just ahead.
    let targetLat = aim.line + state.lineBias;
    let passLat = null;
    const L = track.length;
    for (const other of race.karts) {
      if (other === kart || other.finishOrder !== null) continue;
      let gap = other.s - kart.s;
      if (gap < -L / 2) gap += L;
      if (gap < 14 || gap > 150) continue;
      if (Math.abs(other.lateral - kart.lateral) > 34) continue;
      const side = other.lateral >= kart.lateral ? -1 : 1;
      passLat = Math.max(-46, Math.min(46, other.lateral + side * 36));
      break;
    }
    if (passLat !== null) {
      targetLat = passLat;
    } else {
      const box = upcomingBox(kart, race, track);
      if (box) {
        const boxGap = ((box.s - kart.s) % L + L) % L;
        const blend = Math.max(0, 1 - boxGap / 280) * 0.85;
        targetLat = targetLat * (1 - blend) + box.lateral * blend;
      }
    }

    const target = track.offsetPoint(kart.s + look, Math.max(-46, Math.min(46, targetLat)));
    const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = wrapAngle(desired - kart.heading);

    let steer = Math.max(-1, Math.min(1, diff * 2.4));
    if (Math.abs(diff) > 2.5) steer = 1;

    // Brake for bends ahead; ease off earlier while carrying a boost.
    const ahead = curvatureAt(track, kart.s + look * 1.15);
    let cornerSpeed = KART.maxSpeed * kart.speedMul * (1 - Math.min(0.32, Math.abs(ahead) * 48));
    if (kart.boostTimer > 0) cornerSpeed *= 1.12;
    let throttle = 1;
    if (speed > cornerSpeed * 1.15) throttle = -0.45;
    else if (speed > cornerSpeed * 1.05) throttle = 0;

    // Drift through the tighter bends to bank a mini-boost.
    const drift = Math.abs(ahead) > 0.0029 && Math.abs(steer) > 0.1 && speed > KART.driftMinSpeed && kart.driftCharge < 0.8;
    if (cruise) {
      throttle = Math.min(throttle, 0.55);
      steer *= 0.85;
    }

    // Unstick: if pinned against something, back out and swing around.
    if (speed < 22 && kart.spinTimer <= 0) state.stuckTime += dt;
    else state.stuckTime = 0;
    if (state.stuckTime > 1.2) {
      throttle = -1;
      steer = 1;
      state.stuckTime = 0.4;
    }

    // Item timing.
    const useItem = decideItem(race, dt, speed);
    return { throttle, steer, drift, useItem };
  }

  function decideItem(race, dt, speed) {
    const held = kart.heldItem;
    if (held !== state.hadItem) {
      state.hadItem = held;
      state.itemTimer = held ? random.range(0.5, 1.5) : 0;
    }
    if (!held || kart.spinTimer > 0) return false;
    state.itemTimer -= dt;
    if (state.itemTimer > 0) return false;

    if (held === 'turbo') {
      const ahead = curvatureAt(track, kart.s + 260);
      if (Math.abs(ahead) < 0.0042 || state.itemTimer < -3.5) {
        state.itemTimer = 0.5;
        return true;
      }
    } else if (held === 'bolt') {
      const fx = Math.cos(kart.heading);
      const fy = Math.sin(kart.heading);
      for (const other of race.karts) {
        if (other === kart || other.finishOrder !== null) continue;
        const dx = other.x - kart.x;
        const dy = other.y - kart.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 640 && (dx * fx + dy * fy) / (dist || 1) > 0.35) {
          state.itemTimer = 0.5;
          return true;
        }
      }
      if (state.itemTimer < -4) return true;
    } else if (held === 'slick') {
      const fx = Math.cos(kart.heading);
      const fy = Math.sin(kart.heading);
      for (const other of race.karts) {
        if (other === kart || other.finishOrder !== null) continue;
        const dx = other.x - kart.x;
        const dy = other.y - kart.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 340 && (dx * fx + dy * fy) / (dist || 1) < -0.3) {
          state.itemTimer = 0.5;
          return true;
        }
      }
      if (state.itemTimer < -5) return true;
    }
    return false;
  }

  return {
    update(race, dt, cruise = false) {
      return decide(race, dt, cruise);
    },
  };
}
