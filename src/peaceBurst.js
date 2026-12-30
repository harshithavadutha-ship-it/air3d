import * as THREE from 'three';

/**
 * Secret "Peace Sign" 3D neon particle burst displaying "HARSHITH'S LAB".
 * Samples crisp pixel positions from an offscreen canvas into 3D floating particles.
 */
export function createPeaceBurstEffect(scene, spriteTex, isMobile = false) {
  const group = new THREE.Group();
  group.name = 'peace-lab-burst';
  group.visible = false;
  scene.add(group);

  // Render target text onto an offscreen canvas
  const cw = 1024;
  const ch = 220;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 92px Orbitron, "Segoe UI", Arial, sans-serif';
  ctx.fillText("HARSHITH'S LAB", cw / 2, ch / 2);

  const imgData = ctx.getImageData(0, 0, cw, ch).data;
  const step = isMobile ? 5 : 4;
  const targets = [];

  const worldW = isMobile ? 4.4 : 6.2;
  const worldH = worldW * (ch / cw);

  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      const alpha = imgData[(y * cw + x) * 4 + 3];
      if (alpha > 150) {
        const px = (x / cw - 0.5) * worldW;
        const py = -(y / ch - 0.5) * worldH;
        const pz = (Math.random() - 0.5) * 0.24;
        targets.push(px, py, pz);
      }
    }
  }

  // Add subtle surrounding shockwave burst embers
  const extraCount = isMobile ? 220 : 420;
  const textCount = Math.floor(targets.length / 3);
  const totalCount = textCount + extraCount;

  const targetArr = new Float32Array(totalCount * 3);
  const posArr = new Float32Array(totalCount * 3);
  const burstDir = new Float32Array(totalCount * 3);
  const colorArr = new Float32Array(totalCount * 3);
  const seedArr = new Float32Array(totalCount);

  const cPrimary = new THREE.Color(0x00e5ff);
  const cWhite = new THREE.Color(0xffffff);
  const cPink = new THREE.Color(0xff2e93);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < totalCount; i++) {
    const i3 = i * 3;
    const isText = i < textCount;
    seedArr[i] = Math.random() * Math.PI * 2;

    if (isText) {
      targetArr[i3] = targets[i3];
      targetArr[i3 + 1] = targets[i3 + 1];
      targetArr[i3 + 2] = targets[i3 + 2];
    } else {
      const ang = Math.random() * Math.PI * 2;
      const rad = 1.8 + Math.random() * 2.9;
      targetArr[i3] = Math.cos(ang) * rad;
      targetArr[i3 + 1] = (Math.random() - 0.5) * 2.5;
      targetArr[i3 + 2] = Math.sin(ang) * rad * 0.45;
    }

    // Random outward explosion vector
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = isText ? 2.4 + Math.random() * 2.8 : 3.2 + Math.random() * 3.8;
    burstDir[i3] = Math.sin(phi) * Math.cos(theta) * speed;
    burstDir[i3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
    burstDir[i3 + 2] = Math.cos(phi) * speed * 0.65;

    if (isText) {
      tmpColor.copy(i % 5 === 0 ? cWhite : cPrimary);
    } else {
      tmpColor.copy(i % 2 === 0 ? cPink : cPrimary);
    }
    colorArr[i3] = tmpColor.r;
    colorArr[i3 + 1] = tmpColor.g;
    colorArr[i3 + 2] = tmpColor.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));

  const mat = new THREE.PointsMaterial({
    size: isMobile ? 0.105 : 0.095,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.position.set(0, 0.25, 1.35);
  group.add(points);

  let active = false;
  let elapsed = 0;
  const totalDuration = 4.6;

  function recolor(hex) {
    cPrimary.set(hex);
    for (let i = 0; i < totalCount; i++) {
      const i3 = i * 3;
      const isText = i < textCount;
      if (isText) {
        tmpColor.copy(i % 4 === 0 ? cWhite : cPrimary);
      } else {
        tmpColor.copy(i % 2 === 0 ? cPink : cPrimary);
      }
      colorArr[i3] = tmpColor.r;
      colorArr[i3 + 1] = tmpColor.g;
      colorArr[i3 + 2] = tmpColor.b;
    }
    geo.attributes.color.needsUpdate = true;
  }

  function trigger(accentHex) {
    if (accentHex) recolor(accentHex);
    active = true;
    elapsed = 0;
    group.visible = true;
    mat.opacity = 1;
  }

  function update(dt, nowSec) {
    if (!active) return;
    elapsed += dt;

    if (elapsed >= totalDuration) {
      active = false;
      group.visible = false;
      mat.opacity = 0;
      return;
    }

    // Phases:
    //  0.00 -> 0.42s : violent supernova burst outward
    //  0.42 -> 1.15s : magnetic snap into "HARSHITH'S LAB"
    //  1.15 -> 3.45s : glowing levitation hold + shimmer
    //  3.45 -> 4.60s : graceful dissolve outward
    let alpha = 1;
    let burstWeight = 0;
    let targetWeight = 0;
    let scatterOut = 0;

    if (elapsed < 0.42) {
      const t = elapsed / 0.42;
      burstWeight = 1 - Math.pow(1 - t, 3);
      targetWeight = 0;
    } else if (elapsed < 1.15) {
      const t = (elapsed - 0.42) / 0.73;
      const ease = 1 - Math.pow(1 - t, 4);
      burstWeight = 1 - ease;
      targetWeight = ease;
    } else if (elapsed < 3.45) {
      burstWeight = 0;
      targetWeight = 1;
    } else {
      const t = (elapsed - 3.45) / (totalDuration - 3.45);
      targetWeight = 1 - t * 0.45;
      scatterOut = Math.pow(t, 1.8) * 1.35;
      alpha = Math.max(0, 1 - t);
    }

    for (let i = 0; i < totalCount; i++) {
      const i3 = i * 3;
      const isText = i < textCount;
      const shimmer = isText
        ? Math.sin(nowSec * 5.0 + seedArr[i]) * 0.016
        : Math.sin(nowSec * 2.4 + seedArr[i]) * 0.16;

      posArr[i3] =
        targetArr[i3] * targetWeight +
        burstDir[i3] * (burstWeight * 0.55 + scatterOut * 0.65) +
        (isText ? 0 : shimmer * 0.4);
      posArr[i3 + 1] =
        targetArr[i3 + 1] * targetWeight +
        burstDir[i3 + 1] * (burstWeight * 0.55 + scatterOut * 0.65) +
        shimmer;
      posArr[i3 + 2] =
        targetArr[i3 + 2] * targetWeight +
        burstDir[i3 + 2] * (burstWeight * 0.55 + scatterOut * 0.65);
    }

    geo.attributes.position.needsUpdate = true;
    mat.opacity = alpha;
    points.position.y = 0.25 + Math.sin(nowSec * 1.8) * 0.05;
    points.rotation.y = Math.sin(nowSec * 0.85) * 0.07;
  }

  return { trigger, update, recolor, get isActive() { return active; } };
}
