import * as THREE from 'three';

const NEON_PALETTE = [
  0x00f5ff, // Electric Cyan
  0xff2e93, // Cyber Pink
  0xa855f7, // Neon Violet
  0x00ffa6, // Holo Mint
  0x3b82f6, // Plasma Blue
];

/**
 * Mid-air 3D neon trail drawing system.
 * Uses additive-blended ribbon segments + glowing tip spark + fading ambient ember particles.
 */
export class NeonTrailSystem {
  constructor(scene, spriteTex, options = {}) {
    this.scene = scene;
    this.spriteTex = spriteTex;
    this.maxStrokes = options.maxStrokes ?? 18;
    this.maxPointsPerStroke = options.maxPointsPerStroke ?? 140;
    this.fadeDelay = options.fadeDelay ?? 6.5;   // seconds before stroke starts fading
    this.fadeDuration = options.fadeDuration ?? 3.5;

    this.group = new THREE.Group();
    this.group.name = 'neon-trails';
    this.scene.add(this.group);

    this.strokes = [];
    this.activeStroke = null;
    this.colorIndex = 0;

    // Bright glowing drawing tip orb
    this.tipMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.tipHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: spriteTex,
        color: 0x00f5ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.tipHalo.scale.set(0.45, 0.45, 1);
    this.tipMesh.add(this.tipHalo);
    this.group.add(this.tipMesh);

    // Floating spark dust emitted along strokes
    this.maxSparks = 280;
    this.sparkPos = new Float32Array(this.maxSparks * 3);
    this.sparkVel = new Float32Array(this.maxSparks * 3);
    this.sparkLife = new Float32Array(this.maxSparks);
    this.sparkColor = new Float32Array(this.maxSparks * 3);
    this.sparkCursor = 0;

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColor, 3));
    this.sparkGeo = sparkGeo;

    this.sparkPoints = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({
        size: 0.085,
        map: spriteTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.group.add(this.sparkPoints);

    // Place offscreen initially
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparkPos[i * 3 + 1] = -999;
      this.sparkLife[i] = 0;
    }
  }

  setAccentColor(hex) {
    this.preferredColor = hex ? new THREE.Color(hex) : null;
  }

  _nextColor() {
    if (this.preferredColor) {
      return this.preferredColor.clone();
    }
    const c = new THREE.Color(NEON_PALETTE[this.colorIndex % NEON_PALETTE.length]);
    this.colorIndex++;
    return c;
  }

  _emitSpark(pos, color) {
    const i = this.sparkCursor;
    this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
    const i3 = i * 3;
    this.sparkPos[i3] = pos.x + (Math.random() - 0.5) * 0.05;
    this.sparkPos[i3 + 1] = pos.y + (Math.random() - 0.5) * 0.05;
    this.sparkPos[i3 + 2] = pos.z + (Math.random() - 0.5) * 0.05;

    this.sparkVel[i3] = (Math.random() - 0.5) * 0.45;
    this.sparkVel[i3 + 1] = (Math.random() - 0.5) * 0.45 + 0.12;
    this.sparkVel[i3 + 2] = (Math.random() - 0.5) * 0.35;

    this.sparkColor[i3] = color.r;
    this.sparkColor[i3 + 1] = color.g;
    this.sparkColor[i3 + 2] = color.b;
    this.sparkLife[i] = 1.0;
  }

  addPoint(worldPos, nowSec) {
    if (!this.activeStroke) {
      const color = this._nextColor();
      const positions = new Float32Array(this.maxPointsPerStroke * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      lineGeo.setDrawRange(0, 0);

      const lineMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(lineGeo, lineMat);

      // Thick outer glow ribbon built from glowing points for universal WebGL line-width glow
      const glowPtsGeo = new THREE.BufferGeometry();
      glowPtsGeo.setAttribute('position', new THREE.BufferAttribute(positions.slice(), 3));
      glowPtsGeo.setDrawRange(0, 0);

      const glowPtsMat = new THREE.PointsMaterial({
        size: 0.22,
        map: this.spriteTex,
        color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowPts = new THREE.Points(glowPtsGeo, glowPtsMat);

      // Bright white hot inner core nodes
      const corePtsMat = new THREE.PointsMaterial({
        size: 0.085,
        map: this.spriteTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const corePts = new THREE.Points(glowPtsGeo, corePtsMat);

      const strokeGroup = new THREE.Group();
      strokeGroup.add(line, glowPts, corePts);
      this.group.add(strokeGroup);

      this.activeStroke = {
        group: strokeGroup,
        lineGeo,
        glowPtsGeo,
        lineMat,
        glowPtsMat,
        corePtsMat,
        color,
        points: [],
        lastPoint: null,
        lastUpdate: nowSec,
      };
      this.strokes.push(this.activeStroke);

      // Keep stroke count bounded for silky mobile performance
      if (this.strokes.length > this.maxStrokes) {
        const old = this.strokes.shift();
        this._disposeStroke(old);
      }
    }

    const s = this.activeStroke;
    if (s.lastPoint && s.lastPoint.distanceTo(worldPos) < 0.045) {
      this._updateTip(worldPos, s.color, 1);
      return;
    }

    // Interpolate smoothly between rapid finger movements so trails never look jagged
    if (s.lastPoint) {
      const dist = s.lastPoint.distanceTo(worldPos);
      const steps = Math.min(Math.floor(dist / 0.06), 6);
      for (let k = 1; k <= steps; k++) {
        if (s.points.length >= this.maxPointsPerStroke) break;
        const p = new THREE.Vector3().lerpVectors(s.lastPoint, worldPos, k / (steps + 1));
        this._pushStrokePoint(s, p);
      }
    }

    if (s.points.length < this.maxPointsPerStroke) {
      this._pushStrokePoint(s, worldPos.clone());
    } else {
      // Seamlessly chain into a new stroke when max points reached
      this.endStroke();
      this.addPoint(worldPos, nowSec);
      return;
    }

    s.lastPoint = worldPos.clone();
    s.lastUpdate = nowSec;
    this._emitSpark(worldPos, s.color);
    this._updateTip(worldPos, s.color, 1);
  }

  _pushStrokePoint(stroke, pt) {
    const idx = stroke.points.length;
    stroke.points.push(pt);
    const i3 = idx * 3;
    const lineArr = stroke.lineGeo.attributes.position.array;
    const glowArr = stroke.glowPtsGeo.attributes.position.array;
    lineArr[i3] = pt.x;
    lineArr[i3 + 1] = pt.y;
    lineArr[i3 + 2] = pt.z;
    glowArr[i3] = pt.x;
    glowArr[i3 + 1] = pt.y;
    glowArr[i3 + 2] = pt.z;
    stroke.lineGeo.attributes.position.needsUpdate = true;
    stroke.glowPtsGeo.attributes.position.needsUpdate = true;
    stroke.lineGeo.setDrawRange(0, idx + 1);
    stroke.glowPtsGeo.setDrawRange(0, idx + 1);
  }

  _updateTip(worldPos, color, opacity) {
    this.tipMesh.position.copy(worldPos);
    this.tipMesh.material.opacity = opacity;
    this.tipHalo.material.color.copy(color);
    this.tipHalo.material.opacity = opacity * 0.92;
  }

  endStroke() {
    this.activeStroke = null;
    this.tipMesh.material.opacity = 0;
    this.tipHalo.material.opacity = 0;
  }

  _disposeStroke(s) {
    this.group.remove(s.group);
    s.lineGeo.dispose();
    s.glowPtsGeo.dispose();
    s.lineMat.dispose();
    s.glowPtsMat.dispose();
    s.corePtsMat.dispose();
  }

  clear() {
    this.strokes.forEach((s) => this._disposeStroke(s));
    this.strokes = [];
    this.activeStroke = null;
    this.tipMesh.material.opacity = 0;
    this.tipHalo.material.opacity = 0;
    for (let i = 0; i < this.maxSparks; i++) {
      this.sparkLife[i] = 0;
      this.sparkPos[i * 3 + 1] = -999;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  update(dt, nowSec) {
    // Gracefully age & fade inactive strokes
    for (let i = this.strokes.length - 1; i >= 0; i--) {
      const s = this.strokes[i];
      if (s === this.activeStroke) continue;
      const age = nowSec - s.lastUpdate;
      if (age > this.fadeDelay) {
        const alpha = Math.max(0, 1 - (age - this.fadeDelay) / this.fadeDuration);
        s.lineMat.opacity = alpha;
        s.glowPtsMat.opacity = alpha * 0.55;
        s.corePtsMat.opacity = alpha * 0.9;
        if (alpha <= 0.01) {
          this._disposeStroke(s);
          this.strokes.splice(i, 1);
        }
      }
    }

    // Update ambient spark dust
    let dirty = false;
    for (let i = 0; i < this.maxSparks; i++) {
      if (this.sparkLife[i] <= 0) continue;
      dirty = true;
      this.sparkLife[i] -= dt * 1.1;
      const i3 = i * 3;
      if (this.sparkLife[i] <= 0) {
        this.sparkPos[i3 + 1] = -999;
      } else {
        this.sparkPos[i3] += this.sparkVel[i3] * dt;
        this.sparkPos[i3 + 1] += this.sparkVel[i3 + 1] * dt;
        this.sparkPos[i3 + 2] += this.sparkVel[i3 + 2] * dt;
        this.sparkVel[i3] *= 0.96;
        this.sparkVel[i3 + 1] *= 0.96;
        this.sparkVel[i3 + 2] *= 0.96;
      }
    }
    if (dirty) {
      this.sparkGeo.attributes.position.needsUpdate = true;
    }
  }
}
