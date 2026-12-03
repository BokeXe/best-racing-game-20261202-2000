"use strict";
// Neon Ridge GP — a pocket grand prix on a ridge-top circuit at dusk.
// Pseudo-3D segment racer: curves, hills, rival cars, boost pads, 3 laps.
const cv = document.getElementById("game"), ctx = cv.getContext("2d");
const W = 960, H = 600;
const SEG = 200, RUMBLE = 3, ROADW = 2100, CAMH = 1050, CAMD = 0.84;
const MAXSPEED = SEG * 60, ACCEL = MAXSPEED / 4.2, BRAKE = -MAXSPEED * 0.9, DECEL = -MAXSPEED / 6;
const OFFROAD = -MAXSPEED * 0.75, CENTRI = 0.31, TOTAL_LAPS = 3;
const keys = {};
addEventListener("keydown", e => { keys[e.key.toLowerCase()] = true; if (e.key === " ") e.preventDefault(); });
addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });

function lastY() { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.y; }
function addSeg(curve, y) {
  const n = segments.length;
  segments.push({
    index: n, curve,
    p1: { y: lastY(), z: n * SEG }, p2: { y, z: (n + 1) * SEG },
    color: Math.floor(n / RUMBLE) % 2, cars: [], sprites: []
  });
}
function addRoad(enter, hold, leave, curve, dy) {
  const y0 = lastY(), y1 = y0 + dy * SEG, total = enter + hold + leave;
  for (let i = 0; i < enter; i++) addSeg(curve * i / enter, y0 + (y1 - y0) * i / total);
  for (let i = 0; i < hold; i++) addSeg(curve, y0 + (y1 - y0) * (enter + i) / total);
  for (let i = 0; i < leave; i++) addSeg(curve * (1 - i / leave), y0 + (y1 - y0) * (enter + hold + i) / total);
}
function buildTrack() {
  addRoad(25, 25, 25, 0, 0);            // start straight
  addRoad(30, 30, 30, 2.2, 6);          // sweeping right climb
  addRoad(25, 25, 25, -3.4, -4);        // hairpin left
  addRoad(20, 20, 20, 0, 14);           // ridge crest
  addRoad(35, 35, 35, 4.2, -10);        // fast right descent
  addRoad(25, 25, 25, -2.0, 3);
  addRoad(30, 30, 30, 0, -6);           // back straight
  addRoad(25, 25, 25, -4.6, 8);         // final left sweeper
  addRoad(20, 20, 20, 1.6, -5);
  for (let i = 0; i < 10; i++) addSeg(0, lastY());
  segments[findSeg(0).index + 2].color = 2; // start line
  trackLength = segments.length * SEG;
  // roadside sprites: pines, signs, rocks
  for (let i = 10; i < segments.length; i += 7) {
    const s = segments[i];
    s.sprites.push({ kind: i % 21 === 0 ? "sign" : "pine", off: (i % 14 === 0 ? 1.9 : -1.9) });
    if (i % 35 === 0) s.sprites.push({ kind: "rock", off: 2.6 });
  }
}
function findSeg(z) { return segments[Math.floor(z / SEG) % segments.length]; }

const CAR_COLORS = ["#ff5e8a", "#ffd23f", "#4dd0e1", "#9dff57", "#ff8a3d", "#c792ff", "#f5f5f5"];
function buildCars() {
  cars = [];
  for (let i = 0; i < 7; i++) {
    cars.push({
      z: (i + 2) * SEG * 6, off: (i % 3 - 1) * 0.45,
      speed: MAXSPEED * (0.52 + i * 0.045), color: CAR_COLORS[i], wobble: i * 1.7
    });
  }
}

let segments = [], trackLength = 0, cars = [];
let pos = 0, playerX = 0, speed = 0, lap = 1, raceTime = 0, state = "count", countT = 3.2, finished = false;
let shake = 0, boost = 0;
buildTrack(); buildCars();

function project(p, camX, camY, camZ) {
  const dz = p.z - camZ;
  p.scale = CAMD / Math.max(dz, 1);
  p.sx = W / 2 + p.scale * (p.x || 0) * W / 2;
  p.sy = H / 2 - p.scale * (p.y - camY) * H / 2;
  p.sw = p.scale * ROADW * W / 2;
}
function poly(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4); ctx.closePath(); ctx.fill();
}
function drawCar(x, y, w, color, player) {
  const h = w * 0.42;
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(x - w / 2, y - h * 0.12, w, h * 0.16);
  ctx.fillStyle = color; ctx.fillRect(x - w / 2, y - h * 0.62, w, h * 0.55);
  ctx.fillStyle = "#182038"; ctx.fillRect(x - w * 0.32, y - h, w * 0.64, h * 0.45);
  ctx.fillStyle = "#0d0d14";
  ctx.fillRect(x - w * 0.52, y - h * 0.3, w * 0.14, h * 0.3); ctx.fillRect(x + w * 0.38, y - h * 0.3, w * 0.14, h * 0.3);
  ctx.fillStyle = player ? "#ffe45e" : "#fff3b0";
  ctx.fillRect(x - w * 0.42, y - h * 0.55, w * 0.16, h * 0.14); ctx.fillRect(x + w * 0.26, y - h * 0.55, w * 0.16, h * 0.14);
  if (player && boost > 0) { ctx.fillStyle = "#57e6ff"; ctx.beginPath(); ctx.moveTo(x - w * 0.2, y); ctx.lineTo(x, y + h * 0.5); ctx.lineTo(x + w * 0.2, y); ctx.fill(); }
}
function drawSprite(kind, x, y, scale) {
  const s = scale * 30000;
  if (kind === "pine") {
    ctx.fillStyle = "#5a3a22"; ctx.fillRect(x - s * 0.04, y - s * 0.3, s * 0.08, s * 0.3);
    ctx.fillStyle = "#1e7a4f";
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x - s * 0.3, y - s * 0.25); ctx.lineTo(x + s * 0.3, y - s * 0.25); ctx.fill();
  } else if (kind === "sign") {
    ctx.fillStyle = "#ddd"; ctx.fillRect(x - s * 0.02, y - s * 0.5, s * 0.04, s * 0.5);
    ctx.fillStyle = "#ff5e8a"; ctx.fillRect(x - s * 0.22, y - s * 0.62, s * 0.44, s * 0.2);
  } else {
    ctx.fillStyle = "#8a93a6"; ctx.beginPath(); ctx.arc(x, y - s * 0.12, s * 0.16, 0, 7); ctx.fill();
  }
}
function render() {
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
  sky.addColorStop(0, "#241b4d"); sky.addColorStop(0.6, "#7b2d6b"); sky.addColorStop(1, "#ff8a5c");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffd9a0"; ctx.beginPath(); ctx.arc(W * 0.72, H * 0.3, 46, 0, 7); ctx.fill();
  ctx.fillStyle = "#2c2450";
  ctx.beginPath(); ctx.moveTo(0, H * 0.52);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, H * 0.52 - 26 - 18 * Math.sin(x * 0.011 + pos * 0.00002));
  ctx.lineTo(W, H * 0.55); ctx.lineTo(0, H * 0.55); ctx.fill();

  const base = findSeg(pos), basePct = (pos % SEG) / SEG;
  const playerSeg = findSeg(pos + CAMH * CAMD);
  const playerPct = ((pos + CAMH * CAMD) % SEG) / SEG;
  const playerY = playerSeg.p1.y + (playerSeg.p2.y - playerSeg.p1.y) * playerPct;
  let maxY = H, x = 0, dx = -(base.curve * basePct);
  const drawn = [];
  for (let n = 0; n < 110; n++) {
    const seg = segments[(base.index + n) % segments.length];
    const looped = seg.index < base.index;
    const camZ = pos - (looped ? trackLength : 0);
    seg.p1.x = x; seg.p2.x = x + dx;
    project(seg.p1, playerX * ROADW, playerY + CAMH, camZ);
    project(seg.p2, playerX * ROADW, playerY + CAMH, camZ);
    seg.p1.sx -= seg.p1.scale * playerX * ROADW * W / 2 * 0 + (playerX * seg.p1.sw);
    seg.p2.sx -= (playerX * seg.p2.sw);
    x += dx; dx += seg.curve;
    seg.clip = maxY;
    if (seg.p1.z <= camZ || seg.p2.sy >= seg.p1.sy || seg.p2.sy >= maxY) { drawn.push(null); continue; }
    drawn.push(seg);
    const c = seg.color;
    const grass = c === 2 ? "#e8e8e8" : c ? "#3f9e4d" : "#359145";
    const road = c === 2 ? "#f2f2f2" : c ? "#565b66" : "#5d626e";
    const rumble = c ? "#e8e8e8" : "#d6455a";
    ctx.fillStyle = grass; ctx.fillRect(0, seg.p2.sy, W, seg.p1.sy - seg.p2.sy);
    poly(seg.p1.sx - seg.p1.sw * 1.15, seg.p1.sy, seg.p1.sx + seg.p1.sw * 1.15, seg.p1.sy,
         seg.p2.sx + seg.p2.sw * 1.15, seg.p2.sy, seg.p2.sx - seg.p2.sw * 1.15, seg.p2.sy, rumble);
    poly(seg.p1.sx - seg.p1.sw, seg.p1.sy, seg.p1.sx + seg.p1.sw, seg.p1.sy,
         seg.p2.sx + seg.p2.sw, seg.p2.sy, seg.p2.sx - seg.p2.sw, seg.p2.sy, road);
    if (c === 1) poly(seg.p1.sx - seg.p1.sw * 0.02, seg.p1.sy, seg.p1.sx + seg.p1.sw * 0.02, seg.p1.sy,
         seg.p2.sx + seg.p2.sw * 0.02, seg.p2.sy, seg.p2.sx - seg.p2.sw * 0.02, seg.p2.sy, "#f7f7f7");
    maxY = seg.p1.sy;
  }
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n]; if (!seg) continue;
    for (const sp of seg.sprites) {
      const sx = seg.p1.sx + sp.off * seg.p1.sw;
      drawSprite(sp.kind, sx, seg.p1.sy, seg.p1.scale);
    }
    for (const car of seg.cars) {
      const pct = ((car.z % SEG) / SEG);
      const scale = seg.p1.scale + (seg.p2.scale - seg.p1.scale) * pct;
      const sx = seg.p1.sx + (seg.p2.sx - seg.p1.sx) * pct + car.off * (seg.p1.sw + (seg.p2.sw - seg.p1.sw) * pct);
      const sy = seg.p1.sy + (seg.p2.sy - seg.p1.sy) * pct;
      if (sy > seg.clip) continue;
      drawCar(sx, sy, scale * 300000, car.color, false);
    }
  }
  const bounce = Math.sin(raceTime * 30) * speed / MAXSPEED * 2 + (shake > 0 ? (Math.random() - 0.5) * 8 : 0);
  drawCar(W / 2, H - 26 + bounce, 230, "#2f7bff", true);
  drawMinimap();
}
function drawMinimap() {
  const mm = document.getElementById("minimap").getContext("2d");
  mm.clearRect(0, 0, 180, 120);
  mm.strokeStyle = "#9fd8ff"; mm.lineWidth = 3; mm.beginPath();
  for (let i = 0; i < segments.length; i += 6) {
    const t = i / segments.length * Math.PI * 2;
    const x = 90 + Math.cos(t) * 62 + Math.sin(t * 3) * 10, y = 60 + Math.sin(t) * 38;
    i === 0 ? mm.moveTo(x, y) : mm.lineTo(x, y);
  }
  mm.closePath(); mm.stroke();
  const t = (pos / trackLength) * Math.PI * 2;
  mm.fillStyle = "#ffe45e"; mm.beginPath();
  mm.arc(90 + Math.cos(t) * 62 + Math.sin(t * 3) * 10, 60 + Math.sin(t) * 38, 4, 0, 7); mm.fill();
}
function update(dt) {
  if (state === "count") {
    countT -= dt;
    document.getElementById("banner").textContent = countT > 0.4 ? Math.ceil(countT) : "GO!";
    if (countT <= 0) { state = "race"; document.getElementById("banner").textContent = ""; }
    return;
  }
  if (finished) return;
  raceTime += dt;
  const seg = findSeg(pos);
  const speedPct = speed / MAXSPEED;
  const dx = dt * 2.2 * speedPct;
  if (keys["arrowleft"] || keys["a"]) playerX -= dx;
  if (keys["arrowright"] || keys["d"]) playerX += dx;
  playerX -= dx * speedPct * seg.curve * CENTRI;
  if (keys["arrowup"] || keys["w"]) speed += ACCEL * dt;
  else if (keys["arrowdown"] || keys["s"]) speed += BRAKE * dt;
  else speed += DECEL * dt;
  if ((keys[" "] ) && boost <= 0 && speed > MAXSPEED * 0.5) boost = 1.6;
  if (boost > 0) { boost -= dt; speed += ACCEL * 0.8 * dt; }
  if (playerX < -1 || playerX > 1) speed += OFFROAD * dt * speedPct;
  playerX = Math.max(-2.2, Math.min(2.2, playerX));
  speed = Math.max(0, Math.min(speed, MAXSPEED * (boost > 0 ? 1.25 : 1)));
  if (keys["r"]) { playerX = 0; speed = Math.min(speed, MAXSPEED * 0.3); }
  const oldPos = pos;
  pos += speed * dt;
  if (pos >= trackLength) { pos -= trackLength; lap++; if (lap > TOTAL_LAPS) { finished = true; document.getElementById("banner").textContent = "FINISH! " + fmtTime(raceTime); } }
  // rival cars
  for (const s of segments) s.cars.length = 0;
  let ahead = 0;
  for (const car of cars) {
    car.z += car.speed * dt;
    if (car.z >= trackLength) car.z -= trackLength;
    car.off += Math.sin(raceTime * 0.7 + car.wobble) * dt * 0.15;
    car.off = Math.max(-0.8, Math.min(0.8, car.off));
    findSeg(car.z).cars.push(car);
    let rel = car.z - pos; if (rel < -trackLength / 2) rel += trackLength; if (rel > trackLength / 2) rel -= trackLength;
    if (rel > 0) ahead++;
    if (Math.abs(rel) < SEG * 0.8 && Math.abs(car.off - playerX) < 0.32 && speed > car.speed) {
      speed = car.speed * 0.92; shake = 0.25;
    }
  }
  shake = Math.max(0, shake - dt);
  document.getElementById("lap").textContent = "LAP " + Math.min(lap, TOTAL_LAPS) + "/" + TOTAL_LAPS;
  document.getElementById("pos").textContent = "POS " + (ahead + 1) + "/8";
  document.getElementById("speed").textContent = Math.round(speed / MAXSPEED * 287) + " km/h";
  document.getElementById("time").textContent = fmtTime(raceTime);
}
function fmtTime(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + s.toFixed(1).padStart(4, "0"); }
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  update(dt); render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// screenshot hooks: ?shot=play jumps into the race at speed
const q = new URLSearchParams(location.search);
if (q.get("shot")) {
  state = "race"; document.getElementById("banner").textContent = "";
  pos = trackLength * (q.get("shot") === "end" ? 0.86 : 0.3);
  speed = MAXSPEED * 0.85; lap = q.get("shot") === "end" ? 3 : 2; raceTime = 96.4;
  cars.forEach((c, i) => { c.z = pos + SEG * (7 + i * 5); c.off = (i % 3 - 1) * 0.4; });
  if (q.get("shot") === "end") { finished = true; document.getElementById("banner").textContent = "FINISH! 2:41.7"; }
  keys["arrowup"] = true;
}
