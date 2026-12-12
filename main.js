import { AutonomySimulation, CONFIG } from './simulation.js';

const $ = (id) => document.getElementById(id);
const canvas = $('simCanvas');
const ctx = canvas.getContext('2d');
const chart = $('speedChart');
const chartCtx = chart.getContext('2d');
let sim = new AutonomySimulation('highway');
let previousFrame = 0;
let raf = null;
let lastUiUpdate = 0;
let runStartWallClock = 0;

const laneNames = ['LEFT', 'CENTRE', 'RIGHT'];
const colors = { cyan: '#73deef', green: '#73d9a4', amber: '#e8b66a', red: '#f07878', muted: '#8ea1b8' };

function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function roundedRect(c, x, y, w, h, r, fill, stroke = null, lineWidth = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = lineWidth; c.strokeStyle = stroke; c.stroke(); }
}

function drawVehicle(c, x, y, width, height, fill, accent, label, isEgo = false) {
  c.save();
  c.translate(x, y);
  c.shadowColor = isEgo ? 'rgba(80,195,255,.35)' : 'rgba(0,0,0,.35)';
  c.shadowBlur = isEgo ? 18 : 9;
  roundedRect(c, -width / 2, -height / 2, width, height, isEgo ? 12 : 9, fill, accent, isEgo ? 2 : 1.2);
  c.shadowBlur = 0;
  roundedRect(c, -width * .34, -height * .25, width * .68, height * .28, 5, isEgo ? '#1d3c55' : '#273c4d', 'rgba(190,220,240,.25)', 1);
  roundedRect(c, -width * .34, height * .07, width * .68, height * .19, 4, isEgo ? '#193348' : '#1e2f40');
  c.fillStyle = isEgo ? '#b2f4ff' : '#f3d39a';
  c.fillRect(-width * .39, -height * .43, width * .2, 4);
  c.fillRect(width * .19, -height * .43, width * .2, 4);
  c.fillStyle = '#f06b6b';
  c.fillRect(-width * .39, height * .39, width * .2, 4);
  c.fillRect(width * .19, height * .39, width * .2, 4);
  c.restore();
  c.save();
  c.font = '10px DM Mono, monospace';
  c.textAlign = 'center';
  c.fillStyle = isEgo ? '#a9edff' : '#b6c6d8';
  c.fillText(label, x, y + height / 2 + 14);
  c.restore();
}

function drawPedestrian(c, x, y, detected) {
  c.save();
  c.translate(x, y);
  c.shadowColor = 'rgba(237,184,95,.45)'; c.shadowBlur = 12;
  c.fillStyle = '#e6b35b'; c.beginPath(); c.arc(0, -8, 8, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#e6b35b'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 15); c.moveTo(0, 4); c.lineTo(-8, 9); c.moveTo(0, 4); c.lineTo(8, 9); c.moveTo(0, 15); c.lineTo(-6, 24); c.moveTo(0, 15); c.lineTo(6, 24); c.stroke();
  c.shadowBlur = 0;
  if (detected) { c.strokeStyle = 'rgba(115,222,239,.9)'; c.lineWidth = 1.5; c.setLineDash([5, 4]); c.strokeRect(-22, -22, 44, 52); }
  c.restore();
}

function drawRoad() {
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0b1722'); bg.addColorStop(1, '#101c2b');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // Subtle technical grid.
  ctx.strokeStyle = 'rgba(112,145,176,.065)'; ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  // Road shoulders and asphalt.
  ctx.fillStyle = '#172331'; ctx.fillRect(CONFIG.roadLeft - 22, 0, CONFIG.roadRight - CONFIG.roadLeft + 44, h);
  ctx.fillStyle = '#202b38'; ctx.fillRect(CONFIG.roadLeft, 0, CONFIG.roadRight - CONFIG.roadLeft, h);
  ctx.fillStyle = 'rgba(4,10,17,.2)'; ctx.fillRect(CONFIG.roadLeft, 0, 16, h); ctx.fillRect(CONFIG.roadRight - 16, 0, 16, h);
  ctx.strokeStyle = 'rgba(184,207,224,.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(CONFIG.roadLeft + 3, 0); ctx.lineTo(CONFIG.roadLeft + 3, h); ctx.moveTo(CONFIG.roadRight - 3, 0); ctx.lineTo(CONFIG.roadRight - 3, h); ctx.stroke();

  // Dashed lane markings scroll with simulation time.
  const offset = (sim.elapsed * 115) % 82;
  ctx.strokeStyle = 'rgba(200,216,228,.30)'; ctx.lineWidth = 2; ctx.setLineDash([34, 28]);
  for (const x of [CONFIG.roadLeft + 177, CONFIG.roadLeft + 354]) {
    ctx.beginPath(); ctx.moveTo(x, -82 + offset); ctx.lineTo(x, h + 82); ctx.stroke();
  }
  ctx.setLineDash([]);

  // Sensor reach and planned path.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sim.egoX - 28, CONFIG.egoY - 22);
  ctx.lineTo(CONFIG.laneCenters[sim.targetLane] - 72, CONFIG.egoY - CONFIG.sensorRangePx);
  ctx.lineTo(CONFIG.laneCenters[sim.targetLane] + 72, CONFIG.egoY - CONFIG.sensorRangePx);
  ctx.lineTo(sim.egoX + 28, CONFIG.egoY - 22);
  ctx.closePath();
  ctx.fillStyle = 'rgba(82,176,212,.055)'; ctx.fill();
  ctx.strokeStyle = 'rgba(103,203,230,.18)'; ctx.setLineDash([4, 7]); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();

  // Lane target guide.
  ctx.save();
  ctx.strokeStyle = 'rgba(105,218,239,.5)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
  ctx.beginPath(); ctx.moveTo(CONFIG.laneCenters[sim.targetLane], CONFIG.egoY - 18); ctx.lineTo(CONFIG.laneCenters[sim.targetLane], 0); ctx.stroke();
  ctx.setLineDash([]); ctx.restore();

  // Roadside coordinate labels.
  ctx.fillStyle = 'rgba(155,175,198,.47)'; ctx.font = '10px DM Mono, monospace';
  ctx.fillText('N / FORWARD', 34, 30); ctx.fillText('SIMULATION FIELD  ·  3-LANE', 34, 48);
  ctx.fillText('65 m SENSOR HORIZON', 34, CONFIG.egoY - CONFIG.sensorRangePx + 8);
  ctx.fillText('EGO REFERENCE', 34, CONFIG.egoY + 6);
  ctx.fillStyle = 'rgba(155,175,198,.34)'; ctx.fillText('LANE 01', CONFIG.laneCenters[0] - 25, h - 20); ctx.fillText('LANE 02', CONFIG.laneCenters[1] - 25, h - 20); ctx.fillText('LANE 03', CONFIG.laneCenters[2] - 25, h - 20);
}

function renderSimulation() {
  drawRoad();
  const observations = sim.observe();
  const observedIds = new Set(observations.map(a => a.id));
  for (const actor of sim.actors) {
    const x = CONFIG.laneCenters[actor.lane] + (actor.xOffset || 0);
    const detected = observedIds.has(actor.id);
    if (actor.kind === 'PEDESTRIAN') {
      drawPedestrian(ctx, x, actor.y, detected);
    } else {
      const isBlocker = actor.kind === 'BLOCKER';
      drawVehicle(ctx, x, actor.y, isBlocker ? 92 : 58, isBlocker ? 62 : 88, isBlocker ? '#7e3940' : actor.color, isBlocker ? '#e78b8b' : '#91b8cf', actor.id, false);
    }
    if (detected) {
      ctx.save();
      ctx.strokeStyle = actor.kind === 'PEDESTRIAN' ? 'rgba(230,179,91,.95)' : 'rgba(115,222,239,.9)';
      ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]);
      ctx.strokeRect(x - (actor.kind === 'BLOCKER' ? 52 : 39), actor.y - (actor.kind === 'PEDESTRIAN' ? 28 : 52), actor.kind === 'BLOCKER' ? 104 : 78, actor.kind === 'PEDESTRIAN' ? 58 : 104);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(7,15,25,.86)'; roundedRect(ctx, x - 33, actor.y - (actor.kind === 'PEDESTRIAN' ? 43 : 67), 66, 16, 4, 'rgba(7,15,25,.86)');
      ctx.fillStyle = '#83e4f1'; ctx.font = '9px DM Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText(`${actor.kind} · ${((CONFIG.egoY - actor.y) / CONFIG.pxPerMeter).toFixed(0)}M`, x, actor.y - (actor.kind === 'PEDESTRIAN' ? 32 : 56));
      ctx.restore();
    }
  }

  // Ego vehicle and heading.
  drawVehicle(ctx, sim.egoX, CONFIG.egoY, CONFIG.egoWidth, CONFIG.egoHeight, '#1c6e94', '#80e5f4', 'AUVRON EGO', true);
  ctx.save();
  ctx.fillStyle = 'rgba(122,224,241,.8)'; ctx.beginPath(); ctx.moveTo(sim.egoX, CONFIG.egoY - 57); ctx.lineTo(sim.egoX - 6, CONFIG.egoY - 68); ctx.lineTo(sim.egoX + 6, CONFIG.egoY - 68); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Distance ruler on left edge.
  ctx.save(); ctx.strokeStyle = 'rgba(171,196,217,.25)'; ctx.fillStyle = 'rgba(171,196,217,.55)'; ctx.font = '9px DM Mono, monospace';
  const yTop = CONFIG.egoY - CONFIG.sensorRangePx;
  for (let m = 0; m <= 60; m += 10) {
    const y = CONFIG.egoY - m * CONFIG.pxPerMeter;
    ctx.beginPath(); ctx.moveTo(190, y); ctx.lineTo(202, y); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(`${m}m`, 185, y + 3);
  }
  ctx.restore();
}

function renderChart() {
  const w = chart.width, h = chart.height;
  chartCtx.clearRect(0, 0, w, h);
  chartCtx.strokeStyle = 'rgba(130,155,180,.12)'; chartCtx.lineWidth = 1;
  for (let y = 25; y < h; y += 35) { chartCtx.beginPath(); chartCtx.moveTo(0, y); chartCtx.lineTo(w, y); chartCtx.stroke(); }
  const points = sim.speedHistory;
  if (points.length < 2) {
    chartCtx.fillStyle = 'rgba(145,165,187,.5)'; chartCtx.font = '11px DM Mono, monospace'; chartCtx.fillText('SPEED TELEMETRY WILL APPEAR WHEN THE RUN STARTS', 12, 88);
    return;
  }
  chartCtx.beginPath();
  points.forEach((p, i) => {
    const x = 12 + (i / Math.max(1, points.length - 1)) * (w - 24);
    const y = h - 18 - (p.speed / 65) * (h - 40);
    if (i === 0) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
  });
  chartCtx.lineTo(w - 12, h - 18); chartCtx.lineTo(12, h - 18); chartCtx.closePath();
  const fill = chartCtx.createLinearGradient(0, 0, 0, h); fill.addColorStop(0, 'rgba(104,213,235,.21)'); fill.addColorStop(1, 'rgba(104,213,235,0)');
  chartCtx.fillStyle = fill; chartCtx.fill();
  chartCtx.beginPath();
  points.forEach((p, i) => {
    const x = 12 + (i / Math.max(1, points.length - 1)) * (w - 24);
    const y = h - 18 - (p.speed / 65) * (h - 40);
    if (i === 0) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
  });
  chartCtx.strokeStyle = '#78ddeb'; chartCtx.lineWidth = 2.3; chartCtx.stroke();
}

function updateActorTable(observations) {
  const tbody = $('actorTable');
  $('actorCountLabel').textContent = `${observations.length} RECORD${observations.length === 1 ? '' : 'S'}`;
  if (!observations.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-cell">No active detections</td></tr>';
    return;
  }
  tbody.innerHTML = observations.slice(0, 5).map(a => {
    const lane = a.lane === 0 ? 'L1' : a.lane === 1 ? 'L2' : 'L3';
    const state = a.distanceM < 20 ? 'NEAR' : a.distanceM < 42 ? 'WATCH' : 'TRACK';
    return `<tr><td><span class="actor-type">${a.kind}</span></td><td>${lane}</td><td>${a.distanceM.toFixed(1)}m</td><td><span class="actor-state ${state.toLowerCase()}">${state}</span></td></tr>`;
  }).join('');
}

function updateEventLog() {
  const log = $('eventLog');
  if (!sim.events.length) { log.innerHTML = '<div class="log-empty">No events yet.</div>'; return; }
  log.innerHTML = sim.events.slice(0, 7).map(e => {
    const time = formatClock(e.time);
    return `<div class="event-item"><span class="event-time">${time}</span><span class="event-level ${e.level.toLowerCase()}">${e.level}</span><span class="event-message">${escapeHtml(e.message)}</span></div>`;
  }).join('');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function updateUI() {
  const metrics = sim.getMetrics();
  const decision = sim.lastPlannerResult;
  $('speedValue').textContent = sim.speedKph.toFixed(0);
  $('detectionValue').textContent = metrics.observations.length;
  $('distanceValue').textContent = metrics.distanceM == null ? '—' : metrics.distanceM.toFixed(1);
  $('collisionValue').textContent = sim.collisionCount;
  $('speedState').textContent = sim.running ? (sim.speedKph < 3 ? 'STOPPING' : 'MOVING') : 'STANDBY';
  $('speedState').className = `metric-chip ${sim.running ? 'cyan' : 'neutral'}`;
  $('hazardChip').textContent = metrics.distanceM == null ? 'CLEAR' : metrics.distanceM < 20 ? 'CRITICAL' : metrics.distanceM < 42 ? 'WATCH' : 'TRACKED';
  $('hazardChip').className = `metric-chip ${metrics.distanceM == null ? 'neutral' : metrics.distanceM < 20 ? 'red' : 'amber'}`;
  $('collisionChip').textContent = sim.collisionCount ? 'IMPACT' : 'NO IMPACT';
  $('collisionChip').className = `metric-chip ${sim.collisionCount ? 'red' : 'green'}`;

  $('systemMode').textContent = sim.running ? 'SIMULATION' : 'STANDBY';
  $('systemStateText').textContent = sim.running ? 'Simulation running; actors and observations are synthetic' : 'Ready for scenario execution';
  $('simClock').textContent = `T+${formatClock(sim.elapsed)}`;
  $('runStatus').textContent = sim.running ? 'RUNNING' : sim.elapsed > 0 ? 'PAUSED' : 'IDLE';
  $('runIndicator').classList.toggle('active', sim.running);
  $('runBtn').classList.toggle('button-running', sim.running);
  $('runButtonIcon').textContent = sim.running ? 'Ⅱ' : '▶';
  $('runButtonText').textContent = sim.running ? 'Pause simulation' : sim.elapsed > 0 ? 'Resume simulation' : 'Start simulation';

  $('actionValue').textContent = decision.action;
  $('actionReason').textContent = decision.reason;
  $('targetLaneValue').textContent = laneNames[sim.targetLane] || '—';
  $('safetyValue').textContent = decision.safety;
  $('safetyValue').className = decision.safety === 'NOMINAL' ? 'text-green' : decision.safety === 'MANEUVER' ? 'text-cyan' : 'text-amber';
  $('plannerCycleValue').textContent = sim.running ? '8.3 Hz' : '0 Hz';
  $('trackedValue').textContent = metrics.trackedCount;

  $('cameraCount').textContent = metrics.observations.length;
  $('cameraBar').style.width = `${Math.min(100, metrics.observations.length * 18)}%`;
  $('radarState').textContent = metrics.distanceM == null ? 'CLEAR' : `${metrics.distanceM.toFixed(0)} M`;
  $('radarBar').style.width = metrics.distanceM == null ? '4%' : `${Math.max(8, 100 - (metrics.distanceM / 65) * 100)}%`;
  $('confidenceValue').textContent = metrics.confidence ? `${Math.round(metrics.confidence * 100)}%` : '—';
  $('confidenceBar').style.width = `${metrics.confidence * 100}%`;
  updateActorTable(metrics.observations);
  $('elapsedValue').textContent = formatClock(sim.elapsed);
  $('progressValue').textContent = `${metrics.progress.toFixed(1)}%`;
  $('laneChangeValue').textContent = sim.laneChanges;
  $('safeStopValue').textContent = sim.safeStops;
  $('hazardsSeenValue').textContent = sim.hazardsSeen.size;
  $('completionValue').textContent = `${metrics.progress.toFixed(1)}%`;
  updateEventLog();
  renderChart();
}

function frame(now) {
  if (!previousFrame) previousFrame = now;
  const dt = Math.min((now - previousFrame) / 1000, 0.05);
  previousFrame = now;
  sim.update(dt);
  renderSimulation();
  if (now - lastUiUpdate > 150) { updateUI(); lastUiUpdate = now; }
  raf = requestAnimationFrame(frame);
}

function stopLoop() {
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  previousFrame = 0;
}

function setScenario(value) {
  sim.reset(value);
  $('scenarioDescription').textContent = sim.getScenarioDescription();
  $('systemStateText').textContent = 'Ready for scenario execution';
  renderSimulation(); updateUI();
}

$('runBtn').addEventListener('click', () => {
  if (sim.running) {
    sim.running = false;
    sim.addEvent('INFO', 'Simulation paused by operator.');
  } else {
    sim.running = true;
    sim.addEvent('INFO', sim.elapsed > 0 ? 'Simulation resumed.' : 'Simulation started. Virtual sensor streams active.');
  }
  updateUI();
});

$('resetBtn').addEventListener('click', () => {
  const scenario = $('scenarioSelect').value;
  setScenario(scenario);
});

$('scenarioSelect').addEventListener('change', e => setScenario(e.target.value));
$('clearLogBtn').addEventListener('click', () => { sim.events = []; updateEventLog(); });
$('exportBtn').addEventListener('click', () => {
  const data = JSON.stringify(sim.buildReport(), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `auvron-run-${sim.scenario}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  link.click(); URL.revokeObjectURL(url);
  sim.addEvent('INFO', 'Simulation report exported as JSON.'); updateUI();
});

$('scenarioDescription').textContent = sim.getScenarioDescription();
renderSimulation(); updateUI();
raf = requestAnimationFrame(frame);
