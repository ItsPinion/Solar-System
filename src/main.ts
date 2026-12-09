import * as THREE from "three";
import { reportOperationalException, reportOperationalMessage } from "./monitoring";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ExtendedSolarSystem } from "./populations";
import { getAstronomyRecord } from "./astronomyFacts";
import { adjustSimulationTime, findSearchMatches, formatSimulationTime, normalizeSearchText } from "./core.js";
import {
  createAtmosphereMaterial,
  createCoronaMaterial,
  createPlanetSurfaceMaterial,
  createProminenceMaterial,
  createSunSurfaceMaterial,
  updateDynamicSurface,
} from "./surfaces";
import "./style.css";

const appRoot = document.querySelector<HTMLElement>("#app");
const canvas = document.querySelector<HTMLCanvasElement>("#scene-canvas");
const appState = document.querySelector<HTMLElement>("#app-state");
const appStateMessage = document.querySelector<HTMLElement>("#app-state-message");
const webglFallback = document.querySelector<HTMLElement>("#webgl-fallback");
const webglFallbackMessage = document.querySelector<HTMLParagraphElement>("#webgl-fallback-message");
const statusLabel = document.querySelector<HTMLSpanElement>("#status-label");
const statusDot = document.querySelector<HTMLSpanElement>("#status-dot");
const centerHint = document.querySelector<HTMLDivElement>("#center-hint");
const resetButton = document.querySelector<HTMLButtonElement>("#reset-button");
const layersToggle = document.querySelector<HTMLButtonElement>("#layers-toggle");
const catalogueToggle = document.querySelector<HTMLButtonElement>("#catalogue-toggle");
const workspace = document.querySelector<HTMLElement>(".workspace");
const searchPanel = document.querySelector<HTMLElement>("#search-panel")!;
const layersPanel = document.querySelector<HTMLElement>("#layers-panel");
const helpToggle = document.querySelector<HTMLButtonElement>("#help-toggle");
const instructionPanel = document.querySelector<HTMLElement>("#instruction-panel");
const qualityToggle = document.querySelector<HTMLButtonElement>("#quality-toggle")!;
const qualityPanel = document.querySelector<HTMLElement>("#quality-panel")!;
const qualityClose = document.querySelector<HTMLButtonElement>("#quality-close")!;
const qualityApply = document.querySelector<HTMLButtonElement>("#quality-apply")!;
const qualityFeedback = document.querySelector<HTMLParagraphElement>("#quality-feedback")!;
const qualityRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="quality-preset"]'));
const searchInput = document.querySelector<HTMLInputElement>("#object-search")!;
const searchResults = document.querySelector<HTMLDivElement>("#search-results")!;
const searchSummary = document.querySelector<HTMLParagraphElement>("#search-summary")!;
const searchCount = document.querySelector<HTMLSpanElement>("#search-count")!;
const searchClearButton = document.querySelector<HTMLButtonElement>("#search-clear")!;
const objectInfoPanel = document.querySelector<HTMLElement>("#object-info-panel")!;
const objectInfoCategory = document.querySelector<HTMLParagraphElement>("#object-info-category")!;
const objectInfoName = document.querySelector<HTMLHeadingElement>("#object-info-name")!;
const objectInfoDescription = document.querySelector<HTMLParagraphElement>("#object-info-description")!;
const objectInfoDetails = document.querySelector<HTMLDListElement>("#object-info-details")!;
const objectInfoFacts = document.querySelector<HTMLDListElement>("#object-info-facts")!;
const objectInfoSource = document.querySelector<HTMLAnchorElement>("#object-info-source")!;
const objectInfoClose = document.querySelector<HTMLButtonElement>("#object-info-close")!;
const objectTrackToggle = document.querySelector<HTMLButtonElement>("#object-track-toggle")!;
const simulationToggle = document.querySelector<HTMLButtonElement>("#simulation-toggle")!;
const simulationSpeed = document.querySelector<HTMLSelectElement>("#simulation-speed")!;
const simulationTimeLabel = document.querySelector<HTMLSpanElement>("#simulation-time")!;
const stepBackButton = document.querySelector<HTMLButtonElement>("#time-step-back")!;
const stepForwardButton = document.querySelector<HTMLButtonElement>("#time-step-forward")!;
const orbitPathsToggle = document.querySelector<HTMLInputElement>("#orbit-paths-toggle")!;
const trajectoriesToggle = document.querySelector<HTMLInputElement>("#trajectories-toggle")!;

if (!appRoot || !canvas || !statusLabel || !statusDot || !centerHint || !resetButton || !layersToggle || !catalogueToggle || !workspace || !layersPanel) {
  throw new Error("The scene could not be initialized: required UI elements are missing.");
}

// -----------------------------------------------------------------------------
// Scene and camera
// -----------------------------------------------------------------------------

const QUALITY_STORAGE_KEY = "solar-system-quality";
const qualityProfiles = {
  low: {
    antialias: false, maxPixelRatio: 0.9, minimumRenderScale: 0.55,
    starCount: 2200, starGlowProbability: 0.045,
    sunSegments: [80, 56], coronaSegments: [48, 32],
    prominenceCount: 4, prominenceSegments: 20,
    solarRayCount: 6, solarRaySegments: 10,
    planetSegments: [[20, 14], [32, 22], [48, 32]], initialPlanetLod: 1, maxPlanetLod: 2,
    atmosphereSegments: 28, shaderOctaves: 2, lightweightShaders: true,
    detailScale: 0.55, moonletScale: 0.12,
    solarEffectUpdateInterval: 1 / 30, extendedUpdateInterval: 1 / 30,
    cinematic: false,
  },
  medium: {
    antialias: true, maxPixelRatio: 1.25, minimumRenderScale: 0.65,
    starCount: 3200, starGlowProbability: 0.07,
    sunSegments: [112, 80], coronaSegments: [80, 56],
    prominenceCount: 7, prominenceSegments: 28,
    solarRayCount: 11, solarRaySegments: 16,
    planetSegments: [[22, 16], [34, 24], [52, 36], [80, 54]], initialPlanetLod: 2, maxPlanetLod: 3,
    atmosphereSegments: 48, shaderOctaves: 3, lightweightShaders: false,
    detailScale: 0.82, moonletScale: 0.65,
    solarEffectUpdateInterval: 1 / 45, extendedUpdateInterval: 1 / 45,
    cinematic: true,
  },
  high: {
    // High restores full detail and antialiasing on desktop and mobile.
    antialias: true, maxPixelRatio: 1.75, minimumRenderScale: 0.8,
    starCount: 4200, starGlowProbability: 0.09,
    sunSegments: [128, 96], coronaSegments: [96, 72],
    prominenceCount: 9, prominenceSegments: 34,
    solarRayCount: 14, solarRaySegments: 18,
    planetSegments: [[24, 16], [36, 24], [60, 40], [96, 64]], initialPlanetLod: 3, maxPlanetLod: 3,
    atmosphereSegments: 64, shaderOctaves: 5, lightweightShaders: false,
    detailScale: 1, moonletScale: 1,
    solarEffectUpdateInterval: 0, extendedUpdateInterval: 0,
    cinematic: true,
  },
  ultra: {
    antialias: true, maxPixelRatio: 2.25, minimumRenderScale: 0.85,
    starCount: 6200, starGlowProbability: 0.11,
    sunSegments: [160, 120], coronaSegments: [128, 88],
    prominenceCount: 12, prominenceSegments: 42,
    solarRayCount: 18, solarRaySegments: 22,
    planetSegments: [[28, 20], [44, 30], [72, 48], [120, 80]], initialPlanetLod: 3, maxPlanetLod: 3,
    atmosphereSegments: 88, shaderOctaves: 6, lightweightShaders: false,
    detailScale: 1.15, moonletScale: 1,
    solarEffectUpdateInterval: 0, extendedUpdateInterval: 0,
    cinematic: true,
  },
} as const;

type QualityPresetName = keyof typeof qualityProfiles;

function readQualityPreset(): QualityPresetName {
  try {
    const saved = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (saved === "low" || saved === "medium" || saved === "high" || saved === "ultra") return saved;
  } catch {
    // Storage may be disabled; the original high-quality default still works.
  }
  return "high";
}

const qualityPresetName = readQualityPreset();
const quality = qualityProfiles[qualityPresetName];

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030711);

const camera = new THREE.PerspectiveCamera(
  44,
  window.innerWidth / window.innerHeight,
  0.1,
  4200,
);
camera.position.set(9, 18, 30);

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality.antialias,
    alpha: false,
    powerPreference: "high-performance",
    stencil: false,
  });
} catch (error) {
  reportOperationalException(error, { "failure.type": "webgl-initialization" }, {
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    devicePixelRatio: window.devicePixelRatio || 1,
  });
  appRoot.classList.add("webgl-unavailable");
  if (webglFallbackMessage) {
    webglFallbackMessage.textContent = "This browser could not create a WebGL 2 graphics context, which the interactive scene needs to render.";
  }
  if (webglFallback) webglFallback.hidden = false;
  appRoot.setAttribute("aria-busy", "false");
  if (appState) appState.classList.add("is-hidden");
  if (statusLabel) statusLabel.textContent = "WEBGL UNAVAILABLE";
  console.error("WebGL 2 initialization failed:", error);
  throw error;
}
const basePixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
const minimumRenderScale = quality.minimumRenderScale;
const solarEffectUpdateInterval = quality.solarEffectUpdateInterval;
const extendedUpdateInterval = quality.extendedUpdateInterval;
let adaptiveRenderScale = 1;
renderer.setPixelRatio(basePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;

// OrbitControls provides wheel zoom on desktop and pinch-to-zoom on touch devices.
controls.enableZoom = true;
controls.minDistance = 0.5;
controls.maxDistance = 1120;

interface CameraFocusTransition {
  startPosition: THREE.Vector3;
  endPosition: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  elapsed: number;
  duration: number;
}

let cameraFocusTransition: CameraFocusTransition | null = null;

function cancelCameraFocus(): void {
  cameraFocusTransition = null;
}
controls.addEventListener("start", () => {
  cancelCameraFocus();
  // Any direct orbit/zoom gesture takes control away from automatic follow.
  if (isTrackingSelectedObject) setObjectTracking(false);
});
controls.maxPolarAngle = Math.PI * 0.49;
controls.target.set(0, 0, 0);
controls.update();
renderer.domElement.style.touchAction = "none";

// A small amount of ambient light lets the dark side of planets remain visible.
scene.add(new THREE.AmbientLight(0x7184b5, 0.30));

const depthFillLight = new THREE.DirectionalLight(0x9bb9e8, 0.62);
depthFillLight.position.set(18, 14, 22);
scene.add(depthFillLight);

// Procedural nebula sky, cinematic color grade, and HDR-style bloom.
type CinematicSpace = {
  update(time: number): void;
  render(): void;
  resize(width: number, height: number, pixelRatio: number): void;
};

let cinematicSpace: CinematicSpace | null = null;

// Load post-processing according to the user's selected quality preset.
if (quality.cinematic) void import("./cinematic")
  .then(({ createCinematicSpace }) => {
    cinematicSpace = createCinematicSpace(scene, camera, renderer);
    cinematicSpace.resize(
      window.innerWidth,
      window.innerHeight,
      renderer.getPixelRatio(),
    );
  })
  .catch((error: unknown) => {
    reportOperationalException(error, {
      "failure.type": "asset-load",
      "asset.kind": "lazy-chunk",
      "asset.name": "cinematic-post-processing",
    });
    console.warn("Cinematic post-processing could not be loaded; using the standard renderer.", error);
  });

// -----------------------------------------------------------------------------
// Deep-space star field
// -----------------------------------------------------------------------------

// Background particle density follows the selected quality preset.
const STAR_COUNT = quality.starCount;
const starHomePositions = new Float32Array(STAR_COUNT * 3);
const starPulsePhase = new Float32Array(STAR_COUNT);
const starPulseFrequency = new Float32Array(STAR_COUNT);
const starPulseStrength = new Float32Array(STAR_COUNT);
const starGlowIndexByStar = new Int32Array(STAR_COUNT).fill(-1);


function createStarField(): {
  points: THREE.Points;
  glowPoints: THREE.Points;
  uniforms: { time: { value: number } };
  glowUniforms: { time: { value: number } };
} {
  const positions = new Float32Array(STAR_COUNT * 3);
  const colors = new Float32Array(STAR_COUNT * 3);
  const glowPositions: number[] = [];
  const glowColors: number[] = [];
  const glowPhases: number[] = [];
  const glowFrequencies: number[] = [];
  const glowStrengths: number[] = [];
  const palette = [
    new THREE.Color(0xffffff),
    new THREE.Color(0xb9d7ff),
    new THREE.Color(0xffe1bd),
    new THREE.Color(0x829dff),
    new THREE.Color(0x9effed),
  ];

  for (let i = 0; i < STAR_COUNT; i += 1) {
    // Normalize a random direction with scalar math to avoid allocating a
    // temporary Vector3 and short-lived arrays for every star at startup.
    const directionX = Math.random() * 2 - 1;
    const directionY = Math.random() * 2 - 1;
    const directionZ = Math.random() * 2 - 1;
    const inverseLength = 1 / Math.hypot(directionX, directionY, directionZ);
    // Keep stars beyond the expanded Oort-cloud representation, but close
    // enough to remain inside the camera's useful depth range.
    const distance = 720 + Math.random() * 330;
    const x = directionX * inverseLength * distance;
    const y = directionY * inverseLength * distance;
    const z = directionZ * inverseLength * distance;
    const offset = i * 3;
    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = z;
    starHomePositions[offset] = x;
    starHomePositions[offset + 1] = y;
    starHomePositions[offset + 2] = z;

    const tint = palette[Math.floor(Math.random() * palette.length)]!;
    // A wide brightness range makes distant stars feel less uniform.
    const brightness = 0.32 + Math.pow(Math.random(), 1.45) * 1.28;
    starPulsePhase[i] = Math.random() * Math.PI * 2;
    starPulseFrequency[i] = 0.6 + Math.random() * 2.8;
    // A minority of stars have sharp, occasional flashes; others shimmer gently.
    starPulseStrength[i] = Math.random() < 0.16
      ? 0.65 + Math.random() * 0.32
      : 0.08 + Math.random() * 0.2;

    const red = tint.r * brightness;
    const green = tint.g * brightness;
    const blue = tint.b * brightness;
    colors[offset] = red;
    colors[offset + 1] = green;
    colors[offset + 2] = blue;

    // Reserve a small subset for larger additive glow halos.
    if (Math.random() < quality.starGlowProbability) {
      starGlowIndexByStar[i] = glowPositions.length / 3;
      glowPositions.push(x, y, z);
      glowColors.push(red, green, blue);
      glowPhases.push(starPulsePhase[i]!);
      glowFrequencies.push(starPulseFrequency[i]!);
      glowStrengths.push(starPulseStrength[i]!);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  geometry.setAttribute("aPhase", new THREE.BufferAttribute(starPulsePhase, 1));
  geometry.setAttribute("aFrequency", new THREE.BufferAttribute(starPulseFrequency, 1));
  geometry.setAttribute("aStrength", new THREE.BufferAttribute(starPulseStrength, 1));
  geometry.computeBoundingSphere();

  const uniforms = { time: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.time },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aPhase;
      attribute float aFrequency;
      attribute float aStrength;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      void main() {
        float wave = (sin(uTime * aFrequency + aPhase) + 1.0) * 0.5;
        float pulse = aStrength > 0.55
          ? 0.2 + pow(wave, 12.0) * (1.15 + aStrength * 0.45)
          : 0.82 + (wave - 0.5) * aStrength * 0.72;
        vColor = color * pulse;
        vAlpha = 0.78 + pulse * 0.22;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = 2.0;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float radius = length(gl_PointCoord - vec2(0.5));
        float alpha = 1.0 - smoothstep(0.34, 0.5, radius);
        gl_FragColor = vec4(vColor, alpha * vAlpha);
      }
    `,
    vertexColors: true,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = true;

  const glowGeometry = new THREE.BufferGeometry();
  glowGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(glowPositions), 3),
  );
  glowGeometry.setAttribute(
    "color",
    new THREE.BufferAttribute(new Float32Array(glowColors), 3),
  );
  glowGeometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(glowPhases, 1));
  glowGeometry.setAttribute("aFrequency", new THREE.Float32BufferAttribute(glowFrequencies, 1));
  glowGeometry.setAttribute("aStrength", new THREE.Float32BufferAttribute(glowStrengths, 1));
  glowGeometry.computeBoundingSphere();

  const glowUniforms = { time: { value: 0 } };
  const glowMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: glowUniforms.time },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexColors: true,
    vertexShader: `
      attribute float aPhase;
      attribute float aFrequency;
      attribute float aStrength;
      varying vec3 vColor;
      varying float vPulse;
      uniform float uTime;
      void main() {
        float wave = (sin(uTime * aFrequency + aPhase) + 1.0) * 0.5;
        float pulse = aStrength > 0.55
          ? 0.2 + pow(wave, 12.0) * (1.15 + aStrength * 0.45)
          : 0.82 + (wave - 0.5) * aStrength * 0.72;
        vColor = color * pulse * 1.4;
        vPulse = pulse;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = 7.5;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vPulse;
      void main() {
        float radius = length(gl_PointCoord - vec2(0.5));
        float alpha = exp(-radius * radius * 18.0) * (1.0 - smoothstep(0.36, 0.5, radius));
        gl_FragColor = vec4(vColor, alpha * 0.86);
      }
    `,
  });

  const glowPoints = new THREE.Points(glowGeometry, glowMaterial);
  glowPoints.frustumCulled = true;
  return { points, glowPoints, uniforms, glowUniforms };
}

const starFieldBundle = createStarField();
const starField = starFieldBundle.points;
const starGlowField = starFieldBundle.glowPoints;
const starPulseUniforms = starFieldBundle.uniforms;
const starGlowPulseUniforms = starFieldBundle.glowUniforms;
scene.add(starField, starGlowField);

// -----------------------------------------------------------------------------
// Procedural textures and glow sprites
// -----------------------------------------------------------------------------

function makeSurfaceTexture(
  baseColor: string,
  detailColor: string,
  style: "rocky" | "earth" | "bands",
): THREE.CanvasTexture {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 1024;
  textureCanvas.height = 512;
  const context = textureCanvas.getContext("2d");

  if (!context) throw new Error("Canvas 2D context is unavailable.");

  context.fillStyle = baseColor;
  context.fillRect(0, 0, textureCanvas.width, textureCanvas.height);

  if (style === "bands") {
    for (let i = 0; i < 18; i += 1) {
      const y = (i / 18) * textureCanvas.height;
      const height = 8 + Math.random() * 28;
      context.fillStyle = i % 2 === 0 ? detailColor : baseColor;
      context.globalAlpha = 0.28 + Math.random() * 0.36;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(260, y + height, 720, y - height, 1024, y + height * 0.25);
      context.lineTo(1024, y + height + 28);
      context.bezierCurveTo(700, y + height * 0.5, 300, y + height * 1.5, 0, y + height + 28);
      context.closePath();
      context.fill();
    }
  } else if (style === "earth") {
    context.fillStyle = detailColor;
    context.globalAlpha = 0.92;
    const landShapes = [
      [135, 155, 90, 52], [210, 245, 45, 85], [430, 125, 120, 48],
      [500, 220, 65, 100], [690, 135, 115, 62], [790, 280, 55, 82],
      [930, 170, 68, 44], [320, 365, 65, 30],
    ];
    for (const [x, y, rx, ry] of landShapes) {
      context.beginPath();
      context.ellipse(x!, y!, rx!, ry!, Math.random() * 0.8, 0, Math.PI * 2);
      context.fill();
    }
  } else {
    for (let i = 0; i < 150; i += 1) {
      const x = Math.random() * textureCanvas.width;
      const y = Math.random() * textureCanvas.height;
      const radius = 2 + Math.random() * 18;
      context.globalAlpha = 0.08 + Math.random() * 0.2;
      context.fillStyle = detailColor;
      context.beginPath();
      context.ellipse(x, y, radius * 1.5, radius, Math.random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function makeSunTexture(): THREE.CanvasTexture {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 1024;
  textureCanvas.height = 512;
  const context = textureCanvas.getContext("2d");

  if (!context) throw new Error("Canvas 2D context is unavailable.");

  const gradient = context.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, "#ff9b22");
  gradient.addColorStop(0.28, "#ffcc45");
  gradient.addColorStop(0.56, "#ff7b1d");
  gradient.addColorStop(0.82, "#ffb52c");
  gradient.addColorStop(1, "#ff681e");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 520; i += 1) {
    const x = Math.random() * 1024;
    const y = Math.random() * 512;
    const radius = 2 + Math.random() * 18;
    context.globalAlpha = 0.04 + Math.random() * 0.17;
    context.fillStyle = i % 3 === 0 ? "#fff2a0" : "#a92e0c";
    context.beginPath();
    context.ellipse(x, y, radius * 2.4, radius * 0.55, Math.random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }

  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const context = glowCanvas.getContext("2d");

  if (!context) throw new Error("Canvas 2D context is unavailable.");

  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 128);
  gradient.addColorStop(0, "rgba(255, 245, 190, 0.92)");
  gradient.addColorStop(0.18, "rgba(255, 170, 55, 0.55)");
  gradient.addColorStop(0.42, "rgba(255, 104, 20, 0.18)");
  gradient.addColorStop(1, "rgba(255, 70, 0, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(glowCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const glowTexture = makeGlowTexture();

// -----------------------------------------------------------------------------
// Solar system root and the Sun
// -----------------------------------------------------------------------------

const SUN_RADIUS = 1.12;
const HELD_HEIGHT = 2.0;
const RETURN_DURATION = 0.72;
const RETURN_ARC_HEIGHT = 0.9;

const SYSTEM_DISTANCE_SCALE = 1.65;
const PLANET_BODY_SCALE = 2.4;

const solarSystem = new THREE.Group();
solarSystem.scale.setScalar(SYSTEM_DISTANCE_SCALE);
scene.add(solarSystem);

const sunGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffa13b,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
);
sunGlow.scale.set(4.6, 4.6, 1);
solarSystem.add(sunGlow);

const sunHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffc36b,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
);
sunHalo.scale.set(2.35, 2.35, 1);
solarSystem.add(sunHalo);

const sunAxis = new THREE.Group();
sunAxis.rotation.z = THREE.MathUtils.degToRad(7.25);
solarSystem.add(sunAxis);

const sunSurfaceMaterial = createSunSurfaceMaterial({
  lowEnd: quality.lightweightShaders,
  octaves: quality.shaderOctaves,
});
const [sunWidthSegments, sunHeightSegments] = quality.sunSegments;
const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(SUN_RADIUS, sunWidthSegments, sunHeightSegments),
  sunSurfaceMaterial,
);

// A separate animated corona shell adds turbulent plasma around the photosphere.
const coronaMaterial = createCoronaMaterial({
  lowEnd: quality.lightweightShaders,
  octaves: quality.shaderOctaves,
});
const [coronaWidthSegments, coronaHeightSegments] = quality.coronaSegments;
const coronaMesh = new THREE.Mesh(
  new THREE.SphereGeometry(SUN_RADIUS * 1.055, coronaWidthSegments, coronaHeightSegments),
  coronaMaterial,
);
coronaMesh.renderOrder = 2;
sunAxis.add(coronaMesh);
sunMesh.castShadow = false;
sunMesh.receiveShadow = false;
sunMesh.userData.celestialName = "SUN";
sunAxis.add(sunMesh);

const sunLight = new THREE.PointLight(0xffb04f, 145, 100, 2);
solarSystem.add(sunLight);

// Prominences are live surface eruptions. Their ribbon geometry is rebuilt in-place
// every frame: each arc grows from the photosphere, curls outward, then fades away.
interface SolarProminence {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  direction: THREE.Vector3;
  tangent: THREE.Vector3;
  phase: number;
  cycleSpeed: number;
  height: number;
  spread: number;
  bend: number;
  segments: number;
  cycleIndex: number;
  index: number;
}

const prominences: SolarProminence[] = [];
const prominenceMaterials: THREE.ShaderMaterial[] = [];
const PROMINENCE_SEGMENTS = quality.prominenceSegments;
const PROMINENCE_COUNT = quality.prominenceCount;

// Distribute eruption points over the complete 3D photosphere, not a
// camera-facing hemisphere. A Fibonacci sequence keeps the initial points spread
// evenly; later cycles continue the sequence with a small independent angular jitter.
const SOLAR_GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const SOLAR_GOLDEN_FRACTION = 0.6180339887498949;

function randomSolarSurfaceDirection(index: number, count: number, cycle = 0): THREE.Vector3 {
  const sample = index + cycle * count;
  const fraction = (sample * SOLAR_GOLDEN_FRACTION) % 1;
  const y = 1 - 2 * fraction;
  const radial = Math.sqrt(Math.max(0, 1 - y * y));
  const azimuth = sample * SOLAR_GOLDEN_ANGLE + (Math.random() - 0.5) * 0.22;

  return new THREE.Vector3(
    radial * Math.cos(azimuth),
    y,
    radial * Math.sin(azimuth),
  ).normalize();
}

function makeSurfaceTangent(direction: THREE.Vector3): THREE.Vector3 {
  const helperAxis = Math.abs(direction.y) > 0.88
    ? new THREE.Vector3(1, 0, 0)
    : new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3().crossVectors(direction, helperAxis).normalize();
}

function addSolarProminence(index: number): void {
  const direction = randomSolarSurfaceDirection(index, PROMINENCE_COUNT);
  const tangent = makeSurfaceTangent(direction);

  const geometry = new THREE.BufferGeometry();
  const vertexCount = (PROMINENCE_SEGMENTS + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let segment = 0; segment <= PROMINENCE_SEGMENTS; segment += 1) {
    const along = segment / PROMINENCE_SEGMENTS;
    const vertex = segment * 2;
    uvs[vertex * 2] = along;
    uvs[vertex * 2 + 1] = 0;
    uvs[(vertex + 1) * 2] = along;
    uvs[(vertex + 1) * 2 + 1] = 1;

    if (segment < PROMINENCE_SEGMENTS) {
      indices.push(vertex, vertex + 1, vertex + 2);
      indices.push(vertex + 1, vertex + 3, vertex + 2);
    }
  }

  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const material = createProminenceMaterial();
  prominenceMaterials.push(material);

  const arc = new THREE.Mesh(geometry, material);
  arc.frustumCulled = false;
  arc.renderOrder = 3;
  sunAxis.add(arc);

  prominences.push({
    geometry,
    material,
    direction,
    tangent,
    phase: (index / PROMINENCE_COUNT + Math.random() * 0.08) % 1,
    cycleSpeed: 0.12 + Math.random() * 0.11,
    height: 0.13 + Math.random() * 0.21,
    spread: 0.075 + Math.random() * 0.10,
    bend: (Math.random() - 0.5) * 0.42,
    segments: PROMINENCE_SEGMENTS,
    cycleIndex: 0,
    index,
  });
}

for (let i = 0; i < PROMINENCE_COUNT; i += 1) {
  addSolarProminence(i);
}

const prominenceStart = new THREE.Vector3();
const prominenceEnd = new THREE.Vector3();
const prominenceControl = new THREE.Vector3();
const prominenceCenter = new THREE.Vector3();
const prominenceDerivative = new THREE.Vector3();
const prominenceSide = new THREE.Vector3();
const prominenceNormal = new THREE.Vector3();
const prominenceEndDelta = new THREE.Vector3();
const prominenceLeft = new THREE.Vector3();
const prominenceRight = new THREE.Vector3();
const flareCameraWorld = new THREE.Vector3();
const flareCameraLocal = new THREE.Vector3();

function updateFlareCameraDirection(): void {
  camera.getWorldPosition(flareCameraWorld);
  flareCameraLocal.copy(flareCameraWorld);
  sunAxis.worldToLocal(flareCameraLocal).normalize();
}

function updateSolarProminences(time: number): void {
  for (const flare of prominences) {
    const cyclePosition = time * flare.cycleSpeed + flare.phase;
    const cycleIndex = Math.floor(cyclePosition);
    const cycle = cyclePosition - cycleIndex;

    // Pick a new, independent surface location and eruption shape every cycle.
    if (cycleIndex !== flare.cycleIndex) {
      flare.cycleIndex = cycleIndex;
      flare.direction.copy(randomSolarSurfaceDirection(flare.index, PROMINENCE_COUNT, cycleIndex));
      flare.tangent.copy(makeSurfaceTangent(flare.direction));
      flare.height = 0.13 + Math.random() * 0.21;
      flare.spread = 0.075 + Math.random() * 0.10;
      flare.bend = (Math.random() - 0.5) * 0.42;
    }

    const grow = THREE.MathUtils.smoothstep(cycle, 0.02, 0.22);
    const fade = 1 - THREE.MathUtils.smoothstep(cycle, 0.68, 0.98);
    const activity = grow * fade;
    const height = flare.height * activity;
    const spread = flare.spread * (0.45 + activity * 0.55);

    const cosSpread = Math.cos(spread);
    const sinSpread = Math.sin(spread);
    prominenceStart.copy(flare.direction).multiplyScalar(cosSpread)
      .addScaledVector(flare.tangent, -sinSpread)
      .multiplyScalar(SUN_RADIUS * 1.006);
    prominenceEnd.copy(flare.direction).multiplyScalar(cosSpread)
      .addScaledVector(flare.tangent, sinSpread)
      .multiplyScalar(SUN_RADIUS * 1.006);

    prominenceControl.copy(flare.direction).multiplyScalar(SUN_RADIUS + height)
      .addScaledVector(flare.tangent, flare.bend * height);

    const positions = flare.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let segment = 0; segment <= flare.segments; segment += 1) {
      const t = segment / flare.segments;
      const oneMinusT = 1 - t;

      // Quadratic arch with a slight animated sideways sway.
      prominenceCenter.copy(prominenceStart).multiplyScalar(oneMinusT * oneMinusT)
        .addScaledVector(prominenceControl, 2 * oneMinusT * t)
        .addScaledVector(prominenceEnd, t * t);

      const sway = Math.sin(time * 2.6 + flare.phase * Math.PI * 2 + t * 5.0)
        * 0.018 * activity * Math.sin(Math.PI * t);
      prominenceCenter.addScaledVector(flare.tangent, sway);

      prominenceDerivative.copy(prominenceControl).sub(prominenceStart)
        .multiplyScalar(2 * oneMinusT)
        .addScaledVector(
          prominenceEndDelta.copy(prominenceEnd).sub(prominenceControl),
          2 * t,
        );

      // Face each plasma ribbon toward the current camera so it remains visible
      // from different surface locations and while the user orbits the Sun.
      prominenceNormal.copy(flareCameraLocal);
      prominenceSide.crossVectors(prominenceDerivative, prominenceNormal).normalize();
      if (prominenceSide.lengthSq() < 0.0001) prominenceSide.copy(flare.tangent);

      const taper = Math.pow(Math.sin(Math.PI * t), 0.72);
      const width = (0.003 + activity * 0.018) * taper;

      prominenceLeft.copy(prominenceCenter).addScaledVector(prominenceSide, width);
      prominenceRight.copy(prominenceCenter).addScaledVector(prominenceSide, -width);

      positions.setXYZ(segment * 2, prominenceLeft.x, prominenceLeft.y, prominenceLeft.z);
      positions.setXYZ(segment * 2 + 1, prominenceRight.x, prominenceRight.y, prominenceRight.z);
    }

    positions.needsUpdate = true;
    flare.material.uniforms.uTime!.value = time + flare.phase * 12.0;
    (flare.material.uniforms.uOpacity as { value: number }).value = activity;
  }
}


// Independent coronal streamers erupt from changing points around the solar limb.
// Unlike the prominences above, these are outward jets, created and faded on cycles.
interface SolarRay {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  direction: THREE.Vector3;
  side: THREE.Vector3;
  phase: number;
  speed: number;
  length: number;
  bend: number;
  segments: number;
  cycleIndex: number;
  index: number;
}

const solarRays: SolarRay[] = [];
const SOLAR_RAY_COUNT = quality.solarRayCount;
const SOLAR_RAY_SEGMENTS = quality.solarRaySegments;

function createSolarRay(index: number): void {
  const direction = randomSolarSurfaceDirection(
    PROMINENCE_COUNT + index,
    PROMINENCE_COUNT + SOLAR_RAY_COUNT,
  );
  const side = makeSurfaceTangent(direction);

  const vertexCount = (SOLAR_RAY_SEGMENTS + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let segment = 0; segment <= SOLAR_RAY_SEGMENTS; segment += 1) {
    const t = segment / SOLAR_RAY_SEGMENTS;
    const vertex = segment * 2;
    uvs[vertex * 2] = t;
    uvs[vertex * 2 + 1] = 0;
    uvs[(vertex + 1) * 2] = t;
    uvs[(vertex + 1) * 2 + 1] = 1;

    if (segment < SOLAR_RAY_SEGMENTS) {
      indices.push(vertex, vertex + 1, vertex + 2);
      indices.push(vertex + 1, vertex + 3, vertex + 2);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
  );
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const material = createProminenceMaterial();
  prominenceMaterials.push(material);

  const ray = new THREE.Mesh(geometry, material);
  ray.frustumCulled = false;
  ray.renderOrder = 4;
  sunAxis.add(ray);

  solarRays.push({
    geometry,
    material,
    direction,
    side,
    phase: (index / SOLAR_RAY_COUNT + Math.random() * 0.06) % 1,
    speed: 0.17 + Math.random() * 0.10,
    length: 0.28 + Math.random() * 0.34,
    bend: (Math.random() - 0.5) * 0.18,
    segments: SOLAR_RAY_SEGMENTS,
    cycleIndex: 0,
    index,
  });
}

for (let i = 0; i < SOLAR_RAY_COUNT; i += 1) {
  createSolarRay(i);
}

const solarRayCenter = new THREE.Vector3();
const solarRayLeft = new THREE.Vector3();
const solarRayRight = new THREE.Vector3();

function updateSolarRays(time: number): void {
  for (const ray of solarRays) {
    const cyclePosition = time * ray.speed + ray.phase;
    const cycleIndex = Math.floor(cyclePosition);
    const cycle = cyclePosition - cycleIndex;

    // Every new streamer cycle chooses a fresh point on the visible solar hemisphere.
    if (cycleIndex !== ray.cycleIndex) {
      ray.cycleIndex = cycleIndex;
      ray.direction.copy(randomSolarSurfaceDirection(
        PROMINENCE_COUNT + ray.index,
        PROMINENCE_COUNT + SOLAR_RAY_COUNT,
        cycleIndex,
      ));
      ray.side.copy(makeSurfaceTangent(ray.direction));
      ray.length = 0.28 + Math.random() * 0.34;
      ray.bend = (Math.random() - 0.5) * 0.18;
    }

    const grow = THREE.MathUtils.smoothstep(cycle, 0.04, 0.26);
    const fade = 1 - THREE.MathUtils.smoothstep(cycle, 0.65, 0.96);
    const activity = grow * fade;
    const extent = ray.length * activity;
    const positions = ray.geometry.getAttribute("position") as THREE.BufferAttribute;

    // Use a camera-facing width axis; the eruption's radial direction remains
    // attached to its randomly sampled point on the spherical photosphere.
    ray.side.crossVectors(ray.direction, flareCameraLocal).normalize();
    if (ray.side.lengthSq() < 0.0001) ray.side.copy(makeSurfaceTangent(ray.direction));

    for (let segment = 0; segment <= ray.segments; segment += 1) {
      const t = segment / ray.segments;
      const wave = Math.sin(time * 3.1 + t * 9.0 + ray.phase * 14.0);
      solarRayCenter.copy(ray.direction)
        .multiplyScalar(SUN_RADIUS * 1.004 + extent * t)
        .addScaledVector(ray.side, ray.bend * activity * t * t + wave * 0.012 * activity * t);

      const taper = Math.pow(1 - t, 1.25) * Math.sin(Math.PI * (t * 0.92 + 0.04));
      const width = (0.003 + activity * 0.018) * taper;
      solarRayLeft.copy(solarRayCenter).addScaledVector(ray.side, width);
      solarRayRight.copy(solarRayCenter).addScaledVector(ray.side, -width);

      positions.setXYZ(segment * 2, solarRayLeft.x, solarRayLeft.y, solarRayLeft.z);
      positions.setXYZ(segment * 2 + 1, solarRayRight.x, solarRayRight.y, solarRayRight.z);
    }

    positions.needsUpdate = true;
    ray.material.uniforms.uTime!.value = time + ray.phase * 10;
    (ray.material.uniforms.uOpacity as { value: number }).value = activity * 0.72;
  }
}


// -----------------------------------------------------------------------------
// Planet helpers, orbit paths, and planetary bodies
// -----------------------------------------------------------------------------

interface PlanetConfig {
  name: string;
  distance: number;
  radius: number;
  color: string;
  detail: string;
  textureStyle: "rocky" | "earth" | "bands";
  orbitSpeed: number;
  rotationSpeed: number;
  phase: number;
  inclination: number;
  ascendingNode: number;
  ring?: { inner: number; outer: number; color: number; opacity: number };
}

interface OrbitingPlanet {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  orbitPath: THREE.LineLoop;
  orbitRadius: number;
  orbitPhase: number;
  orbitSpeed: number;
  rotationSpeed: number;
  name: string;
  isReturning: boolean;
  returnStartAngle: number;
  returnStartRadius: number;
  returnElapsed: number;
}

interface StarReturnState {
  index: number;
  start: THREE.Vector3;
  elapsed: number;
}

const planetConfigs: PlanetConfig[] = [
  { name: "MERCURY", distance: 2.15, radius: 0.085, color: "#96918a", detail: "#ded3c3", textureStyle: "rocky", orbitSpeed: 0.92, rotationSpeed: 0.35, phase: 0.2, inclination: 0.12, ascendingNode: 0.35 },
  { name: "VENUS", distance: 3.05, radius: 0.125, color: "#bd8750", detail: "#f3c78b", textureStyle: "rocky", orbitSpeed: 0.68, rotationSpeed: -0.16, phase: 1.45, inclination: -0.075, ascendingNode: 1.4 },
  { name: "EARTH", distance: 4.15, radius: 0.14, color: "#2f73bd", detail: "#70b77b", textureStyle: "earth", orbitSpeed: 0.5, rotationSpeed: 0.95, phase: 2.65, inclination: 0.035, ascendingNode: 2.35 },
  { name: "MARS", distance: 5.25, radius: 0.105, color: "#b95132", detail: "#e99a68", textureStyle: "rocky", orbitSpeed: 0.39, rotationSpeed: 0.85, phase: 4.2, inclination: 0.08, ascendingNode: 3.1 },
  { name: "JUPITER", distance: 7.15, radius: 0.34, color: "#c18d65", detail: "#70432e", textureStyle: "bands", orbitSpeed: 0.21, rotationSpeed: 1.2, phase: 5.2, inclination: -0.055, ascendingNode: 4.2 },
  { name: "SATURN", distance: 9.55, radius: 0.29, color: "#d6b77d", detail: "#8c704b", textureStyle: "bands", orbitSpeed: 0.15, rotationSpeed: 0.9, phase: 3.35, inclination: 0.10, ascendingNode: 5.1 },
  { name: "URANUS", distance: 12.0, radius: 0.21, color: "#75c6ce", detail: "#d0ffff", textureStyle: "bands", orbitSpeed: 0.105, rotationSpeed: -0.56, phase: 0.95, inclination: -0.075, ascendingNode: 0.8 },
  { name: "NEPTUNE", distance: 14.35, radius: 0.22, color: "#386cce", detail: "#a0b9ff", textureStyle: "bands", orbitSpeed: 0.082, rotationSpeed: 0.82, phase: 4.65, inclination: 0.07, ascendingNode: 3.8 },
];

const orbitingPlanets: OrbitingPlanet[] = [];
const planetLodEntries: Array<{ mesh: THREE.Mesh; geometries: THREE.SphereGeometry[]; level: number }> = [];
const planetSurfaceMaterials: THREE.ShaderMaterial[] = [];
const planetAtmosphereMaterials: THREE.ShaderMaterial[] = [];
const sunWorldPosition = new THREE.Vector3();

// These canvas texture generators are retained for quick material experiments,
// but the live Sun and planets now use animated GLSL surface materials.
void makeSurfaceTexture;
void makeSunTexture;

function createOrbitPath(distance: number, opacity: number): THREE.LineLoop {
  const points: THREE.Vector3[] = [];
  const segments = 240;

  for (let i = 0; i < segments; i += 1) {
    const angle = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(
      Math.cos(angle) * distance,
      0,
      Math.sin(angle) * distance,
    ));
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({
    color: 0x8396bc,
    transparent: true,
    opacity,
    depthWrite: false,
  });

  return new THREE.LineLoop(geometry, material);
}

function createPlanetLabel(name: string): THREE.Sprite {
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 512;
  labelCanvas.height = 96;
  const context = labelCanvas.getContext("2d");

  if (!context) throw new Error("Canvas 2D context is unavailable.");

  context.font = "500 34px monospace";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "rgba(205, 221, 248, 0.92)";
  context.fillText(name, 256, 48);

  const texture = new THREE.CanvasTexture(labelCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  }));
  sprite.scale.set(1.25, 0.24, 1);
  sprite.renderOrder = 4;
  return sprite;
}

for (const config of planetConfigs) {
  // The orbit pivot rotates around the Sun; the planet mesh also spins locally.
  const pivot = new THREE.Group();
  pivot.rotation.order = "YXZ";
  pivot.rotation.y = config.phase;
  pivot.rotation.z = config.inclination;
  pivot.rotation.x = config.ascendingNode;
  solarSystem.add(pivot);

  const orbitPath = createOrbitPath(config.distance, 0.12);
  orbitPath.rotation.order = "YXZ";
  orbitPath.rotation.z = config.inclination;
  orbitPath.rotation.x = config.ascendingNode;
  orbitPath.userData.isOrbitPath = true;
  solarSystem.add(orbitPath);

  const planetMaterial = createPlanetSurfaceMaterial({
    baseColor: config.color,
    detailColor: config.detail,
    style: config.textureStyle,
    seed: planetConfigs.indexOf(config) + 1,
    lowEnd: quality.lightweightShaders,
    octaves: quality.shaderOctaves,
  });
  planetSurfaceMaterials.push(planetMaterial);

  const planetSegments = quality.planetSegments as ReadonlyArray<readonly [number, number]>;
  const planetGeometries = planetSegments.map(([widthSegments, heightSegments]) =>
    new THREE.SphereGeometry(config.radius, widthSegments, heightSegments),
  );
  const initialPlanetLod = quality.initialPlanetLod;
  const planet = new THREE.Mesh(planetGeometries[initialPlanetLod]!, planetMaterial);
  planetLodEntries.push({ mesh: planet, geometries: planetGeometries, level: initialPlanetLod });
  planet.userData.celestialName = config.name;
  planet.position.set(config.distance, 0, 0);
  planet.scale.setScalar(PLANET_BODY_SCALE);
  planet.rotation.z = THREE.MathUtils.degToRad(config.name === "URANUS" ? 82 : 8);
  planet.castShadow = false;
  planet.receiveShadow = false;
  pivot.add(planet);

  // Selected worlds get a separate animated atmospheric limb, not just a painted sphere.
  const atmosphereColors: Record<string, string> = {
    VENUS: "#ffb36b",
    EARTH: "#4c9eff",
    MARS: "#ff784f",
    NEPTUNE: "#397cff",
  };
  const atmosphereColor = atmosphereColors[config.name];
  if (atmosphereColor) {
    const atmosphereMaterial = createAtmosphereMaterial(atmosphereColor);
    planetAtmosphereMaterials.push(atmosphereMaterial);
    const atmosphereSegments = quality.atmosphereSegments;
    const atmosphereShell = new THREE.Mesh(
      new THREE.SphereGeometry(config.radius * 1.075, atmosphereSegments, Math.round(atmosphereSegments * 0.75)),
      atmosphereMaterial,
    );
    atmosphereShell.renderOrder = 1;
    planet.add(atmosphereShell);
  }

  if (config.ring) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(config.ring.inner, config.ring.outer, 128),
      new THREE.MeshStandardMaterial({
        color: config.ring.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: config.ring.opacity,
        roughness: 0.82,
        metalness: 0.08,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.rotation.z = THREE.MathUtils.degToRad(18);
    planet.add(ring);
  }

  const label = createPlanetLabel(config.name);
  label.position.set(config.distance, config.radius * PLANET_BODY_SCALE + 0.4, 0);
  pivot.add(label);

  orbitingPlanets.push({
    pivot,
    mesh: planet,
    orbitPath,
    orbitRadius: config.distance,
    orbitPhase: config.phase,
    orbitSpeed: config.orbitSpeed,
    rotationSpeed: config.rotationSpeed,
    name: config.name,
    isReturning: false,
    returnStartAngle: config.phase,
    returnStartRadius: config.distance,
    returnElapsed: 0,
  });
}

// Extended populations are loaded after the core scene is interactive. This
// keeps the initial route smaller and avoids building thousands of particles
// before the first frame can be displayed.
let extendedSystem: ExtendedSolarSystem | null = null;

// One scene-backed catalogue is shared by search and the later selection features.
// Each entry points to the actual moving Three.js object, not a copied position.
interface SearchResult {
  name: string;
  category: string;
  object: THREE.Object3D;
}

const searchableObjects: SearchResult[] = [
  { name: "SUN", category: "Star", object: sunMesh },
  ...orbitingPlanets.map((planet) => ({
    name: planet.name,
    category: "Planet",
    object: planet.mesh,
  })),
].sort((a, b) => a.name.localeCompare(b.name));

let selectedSearchObject: SearchResult | null = null;
let isTrackingSelectedObject = false;
const previousTrackedPosition = new THREE.Vector3();
const currentTrackedPosition = new THREE.Vector3();
const trackingMovement = new THREE.Vector3();

function setObjectTracking(enabled: boolean): void {
  isTrackingSelectedObject = enabled && selectedSearchObject !== null;
  objectTrackToggle.setAttribute("aria-pressed", String(isTrackingSelectedObject));
  objectTrackToggle.textContent = isTrackingSelectedObject
    ? "Camera follow: ON · Stop following"
    : "Camera follow: OFF · Follow object";

  if (isTrackingSelectedObject && selectedSearchObject) {
    selectedSearchObject.object.getWorldPosition(previousTrackedPosition);
    setStatus("TRACKING " + selectedSearchObject.name);
  } else {
    refreshIdleStatus();
  }
}

const infoDescriptions: Record<string, string> = {
  Star: "The central star of this planetary system, providing the light and gravity that shape the system.",
  Planet: "A planet represented by the interactive orbital and rotation model.",
  "Dwarf planet": "A dwarf planet represented in the outer-system model. Its rendered orbit and size are illustrative.",
  Moon: "A natural satellite whose position is animated relative to its parent body.",
  Asteroid: "A named minor Solar System body represented with an illustrative orbit and scale.",
  "Trans-Neptunian object": "A distant small body represented in the trans-Neptunian population.",
  Comet: "An icy small body with an animated eccentric orbit, nucleus and simulated tail effects.",
  Spacecraft: "A human-made spacecraft, lander or rover represented by an animated mission model.",
  "Small body": "A representative small-body object in the simulation.",
  "Solar-system region": "A large-scale boundary or region represented in the simulation.",
};

const infoPosition = new THREE.Vector3();
const infoSunPosition = new THREE.Vector3();
const infoPreviousPosition = new THREE.Vector3();
const infoVelocity = new THREE.Vector3();
const liveInfoValues: Record<string, HTMLElement> = {};
let hasInfoPreviousPosition = false;
let lastInfoTelemetryTime = 0;

function addInfoDetail(label: string, value: string, liveKey?: string): void {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  if (liveKey) {
    description.dataset.liveValue = liveKey;
    liveInfoValues[liveKey] = description;
  }
  objectInfoDetails.append(term, description);
}

function updateSelectedObjectTelemetry(force = false): void {
  if (!selectedSearchObject || objectInfoPanel.hidden) return;
  const now = performance.now();
  if (!force && now - lastInfoTelemetryTime < 100) return;
  const elapsed = lastInfoTelemetryTime > 0 ? (now - lastInfoTelemetryTime) / 1000 : 0;
  lastInfoTelemetryTime = now;

  selectedSearchObject.object.getWorldPosition(infoPosition);
  sunMesh.getWorldPosition(infoSunPosition);
  const distanceFromSun = infoPosition.distanceTo(infoSunPosition);
  if (liveInfoValues.distance) liveInfoValues.distance.textContent = `${distanceFromSun.toFixed(3)} scene units`;
  if (liveInfoValues.position) {
    liveInfoValues.position.textContent = `${infoPosition.x.toFixed(2)}, ${infoPosition.y.toFixed(2)}, ${infoPosition.z.toFixed(2)}`;
  }
  if (hasInfoPreviousPosition && elapsed > 0) {
    infoVelocity.subVectors(infoPosition, infoPreviousPosition).divideScalar(elapsed);
    if (liveInfoValues.velocity) liveInfoValues.velocity.textContent = `${infoVelocity.length().toFixed(4)} scene units/s`;
  }
  infoPreviousPosition.copy(infoPosition);
  hasInfoPreviousPosition = true;
}

function focusCameraOnObject(entry: SearchResult): void {
  solarSystem.updateMatrixWorld(true);
  entry.object.updateWorldMatrix(true, true);

  // Use the object's world-space origin for both initial focus and continuous
  // tracking. Using a bounding-box center here but the world position in the
  // animation loop causes the target to drift off-center on the next frame.
  const target = entry.object.getWorldPosition(new THREE.Vector3());
  const bounds = new THREE.Box3().setFromObject(entry.object);
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const objectRadius = Number.isFinite(sphere.radius) ? sphere.radius : 0;
  const focusDistance = THREE.MathUtils.clamp(objectRadius * 4.5, 1.25, 36);

  const viewDirection = camera.position.clone().sub(controls.target);
  if (viewDirection.lengthSq() < 0.0001) viewDirection.set(1, 0.65, 1);
  viewDirection.normalize();

  cameraFocusTransition = {
    startPosition: camera.position.clone(),
    endPosition: target.clone().addScaledVector(viewDirection, focusDistance),
    startTarget: controls.target.clone(),
    endTarget: target,
    elapsed: 0,
    duration: 1.05,
  };
}

function showObjectInfo(entry: SearchResult): void {
  layersPanel?.classList.remove("is-open");
  layersToggle?.setAttribute("aria-expanded", "false");
  if (instructionPanel && helpToggle) {
    instructionPanel.hidden = true;
    helpToggle.setAttribute("aria-expanded", "false");
  }
  setObjectTracking(false);
  selectedSearchObject = entry;
  objectTrackToggle.setAttribute("aria-pressed", "true");
  objectTrackToggle.textContent = "Camera follow: ON · Stop following";
  focusCameraOnObject(entry);
  setObjectTracking(true);
  objectInfoCategory.textContent = entry.category.toUpperCase();
  objectInfoName.textContent = entry.name;
  const astronomyRecord = getAstronomyRecord(entry.name);
  objectInfoDescription.textContent = astronomyRecord?.summary ?? infoDescriptions[entry.category] ?? "A named object in the interactive Solar System model.";
  objectInfoFacts.replaceChildren();
  if (astronomyRecord) {
    for (const fact of astronomyRecord.facts) {
      const term = document.createElement("dt");
      term.textContent = fact.label;
      const value = document.createElement("dd");
      value.textContent = fact.value;
      objectInfoFacts.append(term, value);
    }
    objectInfoSource.textContent = "Source: " + astronomyRecord.source + " · Published reference values ↗";
    objectInfoSource.href = astronomyRecord.source === "NASA Science"
      ? "https://science.nasa.gov/solar-system/planets/planet-sizes-and-locations-in-our-solar-system/"
      : "https://nssdc.gsfc.nasa.gov/planetary/factsheet/";
    objectInfoSource.hidden = false;
    objectInfoSource.dataset.available = "true";
  } else {
    const term = document.createElement("dt");
    term.textContent = "REFERENCE DATA";
    const value = document.createElement("dd");
    value.textContent = "Not yet available for this object";
    objectInfoFacts.append(term, value);
    objectInfoSource.textContent = "No real-world values are shown rather than inventing measurements.";
    objectInfoSource.removeAttribute("href");
    objectInfoSource.hidden = false;
    objectInfoSource.dataset.available = "false";
  }
  objectInfoDetails.replaceChildren();
  for (const key of Object.keys(liveInfoValues)) delete liveInfoValues[key];
  hasInfoPreviousPosition = false;
  lastInfoTelemetryTime = 0;

  const parentName = entry.object.userData.parentName;
  if (typeof parentName === "string" && parentName) {
    addInfoDetail("PARENT BODY", parentName);
  }

  const bounds = new THREE.Box3().setFromObject(entry.object);
  const objectRadius = bounds.isEmpty() ? 0 : bounds.getBoundingSphere(new THREE.Sphere()).radius;
  addInfoDetail("RENDERED MODEL RADIUS", objectRadius.toFixed(3) + " scene units");
  addInfoDetail("MODEL DISTANCE FROM SUN", "Calculating…", "distance");
  addInfoDetail("MODEL WORLD POSITION", "Calculating…", "position");
  addInfoDetail("MODEL VELOCITY", "Calculating…", "velocity");
  addInfoDetail("OBJECT TYPE", entry.category);

  const missionType = entry.object.userData.missionType;
  if (typeof missionType === "string" && missionType) {
    addInfoDetail("MISSION CLASS", missionType);
  }

  objectInfoPanel.hidden = false;
  workspace!.classList.remove("is-closed", "mode-layers", "is-explore");
  workspace!.classList.add("mode-object");
  catalogueToggle!.classList.remove("is-active");
  catalogueToggle!.setAttribute("aria-expanded", "false");
  layersPanel!.classList.remove("is-open");
  layersToggle!.classList.remove("is-active");
  layersToggle!.setAttribute("aria-expanded", "false");
  updateSelectedObjectTelemetry(true);
  renderSearchResults();
  setStatus("SELECTED " + entry.name);
}

function hideObjectInfo(): void {
  setObjectTracking(false);
  objectInfoPanel.hidden = true;
  workspace!.classList.remove("mode-object");
  workspace!.classList.add("is-explore");
  catalogueToggle!.classList.add("is-active");
  catalogueToggle!.setAttribute("aria-expanded", "true");
  layersToggle!.classList.remove("is-active");
  layersToggle!.setAttribute("aria-expanded", "false");
  layersPanel!.classList.remove("is-open");
  selectedSearchObject = null;
  renderSearchResults();
  refreshIdleStatus();
}

objectInfoClose.addEventListener("click", hideObjectInfo);
objectTrackToggle.addEventListener("click", () => {
  setObjectTracking(!isTrackingSelectedObject);
});

function renderSearchResults(): void {
  const query = normalizeSearchText(searchInput.value);
  searchPanel.classList.toggle("has-query", query.length > 0);
  searchResults.replaceChildren();
  searchClearButton.hidden = query.length === 0;

  if (!query) {
    searchCount.textContent = `${searchableObjects.length} OBJECTS`;
    searchSummary.textContent = "Search by name across planets, moons, asteroids, comets and spacecraft.";
    return;
  }

  const matches = findSearchMatches(searchableObjects, query, Number.MAX_SAFE_INTEGER);

  searchCount.textContent = `${matches.length} RESULTS`;
  searchSummary.textContent = matches.length
    ? `Showing ${Math.min(matches.length, 8)} of ${matches.length} matching objects.`
    : "No named objects match that search.";

  for (const entry of matches.slice(0, 8)) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "search-result";
    option.setAttribute("aria-label", `${entry.name}, ${entry.category}`);
    option.setAttribute("aria-pressed", String(selectedSearchObject?.object === entry.object));

    const name = document.createElement("span");
    name.className = "search-result-name";
    name.textContent = entry.name;

    const category = document.createElement("span");
    category.className = "search-result-category";
    category.textContent = entry.category;

    option.append(name, category);
    option.addEventListener("click", () => {
      showObjectInfo(entry);
    });
    searchResults.append(option);
  }

  if (matches.length > 8) {
    const more = document.createElement("p");
    more.className = "search-more";
    more.textContent = `+${matches.length - 8} more — refine your search`;
    searchResults.append(more);
  }
}

searchInput.addEventListener("input", renderSearchResults);
document.querySelectorAll<HTMLButtonElement>("[data-search-preset]").forEach((button) => {
  button.addEventListener("click", () => {
    searchInput.value = button.dataset.searchPreset ?? "";
    renderSearchResults();
    searchInput.focus();
  });
});
searchClearButton.addEventListener("click", () => {
  searchInput.value = "";
  renderSearchResults();
  searchInput.focus();
});
searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    searchInput.value = "";
    renderSearchResults();
    searchInput.blur();
  }
});
renderSearchResults();

const populationSummary = document.querySelector<HTMLElement>("#population-summary");
if (populationSummary) {
  populationSummary.textContent = "Loading extended object catalogue…";
}

function setWorkspaceMode(mode: "explore" | "layers" | "guide" | "closed"): void {
  const isExplore = mode === "explore";
  const isLayers = mode === "layers";
  const isGuide = mode === "guide";

  objectInfoPanel.hidden = true;
  if (selectedSearchObject) {
    setObjectTracking(false);
    selectedSearchObject = null;
    renderSearchResults();
  }
  workspace!.classList.toggle("is-closed", mode === "closed" || isGuide);
  workspace!.classList.toggle("is-explore", isExplore);
  workspace!.classList.toggle("mode-layers", isLayers);
  workspace!.classList.remove("mode-object");
  layersPanel!.classList.toggle("is-open", isLayers);
  layersToggle!.setAttribute("aria-expanded", String(isLayers));
  catalogueToggle!.classList.toggle("is-active", isExplore);
  catalogueToggle!.setAttribute("aria-expanded", String(isExplore));
  layersToggle!.classList.toggle("is-active", isLayers);
  if (instructionPanel) instructionPanel.hidden = !isGuide;
  helpToggle?.setAttribute("aria-expanded", String(isGuide));
}

catalogueToggle.addEventListener("click", () => {
  const isOpen = workspace!.classList.contains("is-explore");
  if (isOpen) {
    setWorkspaceMode("closed");
  } else {
    setWorkspaceMode("explore");
    searchInput.focus();
  }
});

layersToggle.addEventListener("click", () => {
  const isOpen = workspace!.classList.contains("mode-layers");
  setWorkspaceMode(isOpen ? "explore" : "layers");
});

helpToggle?.addEventListener("click", () => {
  const isOpen = instructionPanel ? !instructionPanel.hidden : false;
  setWorkspaceMode(isOpen ? "explore" : "guide");
});

let pendingQualityPreset: QualityPresetName = qualityPresetName;
const qualityNames: Record<QualityPresetName, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  ultra: "Ultra",
};
qualityFeedback.textContent = `Current preset: ${qualityNames[qualityPresetName]}`;

qualityRadios.forEach((radio) => {
  radio.checked = radio.value === qualityPresetName;
  radio.addEventListener("change", () => {
    if (!radio.checked) return;
    pendingQualityPreset = radio.value as QualityPresetName;
    qualityApply.disabled = pendingQualityPreset === qualityPresetName;
    qualityFeedback.textContent = pendingQualityPreset === qualityPresetName
      ? `Current preset: ${qualityNames[qualityPresetName]}`
      : `${qualityNames[pendingQualityPreset]} selected. Apply to reload the scene.`;
  });
});

function setQualityPanelOpen(open: boolean): void {
  qualityPanel.hidden = !open;
  qualityToggle.setAttribute("aria-expanded", String(open));
  qualityToggle.classList.toggle("is-active", open);
}

qualityToggle.addEventListener("click", () => setQualityPanelOpen(qualityPanel.hidden));
qualityClose.addEventListener("click", () => setQualityPanelOpen(false));
qualityApply.addEventListener("click", () => {
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, pendingQualityPreset);
    qualityFeedback.textContent = `Applying ${qualityNames[pendingQualityPreset]} quality…`;
    window.location.reload();
  } catch {
    qualityFeedback.textContent = "Browser storage is unavailable; this preset could not be saved.";
  }
});

layersPanel!.querySelectorAll<HTMLInputElement>("[data-layer]").forEach((control) => {
  const layerName = control.dataset.layer as keyof ExtendedSolarSystem["layers"] | undefined;
  if (!layerName) return;
  control.addEventListener("change", () => {
    if (extendedSystem) extendedSystem.layers[layerName].visible = control.checked;
  });
});

void import("./populations").then(({ createExtendedSolarSystem }) => {
  const initializePopulations = async () => {
    extendedSystem = await createExtendedSolarSystem(
      solarSystem,
      orbitingPlanets,
      quality.detailScale,
      quality.moonletScale,
    );
    searchableObjects.push(...extendedSystem.searchableObjects);
    searchableObjects.sort((a, b) => a.name.localeCompare(b.name));
    renderSearchResults();
    if (populationSummary) {
      const counts = extendedSystem.counts;
      populationSummary.textContent =
        `${counts.dwarfPlanets} dwarf planets · ${counts.namedMoons} named moons + ${counts.generatedMoonlets} generated moonlets · ${counts.namedAsteroids} named asteroids · ${counts.smallBodies.toLocaleString()} generated small-body particles · ${counts.comets} comets · ${counts.spacecraft} spacecraft`;
    }
    for (const control of layersPanel!.querySelectorAll<HTMLInputElement>("[data-layer]")) {
      const layerName = control.dataset.layer as keyof ExtendedSolarSystem["layers"] | undefined;
      if (layerName) extendedSystem.layers[layerName].visible = control.checked;
    }
    extendedSystem.setOrbitPathsVisible(orbitPathsToggle.checked);
    extendedSystem.setTrajectoriesVisible(trajectoriesToggle.checked);
  };

  const idleWindow = window as Window & {
    requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number;
  };
  const startPopulationInitialization = () => {
    void initializePopulations().catch((error: unknown) => {
      reportOperationalException(error, { "failure.type": "population-initialization" });
      console.error("Extended Solar System populations could not be initialized.", error);
      if (populationSummary) {
        populationSummary.textContent = "Extended object catalogue unavailable; core planets remain interactive.";
      }
    });
  };

  if (idleWindow.requestIdleCallback) {
    idleWindow.requestIdleCallback(startPopulationInitialization, { timeout: 1800 });
  } else {
    window.setTimeout(startPopulationInitialization, 120);
  }
}).catch((error: unknown) => {
  reportOperationalException(error, {
    "failure.type": "asset-load",
    "asset.kind": "lazy-chunk",
    "asset.name": "extended-populations",
  });
  console.error("Extended Solar System populations could not be loaded.", error);
  if (populationSummary) populationSummary.textContent = "Extended object catalogue unavailable; core planets remain interactive.";
});

// -----------------------------------------------------------------------------
// Solar system interaction: grab the Sun, move the system, and return it
// -----------------------------------------------------------------------------

const raycaster = new THREE.Raycaster();
// Distant stars are small on screen; keep a comfortable world-space pick radius.
raycaster.params.Points = { threshold: 3 };
const pointer = new THREE.Vector2();
const sunDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HELD_HEIGHT);
const planetDragPlane = new THREE.Plane();
const starDragPlane = new THREE.Plane();
const dragPoint = new THREE.Vector3();
const dragOffset = new THREE.Vector3();
const planetDragOffset = new THREE.Vector3();
const starDragPoint = new THREE.Vector3();
const starPlaneNormal = new THREE.Vector3();
const planetWorldPosition = new THREE.Vector3();
const planetLocalPosition = new THREE.Vector3();
const starReturnStates: StarReturnState[] = [];
const starReturnTarget = new THREE.Vector3();
const starReturnCurrent = new THREE.Vector3();
const STAR_RETURN_DURATION = 0.8;
const PLANET_RETURN_DURATION = 0.85;

let isDragging = false;
let isDraggingSun = false;
let draggingPlanet: OrbitingPlanet | null = null;
let draggingStarIndex: number | null = null;
let isReturning = false;
let returnProgress = 0;
let activePointerId: number | null = null;

const pickupPosition = new THREE.Vector3();
const returnStartPosition = new THREE.Vector3();
const returnTargetPosition = new THREE.Vector3();

let pointerPressX = 0;
let pointerPressY = 0;
let pointerMovedDuringPress = false;

function updatePointer(event: PointerEvent | MouseEvent): void {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

function setStatus(label: string): void {
  const returning = label.startsWith("RETURNING");
  statusLabel!.textContent = label;
  statusDot!.classList.toggle("is-active", label !== "READY" && !returning);
  statusDot!.classList.toggle("is-returning", returning);
}

function refreshIdleStatus(): void {
  if (simulationPaused) { setStatus("SIMULATION PAUSED"); return; }
  if (isTrackingSelectedObject && selectedSearchObject) {
    setStatus("TRACKING " + selectedSearchObject.name);
    return;
  }

  const anyPlanetReturning = orbitingPlanets.some((planet) => planet.isReturning);
  if (!isDragging && !isReturning && !anyPlanetReturning && starReturnStates.length === 0) {
    setStatus("READY");
  }
}

function findPlanetForObject(object: THREE.Object3D): OrbitingPlanet | null {
  let current: THREE.Object3D | null = object;

  while (current) {
    const planet = orbitingPlanets.find((candidate) => candidate.mesh === current);
    if (planet) return planet;
    current = current.parent;
  }

  return null;
}

function beginDrag(event: PointerEvent): void {
  isDragging = true;
  activePointerId = event.pointerId;
  isReturning = false;
  controls.enabled = false;
  renderer.domElement.setPointerCapture(event.pointerId);
  appRoot!.classList.add("is-dragging");
  centerHint!.classList.add("is-hidden");
  event.preventDefault();
}

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0 || isDragging || isReturning) return;
  cancelCameraFocus();
  pointerPressX = event.clientX;
  pointerPressY = event.clientY;
  pointerMovedDuringPress = false;
  updatePointer(event);

  // Planets take priority over the Sun and background stars.
  const planetHits = raycaster.intersectObjects(
    orbitingPlanets.map((planet) => planet.mesh),
    true,
  );

  if (planetHits.length > 0) {
    const planet = findPlanetForObject(planetHits[0]!.object);
    if (planet) {
      planet.mesh.getWorldPosition(planetWorldPosition);
      planetDragPlane.setFromNormalAndCoplanarPoint(
        new THREE.Vector3(0, 1, 0),
        planetWorldPosition,
      );
      if (!raycaster.ray.intersectPlane(planetDragPlane, dragPoint)) return;

      draggingPlanet = planet;
      planet.isReturning = false;
      planetDragOffset.copy(planetWorldPosition).sub(dragPoint);
      planetDragOffset.y = 0;
      beginDrag(event);
      setStatus(`MOVING ${planet.name}`);
      return;
    }
  }

  // The Sun moves the complete solar system and returns when released.
  if (raycaster.intersectObject(sunMesh, false).length > 0) {
    if (!raycaster.ray.intersectPlane(sunDragPlane, dragPoint)) return;

    pickupPosition.copy(solarSystem.position);
    dragOffset.copy(solarSystem.position).sub(dragPoint);
    dragOffset.y = 0;
    solarSystem.position.y = HELD_HEIGHT;
    isDraggingSun = true;
    beginDrag(event);
    setStatus("MOVING SUN");
    return;
  }

  // The star field is one Points object, but each vertex is independently pickable.
  const starHits = raycaster.intersectObject(starField, false);
  const starHit = starHits[0];

  if (starHit && starHit.index !== undefined) {
    draggingStarIndex = starHit.index;
    for (let i = starReturnStates.length - 1; i >= 0; i -= 1) {
      if (starReturnStates[i]!.index === draggingStarIndex) starReturnStates.splice(i, 1);
    }
    starPlaneNormal.copy(camera.getWorldDirection(new THREE.Vector3()));
    starDragPlane.setFromNormalAndCoplanarPoint(starPlaneNormal, starHit.point);
    beginDrag(event);
    setStatus("MOVING STAR");
  }
}

function movePlanet(planet: OrbitingPlanet): void {
  if (!raycaster.ray.intersectPlane(planetDragPlane, dragPoint)) return;

  const targetWorldPosition = dragPoint.add(planetDragOffset);
  planetLocalPosition.copy(solarSystem.worldToLocal(targetWorldPosition));
  const radius = THREE.MathUtils.clamp(
    Math.hypot(planetLocalPosition.x, planetLocalPosition.z),
    SUN_RADIUS + 0.55,
    16.5,
  );

  // Update the orbit angle and radius; its normal orbit animation resumes on release.
  // This is only a temporary drag pose. The canonical orbit remains untouched.
  planet.pivot.rotation.y = Math.atan2(-planetLocalPosition.z, planetLocalPosition.x);
  planet.mesh.position.x = radius;
  planet.mesh.position.z = 0;
}

function setStarPosition(index: number, position: THREE.Vector3): void {
  const positions = starField.geometry.getAttribute("position") as THREE.BufferAttribute;
  positions.setXYZ(index, position.x, position.y, position.z);
  positions.needsUpdate = true;

  const glowIndex = starGlowIndexByStar[index]!;
  if (glowIndex >= 0) {
    const glowPositions = starGlowField.geometry.getAttribute("position") as THREE.BufferAttribute;
    glowPositions.setXYZ(glowIndex, position.x, position.y, position.z);
    glowPositions.needsUpdate = true;
  }
}

function moveStar(): void {
  if (draggingStarIndex === null) return;
  if (!raycaster.ray.intersectPlane(starDragPlane, starDragPoint)) return;

  const localPosition = starField.worldToLocal(starDragPoint.clone());
  setStarPosition(draggingStarIndex, localPosition);
}

function onPointerMove(event: PointerEvent): void {
  if (Math.hypot(event.clientX - pointerPressX, event.clientY - pointerPressY) > 6) {
    pointerMovedDuringPress = true;
  }
  updatePointer(event);

  if (isDragging) {
    if (activePointerId !== event.pointerId) return;

    if (draggingPlanet) {
      movePlanet(draggingPlanet);
      return;
    }

    if (draggingStarIndex !== null) {
      moveStar();
      return;
    }

    if (isDraggingSun && raycaster.ray.intersectPlane(sunDragPlane, dragPoint)) {
      const nextPosition = dragPoint.add(dragOffset);
      solarSystem.position.x = THREE.MathUtils.clamp(nextPosition.x, -18, 18);
      solarSystem.position.z = THREE.MathUtils.clamp(nextPosition.z, -18, 18);
      solarSystem.position.y = HELD_HEIGHT;
    }
    return;
  }

  const hoveringPlanet = raycaster.intersectObjects(
    orbitingPlanets.map((planet) => planet.mesh),
    true,
  ).length > 0;
  const hoveringSun = raycaster.intersectObject(sunMesh, false).length > 0;
  const hoveringStar = raycaster.intersectObject(starField, false).length > 0;
  renderer.domElement.style.cursor = hoveringPlanet || hoveringSun || hoveringStar
    ? "grab"
    : "default";
}

function releaseDrag(event?: PointerEvent): void {
  if (!isDragging) return;
  if (event && activePointerId !== event.pointerId) return;

  const releasedPlanet = draggingPlanet;
  const releasedStarIndex = draggingStarIndex;
  const releasedSun = isDraggingSun;

  isDragging = false;
  activePointerId = null;
  controls.enabled = true;
  appRoot!.classList.remove("is-dragging");
  renderer.domElement.style.cursor = "default";

  if (releasedPlanet) {
    releasedPlanet.isReturning = true;
    releasedPlanet.returnStartAngle = releasedPlanet.pivot.rotation.y;
    releasedPlanet.returnStartRadius = releasedPlanet.mesh.position.x;
    releasedPlanet.returnElapsed = 0;
    setStatus(`RETURNING ${releasedPlanet.name}`);
  }

  if (releasedStarIndex !== null) {
    const positions = starField.geometry.getAttribute("position") as THREE.BufferAttribute;
    starReturnStates.push({
      index: releasedStarIndex,
      start: new THREE.Vector3(
        positions.getX(releasedStarIndex),
        positions.getY(releasedStarIndex),
        positions.getZ(releasedStarIndex),
      ),
      elapsed: 0,
    });
    setStatus("RETURNING STAR");
  }

  draggingPlanet = null;
  draggingStarIndex = null;

  if (releasedSun) {
    isDraggingSun = false;
    isReturning = true;
    returnProgress = 0;
    returnStartPosition.copy(solarSystem.position);
    returnTargetPosition.copy(pickupPosition);
    setStatus("RETURNING SUN");
  } else if (!releasedPlanet && releasedStarIndex === null) {
    refreshIdleStatus();
  }
}

function onSceneClick(event: MouseEvent): void {
  if (pointerMovedDuringPress || isDragging || isReturning) return;
  updatePointer(event);
  const hits = raycaster.intersectObjects(searchableObjects.map((entry) => entry.object), true);
  if (!hits.length) return;

  let hitObject: THREE.Object3D | null = hits[0]!.object;
  while (hitObject) {
    const match = searchableObjects.find((entry) => entry.object === hitObject);
    if (match) {
      showObjectInfo(match);
      return;
    }
    hitObject = hitObject.parent;
  }
}

renderer.domElement.addEventListener("pointerdown", onPointerDown);
renderer.domElement.addEventListener("pointermove", onPointerMove);
renderer.domElement.addEventListener("click", onSceneClick);
window.addEventListener("pointerup", releaseDrag);
window.addEventListener("pointercancel", releaseDrag);

// Reset the system's position without stopping orbital or axial rotation.
const resetStarPosition = new THREE.Vector3();

function resetSolarSystem(): void {
  cancelCameraFocus();
  setObjectTracking(false);
  isDragging = false;
  isDraggingSun = false;
  draggingPlanet = null;
  draggingStarIndex = null;
  isReturning = false;
  returnProgress = 0;
  activePointerId = null;
  controls.enabled = true;
  appRoot!.classList.remove("is-dragging");
  starReturnStates.length = 0;

  for (const planet of orbitingPlanets) {
    planet.isReturning = false;
    planet.pivot.rotation.y = planet.orbitPhase;
    planet.mesh.position.set(planet.orbitRadius, 0, 0);
  }

  for (let i = 0; i < STAR_COUNT; i += 1) {
    const offset = i * 3;
    resetStarPosition.set(
      starHomePositions[offset]!,
      starHomePositions[offset + 1]!,
      starHomePositions[offset + 2]!,
    );
    setStarPosition(i, resetStarPosition);
  }

  solarSystem.position.set(0, 0, 0);
  renderer.domElement.style.cursor = "default";
  centerHint!.classList.remove("is-hidden");
  setStatus("READY");
}

resetButton.addEventListener("click", resetSolarSystem);
window.addEventListener("keydown", (event: KeyboardEvent) => {
  const target = event.target;
  const isEditing = target instanceof HTMLElement
    && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

  if (event.key === "Escape") {
    if (workspace!.classList.contains("mode-object")) {
      hideObjectInfo();
      searchInput.blur();
      return;
    }
    const hasOpenPanel = !workspace!.classList.contains("is-closed")
      || (instructionPanel && !instructionPanel.hidden);
    if (hasOpenPanel) {
      const wasLayersOpen = workspace!.classList.contains("mode-layers");
      const wasGuideOpen = instructionPanel && !instructionPanel.hidden;
      setWorkspaceMode("closed");
      if (wasLayersOpen) layersToggle!.focus();
      else if (wasGuideOpen) helpToggle?.focus();
    } else if (document.activeElement === searchInput) {
      searchInput.blur();
    }
    return;
  }

  if (isEditing || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === "/") {
    event.preventDefault();
    if (workspace!.classList.contains("is-closed") || workspace!.classList.contains("mode-layers")) {
      setWorkspaceMode("explore");
    }
    searchInput.focus();
  } else if (event.code === "Space" && !(target instanceof HTMLButtonElement)) {
    event.preventDefault();
    simulationPaused = !simulationPaused;
    updateSimulationControls();
  } else if (event.key.toLowerCase() === "r") {
    resetSolarSystem();
  }
});

// -----------------------------------------------------------------------------
// Animation loop
// -----------------------------------------------------------------------------

const clock = new THREE.Clock();
let frameCounter = 0;
let smoothedFrameTime = 16.7;
let lastQualityAdjustment = performance.now();
let latestFrameRate = 60;
let lodUpdateCount = 0;
let nearestPlanetDistance = Number.POSITIVE_INFINITY;
let simulationPaused = false;
let simulationSpeedMultiplier = 1;
let simulationTime = 0;
let lastSolarEffectUpdateTimestamp = 0;
let lastExtendedUpdateTimestamp = 0;
let accumulatedExtendedDelta = 0;

function updateSimulationControls(): void {
  simulationToggle.textContent = simulationPaused ? "Resume" : "Pause";
  simulationToggle.setAttribute("aria-pressed", String(!simulationPaused));
  simulationTimeLabel.textContent = formatSimulationTime(simulationTime);
  setStatus(simulationPaused ? "SIMULATION PAUSED" : "SIMULATION RUNNING");
}

simulationToggle.addEventListener("click", () => {
  simulationPaused = !simulationPaused;
  updateSimulationControls();
});
simulationSpeed.addEventListener("change", () => {
  simulationSpeedMultiplier = Number(simulationSpeed.value);
});
stepBackButton.addEventListener("click", () => {
  simulationTime = adjustSimulationTime(simulationTime, -10);
  applySimulationTime();
  extendedSystem?.update(0, simulationTime);
  updateSimulationControls();
});
stepForwardButton.addEventListener("click", () => {
  simulationTime = adjustSimulationTime(simulationTime, 10);
  applySimulationTime();
  extendedSystem?.update(0, simulationTime);
  updateSimulationControls();
});
orbitPathsToggle.addEventListener("change", () => {
  extendedSystem?.setOrbitPathsVisible(orbitPathsToggle.checked);
  for (const planet of orbitingPlanets) planet.orbitPath.visible = orbitPathsToggle.checked;
});

function applySimulationTime(): void {
  sunMesh.rotation.y = simulationTime * 0.22;
  updateDynamicSurface(sunSurfaceMaterial, simulationTime);
  updateDynamicSurface(coronaMaterial, simulationTime);
  updateSolarProminences(simulationTime);
  updateSolarRays(simulationTime);
  lastSolarEffectUpdateTimestamp = performance.now();
  for (const material of prominenceMaterials) updateDynamicSurface(material, simulationTime);
  for (const material of planetSurfaceMaterials) updateDynamicSurface(material, simulationTime);
  for (const material of planetAtmosphereMaterials) updateDynamicSurface(material, simulationTime);
  for (const planet of orbitingPlanets) {
    planet.orbitPhase = planetConfigs.find((config) => config.name === planet.name)!.phase
      + planet.orbitSpeed * simulationTime;
    if (!planet.isReturning && draggingPlanet !== planet) {
      planet.pivot.rotation.y = planet.orbitPhase;
      planet.mesh.position.set(planet.orbitRadius, 0, 0);
    }
  }
}
trajectoriesToggle.addEventListener("change", () => {
  extendedSystem?.setTrajectoriesVisible(trajectoriesToggle.checked);
});

interface SolarSystemPerformanceSnapshot {
  fps: number;
  averageFrameMs: number;
  pixelRatio: number;
  renderCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  extendedCatalogueReady: boolean;
  adaptiveRenderScale: number;
  cinematicEnabled: boolean;
  qualityPreset: QualityPresetName;
  minimumRenderScale: number;
  planetLodLevels: number[];
  cameraDistance: number;
  frameCounter: number;
  renderLoopActive: boolean;
  lodUpdateCount: number;
  nearestPlanetDistance: number;
  trackedObjectCenterOffset: { x: number; y: number } | null;
}

const trackedObjectScreenPosition = new THREE.Vector3();
Object.defineProperty(window, "__solarSystemPerformance", {
  configurable: false,
  enumerable: false,
  get: (): SolarSystemPerformanceSnapshot => ({
    fps: Number(latestFrameRate.toFixed(1)),
    averageFrameMs: Number(smoothedFrameTime.toFixed(2)),
    pixelRatio: Number(renderer.getPixelRatio().toFixed(2)),
    renderCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    programs: renderer.info.programs?.length ?? 0,
    extendedCatalogueReady: extendedSystem !== null,
    adaptiveRenderScale,
    cinematicEnabled: cinematicSpace !== null,
    qualityPreset: qualityPresetName,
    minimumRenderScale,
    planetLodLevels: planetLodEntries.map((entry) => entry.level),
    cameraDistance: Number(camera.position.distanceTo(controls.target).toFixed(2)),
    frameCounter,
    renderLoopActive: animationFrameId !== null,
    lodUpdateCount,
    nearestPlanetDistance: Number(nearestPlanetDistance.toFixed(2)),
    trackedObjectCenterOffset: (() => {
      if (!isTrackingSelectedObject || !selectedSearchObject) return null;
      selectedSearchObject.object.getWorldPosition(trackedObjectScreenPosition);
      trackedObjectScreenPosition.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: Number((trackedObjectScreenPosition.x * rect.width / 2).toFixed(2)),
        y: Number((-trackedObjectScreenPosition.y * rect.height / 2).toFixed(2)),
      };
    })(),
  }),
});

let animationFrameId: number | null = null;

function scheduleAnimationFrame(): void {
  if (animationFrameId === null && !document.hidden && !renderer.getContext().isContextLost()) {
    animationFrameId = requestAnimationFrame(animate);
  }
}

function animate(): void {
  animationFrameId = null;
  if (document.hidden || renderer.getContext().isContextLost()) return;
  const realDelta = Math.min(clock.getDelta(), 0.04);
  const frameMilliseconds = realDelta * 1000;
  smoothedFrameTime += (frameMilliseconds - smoothedFrameTime) * 0.08;
  latestFrameRate = 1000 / Math.max(smoothedFrameTime, 1);
  frameCounter += 1;
  const delta = simulationPaused ? 0 : realDelta * simulationSpeedMultiplier;
  simulationTime += delta;
  if (delta > 0) simulationTimeLabel.textContent = formatSimulationTime(simulationTime);
  const elapsedTime = simulationTime;

  // CPU-side solar ribbons follow the selected preset's update cadence.
  // Their shader materials and the rest of the scene continue to render normally.
  sunMesh.rotation.y += delta * 0.22;
  updateDynamicSurface(sunSurfaceMaterial, elapsedTime);
  updateDynamicSurface(coronaMaterial, elapsedTime);
  const solarEffectUpdateNow = performance.now();
  if (solarEffectUpdateInterval === 0 || solarEffectUpdateNow - lastSolarEffectUpdateTimestamp >= solarEffectUpdateInterval * 1000) {
    for (const material of prominenceMaterials) updateDynamicSurface(material, elapsedTime);
    updateFlareCameraDirection();
    updateSolarProminences(elapsedTime);
    updateSolarRays(elapsedTime);
    lastSolarEffectUpdateTimestamp = solarEffectUpdateNow;
  }

  solarSystem.getWorldPosition(sunWorldPosition);
  for (const material of planetSurfaceMaterials) {
    updateDynamicSurface(material, elapsedTime);
    const sunPositionUniform = material.uniforms.uSunPosition as { value: THREE.Vector3 };
    sunPositionUniform.value.copy(sunWorldPosition);
  }

  for (const material of planetAtmosphereMaterials) {
    updateDynamicSurface(material, elapsedTime);
  }

  for (const planet of orbitingPlanets) {
    // The canonical orbital phase advances even while the planet is being dragged.
    planet.orbitPhase += planet.orbitSpeed * delta;

    if (draggingPlanet === planet) {
      // Keep the temporary pointer-controlled pose while held.
    } else if (planet.isReturning) {
      planet.returnElapsed += delta;
      const progress = Math.min(planet.returnElapsed / PLANET_RETURN_DURATION, 1);
      const eased = progress * progress * (3 - 2 * progress);

      // Follow the continuously advancing canonical phase, not the temporary drag pose.
      const angleDifference = Math.atan2(
        Math.sin(planet.orbitPhase - planet.returnStartAngle),
        Math.cos(planet.orbitPhase - planet.returnStartAngle),
      );
      planet.pivot.rotation.y = planet.returnStartAngle + angleDifference * eased;
      planet.mesh.position.x = THREE.MathUtils.lerp(
        planet.returnStartRadius,
        planet.orbitRadius,
        eased,
      );
      planet.mesh.position.z = 0;

      if (progress >= 1) {
        planet.pivot.rotation.y = planet.orbitPhase;
        planet.mesh.position.set(planet.orbitRadius, 0, 0);
        planet.isReturning = false;
        refreshIdleStatus();
      }
    } else {
      planet.pivot.rotation.y = planet.orbitPhase;
    }

    planet.mesh.rotation.y += planet.rotationSpeed * delta;

  }

  // Secondary populations follow the cadence selected by the active preset.
  // Accumulated delta preserves simulation speed when updates are throttled.
  accumulatedExtendedDelta += delta;
  const extendedUpdateNow = performance.now();
  if (extendedSystem && (extendedUpdateInterval === 0 || extendedUpdateNow - lastExtendedUpdateTimestamp >= extendedUpdateInterval * 1000)) {
    extendedSystem.update(accumulatedExtendedDelta, elapsedTime);
    accumulatedExtendedDelta = 0;
    lastExtendedUpdateTimestamp = extendedUpdateNow;
  }

  // Star shimmer is evaluated per vertex on the GPU, avoiding per-frame CPU color writes.
  starPulseUniforms.time.value = elapsedTime;
  starGlowPulseUniforms.time.value = elapsedTime;

  // Stars move temporarily while held, then return to their exact generated coordinates.
  for (let i = starReturnStates.length - 1; i >= 0; i -= 1) {
    const state = starReturnStates[i]!;
    state.elapsed += delta;
    const progress = Math.min(state.elapsed / STAR_RETURN_DURATION, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const offset = state.index * 3;

    starReturnTarget.set(
      starHomePositions[offset]!,
      starHomePositions[offset + 1]!,
      starHomePositions[offset + 2]!,
    );
    starReturnCurrent.lerpVectors(state.start, starReturnTarget, eased);
    setStarPosition(state.index, starReturnCurrent);

    if (progress >= 1) {
      setStarPosition(state.index, starReturnTarget);
      starReturnStates.splice(i, 1);
      refreshIdleStatus();
    }
  }

  if (isReturning && !isDragging) {
    returnProgress = Math.min(returnProgress + delta / RETURN_DURATION, 1);
    const easedProgress = returnProgress * returnProgress * (3 - 2 * returnProgress);

    solarSystem.position.lerpVectors(
      returnStartPosition,
      returnTargetPosition,
      easedProgress,
    );
    solarSystem.position.y += Math.sin(Math.PI * returnProgress) * RETURN_ARC_HEIGHT;

    if (returnProgress >= 1) {
      solarSystem.position.copy(returnTargetPosition);
      isReturning = false;
      refreshIdleStatus();
    }
  }

  // Apply tracked-object motion to the camera transition endpoints BEFORE
  // interpolating them. Applying it after lerp is lost on the next frame,
  // because lerp rewrites camera/target from the original static endpoints.
  if (isTrackingSelectedObject && selectedSearchObject) {
    selectedSearchObject.object.getWorldPosition(currentTrackedPosition);
    trackingMovement.subVectors(currentTrackedPosition, previousTrackedPosition);
    previousTrackedPosition.copy(currentTrackedPosition);

    if (cameraFocusTransition) {
      cameraFocusTransition.startPosition.add(trackingMovement);
      cameraFocusTransition.endPosition.add(trackingMovement);
      cameraFocusTransition.startTarget.add(trackingMovement);
      cameraFocusTransition.endTarget.add(trackingMovement);
    } else {
      camera.position.add(trackingMovement);
      controls.target.add(trackingMovement);
    }
  }

  if (cameraFocusTransition) {
    const transition = cameraFocusTransition;
    transition.elapsed = Math.min(transition.elapsed + delta, transition.duration);
    const progress = transition.elapsed / transition.duration;
    const eased = progress * progress * (3 - 2 * progress);

    camera.position.lerpVectors(transition.startPosition, transition.endPosition, eased);
    controls.target.lerpVectors(transition.startTarget, transition.endTarget, eased);

    if (progress >= 1) cameraFocusTransition = null;
  }

  controls.update();

  // Update planet mesh tessellation at a low cadence to avoid per-frame LOD work.
  if (frameCounter % 12 === 0) {
    lodUpdateCount += 1;
    nearestPlanetDistance = Number.POSITIVE_INFINITY;
    for (const entry of planetLodEntries) {
      entry.mesh.getWorldPosition(currentTrackedPosition);
      const distance = camera.position.distanceTo(currentTrackedPosition);
      nearestPlanetDistance = Math.min(nearestPlanetDistance, distance);
      const distanceLevel = distance < 18 ? 3 : distance < 55 ? 2 : distance < 145 ? 1 : 0;
      const nextLevel = Math.min(quality.maxPlanetLod, distanceLevel);
      if (nextLevel !== entry.level) {
        entry.mesh.geometry = entry.geometries[nextLevel]!;
        entry.level = nextLevel;
      }
    }
  }

  // Adaptive internal resolution responds to sustained GPU/CPU frame pressure.
  // Hysteresis and a cooldown prevent rapid quality oscillation.
  const now = performance.now();
  if (frameCounter > 90 && now - lastQualityAdjustment > 2500) {
    const previousScale = adaptiveRenderScale;
    if (smoothedFrameTime > 23 && adaptiveRenderScale > minimumRenderScale) {
      adaptiveRenderScale = Math.max(minimumRenderScale, adaptiveRenderScale - 0.05);
    } else if (smoothedFrameTime < 15 && adaptiveRenderScale < 1) {
      adaptiveRenderScale = Math.min(1, adaptiveRenderScale + 0.05);
    }
    if (adaptiveRenderScale !== previousScale) {
      const pixelRatio = basePixelRatio * adaptiveRenderScale;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);
      cinematicSpace?.resize(window.innerWidth, window.innerHeight, pixelRatio);
      lastQualityAdjustment = now;
    }
  }

  if (!objectInfoPanel.hidden) updateSelectedObjectTelemetry();
  if (cinematicSpace) {
    cinematicSpace.update(elapsedTime);
    cinematicSpace.render();
  } else {
    renderer.render(scene, camera);
  }
  if (!hasFatalAppError && appState && !appState.classList.contains("is-hidden")) {
    appState.classList.add("is-hidden");
  }
  scheduleAnimationFrame();
}

function onResize(): void {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const pixelRatio = basePixelRatio * adaptiveRenderScale;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  cinematicSpace?.resize(window.innerWidth, window.innerHeight, pixelRatio);
}

window.addEventListener("resize", onResize);

let hasFatalAppError = false;

function showAppError(message: string): void {
  hasFatalAppError = true;
  if (appState && appStateMessage) {
    appState.classList.remove("is-hidden");
    appState.classList.add("is-error");
    appStateMessage.textContent = message;
  }
  setStatus("RENDER ERROR");
}

window.addEventListener("error", (event) => {
  // Resource-load errors are tracked by the monitoring module. They should not
  // replace the whole application with a generic JavaScript runtime error.
  if (event.target instanceof HTMLScriptElement
    || event.target instanceof HTMLLinkElement
    || event.target instanceof HTMLImageElement
    || event.target instanceof HTMLSourceElement) return;
  showAppError("A rendering error occurred. Try refreshing the page.");
  console.error("Solar system runtime error:", event.error ?? event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  showAppError("An unexpected error occurred. Try refreshing the page.");
  console.error("Solar system unhandled rejection:", event.reason);
});
renderer.domElement.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  reportOperationalMessage(
    "The WebGL graphics context was lost.",
    "warning",
    { "failure.type": "webgl-context-lost" },
    {
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      devicePixelRatio: window.devicePixelRatio || 1,
    },
  );
  if (webglFallbackMessage) {
    webglFallbackMessage.textContent = "The browser lost the active WebGL 2 graphics context. The scene is paused while the browser attempts to restore it. If it does not recover, reload the application or try another browser or device.";
  }
  if (webglFallback) webglFallback.hidden = false;
  appRoot.classList.add("webgl-unavailable");
  showAppError("Graphics context lost. Waiting for the browser to restore the 3D renderer…");
});
renderer.domElement.addEventListener("webglcontextrestored", () => {
  // Three.js restores its WebGL state and re-uploads managed resources before
  // this listener runs. Resume the render loop only after restoration.
  clock.getDelta();
  reportOperationalMessage("The WebGL graphics context was restored.", "info", { "failure.type": "webgl-context-restored" });
  if (webglFallback) webglFallback.hidden = true;
  appRoot.classList.remove("webgl-unavailable");
  if (webglFallbackMessage) {
    webglFallbackMessage.textContent = "This browser could not create a WebGL 2 graphics context, which the interactive scene needs to render.";
  }
  hasFatalAppError = false;
  appState?.classList.remove("is-error");
  appState?.classList.add("is-hidden");
  refreshIdleStatus();
  scheduleAnimationFrame();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    clock.getDelta();
    scheduleAnimationFrame();
  }
});

scheduleAnimationFrame();
