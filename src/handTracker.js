import {
  HandLandmarker,
  FilesetResolver,
} from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';

const VISION_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Standard MediaPipe 21-landmark hand skeleton connections
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [17, 18], [18, 19], [19, 20], // Pinky
  [0, 17],                              // Palm base
];

function dist2D(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Real-time webcam hand-tracking controller powered by MediaPipe Tasks Vision HandLandmarker.
 * Includes glowing skeleton overlay drawing, landmark smoothing, and hysteresis gesture classification.
 */
export class HandTracker {
  constructor(videoEl, canvasEl) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');

    this.landmarker = null;
    this.stream = null;
    this.active = false;
    this.loading = false;
    this.facingMode = 'user';
    this.lastVideoTime = -1;

    // Low-pass filtered landmarks for silky gesture stability
    this.smoothed = null;
    this.smoothFactor = 0.42;

    // Debounce / hysteresis state
    this.currentGesture = 'NEUTRAL';
    this.candidateGesture = 'NEUTRAL';
    this.candidateFrames = 0;
  }

  get mirrored() {
    return this.facingMode === 'user';
  }

  async ensureModel() {
    if (this.landmarker) return this.landmarker;
    const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);

    // Prefer GPU delegate; seamlessly fall back to CPU on older GPUs / strict mobile WebGL
    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.52,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.48,
      });
    } catch {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.52,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.48,
      });
    }
    return this.landmarker;
  }

  async start(facingMode = this.facingMode) {
    if (this.loading) return false;
    this.loading = true;
    this.facingMode = facingMode;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera API unavailable. Open over HTTPS or localhost.');
      }

      // Stop any previous stream before opening the new camera
      this._stopStream();

      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: this.facingMode },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.stream = stream;
      this.video.srcObject = stream;
      this.video.playsInline = true;
      this.video.muted = true;
      await this.video.play();

      // Mirror preview & skeleton canvas only on front camera
      this.video.classList.toggle('mirrored', this.mirrored);
      this.canvas.classList.toggle('mirrored', this.mirrored);

      // Load MediaPipe model (if not already cached)
      await this.ensureModel();

      this._syncCanvasSize();
      this.active = true;
      this.lastVideoTime = -1;
      this.smoothed = null;
      this.currentGesture = 'NEUTRAL';
      this.candidateGesture = 'NEUTRAL';
      this.candidateFrames = 0;
      return true;
    } finally {
      this.loading = false;
    }
  }

  async flipCamera() {
    const next = this.facingMode === 'user' ? 'environment' : 'user';
    if (!this.active) {
      this.facingMode = next;
      return false;
    }
    return this.start(next);
  }

  _stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
  }

  stop() {
    this.active = false;
    this._stopStream();
    this.smoothed = null;
    this.currentGesture = 'NEUTRAL';
    this._clearCanvas();
  }

  _syncCanvasSize() {
    const w = this.video.videoWidth || 320;
    const h = this.video.videoHeight || 240;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _clearCanvas() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  _smoothLandmarks(raw) {
    if (!this.smoothed || this.smoothed.length !== raw.length) {
      this.smoothed = raw.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      return this.smoothed;
    }
    const a = this.smoothFactor;
    for (let i = 0; i < raw.length; i++) {
      this.smoothed[i].x += (raw[i].x - this.smoothed[i].x) * a;
      this.smoothed[i].y += (raw[i].y - this.smoothed[i].y) * a;
      this.smoothed[i].z += (raw[i].z - this.smoothed[i].z) * a;
    }
    return this.smoothed;
  }

  /**
   * Robust scale-invariant gesture classification:
   *  - PINCH: thumb tip (#4) close to index tip (#8)
   *  - OPEN_PALM: 4+ fingers extended & splayed
   *  - POINT: index extended, middle/ring/pinky curled
   */
  _classifyGesture(lm) {
    const wrist = lm[0];
    const palmSize = Math.max(dist2D(wrist, lm[9]), 0.08);

    const pinchRatio = dist2D(lm[4], lm[8]) / palmSize;

    // Finger extension checks: fingertip clearly further from wrist than its PIP joint
    const indexExt = dist2D(wrist, lm[8]) > dist2D(wrist, lm[6]) * 1.14;
    const middleExt = dist2D(wrist, lm[12]) > dist2D(wrist, lm[10]) * 1.14;
    const ringExt = dist2D(wrist, lm[16]) > dist2D(wrist, lm[14]) * 1.12;
    const pinkyExt = dist2D(wrist, lm[20]) > dist2D(wrist, lm[18]) * 1.12;
    const thumbExt = dist2D(lm[4], lm[17]) > dist2D(lm[3], lm[17]) * 1.1;

    const extCount =
      (indexExt ? 1 : 0) +
      (middleExt ? 1 : 0) +
      (ringExt ? 1 : 0) +
      (pinkyExt ? 1 : 0) +
      (thumbExt ? 1 : 0);

    // Average fingertip distance from palm center -> continuous openness metric [0..1]
    const palmCenter = {
      x: (wrist.x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5,
      y: (wrist.y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5,
      z: (wrist.z + lm[5].z + lm[9].z + lm[13].z + lm[17].z) / 5,
    };
    const avgSpread =
      (dist2D(palmCenter, lm[4]) +
        dist2D(palmCenter, lm[8]) +
        dist2D(palmCenter, lm[12]) +
        dist2D(palmCenter, lm[16]) +
        dist2D(palmCenter, lm[20])) /
      (5 * palmSize);
    const openness = Math.max(0, Math.min(1, (avgSpread - 0.62) / 0.68));

    // Hysteresis thresholds so pinch doesn't stutter mid-rotation
    const pinchEnter = this.currentGesture === 'PINCH' ? 0.44 : 0.34;
    let rawGesture = 'NEUTRAL';

    if (pinchRatio < pinchEnter) {
      rawGesture = 'PINCH';
    } else if (indexExt && middleExt && !ringExt && !pinkyExt) {
      rawGesture = 'PEACE';
    } else if (indexExt && !middleExt && !ringExt && !pinkyExt) {
      rawGesture = 'POINT';
    } else if (extCount >= 4 && openness > 0.34) {
      rawGesture = 'OPEN_PALM';
    }

    // Small debounce (2 consecutive frames to switch, immediate keep if matching)
    if (rawGesture === this.currentGesture) {
      this.candidateGesture = rawGesture;
      this.candidateFrames = 0;
    } else if (rawGesture === this.candidateGesture) {
      this.candidateFrames++;
      if (this.candidateFrames >= 2) {
        this.currentGesture = rawGesture;
        this.candidateFrames = 0;
      }
    } else {
      this.candidateGesture = rawGesture;
      this.candidateFrames = 1;
    }

    return {
      gesture: this.currentGesture,
      openness,
      pinchRatio,
      palmCenter,
    };
  }

  _drawSkeleton(lm, gesture, openness) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!lm) return;

    let accent = '#00e5ff';
    if (gesture === 'PINCH') accent = '#ffb020';
    else if (gesture === 'POINT') accent = '#ff2e93';
    else if (gesture === 'PEACE') accent = '#c084fc';
    else if (gesture === 'OPEN_PALM') accent = '#00ffa6';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer neon glow bones
    ctx.shadowBlur = 14;
    ctx.shadowColor = accent;
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2.2, w * 0.006);
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(lm[a].x * w, lm[a].y * h);
      ctx.lineTo(lm[b].x * w, lm[b].y * h);
    }
    ctx.stroke();

    // Inner bright core bones
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(235, 252, 255, 0.85)';
    ctx.lineWidth = Math.max(1, w * 0.0022);
    ctx.stroke();

    // Special pinch tether line between thumb & index
    if (gesture === 'PINCH') {
      const tx = lm[4].x * w, ty = lm[4].y * h;
      const ix = lm[8].x * w, iy = lm[8].y * h;
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#ffb020';
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc((tx + ix) * 0.5, (ty + iy) * 0.5, Math.max(6, w * 0.018), 0, Math.PI * 2);
      ctx.fill();
    }

    // Special index drawing halo
    if (gesture === 'POINT') {
      const ix = lm[8].x * w, iy = lm[8].y * h;
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#ff2e93';
      ctx.strokeStyle = '#ff2e93';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ix, iy, Math.max(10, w * 0.03), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Special secret PEACE V-sign energy bridge
    if (gesture === 'PEACE') {
      const ix = lm[8].x * w, iy = lm[8].y * h;
      const mx = lm[12].x * w, my = lm[12].y * h;
      ctx.shadowBlur = 22;
      ctx.shadowColor = '#c084fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(mx, my);
      ctx.stroke();
    }

    // Special palm expansion ring
    if (gesture === 'OPEN_PALM') {
      const px = ((lm[0].x + lm[5].x + lm[9].x + lm[13].x + lm[17].x) / 5) * w;
      const py = ((lm[0].y + lm[5].y + lm[9].y + lm[13].y + lm[17].y) / 5) * h;
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#00ffa6';
      ctx.strokeStyle = 'rgba(0, 255, 166, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(14, w * (0.045 + openness * 0.055)), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glowing joint landmark nodes
    const tips = new Set([4, 8, 12, 16, 20]);
    for (let i = 0; i < lm.length; i++) {
      const x = lm[i].x * w;
      const y = lm[i].y * h;
      const isTip = tips.has(i);
      const r = isTip ? Math.max(4, w * 0.011) : Math.max(2.6, w * 0.0068);
      ctx.shadowBlur = isTip ? 14 : 6;
      ctx.shadowColor = accent;
      ctx.fillStyle = isTip ? '#ffffff' : accent;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Call once per animation frame.
   * Returns normalized coordinates in screen space (mirrored automatically when front camera).
   */
  detect(nowMs) {
    if (!this.active || !this.landmarker || this.video.readyState < 2) {
      return { hasHand: false, gesture: 'NEUTRAL', openness: 0 };
    }

    this._syncCanvasSize();

    // Only run inference when a fresh camera frame is ready
    if (this.video.currentTime === this.lastVideoTime && this.smoothed) {
      const info = this._classifyGesture(this.smoothed);
      return this._packResult(this.smoothed, info);
    }

    this.lastVideoTime = this.video.currentTime;
    const res = this.landmarker.detectForVideo(this.video, nowMs);

    if (!res.landmarks || res.landmarks.length === 0) {
      this.smoothed = null;
      this.currentGesture = 'NEUTRAL';
      this._clearCanvas();
      return { hasHand: false, gesture: 'NEUTRAL', openness: 0 };
    }

    const lm = this._smoothLandmarks(res.landmarks[0]);
    const info = this._classifyGesture(lm);
    this._drawSkeleton(lm, info.gesture, info.openness);
    return this._packResult(lm, info);
  }

  _packResult(lm, info) {
    const mx = (x) => (this.mirrored ? 1 - x : x);
    return {
      hasHand: true,
      gesture: info.gesture,
      openness: info.openness,
      pinchPos: {
        x: mx((lm[4].x + lm[8].x) * 0.5),
        y: (lm[4].y + lm[8].y) * 0.5,
      },
      indexTip: {
        x: mx(lm[8].x),
        y: lm[8].y,
      },
      palmCenter: {
        x: mx(info.palmCenter.x),
        y: info.palmCenter.y,
        z: info.palmCenter.z,
      },
    };
  }
}
