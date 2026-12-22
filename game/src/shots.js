// The staged screenshot scenes behind ?shot=grid|race|items|finish. Each one drives the real
// race with the autopilot steering the player's kart from a fresh grid, stopping at a natural
// moment in an ordinary race: the grid during the countdown, mid-pack on lap 2, a boost just
// fired after a box pick-up, and crossing the finish line for the flag.

import { STEP } from './config.js';

function run(race, steps) {
  for (let i = 0; i < steps; i += 1) race.step(STEP, null);
}

export function stageShot(name, race) {
  race.resetToTitle();
  race.autopilotPlayer = true;

  if (name === 'grid') {
    race.startCountdown();
    // Freeze the countdown on the big "3" with the whole grid in view.
    race.countdownLeft = 2.85;
    run(race, 20);
    race.countdownLeft = 2.85;
    const track = race.track;
    const line = track.sampleAt(0);
    race.camera.zoom = 0.8;
    race.camera.targetZoom = 0.8;
    race.camera.x = (race.player.x + line.x) / 2 - 10;
    race.camera.y = (race.player.y + line.y) / 2 - 20;
    return;
  }

  race.startCountdown();
  run(race, 210); // through the countdown and the green light

  if (name === 'race') {
    // Lap 2: charging up the west straight with the checkered line and the pack ahead.
    const L = race.track.length;
    let guard = 0;
    while (guard < 60 * 60) {
      guard += 1;
      race.step(STEP, null);
      const p = race.player;
      if (race.mode !== 'racing' || p.finishOrder !== null) break;
      if (p.lap === 2 && p.s > L * 0.955 && p.s < L * 0.975) break;
    }
    return;
  }

  if (name === 'items') {
    // The moment a Fizz Turbo fires: boost flames lit, speed climbing, checkered line coming up.
    const L = race.track.length;
    let guard = 0;
    while (guard < 60 * 75) {
      guard += 1;
      race.step(STEP, null);
      const p = race.player;
      if (race.mode !== 'racing' || p.finishOrder !== null) break;
      if (p.boostTimer > 0.25 && p.speed > 330 && p.s > L * 0.93 && p.s < L * 0.99) break;
    }
    return;
  }

  if (name === 'finish') {
    // Race to the flag; the autopilot player should cross first.
    let guard = 0;
    while (guard < 60 * 240) {
      guard += 1;
      race.step(STEP, null);
      if (race.mode === 'finished') break;
    }
    run(race, 24);
    race.camera.zoom = 0.82;
    race.camera.targetZoom = 0.82;
    return;
  }

  // Unknown scene: fall back to the title screen background.
  race.resetToTitle();
}
