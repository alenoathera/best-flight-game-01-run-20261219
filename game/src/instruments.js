import {
  FLIGHT_LIMITS,
  FONT_FAMILY,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  METERS_TO_FEET,
  MONO_FAMILY,
  PALETTE,
} from './config.js';
import { clamp } from './aircraft.js';
import { getCurrentTarget } from './missions.js';

function drawPanel(ctx, x, y, w, h, borderColor = PALETTE.hudBorder) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function drawShadowText(ctx, text, x, y, font, color, align = 'left', baseline = 'alphabetic') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.fillText(text, x + 1.5, y + 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function computeTargetBearingDeg(aircraft, target) {
  const dx = target.x - aircraft.x;
  const dz = target.z - aircraft.z;
  let deg = (Math.atan2(dx, dz) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

function drawSpeedTape(ctx, aircraft) {
  const x = 28;
  const y = 154;
  const w = 104;
  const h = 356;
  const cy = y + h * 0.5;
  const pxPerKt = 3.6;

  drawPanel(ctx, x, y, w, h, PALETTE.hudBorderSubtle);
  drawShadowText(ctx, 'AIRSPEED', x + 10, y - 8, `700 12px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'bottom');

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, w - 2, h - 2);
  ctx.clip();

  // Colour bands along right edge of tape
  const bandX = x + w - 8;
  const ktToY = (kt) => cy - (kt - aircraft.speedKt) * pxPerKt;
  const stallY = ktToY(FLIGHT_LIMITS.stallSpeedKt);
  const overY = ktToY(FLIGHT_LIMITS.overspeedKt);

  ctx.fillStyle = PALETTE.hudRed;
  ctx.fillRect(bandX, stallY, 6, y + h - stallY);
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.fillRect(bandX, overY, 6, Math.max(0, stallY - overY));
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.fillRect(bandX, y, 6, Math.max(0, overY - y));

  const minTick = Math.floor((aircraft.speedKt - 55) / 10) * 10;
  const maxTick = Math.ceil((aircraft.speedKt + 55) / 10) * 10;
  for (let kt = minTick; kt <= maxTick; kt += 10) {
    if (kt < 0) continue;
    const ty = ktToY(kt);
    const major = kt % 20 === 0;
    ctx.strokeStyle = major ? PALETTE.hudWhite : PALETTE.hudMuted;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + w - (major ? 24 : 16), ty);
    ctx.lineTo(x + w - 9, ty);
    ctx.stroke();
    if (major) {
      drawShadowText(ctx, String(kt), x + w - 28, ty, `700 14px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');
    }
  }
  ctx.restore();

  // Boxed digital speed readout
  ctx.fillStyle = PALETTE.hudPanelStrong;
  ctx.fillRect(x - 2, cy - 22, w - 6, 44);
  ctx.strokeStyle = aircraft.stalling ? PALETTE.hudRed : aircraft.overspeed ? PALETTE.hudAmber : PALETTE.hudGold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 2, cy - 22, w - 6, 44);

  drawShadowText(
    ctx,
    String(Math.round(aircraft.speedKt)),
    x + 56,
    cy,
    `700 26px ${MONO_FAMILY}`,
    aircraft.stalling ? PALETTE.hudRed : PALETTE.hudWhite,
    'right',
    'middle'
  );
  drawShadowText(ctx, 'KT', x + 64, cy + 2, `700 12px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'middle');
}

function drawAltitudeTape(ctx, aircraft) {
  const w = 112;
  const x = LOGICAL_WIDTH - 28 - w;
  const y = 154;
  const h = 356;
  const cy = y + h * 0.5;
  const altFt = Math.max(0, aircraft.y * METERS_TO_FEET);
  const aglFt = Math.max(0, aircraft.aglMeters * METERS_TO_FEET);
  const pxPerFt = 0.42;

  drawPanel(ctx, x, y, w, h, PALETTE.hudBorderSubtle);
  drawShadowText(ctx, 'ALTITUDE', x + w - 8, y - 8, `700 12px ${FONT_FAMILY}`, PALETTE.hudAmber, 'right', 'bottom');

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, w - 2, h - 2);
  ctx.clip();

  const ftToY = (ft) => cy - (ft - altFt) * pxPerFt;
  const seaY = ftToY(0);
  if (seaY < y + h) {
    ctx.fillStyle = 'rgba(255, 82, 71, 0.25)';
    ctx.fillRect(x + 2, seaY, 8, y + h - seaY);
  }

  const minTick = Math.floor((altFt - 420) / 50) * 50;
  const maxTick = Math.ceil((altFt + 420) / 50) * 50;
  for (let ft = minTick; ft <= maxTick; ft += 50) {
    if (ft < 0) continue;
    const ty = ftToY(ft);
    const major = ft % 100 === 0;
    ctx.strokeStyle = major ? PALETTE.hudWhite : PALETTE.hudMuted;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + 4, ty);
    ctx.lineTo(x + (major ? 20 : 12), ty);
    ctx.stroke();
    if (major) {
      drawShadowText(ctx, String(ft), x + 25, ty, `700 14px ${MONO_FAMILY}`, PALETTE.hudWhite, 'left', 'middle');
    }
  }
  ctx.restore();

  // Boxed altitude readout
  ctx.fillStyle = PALETTE.hudPanelStrong;
  ctx.fillRect(x + 2, cy - 22, w, 44);
  ctx.strokeStyle = PALETTE.hudGold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, cy - 22, w, 44);

  drawShadowText(ctx, String(Math.round(altFt)), x + w - 26, cy, `700 25px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');
  drawShadowText(ctx, 'FT', x + w - 20, cy + 2, `700 12px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'middle');

  // AGL sub-badge
  drawPanel(ctx, x + 8, y + h + 8, w - 8, 28, PALETTE.hudBorderSubtle);
  drawShadowText(ctx, `AGL ${Math.round(aglFt)} FT`, x + w * 0.5 + 4, y + h + 22, `700 12px ${MONO_FAMILY}`, PALETTE.hudAmber, 'center', 'middle');
}

function drawHeadingTape(ctx, aircraft, target) {
  const w = 430;
  const h = 48;
  const x = (LOGICAL_WIDTH - w) * 0.5;
  const y = 18;
  const cx = LOGICAL_WIDTH * 0.5;
  const pxPerDeg = 4.2;

  let hdgDeg = (aircraft.yaw * 180) / Math.PI;
  hdgDeg = ((hdgDeg % 360) + 360) % 360;
  const targetDeg = computeTargetBearingDeg(aircraft, target);

  drawPanel(ctx, x, y, w, h, PALETTE.hudBorderSubtle);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 2, w - 4, h - 4);
  ctx.clip();

  const cardinals = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  const startDeg = Math.floor((hdgDeg - 44) / 5) * 5;
  const endDeg = Math.ceil((hdgDeg + 44) / 5) * 5;

  for (let d = startDeg; d <= endDeg; d += 5) {
    const tx = cx + (d - hdgDeg) * pxPerDeg;
    const norm = ((d % 360) + 360) % 360;
    const major = norm % 15 === 0;
    ctx.strokeStyle = major ? PALETTE.hudWhite : PALETTE.hudMuted;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - (major ? 14 : 9));
    ctx.lineTo(tx, y + h);
    ctx.stroke();

    if (major) {
      const label = cardinals[norm] ?? String(norm).padStart(3, '0');
      drawShadowText(
        ctx,
        label,
        tx,
        y + 16,
        `700 13px ${MONO_FAMILY}`,
        cardinals[norm] ? PALETTE.hudAmber : PALETTE.hudWhite,
        'center',
        'middle'
      );
    }
  }

  // Target bearing bug
  let diff = ((targetDeg - hdgDeg + 540) % 360) - 180;
  const bugX = clamp(cx + diff * pxPerDeg, x + 10, x + w - 10);
  ctx.fillStyle = PALETTE.hudGold;
  ctx.beginPath();
  ctx.moveTo(bugX, y + h - 2);
  ctx.lineTo(bugX - 7, y + h - 13);
  ctx.lineTo(bugX + 7, y + h - 13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Digital heading box below tape
  const boxW = 84;
  ctx.fillStyle = PALETTE.hudPanelStrong;
  ctx.fillRect(cx - boxW * 0.5, y + h + 2, boxW, 28);
  ctx.strokeStyle = PALETTE.hudGold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - boxW * 0.5, y + h + 2, boxW, 28);
  drawShadowText(
    ctx,
    `${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`,
    cx,
    y + h + 16,
    `700 17px ${MONO_FAMILY}`,
    PALETTE.hudWhite,
    'center',
    'middle'
  );
}

function drawPitchLadderAndHorizon(ctx, aircraft, target) {
  const cx = LOGICAL_WIDTH * 0.5;
  const cy = LOGICAL_HEIGHT * 0.37;
  const pxPerRad = 370;

  ctx.save();
  ctx.beginPath();
  ctx.rect(260, 92, LOGICAL_WIDTH - 520, LOGICAL_HEIGHT - 250);
  ctx.clip();

  ctx.translate(cx, cy);
  ctx.rotate(-aircraft.roll);

  const pitchShift = aircraft.pitch * pxPerRad;

  // Artificial horizon bar (0 deg)
  ctx.strokeStyle = 'rgba(255, 211, 101, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-150, pitchShift);
  ctx.lineTo(-34, pitchShift);
  ctx.moveTo(34, pitchShift);
  ctx.lineTo(150, pitchShift);
  ctx.stroke();

  // Pitch rungs at +-10, +-20 deg
  for (const deg of [-20, -10, 10, 20]) {
    const rad = (deg * Math.PI) / 180;
    const py = pitchShift - rad * pxPerRad;
    ctx.strokeStyle = deg > 0 ? 'rgba(76, 224, 138, 0.72)' : 'rgba(246, 185, 78, 0.72)';
    ctx.lineWidth = 1.6;
    if (deg < 0) ctx.setLineDash([7, 5]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(-78, py);
    ctx.lineTo(-26, py);
    ctx.moveTo(26, py);
    ctx.lineTo(78, py);
    ctx.stroke();
    ctx.setLineDash([]);

    drawShadowText(ctx, `${deg > 0 ? '+' : ''}${deg}`, -88, py, `700 11px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');
    drawShadowText(ctx, `${deg > 0 ? '+' : ''}${deg}`, 88, py, `700 11px ${MONO_FAMILY}`, PALETTE.hudWhite, 'left', 'middle');
  }
  ctx.restore();

  // Fixed aircraft reticle & flight-path marker
  ctx.strokeStyle = PALETTE.hudGold;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx + 22, cy);
  ctx.stroke();

  // Flight-path vector (velocity vertical cue)
  const climbRad = Math.atan2(aircraft.vy, Math.max(10, Math.hypot(aircraft.vx, aircraft.vz)));
  const fpmY = clamp(cy - (climbRad - aircraft.pitch) * 240, cy - 90, cy + 90);
  ctx.strokeStyle = 'rgba(76, 224, 138, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, fpmY, 8, 0, Math.PI * 2);
  ctx.moveTo(cx - 18, fpmY);
  ctx.lineTo(cx - 8, fpmY);
  ctx.moveTo(cx + 8, fpmY);
  ctx.lineTo(cx + 18, fpmY);
  ctx.moveTo(cx, fpmY - 8);
  ctx.lineTo(cx, fpmY - 15);
  ctx.stroke();

  // Off-heading directional arrow cue toward active target
  const targetDeg = computeTargetBearingDeg(aircraft, target);
  let hdgDeg = (aircraft.yaw * 180) / Math.PI;
  const relDeg = ((targetDeg - hdgDeg + 540) % 360) - 180;
  if (Math.abs(relDeg) > 18) {
    const dir = relDeg > 0 ? 1 : -1;
    const ax = cx + dir * 215;
    const ay = cy;
    ctx.fillStyle = PALETTE.hudGold;
    ctx.beginPath();
    ctx.moveTo(ax + dir * 16, ay);
    ctx.lineTo(ax - dir * 8, ay - 10);
    ctx.lineTo(ax - dir * 8, ay + 10);
    ctx.closePath();
    ctx.fill();
  }
}

function drawMissionCard(ctx, aircraft, missions, target) {
  const x = 26;
  const y = 18;
  const w = 328;
  const h = 104;
  drawPanel(ctx, x, y, w, h, PALETTE.hudBorder);

  const stageLabels = ['M1 · RING COURIER', 'M2 · HARBOUR DROP', 'M3 · RUNWAY LANDING'];
  drawShadowText(ctx, stageLabels[missions.activeIndex], x + 14, y + 24, `700 13px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'middle');

  // 3 sortie progress pips
  for (let i = 0; i < 3; i++) {
    const px = x + w - 68 + i * 20;
    const py = y + 23;
    ctx.fillStyle = i < missions.activeIndex ? PALETTE.hudGreen : i === missions.activeIndex ? PALETTE.hudGold : 'rgba(255,255,255,0.18)';
    ctx.fillRect(px, py - 5, 14, 10);
  }

  drawShadowText(ctx, target.goal, x + 14, y + 53, `700 17px ${FONT_FAMILY}`, PALETTE.hudWhite, 'left', 'middle');

  const distM = Math.round(Math.hypot(target.x - aircraft.x, target.z - aircraft.z));
  drawShadowText(ctx, `TARGET: ${target.title}`, x + 14, y + 82, `700 13px ${FONT_FAMILY}`, PALETTE.hudMuted, 'left', 'middle');
  drawShadowText(ctx, `${distM} M`, x + w - 14, y + 82, `700 16px ${MONO_FAMILY}`, PALETTE.hudGold, 'right', 'middle');
}

function drawScoreAndMeta(ctx, missions, cameraMode, muted) {
  const w = 294;
  const h = 84;
  const x = LOGICAL_WIDTH - 26 - w;
  const y = 18;
  drawPanel(ctx, x, y, w, h, PALETTE.hudBorder);

  drawShadowText(ctx, 'SCORE', x + 14, y + 22, `700 12px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'middle');
  drawShadowText(ctx, String(missions.totalScore), x + 14, y + 54, `700 30px ${MONO_FAMILY}`, PALETTE.hudWhite, 'left', 'middle');

  drawShadowText(ctx, 'TIME', x + w - 14, y + 22, `700 12px ${FONT_FAMILY}`, PALETTE.hudAmber, 'right', 'middle');
  drawShadowText(ctx, formatTime(missions.elapsedTime), x + w - 14, y + 48, `700 22px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');

  const camLabel = cameraMode === 'cockpit' ? '[C] COCKPIT' : '[C] CHASE';
  const sndLabel = muted ? '[M] MUTED' : '[M] AUDIO';
  drawShadowText(ctx, `${camLabel} · ${sndLabel}`, x + w - 14, y + 72, `700 11px ${FONT_FAMILY}`, PALETTE.hudMuted, 'right', 'middle');
}

function drawStatusGauges(ctx, aircraft) {
  const x = 28;
  const y = LOGICAL_HEIGHT - 142;
  const w = 256;
  const h = 118;
  drawPanel(ctx, x, y, w, h, PALETTE.hudBorderSubtle);

  const drawBar = (label, pct, rowY, color, extraText = '') => {
    const clamped = clamp(pct, 0, 100);
    drawShadowText(ctx, label, x + 14, rowY + 9, `700 13px ${FONT_FAMILY}`, PALETTE.hudMuted, 'left', 'middle');
    const barX = x + 68;
    const barW = 122;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(barX, rowY + 2, barW, 14);
    ctx.fillStyle = color;
    ctx.fillRect(barX, rowY + 2, (barW * clamped) / 100, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, rowY + 2, barW, 14);
    drawShadowText(ctx, extraText || `${Math.round(clamped)}%`, x + w - 12, rowY + 9, `700 14px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');
  };

  drawBar(
    'THR',
    aircraft.throttle * 100,
    y + 16,
    PALETTE.hudAmber,
    aircraft.braking ? 'FLAP' : `${Math.round(aircraft.throttle * 100)}%`
  );
  drawBar(
    'FUEL',
    aircraft.fuel,
    y + 50,
    aircraft.fuel < 22 ? PALETTE.hudRed : aircraft.fuel < 45 ? PALETTE.hudAmber : PALETTE.hudGreen
  );
  drawBar(
    'HULL',
    aircraft.hull,
    y + 84,
    aircraft.hull < 35 ? PALETTE.hudRed : aircraft.hull < 65 ? PALETTE.hudAmber : '#5dc9ff'
  );
}

function drawMinimap(ctx, world, aircraft, missions) {
  const size = 152;
  const x = LOGICAL_WIDTH - 28 - size;
  const y = LOGICAL_HEIGHT - 24 - size;
  drawPanel(ctx, x, y, size, size, PALETTE.hudBorder);

  const cx = x + size * 0.5;
  const cy = y + size * 0.5;
  const scale = size / 3400;

  const toMap = (wx, wz) => [cx + wx * scale, cy - (wz - 220) * scale];

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 2, size - 4, size - 4);
  ctx.clip();

  // Islands
  for (const isl of world.islands) {
    ctx.fillStyle = 'rgba(82, 158, 86, 0.72)';
    ctx.beginPath();
    isl.sandPts.forEach((p, idx) => {
      const [mx, my] = toMap(p.x, p.z);
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.fill();
  }

  // Runway strip
  const [rx, ry] = toMap(world.runway.cx, world.runway.cz);
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate(world.runway.yaw);
  ctx.fillStyle = '#e6ecf2';
  ctx.fillRect(-3, -12, 6, 24);
  ctx.restore();

  // Harbour drop icon
  if (world.harbourDrop) {
    const [hx, hy] = toMap(world.harbourDrop.x, world.harbourDrop.z);
    ctx.strokeStyle = missions.activeIndex === 1 ? PALETTE.hudGold : PALETTE.hudMuted;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hx - 4, hy - 4, 8, 8);
  }

  // Rings
  for (let i = 0; i < missions.rings.length; i++) {
    const r = missions.rings[i];
    const [mx, my] = toMap(r.x, r.z);
    const active = missions.activeIndex === 0 && i === missions.nextRingIndex;
    ctx.fillStyle = r.cleared ? PALETTE.hudGreen : active ? PALETTE.hudGold : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(mx, my, active ? 4.5 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aircraft wedge
  const [ax, ay] = toMap(aircraft.x, aircraft.z);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(aircraft.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 5);
  ctx.lineTo(0, 2);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
  drawShadowText(ctx, 'RADAR', x + 8, y + 14, `700 10px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'middle');
}

function drawWarningsAndBanners(ctx, aircraft, missions) {
  const alerts = [];
  if (aircraft.stalling) alerts.push({ text: 'STALL — NOSE DOWN', color: PALETTE.hudRed });
  if (aircraft.overspeed) alerts.push({ text: 'OVERSPEED — THROTTLE BACK', color: PALETTE.hudAmber });
  if (aircraft.lowFuel) alerts.push({ text: aircraft.fuel <= 0 ? 'FUEL EXHAUSTED' : 'LOW FUEL — LAND AT SUNHAVEN', color: PALETTE.hudRed });
  if (aircraft.gearWarning) alerts.push({ text: 'PULL UP — TERRAIN', color: PALETTE.hudRed });
  if (aircraft.refuelNoticeTimer > 0) alerts.push({ text: 'REFUELED + HULL REPAIRED', color: PALETTE.hudGreen });

  if (missions.activeIndex === 1 && worldDropInRange(aircraft, missions)) {
    alerts.push({ text: 'OVER DROP ZONE — PRESS X OR CLICK', color: PALETTE.hudGold });
  }

  const cx = LOGICAL_WIDTH * 0.5;
  alerts.slice(0, 2).forEach((al, idx) => {
    const bw = 340;
    const bh = 34;
    const bx = cx - bw * 0.5;
    const by = LOGICAL_HEIGHT - 120 + idx * 40;
    ctx.fillStyle = 'rgba(14, 18, 28, 0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = al.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    drawShadowText(ctx, al.text, cx, by + bh * 0.5 + 1, `700 15px ${FONT_FAMILY}`, al.color, 'center', 'middle');
  });

  if (missions.bannerTimer > 0 && missions.bannerText) {
    const bw = 540;
    const bh = 36;
    const bx = cx - bw * 0.5;
    const by = 114;
    drawPanel(ctx, bx, by, bw, bh, PALETTE.hudGold);
    drawShadowText(ctx, missions.bannerText, cx, by + 18, `700 15px ${FONT_FAMILY}`, PALETTE.hudWhite, 'center', 'middle');
  }
}

function worldDropInRange(aircraft, missions) {
  const hd = missions.harbourDrop;
  return Math.hypot(aircraft.x - hd.x, aircraft.z - hd.z) <= 135;
}

/**
 * Draw all lit aviation HUD instruments (tapes, horizon, mission card, minimap, warnings).
 */
export function drawLitInstrumentPanel(ctx, world, aircraft, missions, cameraMode, muted) {
  const target = getCurrentTarget(missions);
  drawPitchLadderAndHorizon(ctx, aircraft, target);
  drawSpeedTape(ctx, aircraft);
  drawAltitudeTape(ctx, aircraft);
  drawHeadingTape(ctx, aircraft, target);
  drawMissionCard(ctx, aircraft, missions, target);
  drawScoreAndMeta(ctx, missions, cameraMode, muted);
  drawStatusGauges(ctx, aircraft);
  drawMinimap(ctx, world, aircraft, missions);
  drawWarningsAndBanners(ctx, aircraft, missions);
}

function drawMissionIcon(ctx, kind, cx, cy) {
  ctx.save();
  if (kind === 'ring') {
    ctx.strokeStyle = PALETTE.hudGold;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === 'drop') {
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.fillRect(cx - 10, cy - 10, 20, 20);
    ctx.strokeStyle = '#151e2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy + 10);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#dfe6ee';
    ctx.fillRect(cx - 13, cy - 6, 26, 12);
    ctx.fillStyle = PALETTE.hudGreen;
    ctx.fillRect(cx - 9, cy - 1, 6, 2);
    ctx.fillRect(cx + 3, cy - 1, 6, 2);
  }
  ctx.restore();
}

/**
 * Draw title, pause, victory, or loss screen overlays.
 */
export function drawScreenOverlay(ctx, mode, aircraft, missions) {
  const cx = LOGICAL_WIDTH * 0.5;
  if (mode === 'title') {
    ctx.fillStyle = 'rgba(10, 16, 28, 0.34)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const cardW = 700;
    const cardH = 408;
    const x = cx - cardW * 0.5;
    const y = 136;
    drawPanel(ctx, x, y, cardW, cardH, PALETTE.hudGold);

    drawShadowText(ctx, 'GOLDEN HOUR ARCHIPELAGO SORTIE', cx, y + 36, `700 13px ${FONT_FAMILY}`, PALETTE.hudAmber, 'center', 'middle');
    drawShadowText(ctx, 'SUNWARD COURIER', cx, y + 82, `800 50px ${FONT_FAMILY}`, PALETTE.hudWhite, 'center', 'middle');

    const rows = [
      { kind: 'ring', title: '01 · RING COURIER RUN', desc: 'Thread 5 golden rings across islands and lighthouse strait' },
      { kind: 'drop', title: '02 · HARBOUR DROP', desc: 'Fly over Port Coral and release the parcel [X / Click]' },
      { kind: 'runway', title: '03 · RUNWAY LANDING', desc: 'Touch down smoothly on Sunhaven Strip in crosswinds' },
    ];
    rows.forEach((row, idx) => {
      const ry = y + 148 + idx * 54;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fillRect(x + 36, ry - 20, cardW - 72, 42);
      drawMissionIcon(ctx, row.kind, x + 66, ry + 1);
      drawShadowText(ctx, row.title, x + 98, ry - 5, `700 15px ${FONT_FAMILY}`, PALETTE.hudGold, 'left', 'middle');
      drawShadowText(ctx, row.desc, x + 98, ry + 13, `600 13px ${FONT_FAMILY}`, PALETTE.hudMuted, 'left', 'middle');
    });

    // Primary CTA button
    const btnW = 310;
    const btnH = 48;
    ctx.fillStyle = PALETTE.hudGold;
    ctx.fillRect(cx - btnW * 0.5, y + 312, btnW, btnH);
    drawShadowText(ctx, 'TAKE OFF  [ENTER / CLICK]', cx, y + 336, `800 18px ${FONT_FAMILY}`, '#16202e', 'center', 'middle');

    drawShadowText(
      ctx,
      'W/S PITCH  ·  A/D BANK  ·  SHIFT/CTRL THROTTLE  ·  SPACE BRAKE  ·  X DROP  ·  C CAM',
      cx,
      y + 384,
      `700 12px ${FONT_FAMILY}`,
      PALETTE.hudWhite,
      'center',
      'middle'
    );
    return;
  }

  if (mode === 'paused') {
    ctx.fillStyle = 'rgba(10, 16, 28, 0.55)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    drawPanel(ctx, cx - 220, 260, 440, 170, PALETTE.hudGold);
    drawShadowText(ctx, 'FLIGHT PAUSED', cx, 322, `800 34px ${FONT_FAMILY}`, PALETTE.hudWhite, 'center', 'middle');
    drawShadowText(ctx, 'PRESS P TO RESUME · R TO RESTART', cx, 380, `700 15px ${FONT_FAMILY}`, PALETTE.hudAmber, 'center', 'middle');
    return;
  }

  if (mode === 'win') {
    ctx.fillStyle = 'rgba(10, 16, 28, 0.24)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const cardW = 540;
    const cardH = 468;
    const x = LOGICAL_WIDTH - cardW - 54;
    const y = 122;
    drawPanel(ctx, x, y, cardW, cardH, PALETTE.hudGold);
    const cardCx = x + cardW * 0.5;

    drawShadowText(ctx, 'SORTIE COMPLETE', cardCx, y + 42, `800 34px ${FONT_FAMILY}`, PALETTE.hudWhite, 'center', 'middle');

    // Stars
    for (let s = 0; s < 3; s++) {
      const sx = cardCx + (s - 1) * 52;
      const sy = y + 86;
      const lit = s < missions.stars;
      drawShadowText(ctx, '★', sx, sy, `700 36px ${FONT_FAMILY}`, lit ? PALETTE.hudGold : 'rgba(255,255,255,0.2)', 'center', 'middle');
    }

    const lines = [
      ['RING COURIER RUN', `+${missions.ringsScore}`],
      [`HARBOUR DROP (${missions.harbourDrop.gradeLabel || 'ON TARGET'})`, `+${missions.harbourDrop.score}`],
      [`RUNWAY LANDING (GRADE ${missions.landing.grade || 'A'})`, `+${missions.landing.score}`],
      [`FUEL REMAINING (${Math.round(aircraft.fuel)}%)`, `+${missions.fuelBonus}`],
      [`TIME BONUS (${formatTime(missions.elapsedTime)})`, `+${missions.timeBonus}`],
    ];
    lines.forEach(([label, val], i) => {
      const ry = y + 146 + i * 38;
      drawShadowText(ctx, label, x + 36, ry, `700 14px ${FONT_FAMILY}`, PALETTE.hudMuted, 'left', 'middle');
      drawShadowText(ctx, val, x + cardW - 36, ry, `700 18px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');
    });

    ctx.strokeStyle = 'rgba(246, 185, 78, 0.45)';
    ctx.beginPath();
    ctx.moveTo(x + 36, y + 334);
    ctx.lineTo(x + cardW - 36, y + 334);
    ctx.stroke();

    drawShadowText(ctx, 'TOTAL SCORE', x + 36, y + 372, `800 20px ${FONT_FAMILY}`, PALETTE.hudAmber, 'left', 'middle');
    drawShadowText(ctx, String(missions.totalScore), x + cardW - 36, y + 372, `800 40px ${MONO_FAMILY}`, PALETTE.hudGold, 'right', 'middle');

    ctx.fillStyle = PALETTE.hudGold;
    ctx.fillRect(cardCx - 165, y + 406, 330, 42);
    drawShadowText(ctx, 'FLY AGAIN  [ENTER / R]', cardCx, y + 427, `800 16px ${FONT_FAMILY}`, '#16202e', 'center', 'middle');
    return;
  }

  if (mode === 'loss') {
    ctx.fillStyle = 'rgba(18, 22, 34, 0.42)';
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const cardW = 540;
    const cardH = 368;
    const x = LOGICAL_WIDTH - cardW - 54;
    const y = 172;
    drawPanel(ctx, x, y, cardW, cardH, PALETTE.hudRed);
    const cardCx = x + cardW * 0.5;

    drawShadowText(ctx, 'SORTIE LOST', cardCx, y + 44, `800 34px ${FONT_FAMILY}`, PALETTE.hudRed, 'center', 'middle');
    drawShadowText(
      ctx,
      aircraft.failReason || 'AIRCRAFT LOST',
      cardCx,
      y + 94,
      `800 20px ${FONT_FAMILY}`,
      PALETTE.hudWhite,
      'center',
      'middle'
    );

    const stageNames = ['M1 · RING COURIER RUN', 'M2 · HARBOUR DROP', 'M3 · RUNWAY LANDING'];
    const stats = [
      ['MISSION REACHED', stageNames[missions.activeIndex] || 'M1'],
      ['SCORE EARNED', String(missions.totalScore)],
      ['FLIGHT TIME', formatTime(missions.elapsedTime)],
      ['FUEL REMAINING', `${Math.round(aircraft.fuel)}%`],
    ];
    stats.forEach(([label, val], i) => {
      const ry = y + 150 + i * 34;
      drawShadowText(ctx, label, x + 42, ry, `700 15px ${FONT_FAMILY}`, PALETTE.hudMuted, 'left', 'middle');
      drawShadowText(ctx, val, x + cardW - 42, ry, `700 17px ${MONO_FAMILY}`, PALETTE.hudWhite, 'right', 'middle');
    });

    ctx.fillStyle = PALETTE.hudAmber;
    ctx.fillRect(cardCx - 155, y + 298, 310, 42);
    drawShadowText(ctx, 'RETRY SORTIE  [ENTER / R]', cardCx, y + 319, `800 16px ${FONT_FAMILY}`, '#16202e', 'center', 'middle');
  }
}
