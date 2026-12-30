import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createIsuzu67Seater4x2 } from './isuzuBus.js';
import {
  createWorld,
  groundHeight,
  terrainSlope,
  getRoadFrame,
  MAIN_ROAD_Z,
  TOWN_B_Z,
  HIGHWAY_START_Z,
} from './world.js';

const { clamp, lerp } = THREE.MathUtils;

/* =====================================================================
   1. SCENE, CAMERA, RENDERER
   ===================================================================== */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 95, 280);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 900);
camera.position.set(22, 13, 34);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

/* =====================================================================
   2. UI
   ===================================================================== */
const topRightBar = document.createElement('div');
Object.assign(topRightBar.style, {
  position: 'fixed',
  top: '14px',
  right: '14px',
  zIndex: '10',
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: '8px',
  maxWidth: '58vw',
  fontFamily: 'system-ui, -apple-system, sans-serif',
});
document.body.appendChild(topRightBar);

function makeButton(label) {
  const btn = document.createElement('button');
  btn.textContent = label;
  Object.assign(btn.style, {
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: '600',
    color: '#f8fafc',
    backgroundColor: '#0f172a',
    border: '1px solid #475569',
    borderRadius: '8px',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
  });
  btn.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus on the game
  return btn;
}

const busBtn = makeButton('Bus 2/3 (B)');
const viewBtn = makeButton('View: Orbit (V)');
const autoBtn = makeButton('Auto: OFF (C)');
const warpBtn = makeButton('Warp: 1x (T)');
const engineBtn = makeButton('Engine: OFF (E)');
const gateBtn = makeButton('Gate: AUTO');
[busBtn, viewBtn, autoBtn, warpBtn, engineBtn, gateBtn].forEach((b) => topRightBar.appendChild(b));

const statusBadge = document.createElement('div');
Object.assign(statusBadge.style, {
  position: 'fixed',
  top: '14px',
  left: '14px',
  zIndex: '10',
  padding: '9px 12px',
  fontSize: '12px',
  lineHeight: '1.45',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  color: '#f8fafc',
  backgroundColor: 'rgba(15, 23, 42, 0.9)',
  border: '1px solid #475569',
  borderRadius: '10px',
  pointerEvents: 'none',
  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)',
});
document.body.appendChild(statusBadge);

const routeBox = document.createElement('div');
Object.assign(routeBox.style, {
  position: 'fixed',
  bottom: '172px',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: '10',
  width: '340px',
  maxWidth: 'calc(100vw - 20px)',
  padding: '7px 10px',
  fontSize: '11px',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  color: '#f8fafc',
  backgroundColor: 'rgba(15, 23, 42, 0.88)',
  border: '1px solid #475569',
  borderRadius: '10px',
  pointerEvents: 'none',
});
routeBox.innerHTML = `
  <div style="display:flex;justify-content:space-between;font-weight:700;">
    <span>TOWN A</span><span id="routeText" style="color:#cbd5e1;font-weight:600;"></span><span>TOWN B</span>
  </div>
  <div style="position:relative;margin-top:5px;height:6px;border-radius:999px;background:#1e293b;border:1px solid #334155;">
    <div id="routeDot" style="position:absolute;top:-4px;left:0;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:#38bdf8;border:2px solid #0f172a;"></div>
  </div>`;
document.body.appendChild(routeBox);
const routeText = routeBox.querySelector('#routeText');
const routeDot = routeBox.querySelector('#routeDot');

const dashCanvas = document.createElement('canvas');
dashCanvas.width = 540;
dashCanvas.height = 150;
Object.assign(dashCanvas.style, {
  position: 'fixed',
  bottom: '12px',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: '10',
  maxWidth: 'calc(100vw - 20px)',
  height: 'auto',
  borderRadius: '12px',
  border: '1px solid #475569',
  backgroundColor: 'rgba(15, 23, 42, 0.94)',
  boxShadow: '0 8px 20px rgba(0, 0, 0, 0.4)',
  pointerEvents: 'none',
});
document.body.appendChild(dashCanvas);
const dashCtx = dashCanvas.getContext('2d');

function drawAnalogGauge(ctx, opts) {
  const {
    cx, cy, radius, title, unitLabel, ticks, minorStep, minVal, maxVal, value,
    needleColor = '#f87171',
    accentColor = '#38bdf8',
  } = opts;
  const startAngle = Math.PI * 0.78;
  const endAngle = Math.PI * 2.22;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#090d16';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#334155';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius - 10, startAngle, endAngle);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();

  if (minorStep > 0) {
    const majorSet = new Set(ticks);
    for (let v = minVal; v <= maxVal + minorStep * 0.01; v += minorStep) {
      const rv = Math.round(v * 1000) / 1000;
      if (majorSet.has(rv)) continue;
      const angle = startAngle + clamp((rv - minVal) / (maxVal - minVal), 0, 1) * (endAngle - startAngle);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * (radius - 14), cy + Math.sin(angle) * (radius - 14));
      ctx.lineTo(cx + Math.cos(angle) * (radius - 8), cy + Math.sin(angle) * (radius - 8));
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#64748b';
      ctx.stroke();
    }
  }
  for (let i = 0; i < ticks.length; i++) {
    const tVal = ticks[i];
    const angle = startAngle + clamp((tVal - minVal) / (maxVal - minVal), 0, 1) * (endAngle - startAngle);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * (radius - 17), cy + Math.sin(angle) * (radius - 17));
    ctx.lineTo(cx + Math.cos(angle) * (radius - 7.5), cy + Math.sin(angle) * (radius - 7.5));
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();
    ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f1f5f9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(tVal), cx + Math.cos(angle) * (radius - 26.5), cy + Math.sin(angle) * (radius - 26.5));
  }
  ctx.font = 'bold 9.5px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = accentColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, cx, cy - 14);
  ctx.font = '8px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(unitLabel, cx, cy + 19);

  const needleAngle = startAngle + ((clamp(value, minVal, maxVal) - minVal) / (maxVal - minVal)) * (endAngle - startAngle);
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAngle) * 7, cy - Math.sin(needleAngle) * 7);
  ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 14), cy + Math.sin(needleAngle) * (radius - 14));
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = needleColor;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.restore();
}

function renderDashboard({ kpaHundredUnits, rpmHundredUnits, kmh }) {
  dashCtx.clearRect(0, 0, dashCanvas.width, dashCanvas.height);
  drawAnalogGauge(dashCtx, {
    cx: 92, cy: 76, radius: 60, title: 'TANK kPa', unitLabel: 'x100 kPa',
    ticks: [0, 5, 10, 15], minorStep: 1, minVal: 0, maxVal: 15, value: kpaHundredUnits,
    needleColor: kpaHundredUnits < 4.1 ? '#ef4444' : '#38bdf8', accentColor: '#38bdf8',
  });
  drawAnalogGauge(dashCtx, {
    cx: 270, cy: 76, radius: 60, title: 'REV', unitLabel: 'x100 r/min',
    ticks: [0, 5, 10, 15, 20, 25, 30], minorStep: 1, minVal: 0, maxVal: 30, value: rpmHundredUnits,
    needleColor: rpmHundredUnits > 24 ? '#f97316' : '#facc15', accentColor: '#facc15',
  });
  drawAnalogGauge(dashCtx, {
    cx: 448, cy: 76, radius: 60, title: 'SPEED', unitLabel: 'km/h',
    ticks: [0, 20, 40, 60, 80, 100, 120, 140], minorStep: 10, minVal: 0, maxVal: 140, value: kmh,
    needleColor: '#4ade80', accentColor: '#4ade80',
  });
}

/* =====================================================================
   3. CAMERA CONTROLS + LIGHTING
   ===================================================================== */
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minDistance = 5;
controls.maxDistance = 95;

scene.add(new THREE.AmbientLight(0xffffff, 0.65));

const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
const LIGHT_OFFSET = new THREE.Vector3(28, 42, 24);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 180;
const SHADOW_EXTENT = 60;
dirLight.shadow.camera.left = -SHADOW_EXTENT;
dirLight.shadow.camera.right = SHADOW_EXTENT;
dirLight.shadow.camera.top = SHADOW_EXTENT;
dirLight.shadow.camera.bottom = -SHADOW_EXTENT;
scene.add(dirLight);
scene.add(dirLight.target);

function updateSun(pos) {
  const sx = Math.round(pos.x / 4) * 4;
  const sz = Math.round(pos.z / 4) * 4;
  dirLight.target.position.set(sx, pos.y, sz);
  dirLight.position.set(sx + LIGHT_OFFSET.x, pos.y + LIGHT_OFFSET.y, sz + LIGHT_OFFSET.z);
}

// One cabin light, always in the scene (changing the light count would force shader recompiles)
const cabinLight = new THREE.PointLight(0xfff1d6, 0, 12, 1.4);
scene.add(cabinLight);

/* =====================================================================
   4. WEB AUDIO: diesel engine, low-air buzzer, air hiss, wind/road noise
   ===================================================================== */
let audioCtx = null;
let engineLowOsc = null;
let engineHarmOsc = null;
let engineFilter = null;
let engineGain = null;
let buzzerOsc = null;
let buzzerGain = null;
let windGain = null;
let windFilter = null;
let hissNoiseBuffer = null;

function createHissNoiseBuffer(ctx) {
  const sampleCount = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.55);
  return buffer;
}

function playAirHiss({ duration = 0.24, volume = 0.14, startFreq = 3200, endFreq = 1600 } = {}) {
  if (!audioCtx || audioCtx.state !== 'running') return;
  if (!hissNoiseBuffer) hissNoiseBuffer = createHissNoiseBuffer(audioCtx);
  const t = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = hissNoiseBuffer;
  const bandpass = audioCtx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(startFreq, t);
  bandpass.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
  bandpass.Q.setValueAtTime(1.3, t);
  const highpass = audioCtx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(1100, t);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.001, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(bandpass);
  bandpass.connect(highpass);
  highpass.connect(gain);
  gain.connect(audioCtx.destination);
  src.start(t);
  src.stop(t + duration + 0.02);
}

function initAudioIfNeeded() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    const t = audioCtx.currentTime;

    engineLowOsc = audioCtx.createOscillator();
    engineHarmOsc = audioCtx.createOscillator();
    engineFilter = audioCtx.createBiquadFilter();
    engineGain = audioCtx.createGain();
    engineLowOsc.type = 'sawtooth';
    engineHarmOsc.type = 'triangle';
    engineLowOsc.frequency.setValueAtTime(36, t);
    engineHarmOsc.frequency.setValueAtTime(72, t);
    engineFilter.type = 'lowpass';
    engineFilter.frequency.setValueAtTime(160, t);
    engineGain.gain.setValueAtTime(0, t);
    engineLowOsc.connect(engineFilter);
    engineHarmOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineLowOsc.start();
    engineHarmOsc.start();

    buzzerOsc = audioCtx.createOscillator();
    buzzerGain = audioCtx.createGain();
    buzzerOsc.type = 'sawtooth';
    buzzerOsc.frequency.setValueAtTime(520, t);
    buzzerGain.gain.setValueAtTime(0, t);
    buzzerOsc.connect(buzzerGain);
    buzzerGain.connect(audioCtx.destination);
    buzzerOsc.start();

    // wind + road rumble: looping noise, louder and brighter with speed (a big part of "feeling" fast)
    const len = audioCtx.sampleRate * 2;
    const nb = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const nd = nb.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.06 * w) / 1.06; // brown-ish noise
      nd[i] = last * 3.2;
    }
    const noiseSrc = audioCtx.createBufferSource();
    noiseSrc.buffer = nb;
    noiseSrc.loop = true;
    windFilter = audioCtx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.setValueAtTime(300, t);
    windGain = audioCtx.createGain();
    windGain.gain.setValueAtTime(0, t);
    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(audioCtx.destination);
    noiseSrc.start();

    hissNoiseBuffer = createHissNoiseBuffer(audioCtx);
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}

function updateAudio(isEngineOn, rpm, throttlePressed, shouldBuzz, nowSec, speedAbs) {
  if (!audioCtx || audioCtx.state !== 'running') return;
  const t = audioCtx.currentTime;

  if (!isEngineOn) {
    engineGain.gain.setTargetAtTime(0, t, 0.08);
  } else {
    const baseFreq = clamp((rpm / 60) * 2.0, 22, 110);
    engineLowOsc.frequency.setTargetAtTime(baseFreq, t, 0.05);
    engineHarmOsc.frequency.setTargetAtTime(baseFreq * 2, t, 0.05);
    engineFilter.frequency.setTargetAtTime(throttlePressed ? 360 : 175, t, 0.06);
    engineGain.gain.setTargetAtTime(throttlePressed ? 0.085 : 0.045, t, 0.06);
  }
  if (!shouldBuzz) {
    buzzerGain.gain.setTargetAtTime(0, t, 0.03);
  } else {
    const on = Math.sin(nowSec * 14) > 0;
    buzzerOsc.frequency.setTargetAtTime(on ? 540 : 440, t, 0.01);
    buzzerGain.gain.setTargetAtTime(on ? 0.045 : 0.005, t, 0.02);
  }
  const sn = clamp(speedAbs / 33, 0, 1);
  windGain.gain.setTargetAtTime(Math.pow(sn, 1.4) * 0.16, t, 0.12);
  windFilter.frequency.setTargetAtTime(220 + sn * 1500, t, 0.12);
}

/* =====================================================================
   5. WORLD + BUSES
   ===================================================================== */
const world = createWorld(scene, 12.72);
const yard = world.yard;
const gate = world.gate;

const busConfigs = [
  { name: 'Bus 1 · Red', destination: 'ISUZU F-SERIES', stripeColor: 0xd71920, accentColor: 0x1e2a4a, seatColor: 0x9b1c1c },
  { name: 'Bus 2 · Blue', destination: 'TOWN B EXPRESS', stripeColor: 0x1d4ed8, accentColor: 0xfacc15, seatColor: 0x1e40af },
  { name: 'Bus 3 · Green', destination: 'TOWN A - TOWN B', stripeColor: 0x15803d, accentColor: 0x111827, seatColor: 0x166534 },
];

function prepareModel(model) {
  model.bus.rotation.order = 'YXZ'; // yaw, then pitch (local Z), then roll (local X)
  model.axleF = model.bus.userData.frontAxleX;
  model.axleR = model.bus.userData.rearAxleX;
  model.susp = null;
  return model;
}

const vehicles = busConfigs.map((cfg, i) => {
  const model = prepareModel(createIsuzu67Seater4x2(cfg));
  const slot = world.parkSlots[i];
  model.bus.position.set(slot.x, groundHeight(slot.x, slot.z), slot.z);
  model.bus.rotation.y = slot.rotY;
  scene.add(model.bus);
  return Object.assign(model, {
    name: cfg.name,
    engineOn: false,
    gearIndex: 1, // Neutral
    handBrakeOn: true,
    airPsi: i === 1 ? 48 : 100, // the blue bus starts low: build air before you can move
    compressorEngaged: false,
    wasCompressorEngaged: false,
    speed: 0,
    rpm: 0,
    steerWheel: 0, // -1 .. 1 (steering wheel position)
    steerAngle: 0, // actual centre-line road-wheel angle (rad)
    wasFootBrake: false,
    footBrakeHold: 0,
    highGearBlocked: false,
    odo: 0,
    autopilot: false,
    cruise: 27, // m/s (97 km/h)
  });
});

let activeIndex = 1; // Bus 2 (blue) is the one you drive
const activeVehicle = () => vehicles[activeIndex];

/* =====================================================================
   6. GEARBOX / PHYSICS CONSTANTS
   ===================================================================== */
const GEAR_SEQUENCE = ['R', 'N', '1', '2', '3', '4', '5', '6'];
// Top speed 33.3 m/s = 120 km/h (a real F-Series is limiter-fitted at 80 km/h; this is the unrestricted highway version)
const GEAR_SPECS = {
  R: { maxSpeed: 6.0, accel: 4.2, canLaunch: true },
  N: { maxSpeed: 0, accel: 0, canLaunch: false },
  '1': { maxSpeed: 6.5, accel: 6.0, canLaunch: true },
  '2': { maxSpeed: 11.5, accel: 5.2, canLaunch: true },
  '3': { maxSpeed: 17.5, accel: 4.6, canLaunch: false },
  '4': { maxSpeed: 24.0, accel: 4.0, canLaunch: false },
  '5': { maxSpeed: 29.0, accel: 3.4, canLaunch: false },
  '6': { maxSpeed: 33.3, accel: 2.8, canLaunch: false },
};
const TOP_SPEED = 33.3;

const GRAVITY = 9.81;
const FOOT_BRAKE_DECEL = 7.5;
const HANDBRAKE_DECEL = 15.0;
const LAT_ACCEL = 3.5; // m/s^2 used to limit road-wheel angle at speed
const MAX_STEER = 0.62; // rad at a standstill (~35 deg)
const STEER_RATE = 1.8; // steering wheel units / s
const STEER_RETURN = 2.2;
const HALF_TRACK = 1.09;

const CUT_OUT_PSI = 100;
const CUT_IN_PSI = 88;
const LOW_AIR_WARNING_PSI = 60;
const SPRING_BRAKE_LOCK_PSI = 30;
const MIN_DRIVE_PSI = 65;

const IDLE_INPUT = { throttle: false, brake: false, steer: 0 };

// coasting resistance: rolling + aero (grows with speed)
const coastDrag = (v) => 0.3 + 0.0005 * v * v;

// Maximum road-wheel angle for a given speed (real vehicles steer only a few degrees at highway speed)
function wheelAngleLimit(speed, wheelbase) {
  const a = Math.atan((wheelbase * LAT_ACCEL) / (speed * speed + 1e-3));
  return Math.min(MAX_STEER, a);
}

// Ackermann: inner wheel turns more than the outer one; angles are what you SEE on the wheels
function setSteerAngles(obj, dc) {
  const L = obj.wheelbase;
  const tn = Math.tan(dc);
  obj.frontSteerPivots.forEach((p) => {
    const rightSide = p.position.z > 0;
    const den = rightSide ? L + HALF_TRACK * tn : L - HALF_TRACK * tn;
    p.rotation.y = Math.atan((L * tn) / den);
  });
}

/* =====================================================================
   7. SUSPENSION / BODY POSE: wheels follow the ground, the body rides on springs
   ===================================================================== */
const SUSP = { w: 7.0, z: 0.3, pw: 6.0, pz: 0.32 };

function updateBodyPose(v, dt) {
  const bus = v.bus;
  const psi = bus.rotation.y;
  const c = Math.cos(psi);
  const s = Math.sin(psi);
  const px = bus.position.x;
  const pz = bus.position.z;
  const h = (lx, lz) => groundHeight(px + c * lx + s * lz, pz - s * lx + c * lz);

  const hFL = h(v.axleF, -HALF_TRACK);
  const hFR = h(v.axleF, HALF_TRACK);
  const hRL = h(v.axleR, -HALF_TRACK);
  const hRR = h(v.axleR, HALF_TRACK);
  const hF = (hFL + hFR) / 2;
  const hR = (hRL + hRR) / 2;
  const span = v.axleF - v.axleR;
  const gY = hR + ((hF - hR) * -v.axleR) / span;
  const gP = Math.atan((hF - hR) / span); // nose-up positive
  const gR = Math.atan(((hFL + hRL) / 2 - (hFR + hRR) / 2) / (2 * HALF_TRACK)); // left higher -> positive

  let sp = v.susp;
  if (!sp) {
    sp = v.susp = { y: gY, vy: 0, p: gP, vp: 0, r: gR, vr: 0, gy: gY, gp: gP, gr: gR };
  } else if (dt > 1e-5) {
    const dgy = (gY - sp.gy) / dt;
    const dgp = (gP - sp.gp) / dt;
    const dgr = (gR - sp.gr) / dt;
    sp.vy += (SUSP.w * SUSP.w * (gY - sp.y) + 2 * SUSP.z * SUSP.w * (dgy - sp.vy)) * dt;
    sp.y += sp.vy * dt;
    sp.vp += (SUSP.pw * SUSP.pw * (gP - sp.p) + 2 * SUSP.pz * SUSP.pw * (dgp - sp.vp)) * dt;
    sp.p += sp.vp * dt;
    sp.vr += (SUSP.w * SUSP.w * (gR - sp.r) + 2 * SUSP.z * SUSP.w * (dgr - sp.vr)) * dt;
    sp.r += sp.vr * dt;
    sp.gy = gY;
    sp.gp = gP;
    sp.gr = gR;
  }
  bus.position.y = sp.y;
  bus.rotation.z = sp.p;
  bus.rotation.x = sp.r;
}

/* =====================================================================
   8. TRAFFIC (left-hand traffic)
   ===================================================================== */
const carBodyGeo = new THREE.BoxGeometry(4.4, 1.1, 2.0);
const carCabinGeo = new THREE.BoxGeometry(2.3, 0.8, 1.75);
const carWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12).rotateX(Math.PI / 2);
const carCabinMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.6 });
const carWheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });

function makeCar(colorHex) {
  const car = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.25 });
  const chassis = new THREE.Mesh(carBodyGeo, mat);
  chassis.position.y = 0.85;
  chassis.castShadow = true;
  car.add(chassis);
  const cabin = new THREE.Mesh(carCabinGeo, carCabinMat);
  cabin.position.set(-0.2, 1.75, 0);
  cabin.castShadow = true;
  car.add(cabin);
  [[1.45, 0.95], [1.45, -0.95], [-1.45, 0.95], [-1.45, -0.95]].forEach(([x, z]) => {
    const w = new THREE.Mesh(carWheelGeo, carWheelMat);
    w.position.set(x, 0.36, z);
    car.add(w);
  });
  car.rotation.order = 'YXZ';
  return car;
}

const CAR_COLORS = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xa855f7, 0xe5e7eb, 0x0ea5e9, 0x84cc16];
const CAR_OFFSETS = [-1.2, 1.2];
const BUS_OFFSETS = [-4.9, -2.45, 0, 2.45, 4.9];

// Car-following: every traffic vehicle looks ahead along its own direction of travel and slows or stops for
// anything in its lane (other cars, depot buses, YOUR bus). That is what stops vehicles driving through each other.
function trafficSpeedTarget(self, px, pz, tx, tz, halfLen, cruise, cur) {
  const look = 6 + 1.6 * cur;
  let gapMin = Infinity;
  for (const c of obstacleCircles) {
    if (c.owner === self) continue;
    const rx = c.x - px;
    const rz = c.z - pz;
    const ahead = rx * tx + rz * tz;
    if (ahead <= 0.01) continue;
    const gap = ahead - halfLen - c.r;
    if (gap > look) continue;
    if (Math.abs(-rx * tz + rz * tx) > 1.3 + c.r) continue; // not in my lane
    if (gap < gapMin) gapMin = gap;
  }
  if (gapMin === Infinity) return cruise;
  return clamp((gapMin - 2.5) * 0.9, 0, cruise);
}

const townCars = [];
function addTownCar(color, townZ, dirX, startX, speed) {
  const obj = makeCar(color);
  obj.position.set(startX, 0.04, townZ + (dirX > 0 ? -3.2 : 3.2)); // on the road surface; eastbound drives in the -Z lane
  obj.rotation.y = dirX > 0 ? 0 : Math.PI;
  scene.add(obj);
  townCars.push({ obj, dirX, speed, cruise: speed, kind: 'car' });
}
addTownCar(CAR_COLORS[0], MAIN_ROAD_Z, 1, -60, 9.5);
addTownCar(CAR_COLORS[1], MAIN_ROAD_Z, -1, 75, 8.5);
addTownCar(CAR_COLORS[2], MAIN_ROAD_Z, 1, 40, 7.5);
addTownCar(CAR_COLORS[3], TOWN_B_Z, 1, -80, 9.0);
addTownCar(CAR_COLORS[4], TOWN_B_Z, -1, 60, 8.0);
addTownCar(CAR_COLORS[5], TOWN_B_Z, -1, -20, 7.0);

function updateTownCars(h) {
  for (const t of townCars) {
    const vT = trafficSpeedTarget(t, t.obj.position.x, t.obj.position.z, t.dirX, 0, 2.3, t.cruise, t.speed);
    t.speed += clamp(vT - t.speed, -7 * h, 2.5 * h);
    t.obj.position.x += t.dirX * t.speed * h;
    if (t.dirX > 0 && t.obj.position.x > 130) t.obj.position.x = -130;
    if (t.dirX < 0 && t.obj.position.x < -130) t.obj.position.x = 130;
  }
}

const highwayTraffic = [];
function addHighwayVehicle(kind, dir, speed) {
  let obj;
  let spin = null;
  if (kind === 'bus') {
    const m = prepareModel(
      createIsuzu67Seater4x2({
        stripeColor: [0xf59e0b, 0x7c3aed, 0x0891b2][highwayTraffic.length % 3],
        accentColor: 0x111827,
        destination: dir > 0 ? 'TOWN B' : 'TOWN A',
      })
    );
    obj = m.bus;
    spin = m.allSpinWheels;
  } else {
    obj = makeCar(CAR_COLORS[highwayTraffic.length % CAR_COLORS.length]);
  }
  scene.add(obj);
  const t = { kind, obj, spin, dir, speed, cruise: speed, z: 0 };
  respawnTraffic(t, 0);
  placeHighwayVehicle(t);
  highwayTraffic.push(t);
}

function respawnTraffic(t, playerZ) {
  t.speed = t.cruise;
  for (let attempt = 0; attempt < 10; attempt++) {
    const sign = Math.random() < 0.5 ? -1 : 1;
    const z = playerZ + sign * (350 + Math.random() * 1000);
    if (!(z > 450 && z < 99300)) continue;
    // never spawn on top of another vehicle in the same lane
    if (highwayTraffic.some((o) => o !== t && o.dir === t.dir && Math.abs(o.z - z) < 45)) continue;
    t.z = z;
    return;
  }
  t.z = playerZ < 50000 ? 99000 : 700;
}

function placeHighwayVehicle(t) {
  const f = getRoadFrame(t.z);
  const off = t.dir > 0 ? 2.9 : -2.9; // northbound = left lane = +X side
  t.obj.position.set(f.x + f.nx * off, f.y + 0.07, t.z + f.nz * off); // on top of the asphalt
  t.obj.rotation.y = Math.atan2(-t.dir / f.len, (t.dir * f.dxdz) / f.len);
  t.obj.rotation.z = Math.atan((t.dir * f.dydz) / f.len);
}

function updateHighwayTraffic(h, playerZ) {
  for (const t of highwayTraffic) {
    const f = getRoadFrame(t.z);
    const vT = trafficSpeedTarget(
      t,
      t.obj.position.x,
      t.obj.position.z,
      (t.dir * f.dxdz) / f.len,
      t.dir / f.len,
      t.kind === 'bus' ? 6.4 : 2.3,
      t.cruise,
      t.speed
    );
    t.speed += clamp(vT - t.speed, -7 * h, 2.5 * h);
    t.z += t.dir * t.speed * h;
    if (Math.abs(t.z - playerZ) > 1500 || t.z < 400 || t.z > 99400) respawnTraffic(t, playerZ);
    placeHighwayVehicle(t);
    if (t.spin) {
      const d = (t.speed * h) / 0.54;
      t.spin.forEach((gp) => (gp.rotation.z -= d));
    }
  }
}
for (let i = 0; i < 10; i++) addHighwayVehicle('car', i % 2 === 0 ? 1 : -1, 22 + Math.random() * 8);
addHighwayVehicle('bus', 1, 21);
addHighwayVehicle('bus', -1, 23);

/* =====================================================================
   9. DEPOT BUSES: drive out of the yard, away up the highway, come back, reverse/drive into a bay
   ===================================================================== */
// ---- path builder (kinematic bicycle: heading changes by curvature * distance) ----
function newPath() {
  return { x: [], z: [], psi: [], dir: [], vmax: [], kap: [], s: [], stops: [] };
}
function pathAdd(p, x, z, psi, dir, vmax, kap) {
  const n = p.x.length;
  p.s.push(n ? p.s[n - 1] + Math.hypot(x - p.x[n - 1], z - p.z[n - 1]) : 0);
  p.x.push(x);
  p.z.push(z);
  p.psi.push(psi);
  p.dir.push(dir);
  p.vmax.push(vmax);
  p.kap.push(kap);
}
function pathMove(st, p, length, kappa, dir, vmax) {
  const n = Math.max(1, Math.ceil(length / 0.5));
  const ds = (dir * length) / n;
  for (let i = 0; i < n; i++) {
    const mid = st.psi + 0.5 * kappa * ds;
    st.x += Math.cos(mid) * ds;
    st.z -= Math.sin(mid) * ds;
    st.psi += kappa * ds;
    pathAdd(p, st.x, st.z, st.psi, dir, vmax, kappa);
  }
}
const pathStop = (p) => p.stops.push(p.s[p.s.length - 1]);

const DEPOT_R = 9;

// Reverse straight out of the bay, reverse arc to face the gate, drive out and away up the highway (z = 900)
function buildDeparturePath(bx, bz) {
  const laneX = 3.8;
  const p = newPath();
  const st = { x: bx, z: bz, psi: 0 };
  pathAdd(p, st.x, st.z, st.psi, -1, 2.2, 0);
  pathMove(st, p, bx - DEPOT_R - laneX, 0, -1, 2.2);
  pathMove(st, p, (Math.PI / 2) * DEPOT_R, 1 / DEPOT_R, -1, 2.6);
  pathStop(p); // gear change: reverse -> forward
  pathMove(st, p, 46 - st.z, 0, 1, 6.5);
  for (let z = 50; z <= 900; z += 4) {
    const f = getRoadFrame(z);
    const t = clamp((z - 70) / 60, 0, 1);
    pathAdd(p, lerp(laneX, f.x + f.nx * 2.9, t), z + f.nz * 2.9 * t, Math.atan2(-1 / f.len, f.dxdz / f.len), 1, 15, 0);
  }
  pathStop(p);
  return p;
}

// Come back down the highway (left lane), through the gate, then a forward right-hand arc into the bay
function buildArrivalPath(bx, bz) {
  const laneX = -3.8;
  const p = newPath();
  for (let z = 900; z >= 72; z -= 4) {
    const f = getRoadFrame(z);
    const t = clamp((130 - z) / 60, 0, 1);
    pathAdd(p, lerp(f.x - f.nx * 2.9, laneX, t), z - f.nz * 2.9 * (1 - t), Math.atan2(1 / f.len, -f.dxdz / f.len), 1, 15, 0);
  }
  const last = p.x.length - 1;
  const st = { x: p.x[last], z: p.z[last], psi: p.psi[last] };
  pathMove(st, p, st.z - (bz + DEPOT_R), 0, 1, 6.5);
  pathMove(st, p, (Math.PI / 2) * DEPOT_R, -1 / DEPOT_R, 1, 3.2);
  pathMove(st, p, bx - st.x, 0, 1, 2.6);
  pathStop(p);
  return p;
}

const depotBuses = [];
function createDepotBus(bayIndex, cfg, state, timer) {
  const model = prepareModel(createIsuzu67Seater4x2(cfg));
  const bx = yard.slotX;
  const bz = yard.bayZ[bayIndex];
  const a = Object.assign(model, {
    isDepot: true,
    bx,
    bz,
    depPath: buildDeparturePath(bx, bz),
    arrPath: buildArrivalPath(bx, bz),
    state, // 'parked' | 'away' | 'run'
    mode: 'depart',
    timer,
    path: null,
    s: 0,
    j: 0,
    v: 0,
    stopIdx: 0,
    dwell: 0,
    x: bx,
    z: bz,
    psi: 0,
    dirNow: 1,
    vmaxNow: 0,
    kapNow: 0,
  });
  a.bus.position.set(bx, groundHeight(bx, bz), bz);
  a.bus.rotation.y = 0;
  a.bus.visible = state !== 'away';
  scene.add(a.bus);
  depotBuses.push(a);
  return a;
}
createDepotBus(2, { destination: 'TOWN B', stripeColor: 0xea580c, accentColor: 0x111827, seatColor: 0x78350f }, 'parked', 14);
createDepotBus(3, { destination: 'TOWN A', stripeColor: 0x7c3aed, accentColor: 0xfacc15, seatColor: 0x4c1d95 }, 'away', 22);

function placeDepotBus(a) {
  const p = a.path;
  const n = p.x.length;
  while (a.j < n - 2 && p.s[a.j + 1] <= a.s) a.j++;
  const s0 = p.s[a.j];
  const s1 = p.s[a.j + 1];
  const t = s1 > s0 ? clamp((a.s - s0) / (s1 - s0), 0, 1) : 0;
  a.x = lerp(p.x[a.j], p.x[a.j + 1], t);
  a.z = lerp(p.z[a.j], p.z[a.j + 1], t);
  a.psi = lerp(p.psi[a.j], p.psi[a.j + 1], t);
  a.dirNow = p.dir[a.j + 1];
  a.vmaxNow = p.vmax[a.j + 1];
  a.kapNow = p.kap[a.j + 1];
  a.bus.position.x = a.x;
  a.bus.position.z = a.z;
  a.bus.rotation.y = a.psi;
}

function startDepotRun(a, mode) {
  a.mode = mode;
  a.path = mode === 'depart' ? a.depPath : a.arrPath;
  a.s = 0;
  a.j = 0;
  a.v = mode === 'arrive' ? 8 : 0;
  a.stopIdx = 0;
  a.dwell = 0;
  a.state = 'run';
  a.susp = null;
  a.bus.visible = true;
  placeDepotBus(a);
}

function depotBlocked(a) {
  const tx = Math.cos(a.psi) * a.dirNow;
  const tz = -Math.sin(a.psi) * a.dirNow;
  for (const c of obstacleCircles) {
    if (c.owner === a) continue;
    const rx = c.x - a.x;
    const rz = c.z - a.z;
    const ahead = rx * tx + rz * tz;
    if (ahead < 0.5) continue;
    const gap = ahead - 6.4 - c.r;
    if (gap > 2.5 + 1.2 * a.v) continue;
    if (Math.abs(-rx * tz + rz * tx) < 1.6 + c.r) return true;
  }
  const gz = gate.gateZ;
  if (gateOpenProgress < 0.95) {
    if (a.mode === 'depart' && a.z < gz && a.z > gz - 14) return true;
    if (a.mode === 'arrive' && a.z > gz && a.z < gz + 14) return true;
  }
  return false;
}

function updateDepotBus(a, h) {
  if (a.state === 'parked') {
    a.timer -= h;
    if (a.timer <= 0) startDepotRun(a, 'depart');
    return;
  }
  if (a.state === 'away') {
    a.timer -= h;
    if (a.timer <= 0) startDepotRun(a, 'arrive');
    return;
  }

  const p = a.path;
  const total = p.s[p.s.length - 1];
  if (a.dwell > 0) {
    a.dwell -= h;
    a.v = 0;
  } else {
    const nextStop = p.stops[a.stopIdx];
    const brakeV = Math.sqrt(2 * 1.6 * Math.max(0, nextStop - a.s)) + 0.25;
    let vT = Math.min(a.vmaxNow, brakeV);
    if (depotBlocked(a)) vT = 0;
    a.v += clamp(vT - a.v, -3.5 * h, 1.6 * h);
    const ds = Math.min(a.v * h, nextStop - a.s);
    a.s += ds;
    a.allSpinWheels.forEach((g) => (g.rotation.z -= (a.dirNow * ds) / a.wheelRadius));
    placeDepotBus(a);
    setSteerAngles(a, Math.atan(a.wheelbase * a.kapNow));

    if (a.s >= nextStop - 0.12) {
      if (a.stopIdx >= p.stops.length - 1) {
        a.s = total;
        if (a.mode === 'depart') {
          a.state = 'away';
          a.timer = 20 + Math.random() * 30;
          a.bus.visible = false;
        } else {
          a.state = 'parked';
          a.timer = 35 + Math.random() * 40;
          a.v = 0;
          a.bus.position.set(a.bx, a.bus.position.y, a.bz);
          a.bus.rotation.y = 0;
          setSteerAngles(a, 0);
        }
        return;
      }
      a.stopIdx++;
      a.dwell = 0.9;
      a.v = 0;
    }
  }
  if (a.bus.visible) updateBodyPose(a, h);
}

/* =====================================================================
   10. COLLISIONS
   ===================================================================== */
const SAMPLE_OFFSETS = [-4.9, -2.45, 0, 2.45, 4.9];
const SAMPLE_RADIUS = 2.6 * 0.48;
const obstacleCircles = [];

function rebuildObstacles() {
  obstacleCircles.length = 0;
  const add = (obj, offsets, r, owner) => {
    const c = Math.cos(obj.rotation.y);
    const s = Math.sin(obj.rotation.y);
    for (const o of offsets) obstacleCircles.push({ x: obj.position.x + c * o, z: obj.position.z - s * o, r, owner });
  };
  vehicles.forEach((v) => add(v.bus, BUS_OFFSETS, 1.3, v));
  depotBuses.forEach((a) => {
    if (a.bus.visible) add(a.bus, BUS_OFFSETS, 1.3, a);
  });
  townCars.forEach((t) => add(t.obj, CAR_OFFSETS, 1.1, t));
  highwayTraffic.forEach((t) => add(t.obj, t.kind === 'bus' ? BUS_OFFSETS : CAR_OFFSETS, t.kind === 'bus' ? 1.3 : 1.1, t));
}

function pushFromBox(pos, wx, wz, box) {
  if (wx < box.minX - 3 || wx > box.maxX + 3 || wz < box.minZ - 3 || wz > box.maxZ + 3) return false;
  const closestX = clamp(wx, box.minX, box.maxX);
  const closestZ = clamp(wz, box.minZ, box.maxZ);
  const dx = wx - closestX;
  const dz = wz - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= SAMPLE_RADIUS * SAMPLE_RADIUS) return false;
  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const overlap = SAMPLE_RADIUS - dist;
    pos.x += (dx / dist) * overlap;
    pos.z += (dz / dist) * overlap;
  } else {
    pos.z += SAMPLE_RADIUS;
  }
  return true;
}

function resolveCollisions(v) {
  const pos = v.bus.position;
  const heading = v.bus.rotation.y;
  const cosH = Math.cos(heading);
  const sinH = Math.sin(heading);
  const gateBox =
    gateOpenProgress < 0.95
      ? {
          minX: gate.leaf.position.x - gate.leafWidth / 2,
          maxX: gate.leaf.position.x + gate.leafWidth / 2,
          minZ: gate.leafZ - 0.25,
          maxZ: gate.leafZ + 0.25,
        }
      : null;

  let collided = false;
  for (const localX of SAMPLE_OFFSETS) {
    const wx = pos.x + cosH * localX;
    const wz = pos.z - sinH * localX;
    for (const box of world.colliders) if (pushFromBox(pos, wx, wz, box)) collided = true;
    if (gateBox && pushFromBox(pos, wx, wz, gateBox)) collided = true;
    for (const c of obstacleCircles) {
      if (c.owner === v) continue;
      const dx = wx - c.x;
      const dz = wz - c.z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const minDist = SAMPLE_RADIUS + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDist * minDist) continue;
      collided = true;
      const dist = Math.sqrt(distSq) || 0.0001;
      const overlap = minDist - dist;
      pos.x += (dx / dist) * overlap;
      pos.z += (dz / dist) * overlap;
    }
  }
  return collided;
}

/* =====================================================================
   11. AUTOPILOT (lane-keeping + adaptive cruise on the highway)
   ===================================================================== */
let notice = '';
let noticeUntil = 0;
const showNotice = (text, ms = 3500) => {
  notice = text;
  noticeUntil = performance.now() + ms;
};

// returns { throttle, brake, delta } or null when it must disengage
function runAutopilot(v) {
  const b = v.bus;
  const px = b.position.x;
  const pz = b.position.z;
  const psi = b.rotation.y;
  const fx = Math.cos(psi);
  const fz = -Math.sin(psi);
  const f0 = getRoadFrame(pz);
  const dirN = fx * f0.dxdz + fz >= 0 ? 1 : -1;
  const laneOff = dirN > 0 ? 2.9 : -2.9;
  const latErr = (px - f0.x) * f0.nx - laneOff;
  if (Math.abs(latErr) > 14 || pz < HIGHWAY_START_Z + 10 || pz > TOWN_B_Z + 100 || v.speed < -0.5) return null;

  // pure-pursuit steering toward a point on the lane centre-line ahead
  const look = Math.max(14, Math.abs(v.speed) * 1.3);
  const zT = pz + (dirN * look) / f0.len;
  const fT = getRoadFrame(zT);
  const tx = fT.x + fT.nx * laneOff;
  const tz = zT + fT.nz * laneOff;
  const dx = tx - px;
  const dz = tz - pz;
  const alpha = Math.atan2(-dx * Math.sin(psi) - dz * Math.cos(psi), dx * fx + dz * fz);
  const delta = Math.atan2(2 * v.wheelbase * Math.sin(alpha), Math.hypot(dx, dz));

  // speed: cruise, slow for the town ahead, follow slower traffic
  let vT = v.cruise;
  const distEnd = dirN > 0 ? TOWN_B_Z - 45 - pz : pz - 75;
  vT = Math.min(vT, Math.sqrt(2 * 1.6 * Math.max(0, distEnd)) + 0.6);
  for (const c of obstacleCircles) {
    if (c.owner === v) continue;
    const rx = c.x - px;
    const rz = c.z - pz;
    const ahead = rx * fx + rz * fz;
    if (ahead < 4 || ahead > 110) continue;
    if (Math.abs(-rx * fz + rz * fx) > 2.6 + c.r) continue;
    vT = Math.min(vT, Math.max(0, ahead - 6.4 - c.r - 10) * 0.5);
  }
  if (distEnd <= 0 && v.speed < 0.8) {
    v.handBrakeOn = true;
    showNotice('Autopilot: arrived. Handbrake on.');
    return null;
  }
  return { throttle: v.speed < vT - 0.4, brake: v.speed > vT + 2.5, delta };
}

function toggleAutopilot() {
  const v = activeVehicle();
  if (v.autopilot) {
    v.autopilot = false;
    showNotice('Autopilot off');
    syncButtons();
    return;
  }
  const f = getRoadFrame(v.bus.position.z);
  if (!v.engineOn || v.handBrakeOn) return showNotice('Autopilot: start the engine and release the handbrake first');
  if (v.bus.position.z < HIGHWAY_START_Z + 10 || Math.abs(v.bus.position.x - f.x) > 14) {
    return showNotice('Autopilot only works on the highway between the towns');
  }
  if (v.gearIndex <= 1) v.gearIndex = 2;
  v.autopilot = true;
  showNotice('Autopilot on: lane-keeping + cruise 97 km/h. Brake or steer to take over.');
  syncButtons();
}

/* =====================================================================
   12. VEHICLE PHYSICS STEP
   ===================================================================== */
function stepVehicle(v, input, dt, isActive, steerDt) {
  const bus = v.bus;
  let throttle = input.throttle;
  let brake = input.brake;
  let ap = null;

  if (v.autopilot) {
    ap = v.engineOn && !v.handBrakeOn ? runAutopilot(v) : null;
    if (!ap) {
      v.autopilot = false;
    } else {
      throttle = ap.throttle;
      brake = ap.brake;
      const sp = Math.abs(v.speed);
      const g = sp > 26.5 ? '6' : sp > 21 ? '5' : sp > 15 ? '4' : sp > 9.5 ? '3' : sp > 5 ? '2' : '1';
      v.gearIndex = GEAR_SEQUENCE.indexOf(g);
    }
  }

  const gear = GEAR_SEQUENCE[v.gearIndex];
  const spec = GEAR_SPECS[gear];

  const slope = terrainSlope(bus.position.x, bus.position.z, bus.rotation.y);
  const slopeForce = -GRAVITY * slope;

  // Foot brake: one air burst per application + a small leak while held and moving
  if (brake) {
    v.footBrakeHold += dt;
    if (!v.wasFootBrake) {
      v.airPsi = Math.max(0, v.airPsi - 1.6);
      if (isActive) playAirHiss({ duration: 0.18, volume: 0.12, startFreq: 3100, endFreq: 1700 });
    } else if (Math.abs(v.speed) > 0.5) {
      v.airPsi = Math.max(0, v.airPsi - 0.5 * dt);
    }
  } else {
    if (v.wasFootBrake && v.airPsi > 1 && isActive) playAirHiss({ duration: 0.22, volume: 0.14, startFreq: 3500, endFreq: 1500 });
    v.footBrakeHold = 0;
  }
  v.wasFootBrake = brake;

  // Compressor governor
  if (v.engineOn) {
    if (v.airPsi >= CUT_OUT_PSI) {
      v.airPsi = CUT_OUT_PSI;
      v.compressorEngaged = false;
    } else if (v.airPsi <= CUT_IN_PSI) {
      v.compressorEngaged = true;
    }
    if (v.compressorEngaged && v.airPsi < CUT_OUT_PSI) {
      v.airPsi = Math.min(CUT_OUT_PSI, v.airPsi + (gear === 'N' && throttle ? 3.8 : 1.6) * dt);
    }
  } else {
    v.compressorEngaged = false;
    v.airPsi = Math.max(0, v.airPsi - (2.5 / 60) * dt);
  }
  if (isActive && v.wasCompressorEngaged && !v.compressorEngaged && v.airPsi >= CUT_OUT_PSI - 0.01) {
    playAirHiss({ duration: 0.38, volume: 0.18, startFreq: 3400, endFreq: 1650 });
  }
  v.wasCompressorEngaged = v.compressorEngaged;

  const springBrake = v.airPsi <= SPRING_BRAKE_LOCK_PSI;
  const releasable = v.airPsi >= MIN_DRIVE_PSI || Math.abs(v.speed) > 0.5;
  const airReady = !springBrake && releasable;
  const canDrive = v.engineOn && airReady && !v.handBrakeOn;

  v.highGearBlocked = throttle && canDrive && gear !== 'N' && gear !== 'R' && !spec.canLaunch && Math.abs(v.speed) < 3.2;

  const drag = coastDrag(Math.abs(v.speed)) * dt;
  const coast = () => {
    if (Math.abs(v.speed) <= drag) v.speed = 0;
    else v.speed -= Math.sign(v.speed) * drag;
  };

  if (v.handBrakeOn || springBrake || !airReady) {
    const step = HANDBRAKE_DECEL * dt;
    if (Math.abs(v.speed) <= step) v.speed = 0;
    else v.speed -= Math.sign(v.speed) * step;
  } else if (brake) {
    v.speed += slopeForce * dt;
    const step = (v.footBrakeHold > 0.45 ? FOOT_BRAKE_DECEL * 1.35 : FOOT_BRAKE_DECEL) * dt;
    if (Math.abs(v.speed) <= step) v.speed = 0;
    else v.speed -= Math.sign(v.speed) * step;
  } else if (!canDrive || gear === 'N' || v.highGearBlocked) {
    v.speed += slopeForce * dt;
    coast();
  } else if (gear === 'R') {
    v.speed += slopeForce * dt;
    if (throttle) v.speed = Math.max(-spec.maxSpeed, v.speed - spec.accel * dt);
    else coast();
  } else {
    v.speed += slopeForce * dt;
    if (throttle) {
      if (v.speed < spec.maxSpeed) v.speed = Math.min(spec.maxSpeed, v.speed + spec.accel * dt);
      else v.speed = Math.max(spec.maxSpeed, v.speed - 1.6 * dt);
    } else {
      coast();
    }
  }

  // RPM
  if (!v.engineOn) {
    v.rpm = lerp(v.rpm, 0, Math.min(1, 8 * dt));
  } else if (gear === 'N') {
    v.rpm = lerp(v.rpm, throttle ? 2650 : 750, Math.min(1, 6 * dt));
  } else {
    const ratio = spec.maxSpeed > 0 ? clamp(Math.abs(v.speed) / spec.maxSpeed, 0, 1) : 0;
    const target = throttle ? lerp(1350, 2750, ratio) : lerp(750, 1850, ratio);
    v.rpm = lerp(v.rpm, target, Math.min(1, 7 * dt));
  }

  // Steering: wheel position -> road-wheel angle limited by speed (a few degrees on the highway)
  const limit = wheelAngleLimit(v.speed, v.wheelbase);
  if (ap) {
    const target = clamp(ap.delta / limit, -1, 1);
    v.steerWheel += clamp(target - v.steerWheel, -3 * dt, 3 * dt);
  } else if (input.steer !== 0) {
    v.steerWheel += input.steer * STEER_RATE * steerDt;
  } else {
    const back = STEER_RETURN * steerDt;
    if (Math.abs(v.steerWheel) <= back) v.steerWheel = 0;
    else v.steerWheel -= Math.sign(v.steerWheel) * back;
  }
  v.steerWheel = clamp(v.steerWheel, -1, 1);
  v.steerAngle = v.steerWheel * limit;
  setSteerAngles(v, v.steerAngle);
  v.steeringSpin.rotation.z = -v.steerWheel * Math.PI * 1.4;

  // Motion (bicycle model) + collisions
  const distanceMoved = v.speed * dt;
  if (Math.abs(distanceMoved) > 0.00001) {
    const yawRate = (v.speed / v.wheelbase) * Math.tan(v.steerAngle);
    bus.rotation.y += yawRate * dt;
    bus.position.x += Math.cos(bus.rotation.y) * distanceMoved;
    bus.position.z -= Math.sin(bus.rotation.y) * distanceMoved;
    if (resolveCollisions(v)) {
      v.speed *= -0.1;
      if (v.autopilot) v.autopilot = false;
    }
    const spin = distanceMoved / v.wheelRadius;
    v.allSpinWheels.forEach((g) => (g.rotation.z -= spin));
    v.odo += Math.abs(distanceMoved);
  }
  updateBodyPose(v, dt);
}

/* =====================================================================
   13. GATE
   ===================================================================== */
let gateMode = 'AUTO';
let gateOpenProgress = 0;

/* =====================================================================
   14. VIEWS (orbit / chase / driver's seat) + speed feel (FOV, shake)
   ===================================================================== */
const VIEW_ORDER = ['orbit', 'chase', 'driver'];
const VIEW_LABEL = { orbit: 'Orbit', chase: 'Chase', driver: 'Driver' };
let viewMode = 'orbit';
let cabinVehicle = null;
const orbitOffset = new THREE.Vector3(-10, 8.5, 15);
let prevBusPos = vehicles[activeIndex].bus.position.clone();
let camYaw = 0;
// driver view: drag the mouse to look around; the view eases back to straight ahead on release
let lookYaw = 0;
let lookPitch = 0;
let lookDrag = false;
let lastPX = 0;
let lastPY = 0;
const clusterTex = new THREE.CanvasTexture(dashCanvas);
clusterTex.colorSpace = THREE.SRGBColorSpace;
function setCluster(v, on) {
  v.clusterMat.map = on ? clusterTex : null;
  v.clusterMat.color.set(on ? 0xffffff : 0x0b0f17);
  v.clusterMat.needsUpdate = true;
}
let fovNow = 55;
const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();

function setViewMode(mode) {
  const av = activeVehicle();
  if (viewMode === 'orbit') orbitOffset.copy(camera.position).sub(controls.target);
  viewMode = mode;

  if (cabinVehicle && (mode !== 'driver' || cabinVehicle !== av)) {
    cabinVehicle.setCabinView(false);
    setCluster(cabinVehicle, false);
    cabinVehicle = null;
  }
  dashCanvas.style.display = mode === 'driver' ? 'none' : 'block'; // the gauges are on the in-cab cluster instead
  if (mode === 'driver') {
    av.setCabinView(true);
    setCluster(av, true);
    cabinVehicle = av;
    camera.near = 0.12;
    lookYaw = 0;
    lookPitch = 0;
  } else {
    camera.near = 0.5;
  }
  camera.updateProjectionMatrix();
  cabinLight.intensity = mode === 'driver' ? 1.1 : 0;
  controls.enabled = mode === 'orbit';

  const b = av.bus;
  if (mode === 'orbit') {
    controls.target.set(b.position.x, b.position.y + 1.8, b.position.z);
    camera.position.copy(controls.target).add(orbitOffset);
    prevBusPos.copy(b.position);
  }
  if (mode === 'chase') camYaw = b.rotation.y;
  syncButtons();
}

function setActiveBus(index) {
  const old = activeVehicle();
  if (Math.abs(old.speed) < 0.3) old.handBrakeOn = true; // park the bus you leave
  old.autopilot = false;
  if (viewMode === 'orbit') orbitOffset.copy(camera.position).sub(controls.target);
  activeIndex = index;
  setViewMode(viewMode); // re-targets camera / cabin view for the new bus
}

function updateCamera(av, realDt) {
  const b = av.bus;
  const sn = clamp(Math.abs(av.speed) / TOP_SPEED, 0, 1);

  // FOV widens with speed: a cheap but very effective "I'm going fast" cue
  const baseFov = viewMode === 'driver' ? 70 : viewMode === 'chase' ? 60 : 55;
  const targetFov = baseFov + (viewMode === 'driver' ? 7 : 20) * Math.pow(sn, 1.3);
  fovNow += (targetFov - fovNow) * Math.min(1, realDt * 4);
  if (Math.abs(camera.fov - fovNow) > 0.05) {
    camera.fov = fovNow;
    camera.updateProjectionMatrix();
  }

  if (viewMode === 'orbit') {
    const dx = b.position.x - prevBusPos.x;
    const dy = b.position.y - prevBusPos.y;
    const dz = b.position.z - prevBusPos.z;
    controls.target.x += dx;
    controls.target.y += dy;
    controls.target.z += dz;
    camera.position.x += dx;
    camera.position.y += dy;
    camera.position.z += dz;
    prevBusPos.copy(b.position);
    controls.update();
    return;
  }

  const t = performance.now() * 0.001;
  if (viewMode === 'chase') {
    let d = b.rotation.y - camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    camYaw += d * Math.min(1, realDt * 5);
    const back = 17 + sn * 3;
    const up = 5.4 + sn * 0.8;
    camera.position.set(b.position.x - Math.cos(camYaw) * back, b.position.y + up, b.position.z + Math.sin(camYaw) * back);
    camera.position.y += Math.sin(t * 31) * 0.02 * sn;
    camera.lookAt(b.position.x + Math.cos(camYaw) * 9, b.position.y + 2.3, b.position.z - Math.sin(camYaw) * 9);
  } else {
    // seated in the driver's seat: eye point fixed to the bus, so the view pitches/rolls with the suspension
    if (!lookDrag) {
      const k = Math.min(1, realDt * 3);
      lookYaw -= lookYaw * k;
      lookPitch -= lookPitch * k;
    }
    b.updateMatrixWorld(true);
    _eye.copy(av.driverEye).applyMatrix4(b.matrixWorld);
    const cp = Math.cos(lookPitch);
    _look
      .set(av.driverEye.x + Math.cos(lookYaw) * cp * 40, av.driverEye.y + Math.sin(lookPitch) * 40 - 0.3, av.driverEye.z + Math.sin(lookYaw) * cp * 40)
      .applyMatrix4(b.matrixWorld);
    camera.position.copy(_eye);
    camera.position.y += (Math.sin(t * 43) + Math.sin(t * 27.3)) * 0.003 * sn;
    camera.lookAt(_look);
    clusterTex.needsUpdate = true;
    cabinLight.position.set(b.position.x, b.position.y + 2.4, b.position.z);
  }
}

/* =====================================================================
   15. INPUT
   ===================================================================== */
const TIME_SCALES = [1, 4, 12, 25];
let timeScaleIndex = 0;
const timeScale = () => TIME_SCALES[timeScaleIndex];
const PREVENT_WITH_CTRL = ['KeyA', 'KeyS', 'KeyE', 'KeyB', 'KeyT', 'KeyZ', 'KeyX', 'KeyV', 'KeyC'];
const keys = {};

function syncButtons() {
  const v = activeVehicle();
  engineBtn.textContent = v.engineOn ? 'Engine: ON (E)' : 'Engine: OFF (E)';
  engineBtn.style.borderColor = v.engineOn ? '#22c55e' : '#ef4444';
  gateBtn.textContent = gateMode === 'AUTO' ? 'Gate: AUTO' : gateMode === 'OPEN' ? 'Gate: OPEN' : 'Gate: CLOSED';
  busBtn.textContent = `Bus ${activeIndex + 1}/${vehicles.length} (B)`;
  warpBtn.textContent = `Warp: ${timeScale()}x (T)`;
  warpBtn.style.borderColor = timeScale() > 1 ? '#f59e0b' : '#475569';
  viewBtn.textContent = `View: ${VIEW_LABEL[viewMode]} (V)`;
  autoBtn.textContent = v.autopilot ? 'Auto: ON (C)' : 'Auto: OFF (C)';
  autoBtn.style.borderColor = v.autopilot ? '#22c55e' : '#475569';
}

function toggleEngine() {
  initAudioIfNeeded();
  const v = activeVehicle();
  v.engineOn = !v.engineOn;
  if (!v.engineOn) v.autopilot = false;
  syncButtons();
}
const cycleWarp = () => {
  timeScaleIndex = (timeScaleIndex + 1) % TIME_SCALES.length;
  syncButtons();
};
const cycleView = () => setViewMode(VIEW_ORDER[(VIEW_ORDER.indexOf(viewMode) + 1) % VIEW_ORDER.length]);
const shiftGear = (d) => {
  const v = activeVehicle();
  v.gearIndex = clamp(v.gearIndex + d, 0, GEAR_SEQUENCE.length - 1);
};

engineBtn.addEventListener('click', toggleEngine);
gateBtn.addEventListener('click', () => {
  initAudioIfNeeded();
  gateMode = gateMode === 'AUTO' ? 'OPEN' : gateMode === 'OPEN' ? 'CLOSED' : 'AUTO';
  syncButtons();
});
busBtn.addEventListener('click', () => setActiveBus((activeIndex + 1) % vehicles.length));
viewBtn.addEventListener('click', cycleView);
autoBtn.addEventListener('click', toggleAutopilot);
warpBtn.addEventListener('click', cycleWarp);

window.addEventListener('keydown', (e) => {
  initAudioIfNeeded();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.ctrlKey && PREVENT_WITH_CTRL.includes(e.code)) e.preventDefault();

  if (!keys[e.code]) {
    const v = activeVehicle();
    if (e.code === 'KeyE') toggleEngine();
    if (e.code === 'Space') v.handBrakeOn = !v.handBrakeOn;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') shiftGear(1);
    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyZ') shiftGear(-1);
    if (e.code === 'KeyB') setActiveBus((activeIndex + 1) % vehicles.length);
    if (e.code === 'KeyT') cycleWarp();
    if (e.code === 'KeyV') cycleView();
    if (e.code === 'KeyC') toggleAutopilot();
  }
  keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
// mouse look in the driver's seat
const glCanvas = renderer.domElement;
glCanvas.addEventListener('pointerdown', (e) => {
  if (viewMode !== 'driver') return;
  lookDrag = true;
  lastPX = e.clientX;
  lastPY = e.clientY;
  glCanvas.setPointerCapture(e.pointerId);
});
glCanvas.addEventListener('pointermove', (e) => {
  if (!lookDrag) return;
  lookYaw = clamp(lookYaw + (e.clientX - lastPX) * 0.005, -2.0, 2.0);
  lookPitch = clamp(lookPitch - (e.clientY - lastPY) * 0.004, -0.6, 0.6);
  lastPX = e.clientX;
  lastPY = e.clientY;
});
const endLook = () => {
  lookDrag = false;
};
glCanvas.addEventListener('pointerup', endLook);
glCanvas.addEventListener('pointercancel', endLook);

window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

function readInput() {
  return {
    throttle: !!(keys.ArrowUp || keys.KeyA),
    brake: !!(keys.ArrowDown || keys.KeyS),
    steer: (keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0),
  };
}

/* =====================================================================
   16. START-UP + SIMULATION LOOP
   ===================================================================== */
{
  vehicles.forEach((v) => updateBodyPose(v, 0));
  const b = activeVehicle().bus;
  world.update(b.position.x, b.position.z, Infinity);
  controls.target.set(b.position.x, b.position.y + 1.8, b.position.z);
  camera.position.copy(controls.target).add(orbitOffset);
  prevBusPos.copy(b.position);
  updateSun(b.position);
  syncButtons();
}

let prevTime = performance.now();
let lastHudTime = 0;

function simulate(h, steerDt, input, av) {
  rebuildObstacles();
  for (const v of vehicles) stepVehicle(v, v === av ? input : IDLE_INPUT, h, v === av, steerDt);
  for (const a of depotBuses) updateDepotBus(a, h);
  updateTownCars(h);
  updateHighwayTraffic(h, av.bus.position.z);

  // Gate opens for ANY bus nearby (yours or a depot bus)
  let nearest = Infinity;
  for (const v of vehicles) nearest = Math.min(nearest, Math.hypot(v.bus.position.x, v.bus.position.z - gate.gateZ));
  for (const a of depotBuses) if (a.bus.visible) nearest = Math.min(nearest, Math.hypot(a.bus.position.x, a.bus.position.z - gate.gateZ));
  const wantOpen = gateMode === 'OPEN' || (gateMode === 'AUTO' && nearest < 18);
  gateOpenProgress = clamp(gateOpenProgress + (wantOpen ? 1 : -1) * 0.4 * h, 0, 1);
  gate.leaf.position.x = lerp(gate.closedX, gate.openX, gateOpenProgress);
}

function animate(now) {
  requestAnimationFrame(animate);

  const realDt = Math.min((now - prevTime) / 1000, 0.05);
  prevTime = now;
  const nowSec = now * 0.001;

  const av = activeVehicle();
  const input = readInput();
  if (av.autopilot && (input.brake || input.steer !== 0)) {
    av.autopilot = false; // driver takes over
    showNotice('Autopilot off (you took over)');
    syncButtons();
  }

  const simDt = realDt * timeScale();
  const steps = Math.max(1, Math.ceil(simDt / 0.05));
  for (let i = 0; i < steps; i++) simulate(simDt / steps, realDt / steps, input, av);

  updateCamera(av, realDt);
  updateSun(av.bus.position);
  world.update(av.bus.position.x, av.bus.position.z, 4);

  const kpa = av.airPsi * 6.89476;
  const kmh = Math.abs(av.speed) * 3.6;
  renderDashboard({ kpaHundredUnits: kpa / 100, rpmHundredUnits: av.rpm / 100, kmh });
  const lowAir = av.engineOn && av.airPsi < LOW_AIR_WARNING_PSI;
  updateAudio(av.engineOn, av.rpm, input.throttle, lowAir, nowSec, Math.abs(av.speed));

  if (now - lastHudTime > 100) {
    lastHudTime = now;
    const b = av.bus;
    const gear = GEAR_SEQUENCE[av.gearIndex];
    const gearStrip = GEAR_SEQUENCE.map((g) =>
      g === gear
        ? `<span style="padding:1px 6px;border-radius:4px;background:#38bdf8;color:#0f172a;font-weight:800;">${g}</span>`
        : `<span style="padding:1px 3px;color:#94a3b8;">${g}</span>`
    ).join(' ');
    const slopePct = (terrainSlope(b.position.x, b.position.z, b.rotation.y) * 100).toFixed(1);
    const showingNotice = performance.now() < noticeUntil;
    const statusLine = showingNotice
      ? `<strong style="color:#fde68a">${notice}</strong>`
      : av.highGearBlocked
      ? '<strong style="color:#fbbf24">HIGH GEAR — SHIFT TO 1 OR 2 TO LAUNCH</strong>'
      : lowAir
      ? '<strong style="color:#fca5a5">BUZZER: LOW AIR PRESSURE</strong>'
      : 'E engine · Shift/X up · Ctrl/Z down · Up/A throttle · Down/S brake · Space handbrake · B bus · V view (drag mouse to look in driver view) · C auto · T warp';

    statusBadge.innerHTML = `
      <div><strong>${av.name}</strong> · <strong>Engine:</strong> ${av.engineOn ? '<span style="color:#4ade80">ON</span>' : '<span style="color:#f87171">OFF</span>'} · <strong>Gear:</strong> ${gearStrip}</div>
      <div><strong>Tank:</strong> ${kpa.toFixed(0)} kPa (${av.airPsi.toFixed(0)} PSI) · <strong>Slope:</strong> ${slopePct}% · <strong>Handbrake:</strong> ${av.handBrakeOn ? '<span style="color:#f87171">ON</span>' : '<span style="color:#4ade80">OFF</span>'}</div>
      <div><strong>Wheels:</strong> ${((av.steerAngle * 180) / Math.PI).toFixed(1)}° · <strong>Trip:</strong> ${(av.odo / 1000).toFixed(1)} km · <strong>Warp:</strong> ${timeScale()}x${av.autopilot ? ' · <span style="color:#4ade80;font-weight:700;">AUTOPILOT</span>' : ''}</div>
      <div style="color:${showingNotice || av.highGearBlocked || lowAir ? '#fde68a' : '#cbd5e1'}">${statusLine}</div>
    `;

    const progress = clamp((b.position.z - MAIN_ROAD_Z) / (TOWN_B_Z - MAIN_ROAD_Z), 0, 1);
    const remainingKm = Math.max(0, (TOWN_B_Z - b.position.z) / 1000);
    routeDot.style.left = `${progress * 100}%`;
    routeText.textContent = remainingKm < 0.3 ? 'Arrived in Town B' : `${remainingKm.toFixed(1)} km to Town B`;
    syncButtons();
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});