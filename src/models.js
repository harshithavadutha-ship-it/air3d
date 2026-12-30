import * as THREE from 'three';

/**
 * Shared soft radial glow texture for particles (crisp neon bokeh without external assets)
 */
function createGlowSpriteTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.2, 'rgba(220, 250, 255, 0.95)');
  grad.addColorStop(0.45, 'rgba(0, 229, 255, 0.48)');
  grad.addColorStop(0.75, 'rgba(0, 120, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Reusable Fresnel holographic shell shader material
 */
function createHoloFresnelMaterial(colorHex = 0x00e5ff, opacity = 0.52, power = 2.4) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPower: { value: power },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 v = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), uPower);
        float scan = 0.85 + 0.15 * sin(vLocalPos.y * 28.0 - uTime * 3.8);
        float alpha = clamp((fresnel * 1.15 + 0.06) * scan * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(uColor * (0.9 + fresnel * 0.7), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Deterministic pseudo-noise helper for planet continents
 */
function pseudoContinentNoise(x, y, z) {
  const n1 = Math.sin(x * 3.1 + z * 2.4) * Math.cos(y * 2.7 - x * 1.9);
  const n2 = Math.sin(z * 5.2 - y * 3.8) * Math.cos(x * 4.4 + y * 2.1) * 0.5;
  const n3 = Math.cos(x * 8.1 + y * 7.3 + z * 6.5) * 0.25;
  return n1 + n2 + n3;
}

/**
 * 1) HOLOGRAPHIC PLANET
 */
function buildHolographicPlanet(spriteTex, isMobile) {
  const group = new THREE.Group();
  group.name = 'planet';

  const coreRadius = 1.15;
  const shaderMats = [];

  // Dark inner occluder sphere for crisp hologram depth
  const occluder = new THREE.Mesh(
    new THREE.SphereGeometry(coreRadius * 0.94, 32, 24),
    new THREE.MeshBasicMaterial({
      color: 0x020b18,
      transparent: true,
      opacity: 0.72,
    })
  );
  group.add(occluder);

  // Inner wireframe latitude/longitude lattice
  const wireGeo = new THREE.SphereGeometry(coreRadius, 28, 18);
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x0088ff,
    wireframe: true,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wireSphere = new THREE.Mesh(wireGeo, wireMat);
  group.add(wireSphere);

  // Fresnel hologram atmosphere shell
  const atmoMat = createHoloFresnelMaterial(0x00e5ff, 0.72, 2.2);
  shaderMats.push(atmoMat);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(coreRadius * 1.07, 48, 36), atmoMat);
  group.add(atmo);

  // Outer halo shell
  const haloMat = createHoloFresnelMaterial(0x2277ff, 0.34, 3.6);
  shaderMats.push(haloMat);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(coreRadius * 1.24, 40, 28), haloMat);
  group.add(halo);

  // Continent / city data-node particle cloud (expands radially on open palm)
  const count = isMobile ? 1600 : 3200;
  const basePos = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const dirs = new Float32Array(count * 3);
  const cCyan = new THREE.Color(0x00f0ff);
  const cBlue = new THREE.Color(0x0077ff);
  const cHot = new THREE.Color(0xa855f7);
  const cTemp = new THREE.Color();

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const y = 1 - t * 2;
    const rSlice = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const nx = Math.cos(theta) * rSlice;
    const ny = y;
    const nz = Math.sin(theta) * rSlice;

    const land = pseudoContinentNoise(nx, ny, nz);
    const isLand = land > 0.14;
    const radius = isLand ? coreRadius * (1.02 + Math.min(land * 0.08, 0.06)) : coreRadius * 0.995;

    const i3 = i * 3;
    dirs[i3] = nx;
    dirs[i3 + 1] = ny;
    dirs[i3 + 2] = nz;

    basePos[i3] = nx * radius;
    basePos[i3 + 1] = ny * radius;
    basePos[i3 + 2] = nz * radius;

    positions[i3] = basePos[i3];
    positions[i3 + 1] = basePos[i3 + 1];
    positions[i3 + 2] = basePos[i3 + 2];

    if (isLand) {
      if (land > 0.62) {
        cTemp.copy(cHot).lerp(cCyan, 0.35);
      } else {
        cTemp.copy(cCyan);
      }
    } else {
      cTemp.copy(cBlue).multiplyScalar(0.55);
    }

    colors[i3] = cTemp.r;
    colors[i3 + 1] = cTemp.g;
    colors[i3 + 2] = cTemp.b;
  }

  const planetPtsGeo = new THREE.BufferGeometry();
  planetPtsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  planetPtsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const planetPtsMat = new THREE.PointsMaterial({
    size: isMobile ? 0.06 : 0.055,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const planetPoints = new THREE.Points(planetPtsGeo, planetPtsMat);
  group.add(planetPoints);

  // Tilted holographic orbital rings
  const ringSystem = new THREE.Group();
  ringSystem.rotation.x = 0.42;
  ringSystem.rotation.z = -0.22;

  const ring1 = new THREE.Mesh(
    new THREE.RingGeometry(1.48, 1.53, 128),
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ring1.rotation.x = Math.PI / 2;
  ringSystem.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.RingGeometry(1.68, 1.84, 128),
    new THREE.MeshBasicMaterial({
      color: 0x0088ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ring2.rotation.x = Math.PI / 2;
  ringSystem.add(ring2);

  // Dashed orbital tick ring
  const tickCount = 96;
  const tickPos = new Float32Array(tickCount * 2 * 3);
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const inner = i % 4 === 0 ? 1.86 : 1.91;
    const outer = i % 4 === 0 ? 2.02 : 1.96;
    const idx = i * 6;
    tickPos[idx] = Math.cos(a) * inner;
    tickPos[idx + 1] = 0;
    tickPos[idx + 2] = Math.sin(a) * inner;
    tickPos[idx + 3] = Math.cos(a) * outer;
    tickPos[idx + 4] = 0;
    tickPos[idx + 5] = Math.sin(a) * outer;
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.BufferAttribute(tickPos, 3));
  const ticks = new THREE.LineSegments(
    tickGeo,
    new THREE.LineBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    })
  );
  ringSystem.add(ticks);

  // Ring dust particles
  const rDustCount = isMobile ? 420 : 880;
  const rDustBase = new Float32Array(rDustCount * 3);
  const rDustPos = new Float32Array(rDustCount * 3);
  for (let i = 0; i < rDustCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1.44 + Math.random() * 0.56;
    const h = (Math.random() - 0.5) * 0.04;
    const i3 = i * 3;
    rDustBase[i3] = Math.cos(a) * r;
    rDustBase[i3 + 1] = h;
    rDustBase[i3 + 2] = Math.sin(a) * r;
    rDustPos[i3] = rDustBase[i3];
    rDustPos[i3 + 1] = h;
    rDustPos[i3 + 2] = rDustBase[i3 + 2];
  }
  const rDustGeo = new THREE.BufferGeometry();
  rDustGeo.setAttribute('position', new THREE.BufferAttribute(rDustPos, 3));
  const rDust = new THREE.Points(
    rDustGeo,
    new THREE.PointsMaterial({
      size: 0.04,
      map: spriteTex,
      color: 0x6bf7ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ringSystem.add(rDust);

  // Orbiting glowing micro-satellites
  const satGroup = new THREE.Group();
  const satDefs = [
    { r: 1.56, y: 0.06, color: 0xff2e93, speed: 0.9, phase: 0.4 },
    { r: 1.98, y: -0.05, color: 0x00ffa6, speed: -0.62, phase: 2.2 },
    { r: 1.72, y: 0.25, color: 0xa855f7, speed: 1.15, phase: 4.1 },
  ];
  const sats = satDefs.map((d) => {
    const s = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05, 0),
      new THREE.MeshBasicMaterial({ color: d.color })
    );
    satGroup.add(s);
    return { mesh: s, ...d };
  });
  ringSystem.add(satGroup);
  group.add(ringSystem);

  // Polar Holographic Axis Beam
  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -1.7, 0),
    new THREE.Vector3(0, 1.7, 0),
  ]);
  const axisLine = new THREE.Line(
    axisGeo,
    new THREE.LineBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(axisLine);

  // Slight natural planet tilt
  group.rotation.z = 0.14;

  function update(time, expand) {
    shaderMats.forEach((m) => {
      m.uniforms.uTime.value = time;
    });

    // Subtle spin on planet surface & ring ticks
    planetPoints.rotation.y = time * 0.12;
    wireSphere.rotation.y = time * 0.12;
    ringSystem.rotation.y = time * 0.08;

    // Satellites orbit
    const ringScale = 1 + expand * 0.48;
    ringSystem.scale.setScalar(ringScale);

    sats.forEach((sat) => {
      const a = time * sat.speed + sat.phase;
      sat.mesh.position.set(Math.cos(a) * sat.r, sat.y + Math.sin(a * 2) * 0.04, Math.sin(a) * sat.r);
      sat.mesh.rotation.y = time * 2.5;
    });

    // Expand planet continent particles radially on open palm
    const posArr = planetPtsGeo.attributes.position.array;
    if (expand > 0.002) {
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const burst = expand * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.37 + time * 1.4)));
        posArr[i3] = basePos[i3] + dirs[i3] * burst * 1.15;
        posArr[i3 + 1] = basePos[i3 + 1] + dirs[i3 + 1] * burst * 1.15;
        posArr[i3 + 2] = basePos[i3 + 2] + dirs[i3 + 2] * burst * 1.15;
      }
      planetPtsGeo.attributes.position.needsUpdate = true;
    } else if (posArr[0] !== basePos[0]) {
      posArr.set(basePos);
      planetPtsGeo.attributes.position.needsUpdate = true;
    }

    // Breathe atmosphere shell
    atmo.scale.setScalar(1 + expand * 0.25 + Math.sin(time * 2.0) * 0.01);
    halo.scale.setScalar(1 + expand * 0.42);
    planetPtsMat.size = (isMobile ? 0.06 : 0.055) * (1 + expand * 0.35);
  }

  return { group, update };
}

/**
 * 2) WIREFRAME CYBER-CAR
 */
function buildWireframeCyberCar(spriteTex, isMobile) {
  const group = new THREE.Group();
  group.name = 'cybercar';

  const carBodyGroup = new THREE.Group();
  group.add(carBodyGroup);

  // Side profile of a sleek futuristic low-slung cyber wedge coupe (Extrude along Z)
  const profile = new THREE.Shape();
  profile.moveTo(-2.15, 0.04);    // Front splitter bottom
  profile.lineTo(-2.22, 0.16);    // Front blade tip
  profile.lineTo(-1.95, 0.40);    // Low sharp hood nose
  profile.lineTo(-0.98, 0.62);    // Hood ridge / A-pillar base
  profile.lineTo(-0.18, 1.06);    // Sleek windshield apex
  profile.lineTo(0.88, 1.02);     // Fastback roof peak
  profile.lineTo(1.88, 0.68);     // Rear louver slope
  profile.lineTo(2.14, 0.64);     // Integrated ducktail spoiler lip
  profile.lineTo(2.18, 0.42);     // Rear light bar notch
  profile.lineTo(2.04, 0.16);     // Rear diffuser upper
  profile.lineTo(1.66, 0.04);     // Diffuser exit
  profile.lineTo(-2.15, 0.04);    // Flat aero underbody

  const bodyWidth = 1.56;
  const extrudeSettings = {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 2,
    bevelSize: 0.08,
    bevelThickness: 0.08,
  };

  const bodyGeo = new THREE.ExtrudeGeometry(profile, extrudeSettings);
  bodyGeo.translate(0, 0, -bodyWidth / 2);

  // Translucent dark holo body fill
  const bodyFillMat = createHoloFresnelMaterial(0x00aaff, 0.42, 1.9);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyFillMat);
  carBodyGroup.add(bodyMesh);

  // Crisp glowing wireframe edges
  const edgesGeo = new THREE.EdgesGeometry(bodyGeo, 14);
  const edgesMat = new THREE.LineBasicMaterial({
    color: 0x00f0ff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
  });
  const bodyEdges = new THREE.LineSegments(edgesGeo, edgesMat);
  carBodyGroup.add(bodyEdges);

  // Glass Canopy Cockpit Inset (Violet-Cyan accent)
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-0.88, 0.66);
  canopyShape.lineTo(-0.14, 1.04);
  canopyShape.lineTo(0.84, 1.00);
  canopyShape.lineTo(1.52, 0.72);
  canopyShape.lineTo(-0.88, 0.66);

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  canopyGeo.translate(0, 0, -0.59);
  const canopyMesh = new THREE.Mesh(
    canopyGeo,
    new THREE.MeshBasicMaterial({
      color: 0x0b2548,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  const canopyWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(canopyGeo, 16),
    new THREE.LineBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
    })
  );
  carBodyGroup.add(canopyMesh, canopyWire);

  // Full-width glowing front laser light bar (Cyan-White)
  const headBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.045, 1.54),
    new THREE.MeshBasicMaterial({ color: 0xccfaff })
  );
  headBar.position.set(-2.14, 0.34, 0);
  carBodyGroup.add(headBar);

  // Subtle dual headlight beams
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x00e5ff,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  [-0.52, 0.52].forEach((zOff) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.8, 12, 1, true), beamMat);
    beam.rotation.z = -Math.PI / 2;
    beam.position.set(-3.04, 0.28, zOff);
    carBodyGroup.add(beam);
  });

  // Full-width glowing cyberpunk rear LED tail bar (Hot Pink / Magenta)
  const tailBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.06, 1.56),
    new THREE.MeshBasicMaterial({ color: 0xff2e93 })
  );
  tailBar.position.set(2.21, 0.50, 0);
  carBodyGroup.add(tailBar);

  // Glowing side accent aero strips
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  [-0.86, 0.86].forEach((zOff) => {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.024, 0.024), stripMat);
    strip.position.set(0.02, 0.14, zOff);
    carBodyGroup.add(strip);
  });

  // Four Futuristic Turbine Wireframe Wheels
  const wheelPositions = [
    [-1.32, 0.26, -0.84],
    [-1.32, 0.26, 0.84],
    [1.26, 0.28, -0.86],
    [1.26, 0.28, 0.86],
  ];
  const wheels = [];
  wheelPositions.forEach(([x, y, z], idx) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(x, y, z);
    const radius = idx >= 2 ? 0.34 : 0.31;

    // Tire outer wireframe cylinder
    const tireGeo = new THREE.CylinderGeometry(radius, radius, 0.28, 20, 1, true);
    tireGeo.rotateX(Math.PI / 2);
    const tireEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(tireGeo, 10),
      new THREE.LineBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      })
    );
    wGroup.add(tireEdges);

    // Glowing rim ring
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.72, 0.018, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x00ffa6 })
    );
    rim.position.z = z > 0 ? 0.11 : -0.11;
    wGroup.add(rim);

    // Spinning turbine spokes
    const spokeGroup = new THREE.Group();
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const spGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, z > 0 ? 0.11 : -0.11),
        new THREE.Vector3(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72, z > 0 ? 0.11 : -0.11),
      ]);
      spokeGroup.add(
        new THREE.Line(
          spGeo,
          new THREE.LineBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.9 })
        )
      );
    }
    wGroup.add(spokeGroup);
    wGroup.userData.spokes = spokeGroup;
    carBodyGroup.add(wGroup);
    wheels.push(wGroup);
  });

  // Underglow chassis projection plate
  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.5),
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = -0.02;
  carBodyGroup.add(underglow);

  // Subtle holographic scanner ring under the car
  const scanRing = new THREE.Mesh(
    new THREE.RingGeometry(2.35, 2.42, 96),
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scanRing.rotation.x = -Math.PI / 2;
  scanRing.position.y = -0.14;
  group.add(scanRing);

  // Aerodynamic slipstream particle field (expands dramatically on open palm!)
  const pCount = isMobile ? 650 : 1300;
  const pBase = new Float32Array(pCount * 3);
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const pSpeed = new Float32Array(pCount);
  const c1 = new THREE.Color(0x00e5ff);
  const c2 = new THREE.Color(0xff2e93);
  const c3 = new THREE.Color(0xa855f7);

  for (let i = 0; i < pCount; i++) {
    const x = (Math.random() - 0.5) * 6.4;
    const z = (Math.random() - 0.5) * 3.0;
    const arch = Math.max(0, 1 - (x * x) / 6.5) * 0.65;
    const y = 0.04 + Math.random() * 1.15 + arch * 0.3;
    const i3 = i * 3;
    pBase[i3] = x;
    pBase[i3 + 1] = y;
    pBase[i3 + 2] = z;
    pPos[i3] = x;
    pPos[i3 + 1] = y;
    pPos[i3 + 2] = z;
    pSpeed[i] = 1.2 + Math.random() * 2.8;

    const mix = x > 0.6 ? c2 : Math.random() > 0.7 ? c3 : c1;
    pCol[i3] = mix.r;
    pCol[i3 + 1] = mix.g;
    pCol[i3 + 2] = mix.b;
  }

  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  streamGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const streamMat = new THREE.PointsMaterial({
    size: 0.052,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stream = new THREE.Points(streamGeo, streamMat);
  group.add(stream);

  // Center the car vertically for pleasing framing
  carBodyGroup.position.y = -0.32;
  scanRing.position.y = -0.44;
  stream.position.y = -0.36;

  // Frame slightly angled toward viewer
  group.scale.setScalar(0.84);

  function update(time, expand) {
    bodyFillMat.uniforms.uTime.value = time;

    // Gentle hover breathing
    carBodyGroup.position.y = -0.32 + Math.sin(time * 2.2) * 0.045 + expand * 0.14;

    // Spin turbine wheels
    wheels.forEach((w) => {
      w.userData.spokes.rotation.z = time * (2.6 + expand * 6.0);
    });

    // Pulse scan ring & expand on open palm
    scanRing.scale.setScalar(1 + expand * 0.55 + Math.sin(time * 1.8) * 0.03);
    scanRing.material.opacity = 0.28 + expand * 0.4;

    // Animate wind-tunnel slipstream + open-palm radial dispersion
    const arr = streamGeo.attributes.position.array;
    const expandLift = expand * 1.85;
    for (let i = 0; i < pCount; i++) {
      const i3 = i * 3;
      let x = ((pBase[i3] + time * pSpeed[i] + 3.2) % 6.4) - 3.2;
      const y = pBase[i3 + 1] + (pBase[i3 + 1] - 0.35) * expandLift;
      const z = pBase[i3 + 2] * (1 + expand * 1.25);
      x *= 1 + expand * 0.45;
      arr[i3] = x;
      arr[i3 + 1] = y;
      arr[i3 + 2] = z;
    }
    streamGeo.attributes.position.needsUpdate = true;
    streamMat.size = 0.052 * (1 + expand * 0.75);
  }

  return { group, update };
}

/**
 * 3) NEON PARTICLE SPHERE
 */
function buildNeonParticleSphere(spriteTex, isMobile) {
  const group = new THREE.Group();
  group.name = 'particles';

  const count = isMobile ? 2200 : 4400;
  const basePos = new Float32Array(count * 3);
  const dirs = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  const cCyan = new THREE.Color(0x00f5ff);
  const cBlue = new THREE.Color(0x0066ff);
  const cViolet = new THREE.Color(0x9d4edd);
  const cPink = new THREE.Color(0xff2e93);
  const cGreen = new THREE.Color(0x00ffa6);
  const tmp = new THREE.Color();

  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const shell = i % 3; // 0: outer neon shell, 1: mid spiral nebula, 2: pulsing inner core
    let r = 1.48;
    let nx, ny, nz;

    if (shell === 0) {
      ny = 1 - t * 2;
      const s = Math.sqrt(Math.max(0, 1 - ny * ny));
      const a = golden * i;
      nx = Math.cos(a) * s;
      nz = Math.sin(a) * s;
      r = 1.46 + (Math.random() - 0.5) * 0.14;
      tmp.copy(cCyan).lerp(cBlue, Math.abs(ny));
    } else if (shell === 1) {
      ny = (Math.random() - 0.5) * 2;
      const s = Math.sqrt(Math.max(0, 1 - ny * ny));
      const a = i * 0.24 + ny * 3.2;
      nx = Math.cos(a) * s;
      nz = Math.sin(a) * s;
      r = 1.05 + Math.random() * 0.25;
      tmp.copy(cViolet).lerp(cPink, Math.random() * 0.85);
    } else {
      ny = 1 - Math.random() * 2;
      const s = Math.sqrt(Math.max(0, 1 - ny * ny));
      const a = Math.random() * Math.PI * 2;
      nx = Math.cos(a) * s;
      nz = Math.sin(a) * s;
      r = 0.24 + Math.random() * 0.56;
      tmp.copy(cGreen).lerp(cCyan, 0.5);
    }

    const i3 = i * 3;
    dirs[i3] = nx;
    dirs[i3 + 1] = ny;
    dirs[i3 + 2] = nz;

    basePos[i3] = nx * r;
    basePos[i3 + 1] = ny * r;
    basePos[i3 + 2] = nz * r;
    positions[i3] = basePos[i3];
    positions[i3 + 1] = basePos[i3 + 1];
    positions[i3 + 2] = basePos[i3 + 2];

    colors[i3] = tmp.r;
    colors[i3 + 1] = tmp.g;
    colors[i3 + 2] = tmp.b;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: isMobile ? 0.08 : 0.072,
    map: spriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  group.add(pts);

  // Inner geodesic energy core wireframe
  const coreGeo = new THREE.IcosahedronGeometry(0.58, 1);
  const coreWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(coreGeo, 1),
    new THREE.LineBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(coreWire);

  // Outer rotating gyroscope halos
  const haloRingA = new THREE.Mesh(
    new THREE.TorusGeometry(1.76, 0.012, 8, 96),
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
    })
  );
  haloRingA.rotation.x = Math.PI * 0.42;
  group.add(haloRingA);

  const haloRingB = new THREE.Mesh(
    new THREE.TorusGeometry(1.94, 0.01, 8, 96),
    new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
    })
  );
  haloRingB.rotation.y = Math.PI * 0.35;
  haloRingB.rotation.x = -Math.PI * 0.25;
  group.add(haloRingB);

  function update(time, expand) {
    const arr = geo.attributes.position.array;
    const waveAmp = 0.055 + expand * 0.26;
    const radialBurst = expand * 2.1;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const ph = phases[i];
      const pulse = Math.sin(time * 2.1 + ph) * waveAmp;
      const swirl = expand * 0.32 * Math.cos(time * 1.4 + ph * 0.7);
      const disp = pulse + radialBurst * (0.45 + 0.55 * (Math.sin(ph * 1.7) * 0.5 + 0.5));

      arr[i3] = basePos[i3] + dirs[i3] * disp + dirs[i3 + 2] * swirl;
      arr[i3 + 1] = basePos[i3 + 1] + dirs[i3 + 1] * disp;
      arr[i3 + 2] = basePos[i3 + 2] + dirs[i3 + 2] * disp - dirs[i3] * swirl;
    }
    geo.attributes.position.needsUpdate = true;

    pts.rotation.y = time * 0.14;
    pts.rotation.z = Math.sin(time * 0.35) * 0.08;
    mat.size = (isMobile ? 0.08 : 0.072) * (1 + expand * 0.58);

    coreWire.rotation.x = -time * 0.45;
    coreWire.rotation.y = time * 0.62;
    coreWire.scale.setScalar(1 + Math.sin(time * 3.0) * 0.07 + expand * 0.75);

    haloRingA.rotation.z = time * 0.25;
    haloRingA.scale.setScalar(1 + expand * 0.5);
    haloRingB.rotation.z = -time * 0.32;
    haloRingB.scale.setScalar(1 + expand * 0.68);
  }

  return { group, update };
}

/**
 * Factory creating all 3 holographic models with shared sprite texture
 */
export function createHoloModels(isMobile = false) {
  const spriteTex = createGlowSpriteTexture();
  return {
    planet: buildHolographicPlanet(spriteTex, isMobile),
    cybercar: buildWireframeCyberCar(spriteTex, isMobile),
    particles: buildNeonParticleSphere(spriteTex, isMobile),
    spriteTex,
  };
}
