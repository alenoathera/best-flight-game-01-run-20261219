import { DEFAULT_SEED, LOGICAL_HEIGHT, LOGICAL_WIDTH } from './config.js';
import { createAircraftState, updateFlightPhysics } from './aircraft.js';
import { createInputController } from './input.js';
import { drawLitInstrumentPanel, drawScreenOverlay } from './instruments.js';
import {
  createSortieMissions,
  getActiveDifficulty,
  releaseCourierParcel,
  updateSortieMissions,
} from './missions.js';
import { normalizeSeed } from './random.js';
import { createChaseCamera, renderFlightScene, updateChaseCamera } from './render.js';
import { applyDeterministicShotState } from './shots.js';
import { createFlightAudio } from './sound.js';
import { createArchipelagoWorld } from './world.js';

function parseQueryParams() {
  const params = new URLSearchParams(window.location.search);
  const seed = normalizeSeed(params.get('seed') ?? DEFAULT_SEED);
  const shot = params.get('shot');
  return { seed, shot };
}

function startFlightApp() {
  const canvas = document.getElementById('flight-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;

  const { seed, shot } = parseQueryParams();
  const audio = createFlightAudio();

  let world = createArchipelagoWorld(seed);
  let aircraft = createAircraftState(world);
  let missions = createSortieMissions(world, seed);
  let camera = createChaseCamera(aircraft);
  let mode = 'title'; // 'title' | 'playing' | 'paused' | 'win' | 'loss'
  let elapsed = 0;
  let frozenShot = false;

  const shotState = applyDeterministicShotState(shot, world, aircraft, missions, camera);
  if (shotState) {
    mode = shotState.mode;
    frozenShot = shotState.freeze;
  }

  function resetSortie(nextMode = 'playing') {
    world = createArchipelagoWorld(seed);
    aircraft = createAircraftState(world);
    missions = createSortieMissions(world, seed);
    camera = createChaseCamera(aircraft);
    mode = nextMode;
    frozenShot = false;
  }

  const input = createInputController(canvas, {
    onFirstInteraction: () => audio.ensureStarted(),
    onToggleCamera: () => {
      camera.mode = camera.mode === 'chase' ? 'cockpit' : 'chase';
    },
    onTogglePause: () => {
      if (mode === 'playing') mode = 'paused';
      else if (mode === 'paused') mode = 'playing';
    },
    onToggleMute: () => {
      audio.toggleMute();
    },
    onDropParcel: () => {
      if (mode === 'playing' && releaseCourierParcel(missions, aircraft)) {
        audio.playParcelDrop();
      }
    },
    onConfirmAction: () => {
      if (mode === 'title') {
        mode = 'playing';
        frozenShot = false;
      } else if (mode === 'win' || mode === 'loss') {
        resetSortie('playing');
      }
    },
    onRestartIfEnded: () => {
      if (mode === 'win' || mode === 'loss' || mode === 'paused') {
        resetSortie('playing');
      }
    },
    onPointerAction: () => {
      if (mode === 'title') {
        mode = 'playing';
        frozenShot = false;
      } else if (mode === 'playing' && missions.activeIndex === 1) {
        if (releaseCourierParcel(missions, aircraft)) {
          audio.playParcelDrop();
        }
      } else if (mode === 'win' || mode === 'loss') {
        resetSortie('playing');
      }
    },
  });

  function stepSimulation(dt) {
    elapsed += dt;

    // Drift clouds gently across archipelago
    for (const cloud of world.clouds) {
      cloud.x += cloud.driftSpeed * dt;
      if (cloud.x > 2200) cloud.x = -2200;
    }

    if (mode === 'title') {
      // Gentle scenic cruise on title backdrop
      aircraft.propPhase = (aircraft.propPhase + 26 * dt) % (Math.PI * 2);
      aircraft.yaw = (aircraft.yaw + 0.045 * dt) % (Math.PI * 2);
      aircraft.roll = -0.14;
      aircraft.x += Math.sin(aircraft.yaw) * 48 * dt;
      aircraft.z += Math.cos(aircraft.yaw) * 48 * dt;
      updateChaseCamera(camera, aircraft, dt);
      return;
    }

    if (mode !== 'playing') return;

    const flightInput = input.sampleFlightInput();
    const difficulty = getActiveDifficulty(missions);
    const touchEvent = updateFlightPhysics(aircraft, world, flightInput, difficulty, dt, elapsed);

    if (touchEvent?.event === 'crash') {
      mode = 'loss';
      audio.playCrash();
      return;
    }
    if (touchEvent?.event === 'touchdown') {
      audio.playTouchdown();
    }

    const missionEvent = updateSortieMissions(missions, aircraft, world, touchEvent, dt);
    if (missionEvent?.event === 'ring_cleared' || missionEvent?.event === 'mission_advance') {
      audio.playRingChime(missionEvent.cleanPass);
    } else if (missionEvent?.event === 'drop_scored') {
      audio.playRingChime(true);
    } else if (missionEvent?.event === 'sortie_win') {
      mode = 'win';
      audio.playRingChime(true);
    }

    updateChaseCamera(camera, aircraft, dt);
  }

  let lastTimestamp = performance.now();

  function frame(now) {
    const rawDt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!frozenShot) {
      stepSimulation(dt);
    }
    audio.updateContinuousAudio(aircraft, mode);

    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    renderFlightScene(ctx, world, aircraft, missions, camera, elapsed);

    if (mode === 'playing' || mode === 'paused') {
      drawLitInstrumentPanel(ctx, world, aircraft, missions, camera.mode, audio.isMuted());
    }
    if (mode !== 'playing') {
      drawScreenOverlay(ctx, mode, aircraft, missions);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

startFlightApp();
