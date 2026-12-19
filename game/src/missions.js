import { createSeededRng, randomRange } from './random.js';

/**
 * Create the 3-mission sortie chain across the archipelago:
 * M1: Ring Courier Run, M2: Harbour Drop, M3: Runway Landing.
 */
export function createSortieMissions(world, seedInput) {
  const rng = createSeededRng(Number(seedInput) + 97);
  const lh = world.lighthouse || { x: -410, y: 50, z: 265 };
  const hd = world.harbourDrop || { x: 400, y: 8, z: 270, radius: 56 };
  const rw = world.runway;

  const ringSpecs = [
    {
      x: -245 + randomRange(rng, -20, 20),
      y: 126 + randomRange(rng, -6, 8),
      z: -560 + randomRange(rng, -20, 20),
      yaw: 0.24,
      radius: 34,
    },
    {
      x: -175 + randomRange(rng, -22, 22),
      y: 118 + randomRange(rng, -6, 8),
      z: -210 + randomRange(rng, -20, 20),
      yaw: 0.14,
      radius: 31,
    },
    {
      x: -60 + randomRange(rng, -18, 18),
      y: 114 + randomRange(rng, -6, 6),
      z: 145 + randomRange(rng, -18, 18),
      yaw: 0.08,
      radius: 29,
    },
    {
      x: lh.x + 175 + randomRange(rng, -18, 18),
      y: 96 + randomRange(rng, -6, 6),
      z: lh.z + 250 + randomRange(rng, -20, 20),
      yaw: 0.72,
      radius: 27,
    },
    {
      x: 110 + randomRange(rng, -20, 20),
      y: 90 + randomRange(rng, -5, 5),
      z: 515 + randomRange(rng, -20, 20),
      yaw: 1.18,
      radius: 25,
    },
  ];

  const rings = ringSpecs.map((r, index) => ({
    index,
    x: r.x,
    y: r.y,
    z: r.z,
    yaw: r.yaw,
    radius: r.radius,
    cleared: false,
    clipped: false,
  }));

  return {
    activeIndex: 0, // 0 = M1 Rings, 1 = M2 Harbour Drop, 2 = M3 Runway Landing
    rings,
    nextRingIndex: 0,
    ringsScore: 0,
    ringsClipped: 0,
    harbourDrop: {
      x: hd.x,
      y: hd.y,
      z: hd.z,
      radius: hd.radius,
      dropped: false,
      parcel: null,
      accuracyDist: null,
      gradeLabel: '',
      score: 0,
    },
    landing: {
      x: rw.cx - Math.sin(rw.yaw) * 120,
      y: rw.deckY + 26,
      z: rw.cz - Math.cos(rw.yaw) * 120,
      runwayX: rw.cx,
      runwayZ: rw.cz,
      grade: '',
      score: 0,
      completed: false,
    },
    elapsedTime: 0,
    fuelBonus: 0,
    timeBonus: 0,
    totalScore: 0,
    stars: 0,
    bannerText: '',
    bannerTimer: 0,
    winTriggered: false,
  };
}

/**
 * Return difficulty scaling parameters for the active mission stage.
 */
export function getActiveDifficulty(missions) {
  if (missions.activeIndex === 0) return { windScale: 0.9, label: 'LIGHT WIND' };
  if (missions.activeIndex === 1) return { windScale: 1.25, label: 'MODERATE CROSSWIND' };
  return { windScale: 1.65, label: 'GUSTY APPROACH' };
}

/**
 * Return the world-space target coordinates and label for HUD guidance.
 */
export function getCurrentTarget(missions) {
  if (missions.activeIndex === 0) {
    const ring = missions.rings[missions.nextRingIndex] || missions.rings[missions.rings.length - 1];
    return {
      x: ring.x,
      y: ring.y,
      z: ring.z,
      kind: 'ring',
      title: `RING ${missions.nextRingIndex + 1}/${missions.rings.length}`,
      goal: `THREAD RING ${missions.nextRingIndex + 1} OF ${missions.rings.length}`,
    };
  }
  if (missions.activeIndex === 1) {
    return {
      x: missions.harbourDrop.x,
      y: missions.harbourDrop.y + 45,
      z: missions.harbourDrop.z,
      kind: 'drop',
      title: 'PORT CORAL DROP',
      goal: 'RELEASE PARCEL [X / CLICK] OVER ZONE',
    };
  }
  return {
    x: missions.landing.runwayX,
    y: missions.landing.y,
    z: missions.landing.runwayZ,
    kind: 'runway',
    title: 'SUNHAVEN STRIP',
    goal: 'TOUCH DOWN & BRAKE ON TARMAC',
  };
}

/**
 * Release the courier parcel during Mission 2 Harbour Drop.
 */
export function releaseCourierParcel(missions, aircraft) {
  if (missions.activeIndex !== 1) return false;
  const hd = missions.harbourDrop;
  if (hd.parcel && hd.parcel.active) return false;

  hd.parcel = {
    active: true,
    x: aircraft.x,
    y: aircraft.y - 3,
    z: aircraft.z,
    vx: aircraft.vx * 0.45,
    vy: Math.min(-6, aircraft.vy - 4),
    vz: aircraft.vz * 0.45,
    landed: false,
  };
  return true;
}

/**
 * Update mission objectives, ring clearances, parcel trajectory, and final landing completion.
 */
export function updateSortieMissions(missions, aircraft, world, touchEvent, dt) {
  if (missions.winTriggered || aircraft.crashed) return null;
  missions.elapsedTime += dt;
  if (missions.bannerTimer > 0) {
    missions.bannerTimer = Math.max(0, missions.bannerTimer - dt);
  }

  // Mission 1: Ring Courier Run
  if (missions.activeIndex === 0) {
    const ring = missions.rings[missions.nextRingIndex];
    if (ring) {
      const dx = aircraft.x - ring.x;
      const dy = aircraft.y - ring.y;
      const dz = aircraft.z - ring.z;
      const planeForwardX = Math.sin(ring.yaw);
      const planeForwardZ = Math.cos(ring.yaw);
      const axialDist = Math.abs(dx * planeForwardX + dz * planeForwardZ);
      const radialDist = Math.hypot(dx - axialDist * planeForwardX * 0, dy, dz);
      const fullDist = Math.hypot(dx, dy, dz);

      if (fullDist <= ring.radius * 1.24 || (axialDist < 16 && radialDist <= ring.radius * 1.22)) {
        ring.cleared = true;
        const cleanPass = fullDist <= ring.radius * 0.92;
        if (cleanPass) {
          missions.ringsScore += 350;
          missions.totalScore += 350;
          missions.bannerText = `RING ${ring.index + 1} CLEAN +350`;
        } else {
          ring.clipped = true;
          missions.ringsClipped += 1;
          missions.ringsScore += 175;
          missions.totalScore += 175;
          aircraft.hull = Math.max(1, aircraft.hull - 8);
          aircraft.shake = Math.min(1, aircraft.shake + 0.5);
          missions.bannerText = `RING CLIPPED -8% HULL +175`;
        }
        missions.bannerTimer = 2.2;
        missions.nextRingIndex += 1;

        if (missions.nextRingIndex >= missions.rings.length) {
          missions.activeIndex = 1;
          missions.bannerText = 'M2 HARBOUR DROP — FLY TO PORT CORAL';
          missions.bannerTimer = 3.2;
          return { event: 'mission_advance', stage: 1, cleanPass };
        }
        return { event: 'ring_cleared', cleanPass, index: ring.index };
      }
    }
  }

  // Mission 2: Harbour Parcel Drop
  if (missions.activeIndex === 1) {
    const hd = missions.harbourDrop;
    if (hd.parcel && hd.parcel.active) {
      const p = hd.parcel;
      p.vy = Math.max(-18, p.vy - 9.2 * dt);
      p.vx = p.vx * Math.exp(-1.2 * dt) + aircraft.windOffsetX * 0.25 * dt;
      p.vz = p.vz * Math.exp(-1.2 * dt) + aircraft.windOffsetZ * 0.25 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.y <= hd.y) {
        p.y = hd.y;
        p.active = false;
        p.landed = true;
        const dist = Math.hypot(p.x - hd.x, p.z - hd.z);
        hd.accuracyDist = Math.round(dist);
        if (dist <= 32) {
          hd.gradeLabel = 'BULLSEYE';
          hd.score = 850;
        } else if (dist <= 65) {
          hd.gradeLabel = 'ON TARGET';
          hd.score = 550;
        } else if (dist <= 115) {
          hd.gradeLabel = 'WIDE DROP';
          hd.score = 300;
        } else {
          // Missed island zone completely — allow re-drop!
          hd.gradeLabel = 'MISSED — RETRY DROP';
          missions.bannerText = 'PARCEL MISSED ZONE — LINE UP & DROP AGAIN';
          missions.bannerTimer = 2.6;
          return { event: 'drop_missed', dist };
        }
        hd.dropped = true;
        missions.totalScore += hd.score;
        missions.activeIndex = 2;
        missions.bannerText = `${hd.gradeLabel} (${hd.accuracyDist}m) +${hd.score} · LAND AT SUNHAVEN`;
        missions.bannerTimer = 3.4;
        return { event: 'drop_scored', score: hd.score, grade: hd.gradeLabel };
      }
    }
  }

  // Mission 3: Runway Landing
  if (missions.activeIndex === 2) {
    if (touchEvent && touchEvent.event === 'touchdown') {
      missions.landing.grade = touchEvent.touchdown.grade;
      missions.landing.score = touchEvent.touchdown.points;
      missions.bannerText = `TOUCHDOWN GRADE ${touchEvent.touchdown.grade} — BRAKE TO STOP`;
      missions.bannerTimer = 2.5;
    }

    if (aircraft.onGround && (aircraft.speedKt <= 42 || aircraft.touchdownRollTimer >= 0.65)) {
      if (!missions.landing.grade && aircraft.lastTouchdownGrade) {
        missions.landing.grade = aircraft.lastTouchdownGrade.grade;
        missions.landing.score = aircraft.lastTouchdownGrade.points;
      } else if (!missions.landing.grade) {
        missions.landing.grade = 'A';
        missions.landing.score = 780;
      }
      finalizeSortieVictory(missions, aircraft);
      return { event: 'sortie_win' };
    }
  }

  return null;
}

/**
 * Compute final fuel/time bonuses, total score, and star rating on safe landing.
 */
export function finalizeSortieVictory(missions, aircraft) {
  missions.landing.completed = true;
  missions.winTriggered = true;
  missions.fuelBonus = Math.round(aircraft.fuel * 6);
  missions.timeBonus = Math.max(0, Math.round((240 - missions.elapsedTime) * 4));
  missions.totalScore =
    missions.ringsScore +
    missions.harbourDrop.score +
    missions.landing.score +
    missions.fuelBonus +
    missions.timeBonus;

  if (missions.totalScore >= 2650) missions.stars = 3;
  else if (missions.totalScore >= 1850) missions.stars = 2;
  else missions.stars = 1;
}
