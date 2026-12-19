import { buildOrientationBasis } from './aircraft.js';

/**
 * Apply deterministic ?shot= scene configurations for cover, title, win, and loss screenshots.
 */
export function applyDeterministicShotState(shotName, world, aircraft, missions, camera) {
  if (!shotName) return null;

  if (shotName === 'cover') {
    const ring = missions.rings[2];
    missions.rings[0].cleared = true;
    missions.rings[1].cleared = true;
    missions.nextRingIndex = 2;
    missions.ringsScore = 700;
    missions.totalScore = 1250;
    missions.elapsedTime = 46;

    // Position aircraft past Ring 2, banked slightly toward gold Ring 3 ahead
    aircraft.x = ring.x - 62;
    aircraft.y = ring.y + 14;
    aircraft.z = ring.z - 285;
    const dx = ring.x - aircraft.x;
    const dy = ring.y - aircraft.y;
    const dz = ring.z - aircraft.z;
    aircraft.yaw = Math.atan2(dx, dz) - 0.05;
    aircraft.pitch = Math.atan2(dy, Math.hypot(dx, dz)) + 0.015;
    aircraft.roll = 0.22; // slight bank toward next ring
    aircraft.speedKt = 108;
    aircraft.throttle = 0.78;
    aircraft.fuel = 76;
    aircraft.hull = 94;
    aircraft.propPhase = 0.55;
    aircraft.aglMeters = aircraft.y;

    const basis = buildOrientationBasis(aircraft.yaw, aircraft.pitch * 0.55, aircraft.roll * 0.25);
    camera.mode = 'chase';
    camera.x = aircraft.x - basis.forward[0] * 30.8 + basis.up[0] * 6.5;
    camera.y = aircraft.y - basis.forward[1] * 30.8 + basis.up[1] * 6.5;
    camera.z = aircraft.z - basis.forward[2] * 30.8 + basis.up[2] * 6.5;
    const lx = aircraft.x + basis.forward[0] * 18 + basis.up[0] * 0.9;
    const ly = aircraft.y + basis.forward[1] * 18 + basis.up[1] * 0.9;
    const lz = aircraft.z + basis.forward[2] * 18 + basis.up[2] * 0.9;
    camera.yaw = Math.atan2(lx - camera.x, lz - camera.z);
    camera.pitch = Math.atan2(ly - camera.y, Math.hypot(lx - camera.x, lz - camera.z));
    camera.roll = aircraft.roll * 0.28;
    camera.fovDeg = 63;

    return { mode: 'playing', freeze: true };
  }

  if (shotName === 'title') {
    aircraft.x = -250;
    aircraft.y = 148;
    aircraft.z = -460;
    aircraft.yaw = 0.34;
    aircraft.pitch = 0.03;
    aircraft.roll = -0.14;
    aircraft.speedKt = 104;
    aircraft.throttle = 0.72;
    aircraft.propPhase = 0.9;

    const basis = buildOrientationBasis(aircraft.yaw, aircraft.pitch * 0.5, aircraft.roll * 0.2);
    camera.mode = 'chase';
    camera.x = aircraft.x - basis.forward[0] * 32 + basis.up[0] * 7.2;
    camera.y = aircraft.y - basis.forward[1] * 32 + basis.up[1] * 7.2;
    camera.z = aircraft.z - basis.forward[2] * 32 + basis.up[2] * 7.2;
    const lx = aircraft.x + basis.forward[0] * 20;
    const ly = aircraft.y + basis.forward[1] * 20 + 2.5;
    const lz = aircraft.z + basis.forward[2] * 20;
    camera.yaw = Math.atan2(lx - camera.x, lz - camera.z);
    camera.pitch = Math.atan2(ly - camera.y, Math.hypot(lx - camera.x, lz - camera.z));
    camera.roll = -0.04;
    camera.fovDeg = 62;

    return { mode: 'title', freeze: true };
  }

  if (shotName === 'win') {
    const rw = world.runway;
    aircraft.x = rw.cx + Math.sin(rw.yaw) * 40;
    aircraft.y = rw.deckY + 2.4;
    aircraft.z = rw.cz + Math.cos(rw.yaw) * 40;
    aircraft.yaw = rw.yaw;
    aircraft.pitch = 0.01;
    aircraft.roll = 0;
    aircraft.speedKt = 14;
    aircraft.throttle = 0.12;
    aircraft.fuel = 68;
    aircraft.hull = 92;
    aircraft.onGround = true;

    missions.rings.forEach((r) => {
      r.cleared = true;
    });
    missions.activeIndex = 2;
    missions.ringsScore = 1750;
    missions.harbourDrop.dropped = true;
    missions.harbourDrop.gradeLabel = 'BULLSEYE';
    missions.harbourDrop.score = 850;
    missions.landing.grade = 'S';
    missions.landing.score = 920;
    missions.landing.completed = true;
    missions.elapsedTime = 114;
    missions.fuelBonus = 408;
    missions.timeBonus = 504;
    missions.totalScore = 4432;
    missions.stars = 3;
    missions.winTriggered = true;

    camera.mode = 'chase';
    // Frame entire aircraft cleanly in left half on tarmac runway with centreline visible
    camera.x = aircraft.x - Math.sin(rw.yaw - 0.44) * 34 + Math.cos(rw.yaw) * 6;
    camera.y = aircraft.y + 7.4;
    camera.z = aircraft.z - Math.cos(rw.yaw - 0.44) * 34 - Math.sin(rw.yaw) * 6;
    const lookX = aircraft.x + Math.cos(rw.yaw) * 6.5 + Math.sin(rw.yaw) * 16;
    const lookZ = aircraft.z - Math.sin(rw.yaw) * 6.5 + Math.cos(rw.yaw) * 16;
    camera.yaw = Math.atan2(lookX - camera.x, lookZ - camera.z);
    camera.pitch = -0.1;
    camera.roll = 0;
    camera.fovDeg = 60;

    return { mode: 'win', freeze: true };
  }

  if (shotName === 'loss') {
    const lh = world.lighthouse || { x: -410, z: 265 };
    aircraft.x = lh.x + 150;
    aircraft.y = 1.4;
    aircraft.z = lh.z - 220;
    aircraft.yaw = 0.55;
    aircraft.pitch = -0.06;
    aircraft.roll = 0.22;
    aircraft.speedKt = 0;
    aircraft.throttle = 0;
    aircraft.fuel = 0;
    aircraft.hull = 0;
    aircraft.crashed = true;
    aircraft.failReason = 'FUEL EXHAUSTED — DITCHED AT SEA';

    missions.activeIndex = 1;
    missions.rings.forEach((r) => {
      r.cleared = true;
    });
    missions.ringsScore = 1400;
    missions.totalScore = 1400;
    missions.elapsedTime = 148;

    camera.mode = 'chase';
    // Frame entire ditched aircraft cleanly in left half against Lighthouse Point
    camera.x = aircraft.x - Math.sin(aircraft.yaw + 0.32) * 33 + Math.cos(aircraft.yaw) * 5.5;
    camera.y = 8.4;
    camera.z = aircraft.z - Math.cos(aircraft.yaw + 0.32) * 33 - Math.sin(aircraft.yaw) * 5.5;
    const lookX = aircraft.x + Math.cos(aircraft.yaw) * 5.2;
    const lookZ = aircraft.z - Math.sin(aircraft.yaw) * 5.2;
    camera.yaw = Math.atan2(lookX - camera.x, lookZ - camera.z);
    camera.pitch = -0.11;
    camera.roll = 0.04;
    camera.fovDeg = 60;

    return { mode: 'loss', freeze: true };
  }

  return null;
}
