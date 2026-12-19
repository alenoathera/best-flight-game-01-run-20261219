import {
  FOG_END_DIST,
  FOG_START_DIST,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_RENDER_DIST,
  NEAR_CLIP_Z,
  PALETTE,
} from './config.js';
import { buildOrientationBasis, clamp } from './aircraft.js';
import { normalizeVec3 } from './world.js';

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixRgb(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function rgbCss(c, alpha = 1) {
  if (alpha >= 0.999) return `rgb(${c[0]},${c[1]},${c[2]})`;
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha.toFixed(3)})`;
}

/**
 * Create spring-damped chase camera state.
 */
export function createChaseCamera(aircraft) {
  return {
    x: aircraft.x - Math.sin(aircraft.yaw) * 31,
    y: aircraft.y + 6.8,
    z: aircraft.z - Math.cos(aircraft.yaw) * 31,
    yaw: aircraft.yaw,
    pitch: aircraft.pitch - 0.04,
    roll: aircraft.roll * 0.3,
    fovDeg: 62,
    mode: 'chase', // 'chase' | 'cockpit'
  };
}

/**
 * Update chase or cockpit camera smoothly without fighting the pilot.
 */
export function updateChaseCamera(camera, aircraft, dt) {
  const targetFov = clamp(59 + (aircraft.speedKt - 75) * 0.14, 57, 72);
  camera.fovDeg = lerp(camera.fovDeg, targetFov, 1 - Math.exp(-5 * dt));

  if (camera.mode === 'cockpit') {
    const basis = buildOrientationBasis(aircraft.yaw, aircraft.pitch, aircraft.roll);
    camera.x = aircraft.x + basis.forward[0] * 1.15 + basis.up[0] * 0.72;
    camera.y = aircraft.y + basis.forward[1] * 1.15 + basis.up[1] * 0.72;
    camera.z = aircraft.z + basis.forward[2] * 1.15 + basis.up[2] * 0.72;
    camera.yaw = aircraft.yaw;
    camera.pitch = aircraft.pitch;
    camera.roll = aircraft.roll;
    return;
  }

  const followBlend = 1 - Math.exp(-7.5 * dt);
  const basis = buildOrientationBasis(aircraft.yaw, aircraft.pitch * 0.55, aircraft.roll * 0.25);
  const distBack = 30.8;
  const heightAbove = 6.5;
  const desiredX = aircraft.x - basis.forward[0] * distBack + basis.up[0] * heightAbove;
  const desiredY = Math.max(4.5, aircraft.y - basis.forward[1] * distBack + basis.up[1] * heightAbove);
  const desiredZ = aircraft.z - basis.forward[2] * distBack + basis.up[2] * heightAbove;

  camera.x = lerp(camera.x, desiredX, followBlend);
  camera.y = lerp(camera.y, desiredY, followBlend);
  camera.z = lerp(camera.z, desiredZ, followBlend);

  const lookTargetX = aircraft.x + basis.forward[0] * 18 + basis.up[0] * 0.9;
  const lookTargetY = aircraft.y + basis.forward[1] * 18 + basis.up[1] * 0.9;
  const lookTargetZ = aircraft.z + basis.forward[2] * 18 + basis.up[2] * 0.9;

  const dx = lookTargetX - camera.x;
  const dy = lookTargetY - camera.y;
  const dz = lookTargetZ - camera.z;
  const horiz = Math.hypot(dx, dz) || 1;

  camera.yaw = Math.atan2(dx, dz);
  camera.pitch = Math.atan2(dy, horiz);
  camera.roll = lerp(camera.roll, aircraft.roll * 0.3, 1 - Math.exp(-6.5 * dt));
}

function clipPolygonToNearPlane(camVerts) {
  const out = [];
  for (let i = 0; i < camVerts.length; i++) {
    const cur = camVerts[i];
    const prev = camVerts[(i + camVerts.length - 1) % camVerts.length];
    const curIn = cur[2] >= NEAR_CLIP_Z;
    const prevIn = prev[2] >= NEAR_CLIP_Z;
    if (curIn !== prevIn) {
      const t = (NEAR_CLIP_Z - prev[2]) / (cur[2] - prev[2]);
      out.push([
        prev[0] + (cur[0] - prev[0]) * t,
        prev[1] + (cur[1] - prev[1]) * t,
        NEAR_CLIP_Z,
      ]);
    }
    if (curIn) out.push(cur);
  }
  return out;
}

function projectPoint(camPos, camBasis, focal, worldPt) {
  const d = sub3(worldPt, camPos);
  const cx = dot3(d, camBasis.right);
  const cy = dot3(d, camBasis.up);
  const cz = dot3(d, camBasis.forward);
  if (cz < NEAR_CLIP_Z) return null;
  return {
    sx: LOGICAL_WIDTH * 0.5 + (cx / cz) * focal,
    sy: LOGICAL_HEIGHT * 0.5 - (cy / cz) * focal,
    cz,
  };
}

function buildCourierLocalMesh(propPhase) {
  const polys = [];
  const ivory = [245, 237, 224];
  const ivoryShade = [214, 206, 194];
  const coral = [232, 90, 50];
  const navy = [31, 51, 77];
  const glass = [34, 66, 86];
  const glint = [208, 240, 255];
  const gearDark = [34, 39, 48];

  const box = (x0, x1, y0, y1, z0, z1, color, tag = 'aircraft') => {
    polys.push({ verts: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], color, tag });
    polys.push({ verts: [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], color, tag });
    polys.push({ verts: [[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]], color, tag });
    polys.push({ verts: [[x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z0]], color, tag });
    polys.push({ verts: [[x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0]], color, tag });
    polys.push({ verts: [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], color, tag });
  };

  // Main cabin & fuselage body
  box(-0.76, 0.76, -0.58, 0.74, -0.9, 2.25, ivory);
  // Coral livery stripe on flanks
  polys.push({ verts: [[-0.79, -0.1, -0.9], [-0.79, 0.14, -0.9], [-0.79, 0.18, 2.25], [-0.79, -0.06, 2.25]], color: coral, unlit: true });
  polys.push({ verts: [[0.79, -0.06, 2.25], [0.79, 0.18, 2.25], [0.79, 0.14, -0.9], [0.79, -0.1, -0.9]], color: coral, unlit: true });
  polys.push({ verts: [[-0.79, -0.22, -0.9], [-0.79, -0.1, -0.9], [-0.79, -0.06, 2.25], [-0.79, -0.18, 2.25]], color: navy, unlit: true });
  polys.push({ verts: [[0.79, -0.18, 2.25], [0.79, -0.06, 2.25], [0.79, -0.1, -0.9], [0.79, -0.22, -0.9]], color: navy, unlit: true });

  // Tapered nose cowling
  polys.push({ verts: [[-0.74, 0.62, 2.25], [0.74, 0.62, 2.25], [0.46, 0.34, 3.75], [-0.46, 0.34, 3.75]], color: coral });
  polys.push({ verts: [[-0.74, -0.54, 2.25], [-0.46, -0.34, 3.75], [0.46, -0.34, 3.75], [0.74, -0.54, 2.25]], color: ivoryShade });
  polys.push({ verts: [[-0.74, -0.54, 2.25], [-0.74, 0.62, 2.25], [-0.46, 0.34, 3.75], [-0.46, -0.34, 3.75]], color: coral });
  polys.push({ verts: [[0.46, -0.34, 3.75], [0.46, 0.34, 3.75], [0.74, 0.62, 2.25], [0.74, -0.54, 2.25]], color: coral });
  // Nose front plate + spinner
  polys.push({ verts: [[-0.46, -0.34, 3.75], [-0.46, 0.34, 3.75], [0.46, 0.34, 3.75], [0.46, -0.34, 3.75]], color: navy });
  polys.push({ verts: [[-0.22, 0.2, 3.75], [0.22, 0.2, 3.75], [0, 0, 4.35]], color: gearDark });
  polys.push({ verts: [[0.22, -0.2, 3.75], [-0.22, -0.2, 3.75], [0, 0, 4.35]], color: gearDark });

  // Tapered tailboom
  polys.push({ verts: [[-0.74, 0.68, -0.9], [0.74, 0.68, -0.9], [0.22, 0.42, -4.15], [-0.22, 0.42, -4.15]], color: ivory });
  polys.push({ verts: [[-0.74, -0.55, -0.9], [-0.22, -0.18, -4.15], [0.22, -0.18, -4.15], [0.74, -0.55, -0.9]], color: ivoryShade });
  polys.push({ verts: [[-0.74, -0.55, -0.9], [-0.74, 0.68, -0.9], [-0.22, 0.42, -4.15], [-0.22, -0.18, -4.15]], color: ivory });
  polys.push({ verts: [[0.22, -0.18, -4.15], [0.22, 0.42, -4.15], [0.74, 0.68, -0.9], [0.74, -0.55, -0.9]], color: ivory });

  // Canopy windshield + glint
  polys.push({ verts: [[-0.64, 0.7, 2.15], [0.64, 0.7, 2.15], [0.58, 1.1, 1.25], [-0.58, 1.1, 1.25]], color: glass, unlit: true });
  polys.push({ verts: [[-0.45, 0.76, 1.98], [-0.08, 0.76, 1.98], [0.06, 1.04, 1.38], [-0.32, 1.04, 1.38]], color: glint, unlit: true });
  polys.push({ verts: [[-0.64, 0.7, 2.15], [-0.58, 1.1, 1.25], [-0.62, 1.02, -0.25], [-0.72, 0.68, -0.25]], color: glass, unlit: true });
  polys.push({ verts: [[0.72, 0.68, -0.25], [0.62, 1.02, -0.25], [0.58, 1.1, 1.25], [0.64, 0.7, 2.15]], color: glass, unlit: true });

  // High main wing (left & right with coral wingtips)
  polys.push({ verts: [[-4.55, 1.14, 0.05], [4.55, 1.14, 0.05], [4.55, 1.14, 1.55], [-4.55, 1.14, 1.55]], color: ivory, doubleSided: true });
  polys.push({ verts: [[-5.75, 1.24, 0.22], [-4.55, 1.14, 0.05], [-4.55, 1.14, 1.55], [-5.75, 1.24, 1.35]], color: coral, doubleSided: true });
  polys.push({ verts: [[4.55, 1.14, 0.05], [5.75, 1.24, 0.22], [5.75, 1.24, 1.35], [4.55, 1.14, 1.55]], color: coral, doubleSided: true });
  // Wing trailing stripe
  polys.push({ verts: [[-4.45, 1.16, 0.05], [4.45, 1.16, 0.05], [4.45, 1.16, 0.28], [-4.45, 1.16, 0.28]], color: navy, doubleSided: true, unlit: true });

  // Wing struts
  polys.push({ verts: [[-0.72, -0.35, 0.85], [-0.72, -0.25, 0.95], [-2.7, 1.14, 0.95], [-2.7, 1.14, 0.82]], color: navy, doubleSided: true });
  polys.push({ verts: [[0.72, -0.35, 0.85], [0.72, -0.25, 0.95], [2.7, 1.14, 0.95], [2.7, 1.14, 0.82]], color: navy, doubleSided: true });

  // Horizontal tailplane + elevators
  polys.push({ verts: [[-2.05, 0.42, -4.15], [2.05, 0.42, -4.15], [1.75, 0.42, -3.15], [-1.75, 0.42, -3.15]], color: ivory, doubleSided: true });
  polys.push({ verts: [[-1.95, 0.44, -4.15], [1.95, 0.44, -4.15], [1.85, 0.44, -3.88], [-1.85, 0.44, -3.88]], color: coral, doubleSided: true, unlit: true });

  // Swept vertical fin
  polys.push({ verts: [[0, 0.38, -2.75], [0, 0.38, -4.2], [0, 1.92, -4.2], [0, 1.85, -3.45]], color: coral, doubleSided: true });
  polys.push({ verts: [[0, 1.28, -3.28], [0, 1.28, -4.2], [0, 1.92, -4.2], [0, 1.85, -3.45]], color: navy, doubleSided: true, unlit: true });

  // Landing gear struts + wheels
  box(-1.12, -0.98, -1.08, -0.32, 0.8, 1.05, gearDark);
  box(0.98, 1.12, -1.08, -0.32, 0.8, 1.05, gearDark);
  box(-1.26, -0.88, -1.38, -0.94, 0.56, 1.26, gearDark);
  box(0.88, 1.26, -1.38, -0.94, 0.56, 1.26, gearDark);
  box(-0.14, 0.14, -0.62, -0.22, -3.88, -3.55, gearDark);

  // Rotating propeller blades at z = 4.2
  const pr = 1.48;
  const bw = 0.14;
  for (let b = 0; b < 2; b++) {
    const a = propPhase + b * Math.PI;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const px = -dy * bw;
    const py = dx * bw;
    polys.push({
      verts: [
        [px, py, 4.22],
        [dx * pr + px * 0.6, dy * pr + py * 0.6, 4.22],
        [dx * pr - px * 0.6, dy * pr - py * 0.6, 4.22],
        [-px, -py, 4.22],
      ],
      color: [52, 58, 66],
      doubleSided: true,
      unlit: true,
    });
  }

  return polys;
}

function addRingPolygons(outPolys, ring, isActive, elapsed) {
  const segs = 12;
  const rOuter = ring.radius;
  const rInner = ring.radius - 3.6;
  const thickness = 3.2;
  const cosY = Math.cos(ring.yaw);
  const sinY = Math.sin(ring.yaw);

  let baseColor;
  if (ring.cleared) baseColor = PALETTE.greenRing;
  else if (isActive) baseColor = PALETTE.goldRing;
  else baseColor = [152, 168, 182];

  const alpha = ring.cleared ? 0.55 : isActive ? 0.96 : 0.42;

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const pt = (r, a, zOff) => {
      const lx = Math.cos(a) * r;
      const ly = Math.sin(a) * r;
      return [
        ring.x + lx * cosY + zOff * sinY,
        ring.y + ly,
        ring.z - lx * sinY + zOff * cosY,
      ];
    };
    const p0o = pt(rOuter, a0, -thickness);
    const p1o = pt(rOuter, a1, -thickness);
    const p1i = pt(rInner, a1, -thickness);
    const p0i = pt(rInner, a0, -thickness);

    const q0o = pt(rOuter, a0, thickness);
    const q1o = pt(rOuter, a1, thickness);
    const q1i = pt(rInner, a1, thickness);
    const q0i = pt(rInner, a0, thickness);

    outPolys.push({ verts: [p0o, p1o, p1i, p0i], color: baseColor, unlit: true, doubleSided: true, alpha });
    outPolys.push({ verts: [q0i, q1i, q1o, q0o], color: baseColor, unlit: true, doubleSided: true, alpha });
    outPolys.push({ verts: [p0o, q0o, q1o, p1o], color: baseColor, unlit: true, doubleSided: true, alpha });
    outPolys.push({ verts: [p0i, p1i, q1i, q0i], color: baseColor, unlit: true, doubleSided: true, alpha });
  }

  if (isActive) {
    const pulse = 0.22 + 0.08 * Math.sin(elapsed * 5);
    const bw = 5.5;
    // Tall golden beacon pillar above active ring
    outPolys.push({
      verts: [
        [ring.x - bw, ring.y + rOuter, ring.z],
        [ring.x + bw, ring.y + rOuter, ring.z],
        [ring.x + bw, ring.y + 420, ring.z],
        [ring.x - bw, ring.y + 420, ring.z],
      ],
      color: [255, 224, 112],
      unlit: true,
      doubleSided: true,
      alpha: pulse,
    });
    outPolys.push({
      verts: [
        [ring.x, ring.y + rOuter, ring.z - bw],
        [ring.x, ring.y + rOuter, ring.z + bw],
        [ring.x, ring.y + 420, ring.z + bw],
        [ring.x, ring.y + 420, ring.z - bw],
      ],
      color: [255, 224, 112],
      unlit: true,
      doubleSided: true,
      alpha: pulse,
    });
  }
}

function addCloudPolygons(outPolys, cloud) {
  const { x, y, z, scaleX, scaleY, scaleZ } = cloud;
  const lobes = [
    { dx: 0, dy: 0, dz: 0, sx: 1.0, sy: 1.0, sz: 1.0 },
    { dx: -scaleX * 0.34, dy: -scaleY * 0.12, dz: scaleZ * 0.14, sx: 0.65, sy: 0.72, sz: 0.7 },
    { dx: scaleX * 0.36, dy: -scaleY * 0.1, dz: -scaleZ * 0.12, sx: 0.62, sy: 0.68, sz: 0.68 },
  ];
  for (const lobe of lobes) {
    const cx = x + lobe.dx;
    const cy = y + lobe.dy;
    const cz = z + lobe.dz;
    const rx = scaleX * 0.48 * lobe.sx;
    const ry = scaleY * 0.55 * lobe.sy;
    const rz = scaleZ * 0.48 * lobe.sz;
    const top = [cx, cy + ry, cz];
    const bot = [cx, cy - ry * 0.45, cz];
    const ring = [
      [cx - rx, cy, cz - rz * 0.5],
      [cx, cy, cz - rz],
      [cx + rx, cy, cz - rz * 0.4],
      [cx + rx * 0.9, cy, cz + rz * 0.6],
      [cx, cy, cz + rz],
      [cx - rx * 0.85, cy, cz + rz * 0.55],
    ];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      outPolys.push({ verts: [a, b, top], color: PALETTE.cloudTop, doubleSided: true, layer: 4, unlit: true });
      outPolys.push({ verts: [b, a, bot], color: PALETTE.cloudBase, doubleSided: true, layer: 4, unlit: true });
    }
  }
}

function addParcelPolygons(outPolys, parcel) {
  const { x, y, z, active } = parcel;
  const s = 3.2;
  outPolys.push({
    verts: [[x - s, y, z - s], [x + s, y, z - s], [x + s, y, z + s], [x - s, y, z + s]],
    color: [242, 168, 56],
    unlit: true,
    doubleSided: true,
  });
  outPolys.push({
    verts: [[x - s, y - s * 1.4, z - s], [x + s, y - s * 1.4, z - s], [x + s, y, z - s], [x - s, y, z - s]],
    color: [198, 118, 42],
    doubleSided: true,
  });
  if (active) {
    const cw = 9.5;
    const cy = y + 11;
    outPolys.push({
      verts: [[x - cw, cy, z - cw], [x + cw, cy, z - cw], [x, cy + 5, z]],
      color: [250, 246, 238],
      doubleSided: true,
    });
    outPolys.push({
      verts: [[x + cw, cy, z - cw], [x + cw, cy, z + cw], [x, cy + 5, z]],
      color: [232, 90, 50],
      doubleSided: true,
    });
    outPolys.push({
      verts: [[x + cw, cy, z + cw], [x - cw, cy, z + cw], [x, cy + 5, z]],
      color: [250, 246, 238],
      doubleSided: true,
    });
    outPolys.push({
      verts: [[x - cw, cy, z + cw], [x - cw, cy, z - cw], [x, cy + 5, z]],
      color: [232, 90, 50],
      doubleSided: true,
    });
  }
}

function drawSkyAndSeaBackdrop(ctx, camera, camBasis, focal, world, elapsed) {
  ctx.save();
  ctx.translate(LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT * 0.5);
  ctx.rotate(-camera.roll);

  const horizonOffsetY = Math.tan(camera.pitch) * focal;
  const span = 1800;

  // Crisp banded golden-hour sky (high contrast + clean PNG compression)
  const skyBands = [
    { top: -span, bot: horizonOffsetY - 340, color: '#1d2c4f' },
    { top: horizonOffsetY - 340, bot: horizonOffsetY - 220, color: '#393862' },
    { top: horizonOffsetY - 220, bot: horizonOffsetY - 130, color: '#70476e' },
    { top: horizonOffsetY - 130, bot: horizonOffsetY - 68, color: '#b85f66' },
    { top: horizonOffsetY - 68, bot: horizonOffsetY - 26, color: '#e88754' },
    { top: horizonOffsetY - 26, bot: horizonOffsetY + 6, color: '#f7b96b' },
  ];
  for (const b of skyBands) {
    if (b.bot > b.top) {
      ctx.fillStyle = b.color;
      ctx.fillRect(-span, b.top, span * 2, b.bot - b.top + 1);
    }
  }

  // Sun disc & stylized concentric golden-hour halo rings
  const sunWorld = [
    camera.x + world.sunDir[0] * 3600,
    camera.y + world.sunDir[1] * 3600,
    camera.z + world.sunDir[2] * 3600,
  ];
  const dSun = sub3(sunWorld, [camera.x, camera.y, camera.z]);
  const czSun = dot3(dSun, camBasis.forward);
  if (czSun > 10) {
    const cxSun = dot3(dSun, camBasis.right);
    const cySun = dot3(dSun, camBasis.up);
    const sunSx = (cxSun / czSun) * focal;
    const sunSy = -(cySun / czSun) * focal;
    const cosR = Math.cos(camera.roll);
    const sinR = Math.sin(camera.roll);
    const rx = sunSx * cosR - sunSy * sinR;
    const ry = sunSx * sinR + sunSy * cosR;

    const haloRings = [
      { r: 195, color: 'rgba(255, 198, 108, 0.14)' },
      { r: 120, color: 'rgba(255, 214, 130, 0.24)' },
      { r: 66, color: 'rgba(255, 234, 170, 0.42)' },
      { r: 34, color: '#fff5cf' },
    ];
    for (const hr of haloRings) {
      ctx.fillStyle = hr.color;
      ctx.beginPath();
      ctx.arc(rx, ry, hr.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp banded teal sea below horizon
  const seaBands = [
    { top: horizonOffsetY, bot: horizonOffsetY + 24, color: '#2b868e' },
    { top: horizonOffsetY + 24, bot: horizonOffsetY + 85, color: '#177d8c' },
    { top: horizonOffsetY + 85, bot: horizonOffsetY + 210, color: '#116779' },
    { top: horizonOffsetY + 210, bot: span, color: '#0d4e5f' },
  ];
  for (const b of seaBands) {
    ctx.fillStyle = b.color;
    ctx.fillRect(-span, b.top, span * 2, b.bot - b.top + 1);
  }

  ctx.restore();

  // Sun reflection shimmer path on the sea
  const glintSteps = 10;
  for (let i = 0; i < glintSteps; i++) {
    const dist = 340 + i * 260;
    const wobble = Math.sin(elapsed * 2.4 + i * 1.7) * 16;
    const pt = projectPoint(
      [camera.x, camera.y, camera.z],
      camBasis,
      focal,
      [
        camera.x + world.sunDir[0] * dist + wobble,
        0.5,
        camera.z + world.sunDir[2] * dist,
      ]
    );
    if (!pt) continue;
    const w = 16 + i * 10;
    const h = 3 + i * 0.4;
    ctx.fillStyle = `rgba(255, 224, 148, ${(0.28 - i * 0.02).toFixed(2)})`;
    ctx.fillRect(pt.sx - w * 0.5, pt.sy - h * 0.5, w, h);
  }
}

function drawPolygonList(ctx, polys, camPos, camBasis, focal, sunDir) {
  const drawQueue = [];

  for (let idx = 0; idx < polys.length; idx++) {
    const poly = polys[idx];
    const verts = poly.verts;
    const n = verts.length;

    // Quick bounding distance check using vertex 0
    const d0 = sub3(verts[0], camPos);
    const approxDist = Math.hypot(d0[0], d0[1], d0[2]);
    if (approxDist > MAX_RENDER_DIST) continue;

    let normalDot = 1;
    if (!poly.doubleSided && n >= 3) {
      const e1 = sub3(verts[1], verts[0]);
      const e2 = sub3(verts[2], verts[0]);
      const normal = cross3(e1, e2);
      // Skip backface if facing away from camera
      if (dot3(normal, d0) >= 0) continue;
      const nLen = Math.hypot(normal[0], normal[1], normal[2]) || 1;
      normalDot = (normal[0] * sunDir[0] + normal[1] * sunDir[1] + normal[2] * sunDir[2]) / nLen;
    }

    const camVerts = [];
    let anyInFront = false;
    let sumZ = 0;
    for (let i = 0; i < n; i++) {
      const d = sub3(verts[i], camPos);
      const cx = dot3(d, camBasis.right);
      const cy = dot3(d, camBasis.up);
      const cz = dot3(d, camBasis.forward);
      if (cz >= NEAR_CLIP_Z) anyInFront = true;
      sumZ += cz;
      camVerts.push([cx, cy, cz]);
    }
    if (!anyInFront) continue;

    const clipped = clipPolygonToNearPlane(camVerts);
    if (clipped.length < 3) continue;

    const avgZ = sumZ / n;
    let shade = 1.0;
    if (!poly.unlit) {
      if (!poly.doubleSided && n >= 3) {
        shade = 0.64 + 0.42 * Math.max(0, normalDot);
      } else {
        const e1 = sub3(verts[1], verts[0]);
        const e2 = sub3(verts[2], verts[0]);
        const norm = normalizeVec3(cross3(e1, e2));
        shade = 0.68 + 0.36 * Math.abs(dot3(norm, sunDir));
      }
      shade *= poly.shade ?? 1.0;
    }

    const base = [
      clamp(Math.round(poly.color[0] * shade), 0, 255),
      clamp(Math.round(poly.color[1] * shade), 0, 255),
      clamp(Math.round(poly.color[2] * shade), 0, 255),
    ];

    const fogT = poly.noFog
      ? 0
      : clamp((avgZ - FOG_START_DIST) / (FOG_END_DIST - FOG_START_DIST), 0, 0.72);
    const finalRgb = fogT > 0.01 ? mixRgb(base, PALETTE.haze, fogT) : base;

    const pts2d = new Array(clipped.length);
    for (let i = 0; i < clipped.length; i++) {
      const c = clipped[i];
      pts2d[i] = [
        LOGICAL_WIDTH * 0.5 + (c[0] / c[2]) * focal,
        LOGICAL_HEIGHT * 0.5 - (c[1] / c[2]) * focal,
      ];
    }

    drawQueue.push({
      layer: poly.layer ?? 4,
      avgZ,
      pts2d,
      fillStyle: rgbCss(finalRgb, poly.alpha ?? 1),
      stroke: poly.stroke || null,
    });
  }

  drawQueue.sort((a, b) => a.layer - b.layer || b.avgZ - a.avgZ);

  for (let i = 0; i < drawQueue.length; i++) {
    const item = drawQueue[i];
    const pts = item.pts2d;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j++) {
      ctx.lineTo(pts[j][0], pts[j][1]);
    }
    ctx.closePath();
    ctx.fillStyle = item.fillStyle;
    ctx.fill();
    if (item.stroke) {
      ctx.strokeStyle = item.stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function drawLighthouseBeam(ctx, world, camPos, camBasis, focal, elapsed) {
  const lh = world.lighthouse;
  if (!lh) return;
  const angle = lh.angle + elapsed * 0.55;
  const len = 520;
  const spread = 0.16;
  const p0 = [lh.x, lh.y, lh.z];
  const p1 = [lh.x + Math.sin(angle - spread) * len, 14, lh.z + Math.cos(angle - spread) * len];
  const p2 = [lh.x + Math.sin(angle + spread) * len, 14, lh.z + Math.cos(angle + spread) * len];

  const s0 = projectPoint(camPos, camBasis, focal, p0);
  const s1 = projectPoint(camPos, camBasis, focal, p1);
  const s2 = projectPoint(camPos, camBasis, focal, p2);
  if (!s0 || !s1 || !s2) return;

  const grad = ctx.createLinearGradient(s0.sx, s0.sy, (s1.sx + s2.sx) * 0.5, (s1.sy + s2.sy) * 0.5);
  grad.addColorStop(0, 'rgba(255, 236, 152, 0.34)');
  grad.addColorStop(1, 'rgba(255, 224, 128, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(s0.sx, s0.sy);
  ctx.lineTo(s1.sx, s1.sy);
  ctx.lineTo(s2.sx, s2.sy);
  ctx.closePath();
  ctx.fill();
}

function drawAircraftNavLightsAndPropDisc(ctx, aircraft, camPos, camBasis, focal) {
  const basis = buildOrientationBasis(aircraft.yaw, aircraft.pitch, aircraft.roll);
  const toWorld = (lx, ly, lz) => [
    aircraft.x + basis.right[0] * lx + basis.up[0] * ly + basis.forward[0] * lz,
    aircraft.y + basis.right[1] * lx + basis.up[1] * ly + basis.forward[1] * lz,
    aircraft.z + basis.right[2] * lx + basis.up[2] * ly + basis.forward[2] * lz,
  ];

  // Prop blur disc
  const propCenter = projectPoint(camPos, camBasis, focal, toWorld(0, 0, 4.22));
  if (propCenter) {
    const r = (1.5 / propCenter.cz) * focal;
    ctx.fillStyle = 'rgba(235, 245, 255, 0.22)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(propCenter.sx, propCenter.sy, Math.max(2, r), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const lights = [
    { pt: toWorld(-5.82, 1.24, 0.8), color: '#ff3b30', glow: 'rgba(255, 59, 48, 0.36)' },
    { pt: toWorld(5.82, 1.24, 0.8), color: '#34e872', glow: 'rgba(52, 232, 114, 0.36)' },
    { pt: toWorld(0, 1.95, -4.15), color: '#ffffff', glow: 'rgba(255, 255, 255, 0.38)' },
  ];
  for (const light of lights) {
    const p = projectPoint(camPos, camBasis, focal, light.pt);
    if (!p) continue;
    const size = clamp((0.38 / p.cz) * focal, 2.5, 8.5);
    ctx.fillStyle = light.glow;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, size * 1.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = light.color;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, size * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCockpitFrameOverlay(ctx, aircraft) {
  ctx.save();
  // Glare-shield coaming at bottom
  ctx.fillStyle = '#151d29';
  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT - 125);
  ctx.quadraticCurveTo(LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT - 185, LOGICAL_WIDTH, LOGICAL_HEIGHT - 125);
  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Windshield corner struts
  ctx.strokeStyle = '#1c2636';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(190, LOGICAL_HEIGHT - 135);
  ctx.lineTo(125, 0);
  ctx.moveTo(LOGICAL_WIDTH - 190, LOGICAL_HEIGHT - 135);
  ctx.lineTo(LOGICAL_WIDTH - 125, 0);
  ctx.stroke();

  // Subtle prop disc shimmer in centre nose
  const spinAlpha = 0.08 + 0.06 * Math.sin(aircraft.propPhase * 2);
  ctx.fillStyle = `rgba(220, 236, 255, ${spinAlpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT - 75, 220, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Render the entire 3D golden-hour archipelago, rings, aircraft, and atmospheric effects.
 */
export function renderFlightScene(ctx, world, aircraft, missions, camera, elapsed) {
  const focal = (LOGICAL_WIDTH * 0.5) / Math.tan((camera.fovDeg * Math.PI) / 360);
  const shakeX = aircraft.shake > 0 ? Math.sin(elapsed * 53) * aircraft.shake * 7 : 0;
  const shakeY = aircraft.shake > 0 ? Math.cos(elapsed * 47) * aircraft.shake * 6 : 0;
  const camPos = [camera.x + shakeX * 0.06, camera.y + shakeY * 0.06, camera.z];
  const camBasis = buildOrientationBasis(camera.yaw, camera.pitch, camera.roll);

  drawSkyAndSeaBackdrop(ctx, camera, camBasis, focal, world, elapsed);

  // Build frame polygon list
  const framePolys = world.staticPolys.slice();

  // Distant mountain horizon silhouettes
  for (const m of world.mountains) {
    const px = Math.cos(m.angle + Math.PI * 0.5) * m.width * 0.5;
    const pz = Math.sin(m.angle + Math.PI * 0.5) * m.width * 0.5;
    framePolys.push({
      verts: [
        [m.x - px, 0, m.z - pz],
        [m.x + px, 0, m.z + pz],
        [m.x, m.height, m.z],
      ],
      color: [108, 78, 102],
      unlit: true,
      doubleSided: true,
      layer: 0,
      noFog: false,
    });
  }

  // Drifting clouds
  for (const cloud of world.clouds) {
    addCloudPolygons(framePolys, cloud);
  }

  // Rings & beacon
  for (let i = 0; i < missions.rings.length; i++) {
    const isActive = missions.activeIndex === 0 && i === missions.nextRingIndex;
    addRingPolygons(framePolys, missions.rings[i], isActive, elapsed);
  }

  // Mission 2 Harbour Drop beacon & parcel
  if (missions.activeIndex === 1) {
    const hd = missions.harbourDrop;
    const bw = 6;
    framePolys.push({
      verts: [
        [hd.x - bw, hd.y, hd.z],
        [hd.x + bw, hd.y, hd.z],
        [hd.x + bw, hd.y + 320, hd.z],
        [hd.x - bw, hd.y + 320, hd.z],
      ],
      color: [255, 198, 74],
      unlit: true,
      doubleSided: true,
      alpha: 0.25 + 0.08 * Math.sin(elapsed * 5),
    });
  }
  if (missions.harbourDrop.parcel) {
    addParcelPolygons(framePolys, missions.harbourDrop.parcel);
  }

  // Mission 3 Runway approach beacon
  if (missions.activeIndex === 2) {
    const rw = world.runway;
    const thrX = rw.cx - Math.sin(rw.yaw) * (rw.length * 0.48);
    const thrZ = rw.cz - Math.cos(rw.yaw) * (rw.length * 0.48);
    framePolys.push({
      verts: [
        [thrX - 5, rw.deckY, thrZ],
        [thrX + 5, rw.deckY, thrZ],
        [thrX + 5, rw.deckY + 240, thrZ],
        [thrX - 5, rw.deckY + 240, thrZ],
      ],
      color: [76, 224, 138],
      unlit: true,
      doubleSided: true,
      alpha: 0.24 + 0.08 * Math.sin(elapsed * 4),
    });
  }

  // Transform aircraft mesh into world space and merge if in chase view
  if (camera.mode === 'chase') {
    const aBasis = buildOrientationBasis(aircraft.yaw, aircraft.pitch, aircraft.roll);
    const localPolys = buildCourierLocalMesh(aircraft.propPhase);
    for (const lp of localPolys) {
      const worldVerts = lp.verts.map(([lx, ly, lz]) => [
        aircraft.x + aBasis.right[0] * lx + aBasis.up[0] * ly + aBasis.forward[0] * lz,
        aircraft.y + aBasis.right[1] * lx + aBasis.up[1] * ly + aBasis.forward[1] * lz,
        aircraft.z + aBasis.right[2] * lx + aBasis.up[2] * ly + aBasis.forward[2] * lz,
      ]);
      framePolys.push({
        verts: worldVerts,
        color: lp.color,
        unlit: lp.unlit,
        doubleSided: lp.doubleSided,
        layer: 4,
        stroke: 'rgba(18, 24, 34, 0.25)',
        noFog: true,
      });
    }
  }

  drawPolygonList(ctx, framePolys, camPos, camBasis, focal, world.sunDir);
  drawLighthouseBeam(ctx, world, camPos, camBasis, focal, elapsed);

  // Runway edge light halos
  for (const rl of world.runwayLights) {
    const p = projectPoint(camPos, camBasis, focal, rl.pos);
    if (!p || p.cz > 2600) continue;
    const rad = clamp((2.2 / p.cz) * focal, 1.5, 5.5);
    ctx.fillStyle = rl.color;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  if (camera.mode === 'chase') {
    drawAircraftNavLightsAndPropDisc(ctx, aircraft, camPos, camBasis, focal);
  } else {
    drawCockpitFrameOverlay(ctx, aircraft);
  }
}
