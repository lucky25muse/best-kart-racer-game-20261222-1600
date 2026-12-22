// Boot and the one loop. It builds the seeded track, race and renderer, reads input every
// frame, advances the race in fixed 1/60 s steps (several in a slow frame, none in a fast one)
// and paints the result. ?seed=N fixes the decorations and item rolls; ?shot=grid|race|items|finish
// stages that scene, paints it twice and sets window.__shotReady for the screenshot tool.

import { BEST_KEY, RACE, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace } from './race.js';
import { createRendererFor } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const random = createRandom(seed);
const race = createRace(track, random);
const renderer = createRendererFor(race, createRandom(seed ^ 0x51ed270b));
const input = createInput(canvas);
const audio = createAudio();

function readBest() {
  try {
    const v = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '');
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

let bestRecord = readBest();
let lastBestLap = null;

function runShot(name) {
  stageShot(name, race);
  race.camera.zoom = race.camera.targetZoom;
  if (name === 'grid' || name === 'finish') {
    // keep the staged framing rather than easing toward the follow camera
    race.updateCamera = () => {};
  }
  let painted = 0;
  function paint() {
    renderer.draw(race, 0.6, bestRecord);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  let prevHeld = null;
  let prevBoost = 0;
  let prevSpin = 0;
  let prevLap = 0;
  let prevCount = 4;
  let prevMode = race.mode;

  function announce(message) {
    if (status) status.textContent = message;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.2);
    last = now;

    const mode = race.mode;
    if (mode === 'title' || mode === 'finished') {
      accumulator = 0;
      if (input.consumeConfirm()) {
        audio.unlock();
        race.startCountdown();
        prevHeld = null;
        prevBoost = 0;
        prevSpin = 0;
        prevLap = 0;
        prevCount = 4;
        announce('Race starting. 3 laps. Up or W to accelerate, Space to drift, Shift to use an item.');
      }
    } else if (mode === 'racing') {
      if (input.consumeClick()) {
        audio.unlock();
        race.items.useItem(race.player);
      }
      let steps = 0;
      while (accumulator >= STEP && steps < 6) {
        race.step(STEP, input.controls());
        accumulator -= STEP;
        steps += 1;
      }
      if (accumulator > STEP * 6) accumulator = 0;
    } else {
      while (accumulator >= STEP && mode === 'countdown') {
        race.step(STEP, null);
        accumulator -= STEP;
      }
    }

    const player = race.player;

    // Sound cues from state changes.
    if (player.heldItem !== prevHeld) {
      if (player.heldItem !== null) audio.pickup();
      prevHeld = player.heldItem;
    }
    if (player.boostTimer > 0.2 && prevBoost <= 0.2) audio.boost();
    prevBoost = player.boostTimer;
    if (player.spinTimer > 0.4 && prevSpin <= 0.4) audio.hit();
    prevSpin = player.spinTimer;
    if (player.lap !== prevLap) {
      if (race.mode === 'finished') audio.finish();
      else audio.lap();
      prevLap = player.lap;
    }
    if (race.mode === 'countdown') {
      const n = Math.max(1, Math.ceil(race.countdownLeft - 0.2));
      if (n !== prevCount) {
        prevCount = n;
        audio.beep();
      }
    }
    if (race.mode === 'racing' && prevMode !== 'racing') audio.go();
    prevMode = race.mode;

    // Remember the best lap on this machine.
    if (player.bestLap !== null && player.bestLap !== lastBestLap) {
      lastBestLap = player.bestLap;
      if (bestRecord === null || player.bestLap < bestRecord) {
        bestRecord = player.bestLap;
        saveBest(bestRecord);
      }
    }

    if (race.mode === 'racing' || race.mode === 'finished') {
      audio.engine(Math.min(1, Math.abs(player.speed) / 430));
    } else {
      audio.engine(null);
    }

    renderer.draw(race, now / 1000, bestRecord);
  }

  announce('Coco Cove Kart Rally. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
