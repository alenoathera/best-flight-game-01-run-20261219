import { PALETTE } from './config.js';
import { createSeededRng, randomChoice, randomInt, randomRange } from './random.js';

function createPolygonPoints(rng, cx, cz, baseRadius, vertexCount, irregularity, stretchX = 1, stretchZ = 1, rot = 0) {
  const pts = [];
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  for (let i = 0; i < vertexCount; i++) {
    const a = (i / vertexCount) * Math.PI * 2;
    const r = baseRadius * (1 + randomRange(rng, -irregularity, irregularity));
    const lx = Math.cos(a) * r * stretchX;
    const lz = Math.sin(a) * r * stretchZ;
    pts.push({
      x: cx + lx * cosR - lz * sinR,
      z: cz + lx * sinR + lz * cosR,
    });
  }
  return pts;
}

function scalePolygon(pts, cx, cz, factor) {
  return pts.map((p) => ({
    x: cx + (p.x - cx) * factor,
    z: cz + (p.z - cz) * factor,
  }));
}

function pointInPolygon(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x;
    const zi = pts[i].z;
    const xj = pts[j].x;
    const zj = pts[j].z;
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function addFanCap(polys, pts, y, color, tag, layer, unlit = false) {
  const n = pts.length;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    cx += pts[i].x;
    cz += pts[i].z;
  }
  cx /= n;
  cz /= n;
  const center = [cx, y, cz];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    polys.push({
      verts: [center, [a.x, y, a.z], [b.x, y, b.z]],
      color,
      shade: 1.0,
      tag,
      layer,
      unlit,
      doubleSided: true,
    });
  }
}

function addPrismPolygons(polys, pts, baseY, topY, topColor, sideColor, tag = 'terrain', layer = 2) {
  const n = pts.length;
  addFanCap(polys, pts, topY, topColor, tag, layer, false);
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    polys.push({
      verts: [
        [a.x, baseY, a.z],
        [b.x, baseY, b.z],
        [b.x, topY, b.z],
        [a.x, topY, a.z],
      ],
      color: sideColor,
      shade: 0.9,
      tag,
      layer,
      doubleSided: true,
    });
  }
}

function addConeHill(polys, cx, cz, radius, baseY, peakY, sides, color, tag = 'terrain') {
  const ring = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    ring.push([cx + Math.cos(a) * radius, baseY, cz + Math.sin(a) * radius]);
  }
  const apex = [cx, peakY, cz];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    polys.push({
      verts: [ring[i], ring[next], apex],
      color,
      shade: 1.0,
      tag,
      doubleSided: false,
    });
  }
}

function addPineTree(polys, x, baseY, z, height) {
  const trunkW = height * 0.1;
  const trunkH = height * 0.25;
  addPrismPolygons(
    polys,
    [
      { x: x - trunkW, z: z - trunkW },
      { x: x + trunkW, z: z - trunkW },
      { x: x + trunkW, z: z + trunkW },
      { x: x - trunkW, z: z + trunkW },
    ],
    baseY,
    baseY + trunkH,
    PALETTE.trunk,
    PALETTE.trunk,
    'prop'
  );
  addConeHill(polys, x, z, height * 0.34, baseY + trunkH * 0.85, baseY + height * 0.72, 5, PALETTE.pineDark, 'prop');
  addConeHill(polys, x, z, height * 0.26, baseY + height * 0.48, baseY + height, 5, PALETTE.pineBright, 'prop');
}

function addHouse(polys, x, baseY, z, w, d, h, wallHex, roofHex, rot) {
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const hw = w * 0.5;
  const hd = d * 0.5;
  const corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ].map(([lx, lz]) => ({
    x: x + lx * cosR - lz * sinR,
    z: z + lx * sinR + lz * cosR,
  }));
  const wallRgb = hexToRgb(wallHex);
  const roofRgb = hexToRgb(roofHex);
  addPrismPolygons(polys, corners, baseY, baseY + h, wallRgb, wallRgb, 'building');

  const ridgeA = [x - hw * 0.9 * cosR, baseY + h + h * 0.45, z - hw * 0.9 * sinR];
  const ridgeB = [x + hw * 0.9 * cosR, baseY + h + h * 0.45, z + hw * 0.9 * sinR];
  const p0 = [corners[0].x, baseY + h, corners[0].z];
  const p1 = [corners[1].x, baseY + h, corners[1].z];
  const p2 = [corners[2].x, baseY + h, corners[2].z];
  const p3 = [corners[3].x, baseY + h, corners[3].z];

  polys.push({ verts: [p0, p1, ridgeB, ridgeA], color: roofRgb, shade: 1.0, tag: 'building', doubleSided: false });
  polys.push({ verts: [p2, p3, ridgeA, ridgeB], color: roofRgb, shade: 1.0, tag: 'building', doubleSided: false });
  polys.push({ verts: [p3, p0, ridgeA], color: wallRgb, shade: 0.9, tag: 'building', doubleSided: false });
  polys.push({ verts: [p1, p2, ridgeB], color: wallRgb, shade: 0.9, tag: 'building', doubleSided: false });
}

function addStripedLighthouse(polys, x, baseY, z) {
  const tiers = [
    { r0: 9.5, r1: 8.2, y0: 0, y1: 10, color: [242, 240, 234] },
    { r0: 8.2, r1: 7.0, y0: 10, y1: 20, color: [212, 62, 46] },
    { r0: 7.0, r1: 5.8, y0: 20, y1: 30, color: [242, 240, 234] },
    { r0: 5.8, r1: 4.8, y0: 30, y1: 40, color: [212, 62, 46] },
    { r0: 5.6, r1: 5.6, y0: 40, y1: 44.5, color: [255, 224, 128] },
  ];
  const sides = 8;
  for (const tier of tiers) {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      polys.push({
        verts: [
          [x + Math.cos(a0) * tier.r0, baseY + tier.y0, z + Math.sin(a0) * tier.r0],
          [x + Math.cos(a1) * tier.r0, baseY + tier.y0, z + Math.sin(a1) * tier.r0],
          [x + Math.cos(a1) * tier.r1, baseY + tier.y1, z + Math.sin(a1) * tier.r1],
          [x + Math.cos(a0) * tier.r1, baseY + tier.y1, z + Math.sin(a0) * tier.r1],
        ],
        color: tier.color,
        shade: tier.y0 === 40 ? 1.35 : 1.0,
        tag: 'lighthouse',
        unlit: tier.y0 === 40,
        doubleSided: false,
      });
    }
  }
  addConeHill(polys, x, z, 6.4, baseY + 44.5, baseY + 51, 8, [34, 42, 54], 'lighthouse');
}

function buildRunwayGeometry(polys, runway) {
  const { cx, cz, yaw, length, width, deckY } = runway;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const toWorld = (lx, ly, lz) => [
    cx + lx * cosY + lz * sinY,
    deckY + ly,
    cz - lx * sinY + lz * cosY,
  ];
  const hl = length * 0.5;
  const hw = width * 0.5;

  // Tarmac deck
  polys.push({
    verts: [
      toWorld(-hw, 0.25, -hl),
      toWorld(hw, 0.25, -hl),
      toWorld(hw, 0.25, hl),
      toWorld(-hw, 0.25, hl),
    ],
    color: PALETTE.tarmac,
    shade: 1.0,
    tag: 'runway',
    layer: 3,
    doubleSided: true,
  });

  // Threshold zebra bars at both ends
  for (const endSign of [-1, 1]) {
    const z0 = endSign * (hl - 28);
    const z1 = endSign * (hl - 6);
    for (let s = -2; s <= 2; s++) {
      const sx = s * 5.2;
      polys.push({
        verts: [
          toWorld(sx - 1.5, 0.42, Math.min(z0, z1)),
          toWorld(sx + 1.5, 0.42, Math.min(z0, z1)),
          toWorld(sx + 1.5, 0.42, Math.max(z0, z1)),
          toWorld(sx - 1.5, 0.42, Math.max(z0, z1)),
        ],
        color: PALETTE.tarmacStripe,
        shade: 1.05,
        tag: 'runway',
        layer: 3,
        unlit: true,
        doubleSided: true,
      });
    }
  }

  // Centreline dashes
  for (let z = -hl + 42; z <= hl - 42; z += 36) {
    polys.push({
      verts: [
        toWorld(-1.1, 0.42, z),
        toWorld(1.1, 0.42, z),
        toWorld(1.1, 0.42, z + 18),
        toWorld(-1.1, 0.42, z + 18),
      ],
      color: PALETTE.tarmacStripe,
      shade: 1.05,
      tag: 'runway',
      layer: 3,
      unlit: true,
      doubleSided: true,
    });
  }

  // Runway edge light posts
  const lights = [];
  for (let z = -hl + 12; z <= hl - 12; z += 58) {
    for (const side of [-1, 1]) {
      lights.push({
        pos: toWorld(side * (hw + 1.8), 1.4, z),
        color: z < -hl + 30 ? '#4ce08a' : z > hl - 30 ? '#ff5c4a' : '#ffc857',
      });
    }
  }

  // Small hangar beside apron
  addHouse(polys, cx + hw * 2.2 * cosY, deckY, cz - hw * 2.2 * sinY, 28, 34, 11, '#d8dee6', '#c75438', -yaw);
  return lights;
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Generate the complete seeded golden-hour archipelago world.
 */
export function createArchipelagoWorld(seedInput) {
  const rng = createSeededRng(seedInput);
  const staticPolys = [];
  const islands = [];

  const jitter = (amount) => randomRange(rng, -amount, amount);

  const runway = {
    cx: 135 + jitter(24),
    cz: 1180 + jitter(30),
    yaw: 0.16 + jitter(0.05),
    length: 510,
    width: 38,
    deckY: 6.5,
  };

  const islandSpecs = [
    {
      name: 'Sunhaven Strip',
      kind: 'runway',
      cx: runway.cx,
      cz: runway.cz,
      radius: 345,
      stretchX: 0.72,
      stretchZ: 1.15,
      rot: -runway.yaw,
      plateauY: runway.deckY,
      hills: [
        { dx: -115, dz: 75, r: 95, h: 42 },
        { dx: -100, dz: -110, r: 80, h: 34 },
      ],
      treeCount: 16,
    },
    {
      name: 'Lighthouse Point',
      kind: 'lighthouse',
      cx: -435 + jitter(25),
      cz: 265 + jitter(25),
      radius: 215,
      stretchX: 1.05,
      stretchZ: 0.85,
      rot: randomRange(rng, -0.4, 0.4),
      plateauY: 14,
      hills: [{ dx: -30, dz: 25, r: 85, h: 44 }],
      treeCount: 12,
    },
    {
      name: 'Port Coral',
      kind: 'harbour',
      cx: 450 + jitter(25),
      cz: 310 + jitter(25),
      radius: 265,
      stretchX: 1.15,
      stretchZ: 0.9,
      rot: randomRange(rng, -0.4, 0.4),
      plateauY: 7.5,
      hills: [{ dx: 78, dz: -42, r: 105, h: 52 }],
      treeCount: 15,
    },
    {
      name: 'Driftwood Cay',
      kind: 'outer',
      cx: -680 + jitter(40),
      cz: -460 + jitter(40),
      radius: 210,
      stretchX: 1.2,
      stretchZ: 0.8,
      rot: randomRange(rng, 0, Math.PI),
      plateauY: 8.5,
      hills: [{ dx: 0, dz: 10, r: 110, h: 56 }],
      treeCount: 14,
    },
    {
      name: 'Pine Atoll',
      kind: 'outer',
      cx: 810 + jitter(45),
      cz: -360 + jitter(45),
      radius: 235,
      stretchX: 0.95,
      stretchZ: 1.2,
      rot: randomRange(rng, 0, Math.PI),
      plateauY: 9.0,
      hills: [
        { dx: -25, dz: -25, r: 95, h: 48 },
        { dx: 45, dz: 55, r: 75, h: 36 },
      ],
      treeCount: 18,
    },
    {
      name: 'Twin Peaks',
      kind: 'outer',
      cx: -780 + jitter(45),
      cz: 1120 + jitter(45),
      radius: 270,
      stretchX: 1.1,
      stretchZ: 0.9,
      rot: randomRange(rng, 0, Math.PI),
      plateauY: 10.5,
      hills: [
        { dx: -55, dz: -20, r: 115, h: 86 },
        { dx: 65, dz: 40, r: 95, h: 68 },
      ],
      treeCount: 18,
    },
  ];

  let lighthouse = null;
  let harbourDrop = null;

  for (const spec of islandSpecs) {
    const sandPts = createPolygonPoints(
      rng,
      spec.cx,
      spec.cz,
      spec.radius,
      11,
      spec.kind === 'runway' ? 0.08 : 0.16,
      spec.stretchX,
      spec.stretchZ,
      spec.rot
    );
    const foamPts = scalePolygon(sandPts, spec.cx, spec.cz, 1.12);
    const greenPts = scalePolygon(sandPts, spec.cx, spec.cz, spec.kind === 'runway' ? 0.88 : 0.82);

    addFanCap(staticPolys, foamPts, 0.35, PALETTE.foam, 'foam', 0, true);
    addPrismPolygons(staticPolys, sandPts, -2.0, 2.8, PALETTE.sand, PALETTE.sand, 'sand', 1);
    addPrismPolygons(staticPolys, greenPts, 2.6, spec.plateauY, PALETTE.grassLight, PALETTE.grassDark, 'terrain', 2);

    const hills = [];
    for (const h of spec.hills) {
      const hx = spec.cx + h.dx;
      const hz = spec.cz + h.dz;
      const peakY = spec.plateauY + h.h;
      addConeHill(staticPolys, hx, hz, h.r, spec.plateauY - 0.5, peakY, 7, PALETTE.grassMid, 'terrain');
      hills.push({ cx: hx, cz: hz, radius: h.r, baseY: spec.plateauY, peakY });
    }

    // Place pine clusters avoiding runway/harbour clearings
    for (let i = 0; i < spec.treeCount; i++) {
      const tx = spec.cx + randomRange(rng, -spec.radius * 0.58, spec.radius * 0.58);
      const tz = spec.cz + randomRange(rng, -spec.radius * 0.58, spec.radius * 0.58);
      if (!pointInPolygon(tx, tz, greenPts)) continue;
      if (spec.kind === 'runway' && Math.abs(tx - runway.cx) < 70) continue;
      if (spec.kind === 'harbour' && Math.hypot(tx - (spec.cx - 45), tz - (spec.cz - 35)) < 85) continue;
      const ty = spec.plateauY;
      addPineTree(staticPolys, tx, ty, tz, randomRange(rng, 16, 28));
    }

    if (spec.kind === 'lighthouse') {
      const lx = spec.cx + 38;
      const lz = spec.cz - 18;
      addStripedLighthouse(staticPolys, lx, spec.plateauY, lz);
      lighthouse = { x: lx, y: spec.plateauY + 42, z: lz, angle: 0.4 };
    }

    if (spec.kind === 'harbour') {
      const dropX = spec.cx - 58;
      const dropZ = spec.cz - 36;
      harbourDrop = { x: dropX, y: spec.plateauY + 0.5, z: dropZ, radius: 56 };

      // Painted harbour town houses
      for (let h = 0; h < 13; h++) {
        const angle = (h / 13) * Math.PI * 2 + randomRange(rng, -0.15, 0.15);
        const dist = randomRange(rng, 58, 128);
        const hx = spec.cx + Math.cos(angle) * dist;
        const hz = spec.cz + Math.sin(angle) * dist;
        if (!pointInPolygon(hx, hz, greenPts)) continue;
        if (Math.hypot(hx - dropX, hz - dropZ) < 42) continue;
        addHouse(
          staticPolys,
          hx,
          spec.plateauY,
          hz,
          randomRange(rng, 14, 21),
          randomRange(rng, 12, 18),
          randomRange(rng, 8, 14),
          randomChoice(rng, PALETTE.houseWalls),
          randomChoice(rng, PALETTE.houseRoofs),
          randomRange(rng, 0, Math.PI)
        );
      }

      // Wooden pier extending into the bay
      staticPolys.push({
        verts: [
          [dropX - 18, 2.2, dropZ - 175],
          [dropX - 4, 2.2, dropZ - 175],
          [dropX - 4, 2.2, dropZ - 55],
          [dropX - 18, 2.2, dropZ - 55],
        ],
        color: PALETTE.trunk,
        shade: 1.0,
        tag: 'building',
        doubleSided: true,
      });

      // Drop zone target pad
      const padR = 26;
      staticPolys.push({
        verts: [
          [dropX - padR, spec.plateauY + 0.35, dropZ - padR],
          [dropX + padR, spec.plateauY + 0.35, dropZ - padR],
          [dropX + padR, spec.plateauY + 0.35, dropZ + padR],
          [dropX - padR, spec.plateauY + 0.35, dropZ + padR],
        ],
        color: [242, 178, 56],
        shade: 1.0,
        tag: 'dropzone',
        layer: 3,
        unlit: true,
        doubleSided: true,
      });
      staticPolys.push({
        verts: [
          [dropX - 14, spec.plateauY + 0.55, dropZ - 14],
          [dropX + 14, spec.plateauY + 0.55, dropZ - 14],
          [dropX + 14, spec.plateauY + 0.55, dropZ + 14],
          [dropX - 14, spec.plateauY + 0.55, dropZ + 14],
        ],
        color: [28, 38, 52],
        shade: 1.0,
        tag: 'dropzone',
        layer: 3,
        unlit: true,
        doubleSided: true,
      });
    }

    islands.push({
      name: spec.name,
      kind: spec.kind,
      cx: spec.cx,
      cz: spec.cz,
      radius: spec.radius * 1.25,
      sandPts,
      greenPts,
      plateauY: spec.plateauY,
      hills,
    });
  }

  const runwayLights = buildRunwayGeometry(staticPolys, runway);

  // Drifting low-poly cloud puffs
  const clouds = [];
  for (let i = 0; i < 18; i++) {
    clouds.push({
      x: randomRange(rng, -2000, 2000),
      y: randomRange(rng, 255, 430),
      z: randomRange(rng, -1700, 2300),
      scaleX: randomRange(rng, 68, 128),
      scaleY: randomRange(rng, 22, 40),
      scaleZ: randomRange(rng, 52, 95),
      driftSpeed: randomRange(rng, 4.5, 9.5),
    });
  }

  // Distant mountain horizon silhouettes (connected jagged ridge ring)
  const mountains = [];
  const mountainCount = 36;
  for (let i = 0; i < mountainCount; i++) {
    const a = (i / mountainCount) * Math.PI * 2 + randomRange(rng, -0.02, 0.02);
    const r = randomRange(rng, 3750, 4150);
    mountains.push({
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      width: randomRange(rng, 520, 820),
      height: randomRange(rng, 160, 380),
      angle: a,
    });
  }

  return {
    seed: seedInput,
    staticPolys,
    islands,
    runway,
    runwayLights,
    lighthouse,
    harbourDrop,
    clouds,
    mountains,
    sunDir: normalizeVec3([0.52, 0.25, 0.81]),
    windBase: { x: randomRange(rng, -5.5, 5.5), z: randomRange(rng, -4.0, 4.0) },
  };
}

export function normalizeVec3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

/**
 * Sample terrain height (meters above sea level) at world (x, z).
 */
export function sampleTerrainHeight(world, x, z) {
  let height = 0;
  for (const isl of world.islands) {
    if (Math.hypot(x - isl.cx, z - isl.cz) > isl.radius) continue;
    if (pointInPolygon(x, z, isl.greenPts)) {
      height = Math.max(height, isl.plateauY);
      for (const hill of isl.hills) {
        const d = Math.hypot(x - hill.cx, z - hill.cz);
        if (d < hill.radius) {
          const t = 1 - d / hill.radius;
          height = Math.max(height, hill.baseY + (hill.peakY - hill.baseY) * t);
        }
      }
    } else if (pointInPolygon(x, z, isl.sandPts)) {
      height = Math.max(height, 2.8);
    }
  }
  return height;
}

/**
 * Check whether (x, z) is on the Sunhaven tarmac runway and return alignment offsets.
 */
export function evaluateRunwayGeometry(world, x, z, yaw) {
  const rw = world.runway;
  const dx = x - rw.cx;
  const dz = z - rw.cz;
  const cosY = Math.cos(rw.yaw);
  const sinY = Math.sin(rw.yaw);
  const lateralOffset = dx * cosY - dz * sinY;
  const alongOffset = dx * sinY + dz * cosY;

  const onTarmac =
    Math.abs(lateralOffset) <= rw.width * 0.55 &&
    Math.abs(alongOffset) <= rw.length * 0.52;

  let headingDiff = ((yaw - rw.yaw) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  if (Math.abs(headingDiff) > Math.PI * 0.5) {
    headingDiff = ((yaw - (rw.yaw + Math.PI)) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  }

  return {
    onTarmac,
    lateralOffset,
    alongOffset,
    headingErrorDeg: Math.abs((headingDiff * 180) / Math.PI),
    deckY: rw.deckY + 0.3,
  };
}
