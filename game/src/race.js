// The race director: one race of eight karts over three laps. It owns the screen state
// (title, countdown, racing, finished), feeds controls to every kart, applies the items,
// resolves kart-to-kart bumps, keeps the standings, spawns the visual effects (skid marks,
// sparks, dust, confetti) and follows the action with the camera.

import { KART, RACE, VIEW } from './config.js';
import { createKart, placeKart, stepKart } from './kart.js';
import { createItems } from './items.js';
import { createBrain } from './ai.js';
import { gridSlots } from './track.js';
import { RACERS } from './config.js';

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function createRace(track, random) {
  const slots = gridSlots(track);
  const karts = RACERS.map((def, i) => createKart(def, slots[i], i));
  const player = karts.find((k) => k.isPlayer);
  const brains = karts.map((k) => createBrain(k, track, random));
  const items = createItems(track, random);

  const race = {
    track,
    random,
    karts,
    player,
    brains,
    items,
    slots,
    laps: RACE.laps,
    mode: 'title',
    countdownLeft: RACE.countdown,
    elapsed: 0,
    finishTimer: 0,
    finishOrder: [],
    order: karts.slice(),
    playerPlace: null,
    camera: { x: player.x, y: player.y, zoom: 0.82, shake: 0, targetZoom: 0.82 },
    skids: [],
    particles: [],
    floaters: [],
    banners: [],
    sparks: [],
    autopilotPlayer: false,
    wrongWayTime: 0,
    bestLapRecord: null,
  };

  function notify(text, sub, colour, life, big) {
    race.banners.push({ text, sub: sub || '', colour: colour || '#ffffff', life, max: life, big: Boolean(big) });
    if (race.banners.length > 4) race.banners.shift();
  }

  function burst(x, y, colour, count, speed, kind) {
    for (let i = 0; i < count; i += 1) {
      const a = random.range(0, Math.PI * 2);
      const v = random.range(speed * 0.35, speed);
      race.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: random.range(0.35, 0.85),
        max: 0.85,
        size: random.range(2, 5),
        colour,
        kind: kind || 'spark',
      });
    }
  }

  function confetti(x, y) {
    const colours = ['#ffd23f', '#ff5fa2', '#38d6ff', '#58c43b', '#ff8c1a', '#ffffff'];
    for (let i = 0; i < 90; i += 1) {
      const a = random.range(-Math.PI, 0);
      const v = random.range(120, 420);
      race.particles.push({
        x: x + random.range(-90, 90),
        y: y + random.range(-40, 40),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: random.range(0.9, 2.2),
        max: 2.2,
        size: random.range(3, 7),
        colour: colours[i % colours.length],
        kind: 'confetti',
      });
    }
  }

  function updateOrder() {
    const sorted = karts.slice().sort((a, b) => {
      if (a.finishOrder !== null && b.finishOrder !== null) return a.finishOrder - b.finishOrder;
      if (a.finishOrder !== null) return -1;
      if (b.finishOrder !== null) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => {
      k.rank = i + 1;
    });
    race.order = sorted;
  }

  function placeAll() {
    karts.forEach((k, i) => placeKart(k, slots[i], track, race.laps));
    items.reset();
    race.skids.length = 0;
    race.particles.length = 0;
    race.floaters.length = 0;
    race.banners.length = 0;
    race.sparks.length = 0;
    race.finishOrder.length = 0;
    race.playerPlace = null;
    race.elapsed = 0;
    race.finishTimer = 0;
    race.wrongWayTime = 0;
    updateOrder();
  }

  /** Back to the grid behind the title screen. */
  function resetToTitle() {
    placeAll();
    race.mode = 'title';
    race.camera.zoom = 0.82;
    race.camera.targetZoom = 0.82;
    race.camera.x = (slots[4].x + slots[0].x) / 2;
    race.camera.y = (slots[4].y + slots[0].y) / 2 - 60;
    race.camera.shake = 0;
  }

  /** Grid, then the 3-2-1 countdown. */
  function startCountdown() {
    placeAll();
    race.mode = 'countdown';
    race.countdownLeft = RACE.countdown;
    updateCamera(0, true);
    race.camera.zoom = 0.82;
    race.camera.targetZoom = 0.82;
  }

  function handleLap(kart) {
    // kart.lap counts line crossings. The grid sits behind the line, so the first crossing only
    // starts lap 1; the second completes lap 1 (kart.lap = 2), and the race ends at lap + 1.
    if (kart.lap <= 1) {
      if (kart.lap === 1) kart.lapStart = race.elapsed;
      return;
    }
    const lapTime = race.elapsed - kart.lapStart;
    if (lapTime > 1) {
      kart.lastLapTime = lapTime;
      if (kart.bestLap === null || lapTime < kart.bestLap) kart.bestLap = lapTime;
    }
    kart.lapStart = race.elapsed;
    const completed = kart.lap - 1;
    if (completed >= race.laps && kart.finishOrder === null) {
      kart.finishOrder = race.finishOrder.length + 1;
      kart.finishTime = race.elapsed;
      race.finishOrder.push(kart);
      if (kart.isPlayer) finishRace(kart);
      else if (kart.finishOrder === 1 && race.mode === 'racing') notify(`${kart.name} TAKES THE FLAG`, '', '#ffffff', 1.6, false);
    } else if (kart.isPlayer && kart.finishOrder === null) {
      const displayLap = completed + 1;
      if (displayLap === race.laps) notify('FINAL LAP!', `Lap time ${formatTime(lapTime)}`, '#ffd23f', 2.2, true);
      else notify(`LAP ${displayLap}/${race.laps}`, `Lap time ${formatTime(lapTime)}`, '#ffffff', 1.8, false);
    }
  }

  function finishRace(kart) {
    race.playerPlace = kart.finishOrder;
    if (race.mode === 'racing') {
      race.mode = 'finished';
      race.finishTimer = 0;
      race.camera.targetZoom = 0.8;
      confetti(kart.x, kart.y);
      race.camera.shake = Math.max(race.camera.shake, 6);
      notify('FINISH!', `${ordinal(kart.finishOrder)} PLACE`, kart.finishOrder === 1 ? '#ffd23f' : '#ffffff', 4, true);
    }
  }

  function consumeItemEvents() {
    for (const ev of items.events) {
      if (ev.type === 'pickup') {
        burst(ev.x, ev.y, '#ffd23f', 14, 160, 'spark');
        if (ev.kart.isPlayer) {
          race.flash = { item: ev.item, life: 0.9 };
        }
      } else if (ev.type === 'use') {
        burst(ev.kart.x, ev.kart.y, ev.item === 'turbo' ? '#ff9d2e' : ev.item === 'bolt' ? '#38d6ff' : '#b06bff', 12, 150, 'spark');
      } else if (ev.type === 'hit') {
        burst(ev.x, ev.y, '#ffd23f', 22, 260, 'spark');
        if (ev.spun) {
          race.floaters.push({ x: ev.kart.x, y: ev.kart.y - 34, text: ev.kart.isPlayer ? 'SPUN OUT!' : ev.by && ev.by.isPlayer ? 'HIT!' : 'SPIN!', life: 1.2, max: 1.2, colour: ev.kart.isPlayer ? '#ff6b6b' : '#ffffff' });
        }
        if (ev.kart.isPlayer || (ev.by && ev.by.isPlayer)) race.camera.shake = Math.max(race.camera.shake, 5);
      }
    }
    items.events.length = 0;
  }

  function collideKarts() {
    for (let i = 0; i < karts.length; i += 1) {
      const a = karts[i];
      for (let j = i + 1; j < karts.length; j += 1) {
        const b = karts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = KART.radius * 2 + 2;
        if (d2 > 0 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const push = (min - d) / 2;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          a.speed *= 0.985;
          b.speed *= 0.985;
          if (d2 < (KART.radius * 2 - 6) ** 2 && random.next() < 0.3) burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#fff2c2', 3, 90, 'spark');
        }
      }
    }
  }

  function updateEffects(dt) {
    for (let i = race.particles.length - 1; i >= 0; i -= 1) {
      const p = race.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        race.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2.4 * dt);
      p.vy *= Math.exp(-2.4 * dt);
    }
    for (let i = race.skids.length - 1; i >= 0; i -= 1) {
      const s = race.skids[i];
      s.life -= dt;
      if (s.life <= 0) race.skids.splice(i, 1);
    }
    for (let i = race.floaters.length - 1; i >= 0; i -= 1) {
      const f = race.floaters[i];
      f.life -= dt;
      f.y -= 24 * dt;
      if (f.life <= 0) race.floaters.splice(i, 1);
    }
    for (let i = race.banners.length - 1; i >= 0; i -= 1) {
      race.banners[i].life -= dt;
      if (race.banners[i].life <= 0) race.banners.splice(i, 1);
    }
    if (race.flash) {
      race.flash.life -= dt;
      if (race.flash.life <= 0) race.flash = null;
    }
    race.camera.shake *= Math.exp(-7 * dt);
  }

  function updateCamera(dt, snap) {
    const cam = race.camera;
    let tx = player.x;
    let ty = player.y;
    let zoom = 1.0;
    if (race.mode === 'title') {
      tx = (slots[4].x + slots[0].x) / 2;
      ty = (slots[4].y + slots[0].y) / 2 - 50;
      zoom = 0.82;
    } else if (race.mode === 'countdown') {
      tx = player.x + Math.cos(player.heading) * 40;
      ty = player.y + Math.sin(player.heading) * 40;
      zoom = 0.82;
    } else if (race.mode === 'finished') {
      tx = player.x + Math.cos(player.heading) * Math.min(player.speed, 300) * 0.2;
      ty = player.y + Math.sin(player.heading) * Math.min(player.speed, 300) * 0.2;
      zoom = 0.8;
    } else {
      const look = Math.min(player.speed, 500) * 0.26;
      tx = player.x + Math.cos(player.heading) * look;
      ty = player.y + Math.sin(player.heading) * look;
      zoom = 1.0;
    }
    cam.targetZoom = zoom;
    const k = snap ? 1 : Math.min(1, dt * 5.5);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    cam.zoom += (cam.targetZoom - cam.zoom) * (snap ? 1 : Math.min(1, dt * 3));
    const halfW = VIEW.width / 2 / cam.zoom;
    const halfH = VIEW.height / 2 / cam.zoom;
    const b = track.bounds;
    if (b.width > halfW * 2) cam.x = Math.max(b.minX + halfW, Math.min(b.maxX - halfW, cam.x));
    else cam.x = (b.minX + b.maxX) / 2;
    if (b.height > halfH * 2) cam.y = Math.max(b.minY + halfH, Math.min(b.maxY - halfH, cam.y));
    else cam.y = (b.minY + b.maxY) / 2;
  }

  function step(dt, playerControls) {
    if (race.mode === 'title') {
      updateEffects(dt);
      return;
    }
    if (race.mode === 'countdown') {
      race.countdownLeft -= dt;
      if (race.countdownLeft <= 0) {
        race.mode = 'racing';
        race.elapsed = 0;
        for (const k of karts) k.lapStart = 0;
        notify('GO!', '', '#58c43b', 1.0, true);
      }
      updateCamera(dt, false);
      updateEffects(dt);
      return;
    }

    race.elapsed += dt;
    if (race.mode === 'finished') race.finishTimer += dt;

    const controlsFor = new Array(karts.length);
    for (const kart of karts) {
      let c;
      if (kart.isPlayer && race.mode === 'racing' && !race.autopilotPlayer) {
        c = playerControls || { throttle: 0, steer: 0, drift: false, useItem: false };
      } else {
        c = brains[kart.index].update(race, dt, race.mode === 'finished' && kart.isPlayer);
      }
      controlsFor[kart.index] = c;
    }

    for (const kart of karts) {
      const c = controlsFor[kart.index];
      if (c.useItem) items.useItem(kart);
      const ev = stepKart(kart, dt, c, track);
      if (ev.lap) handleLap(kart);
      if (ev.lapBack && kart.isPlayer) notify('WRONG WAY', 'Turn around', '#ff6b6b', 1.0, false);

      // Skid marks and tyre smoke while drifting, spinning or sliding on the grass.
      const sliding = kart.drifting || kart.spinTimer > 0 || (kart.surface === 'grass' && Math.abs(kart.speed) > 120);
      if (sliding) {
        kart.smokeClock -= dt;
        if (kart.smokeClock <= 0) {
          kart.smokeClock = 0.025;
          const back = 12;
          const c1 = Math.cos(kart.heading), s1 = Math.sin(kart.heading);
          const nx = -s1, ny = c1;
          const ox = kart.x - c1 * back;
          const oy = kart.y - s1 * back;
          race.skids.push({ x: ox + nx * 8, y: oy + ny * 8, angle: kart.heading, life: 1.8, max: 1.8, dark: kart.surface === 'road' ? 0.42 : 0.22 });
          race.skids.push({ x: ox - nx * 8, y: oy - ny * 8, angle: kart.heading, life: 1.8, max: 1.8, dark: kart.surface === 'road' ? 0.42 : 0.22 });
          if (race.skids.length > 420) race.skids.splice(0, race.skids.length - 420);
          if (kart.surface !== 'road' && random.next() < 0.5) {
            race.particles.push({ x: ox, y: oy, vx: random.range(-30, 30), vy: random.range(-30, 30), life: 0.4, max: 0.4, size: random.range(3, 6), colour: kart.surface === 'dirt' ? '#d8b37a' : '#8fc77a', kind: 'smoke' });
          }
          if (kart.drifting && random.next() < 0.35) {
            const dir = kart.driftDir;
            race.particles.push({ x: ox + nx * 10 * dir, y: oy + ny * 10 * dir, vx: nx * dir * 60 + random.range(-60, 60), vy: ny * dir * 60 + random.range(-60, 60), life: 0.28, max: 0.28, size: random.range(2, 4), colour: kart.driftCharge > 0.55 ? '#ffd23f' : '#ff9d2e', kind: 'spark' });
          }
        }
      } else {
        kart.smokeClock = 0;
      }
      if (kart.boostTimer > 0 && random.next() < 0.6) {
        const c1 = Math.cos(kart.heading), s1 = Math.sin(kart.heading);
        race.particles.push({ x: kart.x - c1 * 20 + random.range(-5, 5), y: kart.y - s1 * 20 + random.range(-5, 5), vx: -c1 * 120 + random.range(-40, 40), vy: -s1 * 120 + random.range(-40, 40), life: 0.3, max: 0.3, size: random.range(3, 6), colour: random.next() < 0.5 ? '#ffd23f' : '#ff7a1a', kind: 'spark' });
      }
    }

    collideKarts();
    items.update(dt, karts);
    consumeItemEvents();
    updateOrder();

    if (race.mode === 'finished' && race.finishTimer > 0.01 && race.finishTimer < 0.04) {
      // extra confetti pop as the results panel appears
      confetti(player.x, player.y);
    }

    // Wrong-way nag for the player.
    if (race.mode === 'racing' && player.wrongWay && player.spinTimer <= 0) {
      race.wrongWayTime += dt;
      if (race.wrongWayTime > 1.2) {
        race.wrongWayTime = 0;
        notify('WRONG WAY!', 'Turn around', '#ff6b6b', 1.2, false);
      }
    } else {
      race.wrongWayTime = 0;
    }

    updateCamera(dt, false);
    updateEffects(dt);
  }

  function snapshot() {
    return {
      mode: race.mode,
      elapsed: race.elapsed,
      lap: race.mode === 'finished' ? race.laps : Math.min(race.laps, Math.max(1, player.lap)),
      place: player.rank,
      total: karts.length,
      item: player.heldItem,
      targetSpeed: 210,
      speedKmh: Math.round(Math.abs(player.speed) * 0.35),
      boost: player.boostTimer > 0,
      driftCharge: player.driftCharge,
      drifting: player.drifting,
    };
  }

  race.resetToTitle = resetToTitle;
  race.startCountdown = startCountdown;
  race.step = step;
  race.notify = notify;
  race.burst = burst;
  race.snapshot = snapshot;
  race.confetti = confetti;
  race.updateCamera = updateCamera;

  resetToTitle();
  return race;
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '-:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}
