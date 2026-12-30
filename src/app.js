import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { createHoloModels } from './models.js';
import { NeonTrailSystem } from './trails.js';
import { HandTracker } from './handTracker.js';
import { createPeaceBurstEffect } from './peaceBurst.js';

// Easy single-line customization for the bottom badge:
const DEFAULT_CREATOR_NAME = 'Avadutha Harshith';

const isMobile =
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  window.matchMedia('(pointer: coarse)').matches;

/* ---------------- DOM Elements ---------------- */
const sceneContainer = document.getElementById('scene-container');
const launchOverlay = document.getElementById('launch-overlay');
const launchError = document.getElementById('launch-error');
const btnEnableCam = document.getElementById('btn-enable-camera');
const btnMouseMode = document.getElementById('btn-mouse-mode');

const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const gestureBadge = document.getElementById('gesture-badge');
const fpsReadout = document.getElementById('fps-readout');

const btnDrawMode = document.getElementById('btn-draw-mode');
const btnClearTrails = document.getElementById('btn-clear-trails');
const btnReset = document.getElementById('btn-reset');
const btnBloom = document.getElementById('btn-bloom');
const btnTelemetry = document.getElementById('btn-telemetry');
const telemetryPanel = document.getElementById('telemetry-panel');
const tpFps = document.getElementById('tp-fps');
const tpX = document.getElementById('tp-x');
const tpY = document.getElementById('tp-y');
const tpZ = document.getElementById('tp-z');
const tpMs = document.getElementById('tp-ms');
const tpOpen = document.getElementById('tp-open');
const neonColorPicker = document.getElementById('neon-color-picker');
const tpSwatches = Array.from(document.querySelectorAll('.tp-swatch'));
const btnTestPeace = document.getElementById('btn-test-peace');
const bootScreen = document.getElementById('boot-screen');
const screenFlash = document.getElementById('screen-flash');
const btnHelp = document.getElementById('btn-help');
const gestureLegend = document.getElementById('gesture-legend');
const legendItems = Array.from(document.querySelectorAll('.legend-item'));

const switchBtns = Array.from(document.querySelectorAll('.switch-btn'));
const switchIndicator = document.getElementById('switch-indicator');

const cameraPip = document.getElementById('camera-pip');
const pipDot = document.getElementById('pip-dot');
const pipPlaceholder = document.getElementById('pip-placeholder');
const pipSpinner = document.getElementById('pip-spinner');
const pipMeterFill = document.getElementById('pip-meter-fill');
const btnPipStart = document.getElementById('btn-pip-start');
const btnToggleCam = document.getElementById('btn-toggle-cam');
const btnFlipCam = document.getElementById('btn-flip-cam');
const btnMinPip = document.getElementById('btn-min-pip');

const handCursor = document.getElementById('hand-cursor');
const cursorLabel = document.getElementById('cursor-label');
const creatorBtn = document.getElementById('creator-btn');
const creatorNameEl = document.getElementById('creator-name');
const toastEl = document.getElementById('toast');

/* ---------------- 1.5s Terminal Boot Screen ---------------- */
if (bootScreen) {
  setTimeout(() => {
    bootScreen.classList.add('done');
    setTimeout(() => bootScreen.remove(), 420);
  }, 1500);
}

/* ---------------- Toast Helper ---------------- */
let toastTimer = null;
function showToast(msg, duration = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), duration);
}

/* ---------------- Editable Creator Badge ---------------- */
const savedName = localStorage.getItem('aether_creator_name');
creatorNameEl.textContent = savedName || DEFAULT_CREATOR_NAME;
creatorBtn.addEventListener('click', () => {
  const current = creatorNameEl.textContent === DEFAULT_CREATOR_NAME ? '' : creatorNameEl.textContent;
  const next = window.prompt('Enter your name for the bottom badge:', current);
  if (next === null) return;
  const clean = next.trim().slice(0, 32) || DEFAULT_CREATOR_NAME;
  creatorNameEl.textContent = clean;
  if (clean === DEFAULT_CREATOR_NAME) {
    localStorage.removeItem('aether_creator_name');
  } else {
    localStorage.setItem('aether_creator_name', clean);
  }
  showToast('BADGE UPDATED');
});

/* ---------------- Three.js Scene Setup ---------------- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02060d);
scene.fog = new THREE.FogExp2(0x02060d, 0.044);

const camera = new THREE.PerspectiveCamera(
  isMobile ? 54 : 46,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);
const BASE_CAM_Z = isMobile ? 6.8 : 5.4;
camera.position.set(0, 0.35, BASE_CAM_Z);

const renderer = new THREE.WebGLRenderer({
  antialias: !isMobile,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
sceneContainer.appendChild(renderer.domElement);

// Post-processing Unreal Bloom (lighter resolution on mobile, toggleable anytime)
let bloomEnabled = true;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(
    Math.floor(window.innerWidth * (isMobile ? 0.5 : 0.75)),
    Math.floor(window.innerHeight * (isMobile ? 0.5 : 0.75))
  ),
  isMobile ? 0.52 : 0.68, // strength
  0.55,                   // radius
  0.22                    // threshold
);
composer.addPass(bloomPass);

// Ambient Holographic Starfield
function createStarfield() {
  const count = isMobile ? 700 : 1400;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const cA = new THREE.Color(0x00e5ff);
  const cB = new THREE.Color(0x88baff);
  const cC = new THREE.Color(0xa855f7);
  for (let i = 0; i < count; i++) {
    const r = 14 + Math.random() * 40;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const i3 = i * 3;
    pos[i3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i3 + 1] = r * Math.cos(phi);
    pos[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const pick = i % 7 === 0 ? cC : i % 3 === 0 ? cA : cB;
    col[i3] = pick.r;
    col[i3 + 1] = pick.g;
    col[i3 + 2] = pick.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.08,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
}
const stars = createStarfield();
scene.add(stars);

// Subtle Minority-Report Circular Radar Floor Projection
function createHoloFloor() {
  const g = new THREE.Group();
  g.position.y = -2.05;

  [1.8, 2.8, 3.8, 5.2].forEach((r, idx) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.018, 96),
      new THREE.MeshBasicMaterial({
        color: idx % 2 === 0 ? 0x00e5ff : 0x0066ff,
        transparent: true,
        opacity: 0.16 - idx * 0.025,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
  });

  // Subtle crosshairs
  const linePts = [
    new THREE.Vector3(-5.5, 0, 0),
    new THREE.Vector3(5.5, 0, 0),
    new THREE.Vector3(0, 0, -5.5),
    new THREE.Vector3(0, 0, 5.5),
  ];
  const cross = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
    })
  );
  g.add(cross);
  return g;
}
const holoFloor = createHoloFloor();
scene.add(holoFloor);

/* ---------------- Models & Neon Trail System ---------------- */
const modelStage = new THREE.Group();
scene.add(modelStage);

const models = createHoloModels(isMobile);
const modelKeys = ['planet', 'cybercar', 'particles'];
let activeModelKey = 'planet';

// Soft atmospheric backdrop glow behind the active hologram (works cleanly with UnrealBloomPass)
const backdropGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: models.spriteTex,
    color: 0x004c99,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
backdropGlow.scale.set(11, 11, 1);
backdropGlow.position.set(0, 0.1, -3.6);
scene.add(backdropGlow);

modelKeys.forEach((key) => {
  models[key].group.visible = key === activeModelKey;
  modelStage.add(models[key].group);
});

const trailSystem = new NeonTrailSystem(scene, models.spriteTex, {
  maxStrokes: isMobile ? 12 : 20,
  maxPointsPerStroke: isMobile ? 110 : 160,
});

const peaceBurst = createPeaceBurstEffect(scene, models.spriteTex, isMobile);
let currentNeonHex = '#00e5ff';
let lastPeaceTriggerMs = -10000;

function triggerPeaceLabBurst(nowMs = performance.now()) {
  if (nowMs - lastPeaceTriggerMs < 3200) return;
  lastPeaceTriggerMs = nowMs;
  peaceBurst.trigger(currentNeonHex);
  if (screenFlash) {
    screenFlash.classList.remove('flash');
    void screenFlash.offsetWidth; // restart flash animation
    screenFlash.classList.add('flash');
  }
  showToast("✌️ HARSHITH'S LAB UNLOCKED", 3200);
}

/* ---------------- Live Neon Accent Color Sync ---------------- */
function hexToRgbString(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `${r}, ${g}, ${b}`;
}

function applyNeonColor(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
  currentNeonHex = hex;
  const rgb = hexToRgbString(hex);
  const root = document.documentElement.style;
  root.setProperty('--cyan', hex);
  root.setProperty('--cyan-soft', `rgba(${rgb}, 0.24)`);
  root.setProperty('--cyan-line', `rgba(${rgb}, 0.36)`);

  const targetCol = new THREE.Color(hex);
  // Recolor Fresnel hologram shaders & primary glowing wireframe/ring materials
  modelStage.traverse((obj) => {
    const m = obj.material;
    if (!m) return;
    if (m.uniforms?.uColor) {
      m.uniforms.uColor.value.copy(targetCol);
    } else if (
      obj.isLine ||
      obj.isLineSegments ||
      (obj.isMesh && m.color && m.blending === THREE.AdditiveBlending)
    ) {
      m.color.copy(targetCol);
    }
  });

  // Update radar floor, backdrop glow, neon trails, and peace burst tint
  holoFloor.traverse((obj) => {
    if (obj.material?.color) obj.material.color.copy(targetCol);
  });
  backdropGlow.material.color.copy(targetCol).multiplyScalar(0.65);
  trailSystem.setAccentColor(hex);
  peaceBurst.recolor(hex);

  if (neonColorPicker.value.toLowerCase() !== hex.toLowerCase()) {
    neonColorPicker.value = hex;
  }
  tpSwatches.forEach((sw) => {
    sw.classList.toggle('active', sw.dataset.color.toLowerCase() === hex.toLowerCase());
  });
}

/* ---------------- Hand Tracker ---------------- */
const tracker = new HandTracker(
  document.getElementById('webcam'),
  document.getElementById('skeleton-canvas')
);

/* ---------------- Interaction State ---------------- */
let rotX = 0.18;
let rotY = -0.35;
let velX = 0;
let velY = 0;
let targetZoom = BASE_CAM_Z;
let currentZoom = BASE_CAM_Z;
let targetExpand = 0;
let currentExpand = 0;
let autoRotate = true;
let switchAnim = 1;

let lastPinchPos = null;
let drawModeMouse = false;
let pointerDown = false;
let pointerLast = { x: 0, y: 0 };
const activeTouches = new Map();
let lastPinchTouchDist = null;

// Helper to project normalized screen coords (0..1) into 3D space right in front of camera
const raycaster = new THREE.Raycaster();
const drawPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1.1);
const ndcVec = new THREE.Vector2();
const hitVec = new THREE.Vector3();

function screenNormToWorld(nx, ny) {
  ndcVec.set(nx * 2 - 1, -(ny * 2 - 1));
  raycaster.setFromCamera(ndcVec, camera);
  // Keep drawing plane perpendicular to camera at comfortable mid-air depth
  drawPlane.normal.set(0, 0, 1);
  drawPlane.constant = -Math.max(0.8, currentZoom * 0.2);
  raycaster.ray.intersectPlane(drawPlane, hitVec);
  return hitVec.clone();
}

/* ---------------- Model Switcher ---------------- */
function setModel(key) {
  if (!models[key] || key === activeModelKey) return;
  models[activeModelKey].group.visible = false;
  activeModelKey = key;
  models[activeModelKey].group.visible = true;
  switchAnim = 0;

  // Give cyber-car a sleek initial 3/4 view angle
  if (key === 'cybercar') {
    rotX = 0.22;
    rotY = -0.58;
    velX = 0;
    velY = 0;
  }

  const idx = modelKeys.indexOf(key);
  switchIndicator.style.transform = `translateX(${idx * 100}%)`;
  switchBtns.forEach((b) => b.classList.toggle('active', b.dataset.model === key));
}

switchBtns.forEach((btn) => {
  btn.addEventListener('click', () => setModel(btn.dataset.model));
});

/* ---------------- UI Gesture & Status Sync ---------------- */
let lastUiGesture = 'NEUTRAL';
function updateGestureUI(gesture) {
  if (gesture === lastUiGesture) return;
  lastUiGesture = gesture;

  const pretty =
    gesture === 'OPEN_PALM'
      ? 'OPEN PALM'
      : gesture === 'PINCH'
        ? 'PINCH ROTATE'
        : gesture === 'PEACE'
          ? 'PEACE BURST'
          : gesture === 'POINT'
            ? 'NEON DRAW'
            : 'NEUTRAL';
  gestureBadge.textContent = pretty;

  legendItems.forEach((item) => {
    item.classList.toggle('active', item.dataset.gesture === gesture);
  });
}

function updateCursor(visible, normX, normY, mode, label) {
  if (!visible) {
    handCursor.classList.add('hidden');
    return;
  }
  handCursor.classList.remove('hidden', 'mode-pinch', 'mode-point', 'mode-palm', 'mode-peace');
  if (mode) handCursor.classList.add(`mode-${mode}`);
  handCursor.style.left = `${normX * 100}vw`;
  handCursor.style.top = `${normY * 100}vh`;
  cursorLabel.textContent = label || '';
}

function setCamStatus(state) {
  statusDot.classList.remove('live', 'loading');
  pipDot.classList.remove('live');
  if (state === 'loading') {
    statusDot.classList.add('loading');
    statusText.textContent = 'LOADING AI';
    pipPlaceholder.classList.add('hidden');
    pipSpinner.classList.remove('hidden');
  } else if (state === 'live') {
    statusDot.classList.add('live');
    pipDot.classList.add('live');
    statusText.textContent = 'TRACKING';
    pipPlaceholder.classList.add('hidden');
    pipSpinner.classList.add('hidden');
  } else {
    statusText.textContent = 'MOUSE/TOUCH';
    pipPlaceholder.classList.remove('hidden');
    pipSpinner.classList.add('hidden');
  }
}

/* ---------------- Camera Controls ---------------- */
async function enableCamera(facingMode) {
  launchError.classList.add('hidden');
  setCamStatus('loading');
  try {
    await tracker.start(facingMode);
    setCamStatus('live');
    launchOverlay.classList.add('dismissed');
    showToast('HAND TRACKING ONLINE');
  } catch (err) {
    setCamStatus('off');
    const msg = err?.message || 'Camera permission denied or unavailable.';
    launchError.textContent = msg;
    launchError.classList.remove('hidden');
    showToast('CAMERA UNAVAILABLE — USE TOUCH/MOUSE', 2800);
  }
}

btnEnableCam.addEventListener('click', () => enableCamera('user'));
btnPipStart.addEventListener('click', () => enableCamera(tracker.facingMode));

btnMouseMode.addEventListener('click', () => {
  launchOverlay.classList.add('dismissed');
  setCamStatus('off');
  showToast('DRAG TO ROTATE • SCROLL TO EXPAND • DRAW BTN FOR TRAILS', 3200);
});

btnToggleCam.addEventListener('click', () => {
  if (tracker.active) {
    tracker.stop();
    setCamStatus('off');
    updateCursor(false);
    trailSystem.endStroke();
    showToast('CAMERA PAUSED');
  } else {
    enableCamera(tracker.facingMode);
  }
});

btnFlipCam.addEventListener('click', async () => {
  if (!tracker.active) {
    tracker.facingMode = tracker.facingMode === 'user' ? 'environment' : 'user';
    showToast(`NEXT CAM: ${tracker.facingMode === 'user' ? 'FRONT' : 'REAR'}`);
    return;
  }
  setCamStatus('loading');
  try {
    await tracker.flipCamera();
    setCamStatus('live');
    showToast(`CAMERA: ${tracker.facingMode === 'user' ? 'FRONT' : 'REAR'}`);
  } catch {
    setCamStatus('off');
    showToast('COULD NOT SWITCH CAMERA');
  }
});

btnMinPip.addEventListener('click', () => {
  cameraPip.classList.toggle('minimized');
});

/* ---------------- Top Action Controls ---------------- */
function setDrawMode(enabled) {
  drawModeMouse = enabled;
  btnDrawMode.classList.toggle('active', enabled);
  btnDrawMode.setAttribute('aria-pressed', String(enabled));
  sceneContainer.classList.toggle('drawing', enabled);
  if (!enabled) trailSystem.endStroke();
  showToast(enabled ? 'DRAW MODE ON — DRAG TO PAINT NEON' : 'ROTATE MODE');
}

btnDrawMode.addEventListener('click', () => setDrawMode(!drawModeMouse));
btnClearTrails.addEventListener('click', () => {
  trailSystem.clear();
  showToast('TRAILS CLEARED');
});

btnReset.addEventListener('click', () => {
  rotX = activeModelKey === 'cybercar' ? 0.22 : 0.18;
  rotY = activeModelKey === 'cybercar' ? -0.58 : -0.35;
  velX = 0;
  velY = 0;
  targetZoom = BASE_CAM_Z;
  targetExpand = 0;
  autoRotate = true;
  trailSystem.clear();
  showToast('VIEW RESET');
});

btnBloom.addEventListener('click', () => {
  bloomEnabled = !bloomEnabled;
  btnBloom.classList.toggle('active', bloomEnabled);
  btnBloom.setAttribute('aria-pressed', String(bloomEnabled));
  showToast(bloomEnabled ? 'BLOOM GLOW ON' : 'PERF MODE (BLOOM OFF)');
});

btnHelp.addEventListener('click', () => {
  const open = gestureLegend.classList.toggle('mobile-open');
  btnHelp.setAttribute('aria-expanded', String(open));
});

function toggleTelemetry() {
  const isHidden = telemetryPanel.classList.toggle('hidden');
  btnTelemetry.classList.toggle('active', !isHidden);
  btnTelemetry.setAttribute('aria-expanded', String(!isHidden));
}

btnTelemetry.addEventListener('click', toggleTelemetry);
neonColorPicker.addEventListener('input', (e) => applyNeonColor(e.target.value));
tpSwatches.forEach((sw) => {
  sw.addEventListener('click', () => applyNeonColor(sw.dataset.color));
});
btnTestPeace.addEventListener('click', () => triggerPeaceLabBurst(performance.now()));

/* ---------------- Mouse & Touch Fallback Controls ---------------- */
sceneContainer.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activeTouches.size === 1) {
    pointerDown = true;
    pointerLast.x = e.clientX;
    pointerLast.y = e.clientY;
    const drawing = drawModeMouse || e.shiftKey;
    if (!drawing) {
      sceneContainer.classList.add('grabbing');
      autoRotate = false;
    } else {
      const worldPt = screenNormToWorld(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
      trailSystem.addPoint(worldPt, performance.now() / 1000);
    }
  } else if (activeTouches.size === 2) {
    trailSystem.endStroke();
    const pts = Array.from(activeTouches.values());
    lastPinchTouchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});

window.addEventListener('pointermove', (e) => {
  if (!activeTouches.has(e.pointerId)) return;
  activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activeTouches.size === 2) {
    const pts = Array.from(activeTouches.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchTouchDist !== null) {
      const delta = (lastPinchTouchDist - dist) * 0.014;
      targetZoom = Math.max(2.9, Math.min(9.5, targetZoom + delta));
      targetExpand = Math.max(0, Math.min(1, (BASE_CAM_Z - targetZoom) / 2.6 + (targetZoom - BASE_CAM_Z) * 0.0));
    }
    lastPinchTouchDist = dist;
    return;
  }

  if (!pointerDown) return;
  const drawing = drawModeMouse || e.shiftKey;
  if (drawing) {
    const worldPt = screenNormToWorld(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
    trailSystem.addPoint(worldPt, performance.now() / 1000);
  } else {
    const dx = e.clientX - pointerLast.x;
    const dy = e.clientY - pointerLast.y;
    const sens = isMobile ? 0.0075 : 0.0062;
    velY = dx * sens;
    velX = dy * sens;
    rotY += velY;
    rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
  }
  pointerLast.x = e.clientX;
  pointerLast.y = e.clientY;
});

function endPointer(e) {
  activeTouches.delete(e.pointerId);
  if (activeTouches.size < 2) lastPinchTouchDist = null;
  if (activeTouches.size === 0) {
    pointerDown = false;
    sceneContainer.classList.remove('grabbing');
    if (drawModeMouse || !tracker.active) trailSystem.endStroke();
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);

sceneContainer.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    targetZoom = Math.max(2.8, Math.min(9.2, targetZoom + e.deltaY * 0.0038));
    // Scrolling closer smoothly expands the holographic particles too
    const zoomNorm = Math.max(0, Math.min(1, (BASE_CAM_Z - targetZoom) / 2.3));
    targetExpand = zoomNorm;
  },
  { passive: false }
);

/* ---------------- Keyboard Shortcuts ---------------- */
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === '1') setModel('planet');
  else if (e.key === '2') setModel('cybercar');
  else if (e.key === '3') setModel('particles');
  else if (e.key.toLowerCase() === 'c') {
    trailSystem.clear();
    showToast('TRAILS CLEARED');
  } else if (e.key.toLowerCase() === 'd') {
    setDrawMode(!drawModeMouse);
  } else if (e.key.toLowerCase() === 'r') {
    btnReset.click();
  } else if (e.key.toLowerCase() === 't') {
    toggleTelemetry();
  } else if (e.key.toLowerCase() === 'v') {
    triggerPeaceLabBurst(performance.now());
  } else if (e.code === 'Space') {
    e.preventDefault();
    autoRotate = !autoRotate;
    showToast(autoRotate ? 'AUTO-ORBIT ON' : 'AUTO-ORBIT PAUSED');
  }
});

/* ---------------- Resize Handling ---------------- */
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(Math.floor(w * (isMobile ? 0.5 : 0.75)), Math.floor(h * (isMobile ? 0.5 : 0.75)));
}
window.addEventListener('resize', handleResize);

/* ---------------- Animation Loop ---------------- */
let prevTime = performance.now();
let fpsFrames = 0;
let fpsAccum = 0;

function animate(nowMs) {
  requestAnimationFrame(animate);

  const dt = Math.min((nowMs - prevTime) / 1000, 0.05);
  prevTime = nowMs;
  const nowSec = nowMs / 1000;

  // FPS counter update every ~0.5s
  fpsFrames++;
  fpsAccum += dt;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsFrames / fpsAccum);
    const ms = (1000 / Math.max(fps, 1)).toFixed(1);
    fpsReadout.textContent = `${fps} FPS`;
    tpFps.textContent = `${fps} FPS`;
    tpMs.textContent = `${ms} ms`;
    fpsFrames = 0;
    fpsAccum = 0;
  }

  // 1) Process MediaPipe Hand Tracking
  const hand = tracker.detect(nowMs);
  if (hand.hasHand) {
    updateGestureUI(hand.gesture);

    // Update live Dev Telemetry XYZ coordinates
    if (!telemetryPanel.classList.contains('hidden')) {
      const refPt = hand.indexTip || hand.palmCenter;
      const zVal = hand.palmCenter?.z ?? 0;
      tpX.textContent = refPt.x.toFixed(3);
      tpY.textContent = refPt.y.toFixed(3);
      tpZ.textContent = zVal.toFixed(3);
      tpOpen.textContent = `${Math.round(hand.openness * 100)}%`;
    }

    if (hand.gesture === 'PINCH') {
      trailSystem.endStroke();
      autoRotate = false;
      if (lastPinchPos) {
        const dx = hand.pinchPos.x - lastPinchPos.x;
        const dy = hand.pinchPos.y - lastPinchPos.y;
        velY = dx * 5.6;
        velX = dy * 4.2;
        rotY += velY;
        rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
      }
      lastPinchPos = hand.pinchPos;
      targetExpand = THREE.MathUtils.lerp(targetExpand, 0, 0.14);
      updateCursor(true, hand.pinchPos.x, hand.pinchPos.y, 'pinch', 'ROTATE');
    } else if (hand.gesture === 'OPEN_PALM') {
      lastPinchPos = null;
      trailSystem.endStroke();
      const spread = Math.max(0.15, hand.openness);
      targetExpand = spread;
      // Zoom smoothly closer when opening palm
      targetZoom = BASE_CAM_Z - spread * 2.05;
      updateCursor(
        true,
        hand.palmCenter.x,
        hand.palmCenter.y,
        'palm',
        `EXPAND ${Math.round(spread * 100)}%`
      );
    } else if (hand.gesture === 'PEACE') {
      lastPinchPos = null;
      trailSystem.endStroke();
      triggerPeaceLabBurst(nowMs);
      updateCursor(true, hand.palmCenter.x, hand.palmCenter.y, 'peace', "HARSHITH'S LAB");
    } else if (hand.gesture === 'POINT') {
      lastPinchPos = null;
      const worldPt = screenNormToWorld(hand.indexTip.x, hand.indexTip.y);
      trailSystem.addPoint(worldPt, nowSec);
      targetExpand = THREE.MathUtils.lerp(targetExpand, 0, 0.08);
      updateCursor(true, hand.indexTip.x, hand.indexTip.y, 'point', 'DRAWING');
    } else {
      lastPinchPos = null;
      trailSystem.endStroke();
      targetExpand = THREE.MathUtils.lerp(targetExpand, 0, 0.08);
      targetZoom = THREE.MathUtils.lerp(targetZoom, BASE_CAM_Z, 0.03);
      updateCursor(false);
    }
  } else {
    lastPinchPos = null;
    if (!drawModeMouse && !pointerDown) trailSystem.endStroke();
    if (!telemetryPanel.classList.contains('hidden')) {
      tpX.textContent = '--';
      tpY.textContent = '--';
      tpZ.textContent = '--';
      tpOpen.textContent = '0%';
    }
    if (tracker.active) {
      updateGestureUI('NEUTRAL');
      updateCursor(false);
      targetExpand = THREE.MathUtils.lerp(targetExpand, 0, 0.06);
      targetZoom = THREE.MathUtils.lerp(targetZoom, BASE_CAM_Z, 0.025);
    }
  }

  // 2) Smooth inertia & ambient orbit
  if (!pointerDown && hand.gesture !== 'PINCH') {
    rotY += velY;
    rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
    velX *= 0.92;
    velY *= 0.92;
    if (autoRotate) {
      rotY += dt * 0.22;
    }
  }

  currentZoom = THREE.MathUtils.lerp(currentZoom, targetZoom, 0.1);
  currentExpand = THREE.MathUtils.lerp(currentExpand, targetExpand, 0.12);

  camera.position.z = currentZoom;
  camera.position.y = 0.32 + Math.sin(nowSec * 0.45) * 0.08;
  camera.lookAt(0, 0, 0);

  // Update expand meter inside corner PiP
  pipMeterFill.style.width = `${Math.round(currentExpand * 100)}%`;

  // 3) Model transform + sleek pop-in transition on switch
  if (switchAnim < 1) {
    switchAnim = Math.min(1, switchAnim + dt * 3.4);
  }
  const easedSwitch = 1 - Math.pow(1 - switchAnim, 3);
  const baseScale = 0.72 + easedSwitch * 0.28;
  modelStage.scale.setScalar(baseScale);
  modelStage.rotation.x = rotX;
  modelStage.rotation.y = rotY;
  modelStage.position.y = Math.sin(nowSec * 1.1) * 0.06;

  // Update active hologram model
  models[activeModelKey].update(nowSec, currentExpand);

  // Slowly drift background starfield & radar ring
  stars.rotation.y = nowSec * 0.015;
  holoFloor.rotation.y = -nowSec * 0.04;

  // 4) Update mid-air neon trails & secret Peace burst
  trailSystem.update(dt, nowSec);
  peaceBurst.update(dt, nowSec);

  // 5) Render scene (with UnrealBloomPass or fast direct render)
  if (bloomEnabled) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

requestAnimationFrame(animate);
