# AETHER 3D // Minority Report Hand-Tracking Web App

**Engineered by Avadutha Harshith** · **Live Demo:** https://harshith-air3d.tiiny.site

A sleek, dark-mode **Minority Report** style 3D holographic hand-tracking web app powered by **Three.js** (`0.170.0`) and **MediaPipe Hands** (`@mediapipe/tasks-vision@0.10.18`). Runs 100% client-side in the browser with zero build step and smooth performance on both laptops and mobile phones.

## Features

- **1.5s Terminal Boot Screen**: Displays `AETHER OS // ENGINEERED BY AVADUTHA HARSHITH` with animated system diagnostics before launching into the holographic interface.
- **3 Switchable 3D Holograms**:
  1. **Holographic Planet** — Fresnel atmosphere shell, wireframe globe, continent data-node cloud that expands radially, tilted orbital rings, and orbiting micro-satellites.
  2. **Wireframe Cyber-Car** — Sculpted wedge coupe with glowing edges, translucent canopy, full-width front laser & pink rear LED light bar, spinning turbine wheels, underglow ring, and wind-tunnel slipstream particles.
  3. **Neon Particle Sphere** — Multi-shell harmonic particle nebula (adaptive particle counts for mobile vs. desktop), inner geodesic energy core, and dual gyroscope halos.
- **Real-Time Hand Gestures** (via webcam / front camera):
  - **Pinch & Move** (thumb + index finger): Rotate the 3D hologram with smooth inertia.
  - **Open Palm**: Zoom in and expand particles/rings outward in real time.
  - **Index Finger Point**: Draw glowing neon trails in mid-air with fading spark embers.
  - **Secret Peace Sign** (index + middle fingers up): Triggers a screen flash and 3D neon particle burst displaying **`"HARSHITH'S LAB"`**.
- **Corner Translucent Camera Preview**: Glowing hand-skeleton landmark overlay with front/rear camera flip, pause/resume, minimize, and live palm-expansion meter.
- **Collapsible `DEV TELEMETRY` Panel** (`T`): Displays live hand `X` / `Y` / `Z` coordinates, FPS, frame time (`ms`), palm spread `%`, a **live neon color picker** (plus 5 preset swatches that recolor the HUD and 3D scene in real time), and a quick burst test button.
- **Mouse & Touch Fallback**: Drag to rotate, scroll or two-finger pinch to zoom/expand, and toggle **Draw** mode (or `Shift` + drag) to paint mid-air neon trails.

## Project Structure

```
air3d/
├── index.html              # Responsive app shell, boot screen, HUD & import map
├── styles.css              # Dark-mode holographic glass UI (mobile & desktop)
├── src/
│   ├── app.js              # Three.js scene, bloom, telemetry, color sync & loop
│   ├── models.js           # Planet, Cyber-Car & Neon Particle Sphere builders
│   ├── trails.js           # Mid-air 3D neon trail & spark system
│   ├── handTracker.js      # MediaPipe HandLandmarker + skeleton overlay
│   └── peaceBurst.js       # Secret Peace Sign "HARSHITH'S LAB" 3D particle burst
├── Dockerfile              # Ready for Cloud Run / Antigravity Apps
└── nginx.conf.template     # Static server config with Permissions-Policy: camera=(self)
```

## Keyboard Shortcuts (Laptop / Desktop)

| Key | Action |
|---|---|
| `1` / `2` / `3` | Switch Hologram (Planet / Cyber-Car / Particle Sphere) |
| `D` | Toggle pointer Draw mode |
| `C` | Clear neon trails |
| `R` | Reset view & trails |
| `T` | Toggle `DEV TELEMETRY` panel |
| `V` | Trigger secret `"HARSHITH'S LAB"` particle burst |
| `Space` | Pause / resume auto-orbit |

## Local Preview

Because webcam access (`getUserMedia`) and ES modules require `http://localhost` or `https://`, serve the folder locally:

```bash
# Using Python
python -m http.server 8080

# Or using Node.js
npx serve -l 8080
```

Then open `http://localhost:8080`.
