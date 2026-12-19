import { FLIGHT_LIMITS, KNOTS_TO_MPS, MPS_TO_KNOTS, WORLD_RADIUS } from './config.js';
import { evaluateRunwayGeometry, sampleTerrainHeight } from './world.js';

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Build orthonormal [forward, right, up] unit vectors in world coordinates.
 * yaw=0 points +Z (North), yaw=+90deg points +X (East).
 * pitch>0 is nose up, roll>0 is right wing down.
 */
export function buildOrientationBasis(yaw, pitch, roll) {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const sr = Math.sin(roll);
  const cr = Math.cos(roll);

  const f0 = [sy, 0, cy];
  const r0 = [cy, 0, -sy];
  const u0 = [0, 1, 0];

  const forward = [
    f0[0] * cp + u0[0] * sp,
    f0[1] * cp + u0[1] * sp,
    f0[2] * cp + u0[2] * sp,
  ];
  const up1 = [
    -f0[0] * sp + u0[0] * cp,
    -f0[1] * sp + u0[1] * cp,
    -f0[2] * sp + u0[2] * cp,
  ];
  const right = [
    r0[0] * cr - up1[0] * sr,
    r0[1] * cr - up1[1] * sr,
    r0[2] * cr - up1[2] * sr,
  ];
  const up = [
    up1[0] * cr + r0[0] * sr,
    up1[1] * cr + r0[1] * sr,
    up1[2] * cr + r0[2] * sr,
  ];

  return { forward, right, up };
}

/**
 * Create initial airborne aircraft state for the archipelago sortie.
 */
export function createAircraftState(world) {
  return {
    x: -360,
    y: 138,
    z: -1020,
    vx: 0,
    vy: 0,
    vz: 68,
    yaw: 0.34,
    pitch: 0.02,
    roll: 0,
    throttle: 0.72,
    speedKt: FLIGHT_LIMITS.cruiseSpeedKt,
    fuel: 100,
    hull: 100,
    braking: false,
    stalling: false,
    overspeed: false,
    lowFuel: false,
    gearWarning: false,
    onGround: false,
    propPhase: 0,
    shake: 0,
    aglMeters: 138,
    sinkRateMps: 0,
    touchdownRollTimer: 0,
    refuelNoticeTimer: 0,
    lastTouchdownGrade: null,
    crashed: false,
    failReason: '',
    windOffsetX: world ? world.windBase.x : 0,
    windOffsetZ: world ? world.windBase.z : 0,
  };
}

/**
 * Update throttle setting, fuel consumption, and stall/overspeed detection.
 */
export function updateThrottleAndStall(aircraft, input, dt) {
  if (input.throttleDelta !== 0) {
    aircraft.throttle = clamp(aircraft.throttle + input.throttleDelta * dt, 0, 1);
  }
  if (input.throttleWheel !== 0) {
    aircraft.throttle = clamp(aircraft.throttle + input.throttleWheel, 0, 1);
  }

  aircraft.braking = Boolean(input.brake);

  if (aircraft.fuel > 0) {
    const burnRate =
      FLIGHT_LIMITS.fuelBurnIdle +
      (FLIGHT_LIMITS.fuelBurnMax - FLIGHT_LIMITS.fuelBurnIdle) * aircraft.throttle;
    aircraft.fuel = Math.max(0, aircraft.fuel - burnRate * dt);
  }
  aircraft.lowFuel = aircraft.fuel <= 22;

  const stallFloor = aircraft.braking ? FLIGHT_LIMITS.flapsStallKt : FLIGHT_LIMITS.stallSpeedKt;
  const excessiveAoA = aircraft.pitch > 0.5 && aircraft.speedKt < 68;
  aircraft.stalling = !aircraft.onGround && (aircraft.speedKt < stallFloor || excessiveAoA);
  aircraft.overspeed = !aircraft.onGround && aircraft.speedKt > FLIGHT_LIMITS.overspeedKt;
}

/**
 * Apply hull damage and trigger loss state when structural integrity hits zero.
 */
export function applyHullDamage(aircraft, amount, reason) {
  aircraft.hull = Math.max(0, aircraft.hull - amount);
  aircraft.shake = Math.min(1, aircraft.shake + amount * 0.03);
  if (aircraft.hull <= 0 && !aircraft.crashed) {
    aircraft.crashed = true;
    aircraft.failReason = reason || 'HULL INTEGRITY ZERO';
  }
}

/**
 * Grade a runway touchdown based on sink rate, centreline offset, heading alignment, and speed.
 */
export function scoreTouchdown(aircraft, runwayEval) {
  const sink = Math.abs(aircraft.sinkRateMps);
  const lateral = Math.abs(runwayEval.lateralOffset);
  const hdgErr = runwayEval.headingErrorDeg;
  const rollDeg = Math.abs((aircraft.roll * 180) / Math.PI);
  const spd = aircraft.speedKt;

  let points = 1000;
  points -= Math.round(sink * 42);
  points -= Math.round(lateral * 14);
  points -= Math.round(hdgErr * 10);
  points -= Math.round(rollDeg * 8);
  if (spd > 95) points -= Math.round((spd - 95) * 8);
  points = clamp(points, 250, 1000);

  let grade = 'C';
  if (points >= 860) grade = 'S';
  else if (points >= 720) grade = 'A';
  else if (points >= 540) grade = 'B';

  return { grade, points, sink, lateral, hdgErr };
}

/**
 * Advance arcade-disciplined flight physics, wind gusts, terrain/runway contact, and pit refueling.
 */
export function updateFlightPhysics(aircraft, world, input, difficulty, dt, elapsed) {
  if (aircraft.crashed) return null;

  updateThrottleAndStall(aircraft, input, dt);

  const windScale = difficulty?.windScale ?? 1.0;
  const gustX =
    (world.windBase.x + Math.sin(elapsed * 0.55) * 3.4 + Math.cos(elapsed * 1.17) * 1.6) *
    windScale;
  const gustZ =
    (world.windBase.z + Math.cos(elapsed * 0.47) * 2.8 + Math.sin(elapsed * 0.91) * 1.4) *
    windScale;
  aircraft.windOffsetX = gustX;
  aircraft.windOffsetZ = gustZ;

  const authority = clamp(0.34 + (aircraft.speedKt / 96) * 0.72, 0.34, 1.15);

  if (aircraft.onGround) {
    // Ground roll physics on tarmac
    aircraft.roll *= Math.exp(-8 * dt);
    aircraft.pitch = clamp(aircraft.pitch * Math.exp(-5 * dt) + input.pitch * 0.65 * dt, -0.05, 0.28);
    aircraft.yaw += input.yaw * 0.85 * dt + input.rudder * 0.6 * dt;

    const effThrottle = aircraft.fuel > 0 ? aircraft.throttle : 0;
    const accelKt = effThrottle * 36 - (aircraft.braking ? 34 : 11);
    aircraft.speedKt = clamp(aircraft.speedKt + accelKt * dt, 0, FLIGHT_LIMITS.maxSpeedKt);

    const speedMps = aircraft.speedKt * KNOTS_TO_MPS;
    aircraft.vx = Math.sin(aircraft.yaw) * speedMps;
    aircraft.vz = Math.cos(aircraft.yaw) * speedMps;
    aircraft.vy = 0;

    aircraft.x += aircraft.vx * dt;
    aircraft.z += aircraft.vz * dt;

    const runwayEval = evaluateRunwayGeometry(world, aircraft.x, aircraft.z, aircraft.yaw);
    const terrainY = sampleTerrainHeight(world, aircraft.x, aircraft.z);
    const groundY = runwayEval.onTarmac ? runwayEval.deckY : terrainY;
    aircraft.y = groundY + 2.4;
    aircraft.aglMeters = 0;

    // Takeoff check when enough speed and pitch up
    if (aircraft.speedKt >= 58 && aircraft.pitch > 0.08) {
      aircraft.onGround = false;
      aircraft.y += 1.2;
      aircraft.vy = aircraft.speedKt * KNOTS_TO_MPS * Math.sin(aircraft.pitch);
    } else if (!runwayEval.onTarmac && aircraft.speedKt > 24) {
      applyHullDamage(aircraft, 100, 'RUNWAY OVERRUN — TERRAIN CRASH');
      return { event: 'crash', reason: aircraft.failReason };
    } else if (runwayEval.onTarmac && aircraft.speedKt < 40) {
      aircraft.touchdownRollTimer += dt;
      if (aircraft.fuel < 99.5) {
        aircraft.fuel = 100;
        aircraft.hull = Math.min(100, aircraft.hull + 25);
        aircraft.refuelNoticeTimer = 2.6;
      }
    }
  } else {
    // Airborne flight model
    const rollInput = input.yaw;
    if (rollInput !== 0) {
      aircraft.roll = clamp(aircraft.roll + rollInput * 1.85 * authority * dt, -FLIGHT_LIMITS.maxRollRad, FLIGHT_LIMITS.maxRollRad);
    } else {
      aircraft.roll *= Math.exp(-1.35 * dt);
    }

    if (input.pitch !== 0) {
      aircraft.pitch = clamp(aircraft.pitch + input.pitch * 1.18 * authority * dt, -FLIGHT_LIMITS.maxPitchRad, FLIGHT_LIMITS.maxPitchRad);
    } else {
      aircraft.pitch *= Math.exp(-0.55 * dt);
    }

    const bankTurnRate = Math.sin(aircraft.roll) * 0.78;
    const rudderRate = input.rudder * 0.34 * authority;
    const gustYaw = Math.sin(elapsed * 1.4) * 0.015 * windScale;
    aircraft.yaw = (aircraft.yaw + (bankTurnRate + rudderRate + gustYaw) * dt) % (Math.PI * 2);
    if (aircraft.yaw < 0) aircraft.yaw += Math.PI * 2;

    if (aircraft.stalling) {
      aircraft.pitch = clamp(aircraft.pitch - 0.68 * dt, -0.75, FLIGHT_LIMITS.maxPitchRad);
      aircraft.roll = clamp(aircraft.roll + Math.sin(elapsed * 13) * 0.52 * dt, -FLIGHT_LIMITS.maxRollRad, FLIGHT_LIMITS.maxRollRad);
      aircraft.shake = Math.min(1, aircraft.shake + 2.4 * dt);
    }

    if (aircraft.overspeed) {
      aircraft.shake = Math.min(1, aircraft.shake + 1.8 * dt);
      applyHullDamage(aircraft, 4.5 * dt, 'AIRFRAME OVERSPEED FAILURE');
      if (aircraft.crashed) return { event: 'crash', reason: aircraft.failReason };
    }

    const effThrottle = aircraft.fuel > 0 ? aircraft.throttle : 0;
    const targetSpeedKt = aircraft.fuel > 0 ? 38 + effThrottle * 95 : 22;
    const thrustAccel = (targetSpeedKt - aircraft.speedKt) * (aircraft.fuel > 0 ? 0.65 : 0.25);
    const climbEnergy = -FLIGHT_LIMITS.gravityMps2 * Math.sin(aircraft.pitch) * 2.15;
    const bankDrag = -Math.pow(Math.sin(aircraft.roll), 2) * 12.5;
    const brakeDrag = aircraft.braking ? -26 : 0;

    aircraft.speedKt = clamp(
      aircraft.speedKt + (thrustAccel + climbEnergy + bankDrag + brakeDrag) * dt,
      FLIGHT_LIMITS.minSpeedKt,
      FLIGHT_LIMITS.maxSpeedKt
    );

    const speedMps = aircraft.speedKt * KNOTS_TO_MPS;
    const basis = buildOrientationBasis(aircraft.yaw, aircraft.pitch, aircraft.roll);

    // Subtle sink when slow or stalling, smooth lift at cruise
    const liftDeficit = Math.max(0, (54 - aircraft.speedKt) * 0.26);
    aircraft.vx = basis.forward[0] * speedMps + gustX * 0.35;
    aircraft.vy = basis.forward[1] * speedMps - liftDeficit;
    aircraft.vz = basis.forward[2] * speedMps + gustZ * 0.35;
    aircraft.sinkRateMps = aircraft.vy;

    aircraft.x += aircraft.vx * dt;
    aircraft.y += aircraft.vy * dt;
    aircraft.z += aircraft.vz * dt;

    // Gentle turn-back guard past outer archipelago radius
    const radialDist = Math.hypot(aircraft.x, aircraft.z);
    if (radialDist > WORLD_RADIUS) {
      const toCenterYaw = Math.atan2(-aircraft.x, -aircraft.z);
      const diff = ((toCenterYaw - aircraft.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      aircraft.yaw += clamp(diff, -1, 1) * 0.8 * dt;
    }

    const terrainY = sampleTerrainHeight(world, aircraft.x, aircraft.z);
    const runwayEval = evaluateRunwayGeometry(world, aircraft.x, aircraft.z, aircraft.yaw);
    const surfaceY = runwayEval.onTarmac ? runwayEval.deckY : terrainY;
    aircraft.aglMeters = Math.max(0, aircraft.y - surfaceY);
    aircraft.gearWarning = aircraft.aglMeters < 24 && aircraft.vy < -4.5 && !runwayEval.onTarmac;

    if (aircraft.y - 2.4 <= surfaceY) {
      if (terrainY <= 0.15) {
        aircraft.y = 1.2;
        aircraft.crashed = true;
        aircraft.hull = 0;
        aircraft.failReason =
          aircraft.fuel <= 0 ? 'FUEL EXHAUSTED — DITCHED AT SEA' : 'WATER IMPACT — LOST AT SEA';
        return { event: 'crash', reason: aircraft.failReason };
      }

      if (runwayEval.onTarmac) {
        const sink = Math.abs(aircraft.sinkRateMps);
        const rollDeg = Math.abs((aircraft.roll * 180) / Math.PI);
        if (sink > 13.5 || rollDeg > 34 || runwayEval.headingErrorDeg > 48) {
          aircraft.crashed = true;
          aircraft.hull = 0;
          aircraft.failReason =
            aircraft.fuel <= 0 ? 'FUEL-OUT HARD LANDING' : 'HARD LANDING — GEAR COLLAPSE';
          return { event: 'crash', reason: aircraft.failReason };
        }
        const td = scoreTouchdown(aircraft, runwayEval);
        aircraft.lastTouchdownGrade = td;
        aircraft.onGround = true;
        aircraft.y = runwayEval.deckY + 2.4;
        aircraft.vy = 0;
        aircraft.touchdownRollTimer = 0;
        if (sink > 8.5) {
          applyHullDamage(aircraft, Math.round((sink - 7) * 4), 'HARD LANDING — GEAR COLLAPSE');
          if (aircraft.crashed) return { event: 'crash', reason: aircraft.failReason };
        }
        return { event: 'touchdown', touchdown: td };
      }

      aircraft.crashed = true;
      aircraft.hull = 0;
      aircraft.failReason =
        aircraft.fuel <= 0 ? 'FUEL-OUT FORCED LANDING' : 'TERRAIN IMPACT';
      return { event: 'crash', reason: aircraft.failReason };
    }
  }

  const propSpeed = aircraft.fuel > 0 ? 16 + aircraft.throttle * 34 : 4 + aircraft.speedKt * 0.08;
  aircraft.propPhase = (aircraft.propPhase + propSpeed * dt) % (Math.PI * 2);
  aircraft.shake = Math.max(0, aircraft.shake - 3.0 * dt);
  if (aircraft.refuelNoticeTimer > 0) {
    aircraft.refuelNoticeTimer = Math.max(0, aircraft.refuelNoticeTimer - dt);
  }
  return null;
}
