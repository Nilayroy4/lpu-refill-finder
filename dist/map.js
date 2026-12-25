import { buildTrafficGeometries, createTrafficSystem, HELICOPTER_SCALE } from "./traffic.js";
import { sportsAreOpen, sportsPlayersAt } from "./sports.js";
import { buildLiveEnvironment, buildLocalFallbackWeather, CAMPUS_LOCATION, describeWeatherCode, fetchCampusWeather, syncWeatherClock } from "./weather.js";

const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// Adjustable density, speeds, colors, and collision-verified paths for campus people & cars.
export const TRAFFIC_CONFIG = {
  PEOPLE_COUNT: 34,
  PARKED_CAR_COUNT: 6,
  MOVING_CAR_COUNT: 3,
  personScale: 1.45,
  personSpeedRange: [3.8, 6.2],
  carSpeed: 13.5,
  personColors: [
    [0.24, 0.34, 0.48], // Slate navy
    [0.68, 0.34, 0.26], // Dusty terracotta
    [0.30, 0.42, 0.28], // Deep sage
    [0.46, 0.30, 0.40], // Muted plum
    [0.72, 0.52, 0.22], // Warm ochre
    [0.22, 0.24, 0.28], // Soft charcoal
    [0.24, 0.46, 0.48]  // Muted teal
  ],
  headColors: [
    [0.78, 0.62, 0.50],
    [0.64, 0.49, 0.39],
    [0.84, 0.71, 0.59]
  ],
  carColors: [
    [0.88, 0.89, 0.87], // Matte white
    [0.66, 0.69, 0.72], // Matte silver
    [0.32, 0.44, 0.58], // Slate blue
    [0.72, 0.30, 0.28], // Soft red
    [0.26, 0.28, 0.31]  // Dark grey
  ],
  parkedCarBays: [
    { x: 80.0, y: 6.05, z: -82.3, yaw: 0.0 },
    { x: 112.0, y: 6.05, z: -59.5, yaw: Math.PI },
    { x: 96.0, y: 6.05, z: -25.1, yaw: 0.0 },
    { x: 80.0, y: 6.05, z: -2.3, yaw: Math.PI },
    { x: 80.0, y: 6.05, z: 72.0, yaw: 0.0 },
    { x: 111.0, y: 6.05, z: 106.3, yaw: Math.PI },
    { x: 111.0, y: 6.05, z: 83.4, yaw: 0.0 }
  ],
  // Waypoint tuples: [x, y, z, pauseSeconds?, reverseSegment?]
  carRoutes: [
    {
      name: "North access road & East Parking North",
      points: [
        [-190, 5.65, -128.0],
        [18, 5.65, -128.0],
        [43, 5.65, -128.0],
        [132, 5.65, -128.0],
        [151, 5.65, -108.0],
        [151, 5.65, 37.8],
        [104.1, 5.65, 37.8],
        [104.1, 6.05, -36.6, 0.25],
        [112.0, 6.05, -36.6, 3.8, true],
        [104.1, 6.05, -36.6, 0.25],
        [104.1, 5.65, -96.0],
        [72.1, 5.65, -96.0],
        [72.1, 5.65, 37.8],
        [146.6, 5.65, 37.8],
        [146.6, 5.65, -106.0],
        [130.0, 5.65, -123.6],
        [43.0, 5.65, -123.6],
        [14.0, 5.65, -123.6],
        [-190, 5.65, -123.6]
      ]
    },
    {
      name: "Unimall road & East Parking South",
      points: [
        [51.0, 5.65, -198.0],
        [16.0, 5.65, -128.0],
        [43.0, 5.65, -128.0],
        [132.0, 5.65, -128.0],
        [151.0, 5.65, -106.0],
        [151.0, 5.65, 133.4],
        [71.0, 5.65, 133.4],
        [71.0, 6.05, 94.9, 0.25],
        [79.5, 6.05, 94.9, 4.2, true],
        [71.0, 6.05, 94.9, 0.25],
        [71.0, 5.65, 42.2],
        [146.6, 5.65, 42.2],
        [146.6, 5.65, -106.0],
        [130.0, 5.65, -123.6],
        [16.0, 5.65, -123.6],
        [55.0, 5.65, -196.0],
        [94.0, 5.65, -288.0],
        [90.0, 5.65, -290.0]
      ]
    },
    {
      name: "West-North campus access road & East Parking",
      points: [
        [-235.0, 5.65, -128.0],
        [18.0, 5.65, -128.0],
        [132.0, 5.65, -128.0],
        [151.0, 5.65, -106.0],
        [151.0, 5.65, 37.8],
        [88.1, 5.65, 37.8],
        [88.1, 6.05, -13.7, 0.25],
        [96.0, 6.05, -13.7, 3.2, true],
        [88.1, 6.05, -13.7, 0.25],
        [88.1, 5.65, 42.2],
        [146.6, 5.65, 42.2],
        [146.6, 5.65, -106.0],
        [130.0, 5.65, -123.6],
        [-235.0, 5.65, -123.6]
      ]
    }
  ],
  pedestrianPaths: [
    { weight: 6, points: [[-220, 6.02, -106], [14, 6.02, -106], [14, 6.02, -83], [-220, 6.02, -83]] },
    { weight: 6, points: [[-220, 6.02, -59], [8, 6.02, -59], [8, 6.02, -83], [-220, 6.02, -83]] },
    { weight: 5, points: [[-233, 5.65, -28.6], [14, 5.65, -28.6], [14, 5.65, -34.0], [-233, 5.65, -34.0]] },
    { weight: 4, points: [[-228, 5.72, 39.5], [0, 5.72, 39.5], [0, 5.72, 42.5], [-228, 5.72, 42.5]] },
    { weight: 5, points: [[-233.2, 5.65, -28.6], [-233.2, 5.65, 260.0], [-30.0, 5.65, 260.0], [-30.0, 5.65, 194.0], [-100.0, 5.65, 111.0], [-170.0, 5.65, 68.0], [-233.2, 5.65, 28.0]] },
    { weight: 4, points: [[-220, 5.65, -125.8], [15, 5.65, -125.8], [52, 5.65, -198.0], [15, 5.65, -125.8], [-159.6, 5.65, -125.8]] },
    { weight: 2, points: [[-159.6, 5.72, -142.0], [-88.2, 5.72, -142.0], [-88.2, 5.72, -255.0], [-159.6, 5.72, -255.0]] },
    { weight: 2, points: [[-21.6, 9.52, -189.0], [-21.6, 9.52, -141.0], [-21.6, 9.52, -165.3], [-44.0, 9.52, -165.3], [1.0, 9.52, -165.3], [-21.6, 9.52, -165.3]] }
  ]
};

export const sceneConfig = {
  presets: {
    day: {
      name: "Day",
      icon: "☀️",
      sunDir: [-0.560, 0.705, -0.434],
      sunColor: [1.28, 1.18, 0.98],
      skyLight: [0.54, 0.62, 0.70],
      groundBounce: [0.52, 0.48, 0.38],
      lightingParams: [0.75, 1.15, 0.14, 0.0],
      clearColor: [0.557, 0.682, 0.239, 1.0],
      viewportBg: "#8eae3d"
    },
    goldenHour: {
      name: "Sunset",
      icon: "🌇",
      sunDir: [-0.707, 0.380, -0.596],
      sunColor: [1.45, 0.95, 0.58],
      skyLight: [0.65, 0.48, 0.58],
      groundBounce: [0.58, 0.42, 0.26],
      lightingParams: [0.70, 1.25, 0.18, 0.30],
      clearColor: [0.62, 0.58, 0.26, 1.0],
      viewportBg: "#9e9442"
    },
    night: {
      name: "Night",
      icon: "🌙",
      sunDir: [-0.450, 0.780, -0.440],
      sunColor: [0.25, 0.32, 0.52],
      skyLight: [0.14, 0.18, 0.32],
      groundBounce: [0.08, 0.10, 0.16],
      lightingParams: [0.85, 0.45, 0.06, 1.0],
      clearColor: [0.08, 0.11, 0.18, 1.0],
      viewportBg: "#141c2c"
    }
  },
  activePreset: "live",
  camera: {
    initial: { x: -100, z: 55, angle: 0.55, tilt: 0.67, zoom: 2.1 },
    minZoom: 1.75,
    maxZoom: 5.5,
    minTilt: 0.40,
    maxTilt: Math.PI / 2
  },
  overview2d: {
    angle: 1.562070,
    originX: -720.7806,
    originZ: 807.2536,
    worldWidth: 1678.6885,
    worldHeight: 1162.2951,
    pixelWidth: 1024,
    pixelHeight: 709
  },
  quality: {
    desktopDprCap: 1.75,
    mobileDprCap: 1.25
  }
};

let latestWeather = buildLocalFallbackWeather();
sceneConfig.presets.live = buildLiveEnvironment(latestWeather, sceneConfig.presets);
let currentPreset = "live";
const previewActivityHours = {day: 9, goldenHour: 18, night: 20};

function activePresetConfig() {
  return sceneConfig.presets[currentPreset] || sceneConfig.presets.live || sceneConfig.presets.day;
}

function campusHour(now) {
  return new Date(now + CAMPUS_LOCATION.timezoneOffsetMinutes * 60_000).getUTCHours();
}

export function campusLampsOn(now = Date.now(), preset = "live") {
  if (preset === "night") return true;
  if (preset === "day" || preset === "goldenHour") return false;
  const localHour = campusHour(now);
  return localHour >= 18 || localHour < 6;
}

function campusActivityTime(now = Date.now()) {
  const previewHour = previewActivityHours[currentPreset];
  return previewHour === undefined ? now : now + (previewHour - campusHour(now)) * 3_600_000;
}

export function campusHelicopterIsOpen(now = Date.now()) {
  const hour = campusHour(now);
  return hour >= 6 && hour < 22;
}

function isRoamingQuietHours() {
  return !sportsAreOpen(campusActivityTime());
}

function sceneHelicopterIsOpen() {
  return campusHelicopterIsOpen(campusActivityTime());
}

function themeBackdrop() {
  const isDark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
  return isDark
    ? { clearColor: [0.067, 0.086, 0.133, 1.0], viewportBg: "#111622" }
    : { clearColor: [0.910, 0.937, 0.973, 1.0], viewportBg: "#e8eff8" };
}

function compute2dAtmosphere(p) {
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const night = clamp01(p.lightingParams?.[3] ?? 0);
  const rain = clamp01(p.rainIntensity ?? 0);
  const clouds = clamp01(p.cloudFactor ?? 0);
  const warmthRaw = (p.sunColor?.[0] ?? 1.28) - (p.sunColor?.[2] ?? 0.98) - 0.32;
  const warmSunset = clamp01(warmthRaw * 1.75) * (1 - night * 0.7);
  const overcast = clamp01(clouds * 0.55 + rain * 0.45) * (1 - night * 0.6);

  const brightness = 1 - night * 0.54 - warmSunset * 0.08 - overcast * 0.14;
  const contrast = 1.02 + night * 0.14 + warmSunset * 0.03;
  const saturate = 1.04 - night * 0.28 + warmSunset * 0.22 - overcast * 0.20;
  const sepia = clamp01(warmSunset * 0.28);
  const hue = warmSunset * -8 + night * 8;

  const nightW = night * 0.36;
  const sunW = warmSunset * 0.18;
  const cloudW = overcast * 0.20;
  const totalAlpha = clamp01(nightW + sunW + cloudW);
  let tint = "rgba(0, 0, 0, 0)";
  if (totalAlpha > 0.005) {
    const r = Math.round((12 * nightW + 255 * sunW + 145 * cloudW) / totalAlpha);
    const g = Math.round((22 * nightW + 138 * sunW + 165 * cloudW) / totalAlpha);
    const b = Math.round((54 * nightW + 52 * sunW + 185 * cloudW) / totalAlpha);
    tint = `rgba(${r}, ${g}, ${b}, ${totalAlpha.toFixed(3)})`;
  }

  return {
    filter: `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hue.toFixed(1)}deg)`,
    tint
  };
}

function shaderProgram(gl) {
  const program = gl.createProgram();
  const vertex = `attribute vec3 position, normal;
    attribute vec4 baked;
    attribute vec2 uv;
    attribute vec2 smokeParticle;
    uniform vec3 right, down, center, modelPos;
    uniform vec2 modelRot;
    uniform mediump vec3 depth;
    uniform vec2 ratio;
    uniform float offset;
    uniform mediump vec2 smokePass;
    varying mediump float smokeAlpha;
    varying vec2 tex;
    varying float bakedAo;
    varying vec3 surfaceNormal;
    varying float fragDepth;
    varying mediump vec3 worldPosition;
    void main() {
      vec3 rotPos = vec3(
        position.x * modelRot.x - position.z * modelRot.y,
        position.y,
        position.x * modelRot.y + position.z * modelRot.x
      ) + modelPos;
      vec3 p = rotPos - center;
      worldPosition = rotPos;
      tex = uv;
      bakedAo = baked.r;
      surfaceNormal = vec3(
        normal.x * modelRot.x - normal.z * modelRot.y,
        normal.y,
        normal.x * modelRot.y + normal.z * modelRot.x
      );
      fragDepth = dot(p, depth);
      gl_Position = vec4(dot(p, right) * ratio.x, offset - dot(p, down) * ratio.y, fragDepth / 2400., 1.);
      gl_PointSize = clamp(smokeParticle.x * smokePass.y, 1.0, 48.0);
      smokeAlpha = smokeParticle.y;
    }`;
  const fragment = `precision mediump float;
    uniform sampler2D image;
    uniform vec3 color;
    uniform vec3 sunDir;
    uniform vec3 sunColor;
    uniform vec3 skyLight;
    uniform vec3 groundBounce;
    uniform vec4 lightingParams;
    uniform vec4 weatherParams;
    uniform vec3 fogColor;
    uniform vec2 matParams;
    uniform vec4 monumentUplight;
    uniform mediump vec2 smokePass;
    varying mediump float smokeAlpha;
    uniform mediump vec3 depth;
    varying vec2 tex;
    varying float bakedAo;
    varying vec3 surfaceNormal;
    varying float fragDepth;
    varying mediump vec3 worldPosition;

    void main() {
      if (smokePass.x > 1.5) {
        float w = mix(0.28, 1.0, pow(tex.y, 0.7));
        float across = 1.0 - smoothstep(w * 0.24, w, abs(tex.x));
        float tail = smoothstep(0.0, 0.52, tex.y);
        float tip = smoothstep(1.0, 0.88, tex.y);
        float headBoost = 0.65 + 0.35 * smoothstep(0.50, 0.88, tex.y);
        float opacity = across * tail * tip * headBoost * smokeAlpha;
        if (opacity < 0.01) discard;
        gl_FragColor = vec4(color, opacity);
        return;
      }
      if (smokePass.x > 0.5) {
        float radius = length(gl_PointCoord - vec2(0.5)) * 2.0;
        float opacity = (1.0 - smoothstep(0.05, 1.0, radius)) * smokeAlpha;
        gl_FragColor = vec4(color, opacity);
        return;
      }
      if (matParams.y > 4.5) {
        float distanceFromCenter = length(tex * 2.0 - 1.0);
        float falloff = max(0.0, 1.0 - distanceFromCenter);
        gl_FragColor = vec4(1.0, 0.80, 0.46, matParams.x * falloff * falloff);
        return;
      }
      vec3 n = normalize(surfaceNormal);

      // Angled directional sun lighting without cast shadows
      float directSun = max(dot(n, sunDir), 0.0);

      // Atmospheric ambient skylight + ground bounce
      float hemi = 0.5 + 0.5 * n.y;
      vec3 ambientHemi = mix(groundBounce, skyLight, hemi);
      vec3 ambient = ambientHemi * 0.80;

      // Wall bounce fill for readable building volume
      float wall = max(0.0, 1.0 - abs(n.y));
      vec3 wallBounce = vec3(lightingParams.z * 1.0, lightingParams.z * 0.85, lightingParams.z * 0.6) * wall;

      // Surface illumination
      vec3 illumination = ambient * lightingParams.x + sunColor * directSun * lightingParams.y + wallBounce;
      if (monumentUplight.w > 0.0) {
        vec3 local = worldPosition - monumentUplight.xyz;
        vec3 towardFixture = vec3(9.0 * sign(n.x), 2.7, 4.5 * sign(n.z)) - local;
        float beam = max(0.0, dot(n, normalize(towardFixture + vec3(0.001))));
        float strength = (0.70 + 0.55 * beam) / (1.0 + 0.021 * max(0.0, local.y));
        illumination += vec3(1.0, 0.86, 0.68) * strength;
      }

      // Albedo from texture & material color (slightly dampened in rain)
      vec3 albedo = texture2D(image, tex).rgb * color * (1.0 - weatherParams.x * 0.14);
      vec3 linearColor = albedo * illumination;

      // Window / glossy / wet-rain specular glint
      float specPower = matParams.x;
      float specGain = 0.45;
      if (weatherParams.x > 0.05 && specPower <= 0.0 && n.y > 0.7) {
        specPower = 18.0;
        specGain = 0.22 * weatherParams.x;
      }
      if (specPower > 0.0) {
        vec3 v = normalize(depth);
        vec3 h = normalize(sunDir + v);
        float spec = pow(max(dot(n, h), 0.0), specPower);
        linearColor += sunColor * (spec * specGain);
      }

      // Campus lamp lenses follow the campus clock. Windows and vehicles follow the lighting mood.
      if (matParams.y > 3.5) {
        linearColor += vec3(2.0, 1.53, 0.85);
      } else if (matParams.y > 2.5) {
        linearColor += vec3(1.0, 0.16, 0.12) * (0.25 + 2.2 * lightingParams.w);
      } else if (matParams.y > 1.5) {
        linearColor += vec3(1.0, 0.96, 0.82) * (0.28 + 2.6 * lightingParams.w);
      } else if (matParams.y > 0.5) {
        vec3 windowGlow = vec3(1.0, 0.86, 0.52) * (1.3 * lightingParams.w);
        linearColor += windowGlow;
      }

      // Soft tone mapping preserving color saturation
      vec3 mapped = linearColor / (vec3(1.0) + linearColor * 0.18);

      // Gamma correction to sRGB
      vec3 finalColor = pow(mapped, vec3(1.0 / 2.0));

      // Subtle atmospheric mist / humidity haze across distance
      if (weatherParams.y > 0.01) {
        float distMix = clamp((fragDepth + 240.0) / 1400.0, 0.0, 1.0) * weatherParams.y * 0.55;
        finalColor = mix(finalColor, fogColor, distMix);
      }

      gl_FragColor = vec4(finalColor, 1.0);
    }`;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return program;
}

function materialColor(material) {
  const name = material.name || "";
  // Brick buildings - light warm terracotta brick
  if (name === "Reference orange running-bond brick" || (!material.pbrMetallicRoughness?.baseColorFactor && material.pbrMetallicRoughness?.baseColorTexture)) {
    return [1.18, 0.62, 0.34];
  }
  // Lawns - exact user calibrated swatch #8eae3d
  if (name === "Sage lawns") {
    return [0.245, 0.385, 0.050];
  }
  if (name === "Sports turf") {
    return [0.220, 0.350, 0.045];
  }
  // Rooftops - dark charcoal slate
  if (name === "Slate charcoal roofs") {
    return [0.12, 0.14, 0.18];
  }
  // Trees - lush miniature cypress pine canopy
  if (name === "Sculpted pine") {
    return [0.24, 0.46, 0.18];
  }
  // Tree trunks - rich bark wood
  if (name === "Warm wood") {
    return [0.38, 0.26, 0.16];
  }
  // Roads - smooth modern dark asphalt
  if (name === "New parking asphalt") {
    return [0.18, 0.19, 0.20];
  }
  // Parking lot surface
  if (name === "Parking surface") {
    return [0.36, 0.38, 0.36];
  }
  // Road & parking lines, sports court markings - crisp ivory white
  if (name === "Parking and field markings" || name === "Parking bay paint") {
    return [0.94, 0.94, 0.88];
  }
  // Pedestrian walkways, plazas & stone crossings - warm limestone pavers
  if (name === "Warm limestone paths" || name === "Park paving" || name === "Garden path stone") {
    return [0.86, 0.82, 0.72];
  }
  // Architectural plinth, base and trim
  if (name === "Warm limestone architectural trim" || name === "Ivory ceramic base") {
    return [0.86, 0.84, 0.76];
  }
  // Inset window glazing
  if (name === "Inset blue green glazing") {
    return [0.26, 0.46, 0.54];
  }
  // Sports grounds (cricket pitch / sandy field)
  if (name === "Playing field sand") {
    return [0.72, 0.62, 0.42];
  }
  return material.pbrMetallicRoughness?.baseColorFactor?.slice(0, 3) || [1, 1, 1];
}

function displayColor(base, light, normal, presetKey = currentPreset, matParams = [0, 0], uplight = 0) {
  const p = sceneConfig.presets[presetKey] || sceneConfig.presets.day;
  const directSun = Math.max(0, normal[0] * p.sunDir[0] + normal[1] * p.sunDir[1] + normal[2] * p.sunDir[2]);
  const hemi = 0.5 + 0.5 * normal[1];
  const ambient = p.groundBounce.map((l, i) => (l + (p.skyLight[i] - l) * hemi) * 0.80);
  const wall = Math.max(0, 1.0 - Math.abs(normal[1]));
  const wallBounce = [p.lightingParams[2]*1.0, p.lightingParams[2]*0.85, p.lightingParams[2]*0.6].map(v => v * wall);

  return base.map((value, i) => {
    const illum = ambient[i] * p.lightingParams[0] + p.sunColor[i] * directSun * p.lightingParams[1] + wallBounce[i]
      + [1.0, 0.86, 0.68][i] * uplight;
    let linear = value * illum;
    if (matParams[1] > 3.5) {
      linear += [2.0, 1.53, 0.85][i];
    } else if (matParams[1] > 0.5) {
      linear += [1.0, 0.86, 0.52][i] * 1.3 * p.lightingParams[3];
    }
    const mapped = linear / (1.0 + linear * 0.18);
    return Math.round(255 * Math.max(0, Math.min(1, Math.pow(mapped, 1 / 2.0))));
  });
}

function transformRows(values, node, direction = false) {
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  const [qx, qy, qz, qw] = node.rotation || [0, 0, 0, 1];
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  const result = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 3) {
    const x = values[i] * (direction ? 1 / sx : sx);
    const y = values[i + 1] * (direction ? 1 / sy : sy);
    const z = values[i + 2] * (direction ? 1 / sz : sz);
    const dx = 2 * (qy * z - qz * y);
    const dy = 2 * (qz * x - qx * z);
    const dz = 2 * (qx * y - qy * x);
    const rx = x + qw * dx + qy * dz - qz * dy;
    const ry = y + qw * dy + qz * dx - qx * dz;
    const rz = z + qw * dz + qx * dy - qy * dx;
    const norm = direction ? Math.hypot(rx, ry, rz) || 1 : 1;
    result.set(direction ? [rx / norm, ry / norm, rz / norm] : [rx + tx, ry + ty, rz + tz], i);
  }
  return result;
}

const TRACTOR_SPEED_MULTIPLIER = 1.5;

export function tractorLaneOffset(route, frameSeconds) {
  const [x, z, period, phase] = route;
  // Ease to a stop, then back up along the same narrow lane.
  const progress = Math.sin(Math.PI * 2 * (frameSeconds * TRACTOR_SPEED_MULTIPLIER / period + phase));
  return [x * progress, z * progress];
}

async function loadRenderer(canvas, invalidate) {
  const response = await fetch("./maps/LPU-Brick-Campus-lit.glb.gz?v=moving-field-tractors");
  if (!response.ok) throw new Error("Campus model could not be loaded");
  const file = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const header = new DataView(file);
  if (header.getUint32(0, true) !== 0x46546c67) throw new Error("Invalid campus model");
  const jsonLength = header.getUint32(12, true);
  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength)));
  const binary = 28 + jsonLength;
  function readAccessor(index) {
    const entry = model.accessors[index];
    const view = model.bufferViews[entry.bufferView];
    const type = {5121: Uint8Array, 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array}[entry.componentType];
    const size = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4}[entry.type];
    if (!type || !size || (view.byteStride && view.byteStride !== size * type.BYTES_PER_ELEMENT)) {
      throw new Error("Unsupported vertex layout in campus model");
    }
    const values = new type(file, binary + (view.byteOffset || 0) + (entry.byteOffset || 0), entry.count * size);
    return entry.normalized ? Float32Array.from(values, value => value / (entry.componentType === 5121 ? 255 : 65535)) : values;
  }
  const gl = canvas.getContext("webgl", {antialias:true, alpha:false, powerPreference:"high-performance"});
  if (!gl) return loadCanvasRenderer(canvas, model, readAccessor, invalidate);
  const program = shaderProgram(gl);
  const attrs = Object.fromEntries(["position", "normal", "uv", "baked", "smokeParticle"].map(name => [name, gl.getAttribLocation(program, name)]));
  const uniforms = Object.fromEntries([
    "right", "down", "depth", "center", "ratio", "color", "offset",
    "modelPos", "modelRot", "smokePass",
    "sunDir", "sunColor", "skyLight", "groundBounce", "lightingParams", "weatherParams", "fogColor", "matParams", "monumentUplight"
  ].map(name => [name, gl.getUniformLocation(program, name)]));
  function texture(bitmap) {
    const id = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, id);
    if (bitmap) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      const powerOfTwo = (size) => (size & (size - 1)) === 0;
      if (powerOfTwo(bitmap.width) && powerOfTwo(bitmap.height)) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return id;
  }
  const white = texture();
  const textures = await Promise.all((model.images || []).map(async entry => {
    const view = model.bufferViews[entry.bufferView];
    const bytes = new Uint8Array(file, binary + (view.byteOffset || 0), view.byteLength);
    const blob = new Blob([bytes], {type: entry.mimeType});
    const url = URL.createObjectURL(blob);
    try {
      const bitmap = new Image();
      bitmap.src = url;
      await bitmap.decode();
      return texture(bitmap);
    } finally {
      URL.revokeObjectURL(url);
    }
  }));
  function buffer(data, kind = gl.ARRAY_BUFFER) {
    const id = gl.createBuffer();
    gl.bindBuffer(kind, id);
    gl.bufferData(kind, data, gl.STATIC_DRAW);
    return id;
  }
  const shapes = [];
  const lightPools = [];
  const tractors = new Map();
  for (const node of model.nodes) {
    if (node.mesh == null) continue;
    if (node.name?.toLowerCase().includes("miniature parked car")) continue;
    for (const primitive of model.meshes[node.mesh].primitives) {
      const a = primitive.attributes;
      const positions = transformRows(readAccessor(a.POSITION), node);
      const normals = transformRows(readAccessor(a.NORMAL), node, true);
      const indices = readAccessor(primitive.indices);
      const use32 = indices instanceof Uint32Array;
      if (use32 && !gl.getExtension("OES_element_index_uint")) throw new Error("Unsupported model indices");
      const material = model.materials[primitive.material];
      const surface = material.pbrMetallicRoughness;
      const source = model.textures?.[surface.baseColorTexture?.index]?.source;
      const matName = material.name || "";
      const isLampLens = matName === "Campus lamp lens";
      const isLightPool = matName === "Campus lamp light pool";
      const poolOpacity = primitive.extras?.lightPoolOpacity ?? .60;
      const isWindow = matName === "Inset blue green glazing" || node.name?.toLowerCase().includes("window");
      const isCar = node.name?.toLowerCase().includes("car");
      const isGlossy = isCar || matName === "Ivory ceramic base";
      let tint = materialColor(material);
      if (isCar) {
        const carColors = [
          [0.92, 0.92, 0.94], // Arctic White
          [0.18, 0.20, 0.24], // Midnight Black
          [0.82, 0.24, 0.20], // Crimson Red
          [0.24, 0.42, 0.72], // Royal Blue
          [0.68, 0.70, 0.74], // Metallic Silver
          [0.85, 0.78, 0.42]  // Warm Amber
        ];
        const carIdx = parseInt((node.name.match(/\d+/) || [shapes.length])[0], 10) || shapes.length;
        tint = carColors[carIdx % carColors.length];
      }
      const bakedAttr = a.COLOR_1 ?? a.COLOR_0;
      const shape = {
        buffers: {baked: bakedAttr == null ? null : buffer(readAccessor(bakedAttr)), position: buffer(positions), normal: buffer(normals), uv: a.TEXCOORD_0 == null ? null : buffer(readAccessor(a.TEXCOORD_0))},
        indices: buffer(indices, gl.ELEMENT_ARRAY_BUFFER),
        count: indices.length,
        type: use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
        texture: textures[source] || white,
        tint,
        isLampLens,
        uplightOrigin: node.extras?.uplightOrigin,
        matParams: isLightPool ? [poolOpacity, 5.0]
          : [isWindow ? 28.0 : isGlossy ? 16.0 : 0.0, isWindow ? 1.0 : 0.0]
      };
      const route = node.extras?.tractorRoute;
      if (route) {
        if (!tractors.has(route)) tractors.set(route, []);
        tractors.get(route).push(shape);
      } else {
        (isLightPool ? lightPools : shapes).push(shape);
      }
    }
  }
  const trafficGeos = buildTrafficGeometries(TRAFFIC_CONFIG.personScale);
  const trafficMeshes = Object.fromEntries(
    Object.entries(trafficGeos).map(([key, geo]) => [
      key,
      {
        position: buffer(geo.positions),
        normal: buffer(geo.normals),
        indices: buffer(geo.indices, gl.ELEMENT_ARRAY_BUFFER),
        count: geo.indices.length
      }
    ])
  );
  const trafficSystem = createTrafficSystem(TRAFFIC_CONFIG);

  // Tapered, world-locked rain streaks bounded to campus diorama footprint.
  const RAIN_ISLAND = { minX: -745, maxX: 585, minZ: -845, maxZ: 845, edgeFade: 60 };
  const RAIN_OVERVIEW_COUNT = 920;
  const RAIN_DETAIL_COUNT = 340;
  const RAIN_DETAIL_TILE = 960;
  const RAIN_MAX_DROPS = RAIN_OVERVIEW_COUNT + RAIN_DETAIL_COUNT;
  const RAIN_STRIDE_FLOATS = 7; // x, y, z, uAcross, vAlong, pointDummy, alpha
  const fract = (v) => v - Math.floor(v);
  const makeRainSeeds = (count, spanX, spanZ, offX, offZ, seedShift) =>
    Array.from({ length: count }, (_, i) => {
      const k = i + 1 + seedShift;
      return {
        wx: offX + fract(0.5 + k * 0.7548776662466927) * spanX,
        wz: offZ + fract(0.5 + k * 0.5698402909980532) * spanZ,
        phase: fract(0.37 + k * 0.6180339887498949),
        speedMul: 0.84 + (i % 7) * 0.055,
        lenMul: 0.84 + (i % 5) * 0.09,
        alphaMul: 0.74 + (i % 4) * 0.085,
        ceiling: 64 + (i % 6) * 4.5
      };
    });
  const rainOverviewSeeds = makeRainSeeds(
    RAIN_OVERVIEW_COUNT,
    RAIN_ISLAND.maxX - RAIN_ISLAND.minX,
    RAIN_ISLAND.maxZ - RAIN_ISLAND.minZ,
    RAIN_ISLAND.minX,
    RAIN_ISLAND.minZ,
    0
  );
  const rainDetailSeeds = makeRainSeeds(RAIN_DETAIL_COUNT, RAIN_DETAIL_TILE, RAIN_DETAIL_TILE, 0, 0, 1000);
  const rainVerts = new Float32Array(RAIN_MAX_DROPS * 4 * RAIN_STRIDE_FLOATS);
  const rainBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, rainBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, rainVerts.byteLength, gl.DYNAMIC_DRAW);
  const rainIndices = new Uint16Array(RAIN_MAX_DROPS * 6);
  for (let i = 0; i < RAIN_MAX_DROPS; i++) {
    const v = i * 4;
    const j = i * 6;
    rainIndices[j] = v;
    rainIndices[j + 1] = v + 1;
    rainIndices[j + 2] = v + 2;
    rainIndices[j + 3] = v;
    rainIndices[j + 4] = v + 2;
    rainIndices[j + 5] = v + 3;
  }
  const rainIndexBuffer = buffer(rainIndices, gl.ELEMENT_ARRAY_BUFFER);
  let rainPhase = 0;
  const smokeSources = model.nodes.flatMap(node => node.extras?.cookingSmokeSources ?? []);
  const puffsPerStall = 8;
  const smokeVertices = new Float32Array(smokeSources.length * puffsPerStall * 5);
  const smokeBuffer = smokeSources.length ? gl.createBuffer() : null;
  let smokePhase = 0;

  addEventListener("pagehide", event => {
    if (event.persisted) return;
    for (const shape of shapes) {
      for (const id of Object.values(shape.buffers)) if (id) gl.deleteBuffer(id);
      gl.deleteBuffer(shape.indices);
    }
    for (const mesh of Object.values(trafficMeshes)) {
      gl.deleteBuffer(mesh.position);
      gl.deleteBuffer(mesh.normal);
      gl.deleteBuffer(mesh.indices);
    }
    gl.deleteBuffer(rainBuffer);
    gl.deleteBuffer(rainIndexBuffer);
    if (smokeBuffer) gl.deleteBuffer(smokeBuffer);
    for (const id of [white,...textures]) gl.deleteTexture(id);
    gl.deleteProgram(program);
  }, {once:true});
  gl.enable(gl.DEPTH_TEST);

  function bindTrafficMesh(mesh) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.position);
    gl.enableVertexAttribArray(attrs.position);
    gl.vertexAttribPointer(attrs.position, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normal);
    gl.enableVertexAttribArray(attrs.normal);
    gl.vertexAttribPointer(attrs.normal, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
  }

  function drawTraffic(p, camera, sportsTime) {
    const showRoaming = !isRoamingQuietHours();
    const people = showRoaming ? [...trafficSystem.people] : [];
    if (sportsTime !== null) {
      const {width, height, scale, right, down, center, anchor} = camera;
      for (const player of sportsPlayersAt(sportsTime, reducedMotion.matches)) {
        const {x, y, z} = player.follower;
        const dx = x - center[0], dz = z - center[2];
        const sx = width / 2 + (dx * right[0] + dz * right[2]) * scale;
        const sy = anchor + (dx * down[0] + y * down[1] + dz * down[2]) * scale;
        const margin = Math.max(8, 6 * scale);
        if (sx > -margin && sy > -margin && sx < width + margin && sy < height + margin) people.push(player);
      }
    }
    const activeMovingCars = showRoaming ? trafficSystem.movingCars : [];
    const allCars = [...trafficSystem.parkedCars, ...activeMovingCars.map(c => ({
      x: c.follower.x,
      y: c.follower.y,
      z: c.follower.z,
      cosYaw: c.follower.cosYaw,
      sinYaw: c.follower.sinYaw,
      color: c.color
    }))];
    if (attrs.uv >= 0) {
      gl.disableVertexAttribArray(attrs.uv);
      gl.vertexAttrib2f(attrs.uv, 0, 0);
    }
    if (attrs.baked >= 0) {
      gl.disableVertexAttribArray(attrs.baked);
      gl.vertexAttrib4f(attrs.baked, 0.85, 0.85, 0.85, 1);
    }
    gl.bindTexture(gl.TEXTURE_2D, white);
    const shadowTint = p.lightingParams[3] > 0.5 ? [0.08, 0.10, 0.14] : [0.22, 0.28, 0.14];

    if (people.length) {
      // People shadows (grounded without vertical bob)
      bindTrafficMesh(trafficMeshes.personShadow);
      gl.uniform2f(uniforms.matParams, 0.0, 0.0);
      gl.uniform3fv(uniforms.color, shadowTint);
      for (const person of people) {
        const f = person.follower;
        gl.uniform3f(uniforms.modelPos, f.x, f.y, f.z);
        gl.uniform2f(uniforms.modelRot, f.cosYaw, f.sinYaw);
        gl.drawElements(gl.TRIANGLES, trafficMeshes.personShadow.count, gl.UNSIGNED_SHORT, 0);
      }

      // People bodies
      bindTrafficMesh(trafficMeshes.personBody);
      for (const person of people) {
        const f = person.follower;
        const bob = Math.abs(Math.sin(person.bobPhase)) * 0.24;
        gl.uniform3f(uniforms.modelPos, f.x, f.y + bob, f.z);
        gl.uniform2f(uniforms.modelRot, f.cosYaw, f.sinYaw);
        gl.uniform3fv(uniforms.color, person.color);
        gl.drawElements(gl.TRIANGLES, trafficMeshes.personBody.count, gl.UNSIGNED_SHORT, 0);
      }

      // People heads
      bindTrafficMesh(trafficMeshes.personHead);
      for (const person of people) {
        const f = person.follower;
        const bob = Math.abs(Math.sin(person.bobPhase)) * 0.24;
        gl.uniform3f(uniforms.modelPos, f.x, f.y + bob, f.z);
        gl.uniform2f(uniforms.modelRot, f.cosYaw, f.sinYaw);
        gl.uniform3fv(uniforms.color, person.headColor);
        gl.drawElements(gl.TRIANGLES, trafficMeshes.personHead.count, gl.UNSIGNED_SHORT, 0);
      }
    }

    if (!allCars.length) return;

    // Car ground shadows
    bindTrafficMesh(trafficMeshes.carShadow);
    gl.uniform2f(uniforms.matParams, 0.0, 0.0);
    gl.uniform3fv(uniforms.color, shadowTint);
    for (const car of allCars) {
      gl.uniform3f(uniforms.modelPos, car.x, car.y, car.z);
      gl.uniform2f(uniforms.modelRot, car.cosYaw, car.sinYaw);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.carShadow.count, gl.UNSIGNED_SHORT, 0);
    }

    // Car dark matte wheels
    bindTrafficMesh(trafficMeshes.carWheels);
    gl.uniform3f(uniforms.color, 0.14, 0.15, 0.17);
    for (const car of allCars) {
      gl.uniform3f(uniforms.modelPos, car.x, car.y, car.z);
      gl.uniform2f(uniforms.modelRot, car.cosYaw, car.sinYaw);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.carWheels.count, gl.UNSIGNED_SHORT, 0);
    }

    // Car painted bodies
    bindTrafficMesh(trafficMeshes.carBody);
    gl.uniform2f(uniforms.matParams, 6.0, 0.0);
    for (const car of allCars) {
      gl.uniform3f(uniforms.modelPos, car.x, car.y, car.z);
      gl.uniform2f(uniforms.modelRot, car.cosYaw, car.sinYaw);
      gl.uniform3fv(uniforms.color, car.color);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.carBody.count, gl.UNSIGNED_SHORT, 0);
    }

    // Car cabins / glazing
    bindTrafficMesh(trafficMeshes.carCabin);
    gl.uniform2f(uniforms.matParams, 16.0, 0.0);
    gl.uniform3f(uniforms.color, 0.22, 0.30, 0.38);
    for (const car of allCars) {
      gl.uniform3f(uniforms.modelPos, car.x, car.y, car.z);
      gl.uniform2f(uniforms.modelRot, car.cosYaw, car.sinYaw);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.carCabin.count, gl.UNSIGNED_SHORT, 0);
    }

    // Car headlights (emissive in sunset/night)
    bindTrafficMesh(trafficMeshes.carHeadlights);
    gl.uniform2f(uniforms.matParams, 0.0, 2.0);
    gl.uniform3f(uniforms.color, 0.96, 0.94, 0.82);
    for (const car of allCars) {
      gl.uniform3f(uniforms.modelPos, car.x, car.y, car.z);
      gl.uniform2f(uniforms.modelRot, car.cosYaw, car.sinYaw);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.carHeadlights.count, gl.UNSIGNED_SHORT, 0);
    }

    // Car taillights (emissive in sunset/night)
    bindTrafficMesh(trafficMeshes.carTaillights);
    gl.uniform2f(uniforms.matParams, 0.0, 3.0);
    gl.uniform3f(uniforms.color, 0.78, 0.16, 0.14);
    for (const car of allCars) {
      gl.uniform3f(uniforms.modelPos, car.x, car.y, car.z);
      gl.uniform2f(uniforms.modelRot, car.cosYaw, car.sinYaw);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.carTaillights.count, gl.UNSIGNED_SHORT, 0);
    }

    drawHelicopter(p, shadowTint);
  }

  function drawHelicopter(p, shadowTint) {
    if (!sceneHelicopterIsOpen()) return;
    const h = trafficSystem.helicopter;
    if (!h || !h.visible) return;

    // Ground shadow directly over helipad when near pad landing/takeoff
    const distFromPad = Math.hypot(h.x - h.padX, h.z - h.padZ);
    const altAbovePad = Math.max(0, h.y - h.padY);
    if (distFromPad < 14.0 && altAbovePad < 22.0) {
      bindTrafficMesh(trafficMeshes.heliShadow);
      gl.uniform2f(uniforms.matParams, 0.0, 0.0);
      gl.uniform3fv(uniforms.color, shadowTint);
      gl.uniform3f(uniforms.modelPos, h.x, h.padY + 0.02, h.z);
      gl.uniform2f(uniforms.modelRot, h.cosYaw, h.sinYaw);
      gl.drawElements(gl.TRIANGLES, trafficMeshes.heliShadow.count, gl.UNSIGNED_SHORT, 0);
    }

    const mastOffset = -0.35 * HELICOPTER_SCALE;
    const mastX = h.x + mastOffset * h.cosYaw;
    const mastZ = h.z + mastOffset * h.sinYaw;

    // Skids & tail rotor assembly
    bindTrafficMesh(trafficMeshes.heliSkids);
    gl.uniform2f(uniforms.matParams, 0.0, 0.0);
    gl.uniform3f(uniforms.color, 0.16, 0.18, 0.21);
    gl.uniform3f(uniforms.modelPos, h.x, h.y, h.z);
    gl.uniform2f(uniforms.modelRot, h.cosYaw, h.sinYaw);
    gl.drawElements(gl.TRIANGLES, trafficMeshes.heliSkids.count, gl.UNSIGNED_SHORT, 0);

    // Painted fuselage (LPU crisp white & slate accent livery)
    bindTrafficMesh(trafficMeshes.heliBody);
    gl.uniform2f(uniforms.matParams, 6.0, 0.0);
    gl.uniform3f(uniforms.color, 0.88, 0.90, 0.93);
    gl.uniform3f(uniforms.modelPos, h.x, h.y, h.z);
    gl.uniform2f(uniforms.modelRot, h.cosYaw, h.sinYaw);
    gl.drawElements(gl.TRIANGLES, trafficMeshes.heliBody.count, gl.UNSIGNED_SHORT, 0);

    // Cockpit canopy glazing
    bindTrafficMesh(trafficMeshes.heliCabin);
    gl.uniform2f(uniforms.matParams, 18.0, 0.0);
    gl.uniform3f(uniforms.color, 0.15, 0.24, 0.34);
    gl.uniform3f(uniforms.modelPos, h.x, h.y, h.z);
    gl.uniform2f(uniforms.modelRot, h.cosYaw, h.sinYaw);
    gl.drawElements(gl.TRIANGLES, trafficMeshes.heliCabin.count, gl.UNSIGNED_SHORT, 0);

    // Spinning main rotor centered on the scaled rotor mast.
    bindTrafficMesh(trafficMeshes.heliMainRotor);
    gl.uniform2f(uniforms.matParams, 0.0, 0.0);
    gl.uniform3f(uniforms.color, 0.18, 0.20, 0.24);
    gl.uniform3f(uniforms.modelPos, mastX, h.y + 4.18 * HELICOPTER_SCALE, mastZ);
    gl.uniform2f(uniforms.modelRot, h.rotorCos, h.rotorSin);
    gl.drawElements(gl.TRIANGLES, trafficMeshes.heliMainRotor.count, gl.UNSIGNED_SHORT, 0);

    // Nose searchlight (emissive in sunset/night)
    bindTrafficMesh(trafficMeshes.heliLights);
    gl.uniform2f(uniforms.matParams, 0.0, 2.0);
    gl.uniform3f(uniforms.color, 0.98, 0.96, 0.85);
    gl.uniform3f(uniforms.modelPos, h.x, h.y, h.z);
    gl.uniform2f(uniforms.modelRot, h.cosYaw, h.sinYaw);
    gl.drawElements(gl.TRIANGLES, trafficMeshes.heliLights.count, gl.UNSIGNED_SHORT, 0);

    // Tail anti-collision beacon (emissive red in sunset/night)
    bindTrafficMesh(trafficMeshes.heliTailBeacon);
    gl.uniform2f(uniforms.matParams, 0.0, 3.0);
    gl.uniform3f(uniforms.color, 0.92, 0.18, 0.16);
    gl.uniform3f(uniforms.modelPos, h.x, h.y, h.z);
    gl.uniform2f(uniforms.modelRot, h.cosYaw, h.sinYaw);
    gl.drawElements(gl.TRIANGLES, trafficMeshes.heliTailBeacon.count, gl.UNSIGNED_SHORT, 0);
  }

  function drawRain(p, camera) {
    const intensity = p.rainIntensity || 0;
    if (intensity <= 0.05) return;
    const { width, height, scale, right, down, center, anchor } = camera;
    const [cx, , cz] = center;
    const safeScale = Math.max(0.32, scale);
    const windSlope = Math.min(0.20, 0.045 + (p.windSpeed || 6) * 0.0065);
    const windX = windSlope * 0.92;
    const windZ = windSlope * 0.38;

    // Screen-perpendicular streak axis so streaks keep crisp uniform width at any orbit/tilt.
    const svx = windX * right[0] + windZ * right[2];
    const svy = windX * down[0] - down[1] + windZ * down[2];
    const svLen = Math.hypot(svx, svy);
    let perpX = right[0], perpY = right[1], perpZ = right[2];
    if (svLen > 0.001) {
      const px = -svy / svLen;
      const py = svx / svLen;
      perpX = px * right[0] + py * down[0];
      perpY = py * down[1];
      perpZ = px * right[2] + py * down[2];
    }

    const halfWidthWorld = (1.25 + intensity * 0.30) / safeScale;
    const ox = perpX * halfWidthWorld;
    const oy = perpY * halfWidthWorld;
    const oz = perpZ * halfWidthWorld;
    const baseLen = Math.max(13, Math.min(48, (20 + intensity * 17) / safeScale));
    const baseSpeed = 48 + intensity * 46;
    const baseAlpha = 0.44 + intensity * 0.24;
    const groundY = 4.2;
    const halfW = width * 0.5 + 80;
    const topMargin = -80;
    const botMargin = height + 80;

    let dropCount = 0;
    const appendDrop = (rx, rz, seed, weight) => {
      if (dropCount >= RAIN_MAX_DROPS) return;
      const edgeX = Math.min(rx - RAIN_ISLAND.minX, RAIN_ISLAND.maxX - rx);
      const edgeZ = Math.min(rz - RAIN_ISLAND.minZ, RAIN_ISLAND.maxZ - rz);
      const islandEdge = Math.min(edgeX, edgeZ);
      if (islandEdge <= 0) return;

      const lenY = baseLen * seed.lenMul;
      const span = (seed.ceiling - groundY) + lenY;
      const traveled = (rainPhase * baseSpeed * seed.speedMul + seed.phase * span) % span;
      const yTop = seed.ceiling - traveled;
      const yBot = yTop - lenY;
      const topFade = Math.min(1, traveled / 14);
      const botFade = Math.min(1, Math.max(0, (yTop - (groundY - 1.0)) / (lenY * 0.72)));
      const islandFade = Math.min(1, islandEdge / RAIN_ISLAND.edgeFade);
      const alpha = baseAlpha * seed.alphaMul * topFade * botFade * islandFade * weight;
      if (alpha < 0.015) return;

      const dxTop = windX * lenY;
      const dzTop = windZ * lenY;
      const yMid = (yTop + yBot) * 0.5;
      const relX = rx - cx;
      const relZ = rz - cz;
      const sx = (relX * right[0] + relZ * right[2]) * scale;
      if (Math.abs(sx) > halfW) return;
      const sy = anchor + (relX * down[0] + yMid * down[1] + relZ * down[2]) * scale;
      if (sy < topMargin || sy > botMargin) return;

      const topX = rx + dxTop;
      const topZ = rz + dzTop;
      let b = dropCount * 4 * RAIN_STRIDE_FLOATS;
      // 0: top-left
      rainVerts[b++] = topX - ox; rainVerts[b++] = yTop - oy; rainVerts[b++] = topZ - oz;
      rainVerts[b++] = -1; rainVerts[b++] = 0; rainVerts[b++] = 1; rainVerts[b++] = alpha;
      // 1: top-right
      rainVerts[b++] = topX + ox; rainVerts[b++] = yTop + oy; rainVerts[b++] = topZ + oz;
      rainVerts[b++] = 1; rainVerts[b++] = 0; rainVerts[b++] = 1; rainVerts[b++] = alpha;
      // 2: bot-right
      rainVerts[b++] = rx + ox; rainVerts[b++] = yBot + oy; rainVerts[b++] = rz + oz;
      rainVerts[b++] = 1; rainVerts[b++] = 1; rainVerts[b++] = 1; rainVerts[b++] = alpha;
      // 3: bot-left
      rainVerts[b++] = rx - ox; rainVerts[b++] = yBot - oy; rainVerts[b++] = rz - oz;
      rainVerts[b++] = -1; rainVerts[b++] = 1; rainVerts[b++] = 1; rainVerts[b++] = alpha;
      dropCount++;
    };

    const overviewLimit = Math.max(320, Math.round(RAIN_OVERVIEW_COUNT * Math.min(1, 0.36 + intensity * 0.68)));
    for (let i = 0; i < overviewLimit; i++) {
      const s = rainOverviewSeeds[i];
      appendDrop(s.wx, s.wz, s, 1);
    }

    const detailWeight = Math.max(0, Math.min(1, (scale - 0.65) / 0.65));
    const detailLimit = Math.round(RAIN_DETAIL_COUNT * Math.min(1, 0.36 + intensity * 0.68));
    if (detailWeight > 0.05) {
      const halfT = RAIN_DETAIL_TILE * 0.5;
      const originX = cx - halfT;
      const originZ = cz - halfT;
      for (let i = 0; i < detailLimit; i++) {
        const s = rainDetailSeeds[i];
        const rx = originX + ((((s.wx - originX) % RAIN_DETAIL_TILE) + RAIN_DETAIL_TILE) % RAIN_DETAIL_TILE);
        const rz = originZ + ((((s.wz - originZ) % RAIN_DETAIL_TILE) + RAIN_DETAIL_TILE) % RAIN_DETAIL_TILE);
        appendDrop(rx, rz, s, detailWeight);
      }
    }

    if (!dropCount) return;
    const byteStride = RAIN_STRIDE_FLOATS * 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, rainBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, rainVerts.subarray(0, dropCount * 4 * RAIN_STRIDE_FLOATS));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rainIndexBuffer);
    gl.enableVertexAttribArray(attrs.position);
    gl.vertexAttribPointer(attrs.position, 3, gl.FLOAT, false, byteStride, 0);
    gl.enableVertexAttribArray(attrs.uv);
    gl.vertexAttribPointer(attrs.uv, 2, gl.FLOAT, false, byteStride, 12);
    gl.enableVertexAttribArray(attrs.smokeParticle);
    gl.vertexAttribPointer(attrs.smokeParticle, 2, gl.FLOAT, false, byteStride, 20);
    gl.disableVertexAttribArray(attrs.normal);
    gl.vertexAttrib3f(attrs.normal, 0, 1, 0);
    gl.disableVertexAttribArray(attrs.baked);
    gl.vertexAttrib4f(attrs.baked, 1, 1, 1, 1);
    gl.bindTexture(gl.TEXTURE_2D, white);
    gl.uniform3f(uniforms.modelPos, 0, 0, 0);
    gl.uniform2f(uniforms.modelRot, 1, 0);
    gl.uniform2f(uniforms.matParams, 0.0, 0.0);
    gl.uniform2f(uniforms.smokePass, 2.0, 1.0);

    const night = Math.max(0, Math.min(1, p.lightingParams?.[3] ?? 0));
    const isDarkTheme = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
    const dayR = isDarkTheme ? 0.82 : 0.70, dayG = isDarkTheme ? 0.89 : 0.82, dayB = isDarkTheme ? 0.99 : 0.96;
    gl.uniform3f(
      uniforms.color,
      dayR + (0.56 - dayR) * night,
      dayG + (0.69 - dayG) * night,
      dayB + (0.87 - dayB) * night
    );

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, dropCount * 6, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform2f(uniforms.smokePass, 0, 0);
    gl.disableVertexAttribArray(attrs.smokeParticle);
    gl.disableVertexAttribArray(attrs.uv);
    gl.vertexAttrib2f(attrs.uv, 0, 0);
  }

  function drawCookingSmoke(p, pixelsPerUnit) {
    if (!smokeBuffer) return;
    let offset = 0;
    for (const [sourceIndex, [x, y, z]] of smokeSources.entries()) {
      for (let i = 0; i < puffsPerStall; i++) {
        const age = (smokePhase * .33 + i / puffsPerStall + sourceIndex * .13) % 1;
        smokeVertices[offset++] = x + age * 2.6 + Math.sin(age * 6 + sourceIndex) * age * .8;
        smokeVertices[offset++] = y + age * 11;
        smokeVertices[offset++] = z - age * 1.5;
        smokeVertices[offset++] = 2.3 + age * 3.5;
        smokeVertices[offset++] = Math.min(1, age * 12) * (1 - age) * .60;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, smokeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, smokeVertices, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(attrs.position);
    gl.enableVertexAttribArray(attrs.smokeParticle);
    gl.vertexAttribPointer(attrs.position, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(attrs.smokeParticle, 2, gl.FLOAT, false, 20, 12);
    gl.uniform3f(uniforms.modelPos, 0, 0, 0);
    gl.uniform2f(uniforms.modelRot, 1, 0);
    gl.uniform2f(uniforms.smokePass, 1, pixelsPerUnit);
    const brightness = .96 - p.lightingParams[3] * .38;
    gl.uniform3f(uniforms.color, brightness, brightness, brightness);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, smokeVertices.length / 5);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(attrs.smokeParticle);
    gl.uniform2f(uniforms.smokePass, 0, 0);
  }

  const draw = (camera, lampsOn, sportsTime, tractorTime) => {
    const {width, height, scale, right, down, depth, center, anchor} = camera;
    const p = activePresetConfig();
    const bg = themeBackdrop();
    const dprCap = width < 600 ? sceneConfig.quality.mobileDprCap : sceneConfig.quality.desktopDprCap;
    const ratio = Math.min(dprCap, devicePixelRatio || 1);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(bg.clearColor[0], bg.clearColor[1], bg.clearColor[2], bg.clearColor[3]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(uniforms.right, right);
    gl.uniform3fv(uniforms.down, down);
    gl.uniform3fv(uniforms.depth, depth);
    gl.uniform3fv(uniforms.center, center);
    gl.uniform2f(uniforms.ratio, scale * 2 / width, scale * 2 / height);
    gl.uniform1f(uniforms.offset, 1 - anchor * 2 / height);
    gl.uniform3f(uniforms.modelPos, 0, 0, 0);
    gl.uniform2f(uniforms.modelRot, 1, 0);
    gl.uniform3fv(uniforms.sunDir, p.sunDir);
    gl.uniform3fv(uniforms.sunColor, p.sunColor);
    gl.uniform3fv(uniforms.skyLight, p.skyLight);
    gl.uniform3fv(uniforms.groundBounce, p.groundBounce);
    gl.uniform4fv(uniforms.lightingParams, p.lightingParams);
    gl.uniform4f(uniforms.weatherParams, p.rainIntensity || 0, p.hazeAmount || 0, p.cloudFactor || 0, 0);
    gl.uniform3f(uniforms.fogColor, bg.clearColor[0], bg.clearColor[1], bg.clearColor[2]);
    let activeUplight = null;
    const drawShape = (shape) => {
      const origin = (lampsOn && shape.uplightOrigin) || null;
      if (origin !== activeUplight) {
        if (origin) gl.uniform4f(uniforms.monumentUplight, origin[0], origin[1], origin[2], 1);
        else gl.uniform4f(uniforms.monumentUplight, 0, 0, 0, 0);
        activeUplight = origin;
      }
      for (const [name, id] of Object.entries(shape.buffers)) {
        const location = attrs[name];
        if (location < 0) continue;
        if (id == null) {
          gl.disableVertexAttribArray(location);
          if (name === "baked") gl.vertexAttrib4f(location, .8, .8, .8, 1);
          else gl.vertexAttrib2f(location, 0, 0);
        } else {
          gl.bindBuffer(gl.ARRAY_BUFFER, id);
          gl.enableVertexAttribArray(location);
          gl.vertexAttribPointer(location, name === "uv" ? 2 : name === "baked" ? 4 : 3, gl.FLOAT, false, 0, 0);
        }
      }
      gl.bindTexture(gl.TEXTURE_2D, shape.texture);
      gl.uniform3fv(uniforms.color, shape.tint);
      if (shape.isLampLens) gl.uniform2f(uniforms.matParams, 0, lampsOn ? 4 : 0);
      else gl.uniform2fv(uniforms.matParams, shape.matParams);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.indices);
      gl.drawElements(gl.TRIANGLES, shape.count, shape.type, 0);
    };
    for (const shape of shapes) drawShape(shape);
    if (activeUplight) gl.uniform4f(uniforms.monumentUplight, 0, 0, 0, 0);
    for (const [route, parts] of tractors) {
      const [dx, dz] = tractorTime === null ? [0, 0] : tractorLaneOffset(route, tractorTime);
      gl.uniform3f(uniforms.modelPos, dx, 0, dz);
      for (const part of parts) drawShape(part);
    }
    if (tractors.size) gl.uniform3f(uniforms.modelPos, 0, 0, 0);
    drawTraffic(p, camera, sportsTime);
    if (lampsOn && lightPools.length) {
      gl.uniform3f(uniforms.modelPos, 0, 0, 0);
      gl.uniform2f(uniforms.modelRot, 1, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const shape of lightPools) drawShape(shape);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    drawRain(p, camera);
    drawCookingSmoke(p, scale * ratio);
  };
  draw.hasCookingSmoke = smokeSources.length > 0;
  draw.hasMovingTractors = tractors.size > 0;
  draw.updateTraffic = (dt) => {
    trafficSystem.update(dt, {
      quietHours: isRoamingQuietHours(),
      heliQuiet: !sceneHelicopterIsOpen()
    });
    rainPhase += dt;
    smokePhase = (smokePhase + dt) % (1 / .33);
  };
  attachTrafficControls(draw, trafficSystem, invalidate);
  return draw;
}

function attachTrafficControls(draw, trafficSystem, invalidate) {
  draw.trafficStats = () => {
    const active = !isRoamingQuietHours();
    const heliActive = sceneHelicopterIsOpen();
    const h = trafficSystem.helicopter;
    return {
      people: active ? trafficSystem.people.length : 0,
      parkedCars: trafficSystem.parkedCars.length,
      movingCars: active ? trafficSystem.movingCars.length : 0,
      quietHours: !active,
      helicopter: {
        visible: heliActive && h.visible,
        state: heliActive ? h.state : "quiet",
        quietHours: !heliActive,
        x: Math.round(h.x * 100) / 100,
        y: Math.round(h.y * 100) / 100,
        z: Math.round(h.z * 100) / 100,
        cyclePos: Math.round(h.cyclePos * 100) / 100
      }
    };
  };
  draw.setHelicopterClock = (seconds) => {
    trafficSystem.setHelicopterClock(seconds);
    invalidate();
  };
}

async function loadCanvasRenderer(canvas, model, readAccessor, invalidate) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas unavailable");

  const trafficSystem = createTrafficSystem(TRAFFIC_CONFIG);
  const trafficMeshes = buildTrafficGeometries(TRAFFIC_CONFIG.personScale);
  const shapes = [];
  for (const entry of model.nodes) {
    if (entry.mesh == null) continue;
    if (entry.name?.toLowerCase().includes("miniature parked car")) continue;
    for (const primitive of model.meshes[entry.mesh].primitives) {
      const material = model.materials[primitive.material];
      const isLampLens = material.name === "Campus lamp lens";
      const poolUv = material.name === "Campus lamp light pool"
        ? readAccessor(primitive.attributes.TEXCOORD_0) : null;
      const poolOpacity = primitive.extras?.lightPoolOpacity ?? .60;
      const base = material.extras?.fallbackColor ?? materialColor(material);
      const border = primitive.attributes.TEXCOORD_0 == null ? null : material.extras?.fallbackBorder;
      const borderUv = border ? readAccessor(primitive.attributes.TEXCOORD_0) : null;
      const positions = transformRows(readAccessor(primitive.attributes.POSITION), entry);
      const indices = readAccessor(primitive.indices);
      const bakedAttr = primitive.attributes.COLOR_1 ?? primitive.attributes.COLOR_0;
      const baked = bakedAttr == null ? null : readAccessor(bakedAttr);
      const surfaces = [];
      for (let i = 0; i < indices.length; i += 3) {
        const points = Array.from(indices.subarray(i, i + 3), j => j * 3);
        const [a, b, c] = points;
        const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
        const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
        const raw = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const size = Math.hypot(...raw);
        if (!size) continue;
        const normal = raw.map(value => value / size);
        if (normal[1] < -.5) continue;
        const illumination = baked ? points.reduce((sum, index) => sum + baked[index / 3 * 4], 0) / 3 : .8;
        const color = displayColor(base, illumination, normal, currentPreset);
        const center = normal.map((_, k) => (positions[a + k] + positions[b + k] + positions[c + k]) / 3);
        const origin = entry.extras?.uplightOrigin;
        const uplight = origin ? .83 / (1 + .021 * Math.max(0, center[1] - origin[1])) : 0;
        const litColor = isLampLens || uplight
          ? displayColor(base, illumination, normal, "night", [0, isLampLens ? 4 : 0], uplight)
          : null;
        const edge = border ? {
          uv: borderUv,
          width: border.width,
          color: displayColor(border.color, illumination, normal, currentPreset)
        } : null;
        surfaces.push({points, positions, normal, color, litColor, poolUv, poolOpacity, edge, center, order:0});
      }
      shapes.push({positions, surfaces, route:entry.extras?.tractorRoute, screen: new Float32Array(positions.length / 3 * 2)});
    }
  }
  const draw = (camera, lampsOn, sportsTime, tractorTime) => {
    const {width, height, scale, right, down, depth, center, anchor} = camera;
    const p = activePresetConfig();
    const ratio = Math.min(devicePixelRatio || 1, .85);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const [cx, , cz] = center;
    const project = (x, y, z) => [
      width / 2 + ((x - cx) * right[0] + (z - cz) * right[2]) * scale,
      anchor + ((x - cx) * down[0] + y * down[1] + (z - cz) * down[2]) * scale
    ];
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = themeBackdrop().viewportBg;
    ctx.fillRect(0, 0, width, height);
    const visible = [], pools = [];
    for (const {positions, surfaces, screen, route} of shapes) {
      const [dx, dz] = route && tractorTime !== null ? tractorLaneOffset(route, tractorTime) : [0, 0];
      const depthShift = dx * depth[0] + dz * depth[2];
      for (let i = 0; i < positions.length; i += 3) {
        const [x, y] = project(positions[i] + dx, positions[i + 1], positions[i + 2] + dz);
        const j = i / 3 * 2;
        screen[j] = x;
        screen[j + 1] = y;
      }
      for (const face of surfaces) {
        if (face.poolUv && !lampsOn) continue;
        if (face.normal.reduce((total, value, k) => total + value * depth[k], 0) >= 0) continue;
        const vertices = face.points.map(index => index / 3 * 2);
        if (vertices.every(j => screen[j] < 0) || vertices.every(j => screen[j] > width) ||
            vertices.every(j => screen[j + 1] < 0) || vertices.every(j => screen[j + 1] > height)) continue;
        face.order = face.center.reduce((total, value, k) => total + value * depth[k], 0);
        (face.poolUv ? pools : visible).push({face, screen, vertices, depthShift});
      }
    }

    function addTrafficMesh(key, actor, base, emission = 0) {
      const {x, y, z, cosYaw, sinYaw} = actor;
      const {positions: local, normals, indices} = trafficMeshes[key];
      const positions = new Float32Array(local.length);
      const screen = new Float32Array(local.length / 3 * 2);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0, j = 0; i < local.length; i += 3, j += 2) {
        positions[i] = x + local[i] * cosYaw - local[i + 2] * sinYaw;
        positions[i + 1] = y + local[i + 1];
        positions[i + 2] = z + local[i] * sinYaw + local[i + 2] * cosYaw;
        const [sx, sy] = project(positions[i], positions[i + 1], positions[i + 2]);
        screen[j] = sx;
        screen[j + 1] = sy;
        minX = Math.min(minX, sx);
        minY = Math.min(minY, sy);
        maxX = Math.max(maxX, sx);
        maxY = Math.max(maxY, sy);
      }
      if (maxX < 0 || maxY < 0 || minX > width || minY > height) return;
      for (let i = 0; i < indices.length; i += 3) {
        const vertices = [indices[i], indices[i + 1], indices[i + 2]];
        const points = vertices.map(index => index * 3);
        const [a, b, c] = points;
        const nx = (normals[a] + normals[b] + normals[c]) / 3;
        const ny = (normals[a + 1] + normals[b + 1] + normals[c + 1]) / 3;
        const nz = (normals[a + 2] + normals[b + 2] + normals[c + 2]) / 3;
        const normal = [nx * cosYaw - nz * sinYaw, ny, nx * sinYaw + nz * cosYaw];
        if (normal[0] * depth[0] + normal[1] * depth[1] + normal[2] * depth[2] >= 0) continue;
        const color = displayColor(base, .85, normal, currentPreset, [0, emission]);
        visible.push({face: {points, positions, color}, screen, vertices: vertices.map(index => index * 2), depthShift: 0});
      }
    }

    function addCar(actor, color) {
      addTrafficMesh("carWheels", actor, [.14, .15, .17]);
      addTrafficMesh("carBody", actor, color);
      addTrafficMesh("carCabin", actor, [.22, .30, .38]);
      addTrafficMesh("carHeadlights", actor, [.96, .94, .82], 2);
      addTrafficMesh("carTaillights", actor, [.78, .16, .14], 3);
    }

    for (const car of trafficSystem.parkedCars) addCar(car, car.color);
    if (!isRoamingQuietHours()) {
      for (const car of trafficSystem.movingCars) addCar(car.follower, car.color);
      for (const person of trafficSystem.people) {
        const follower = person.follower;
        const actor = {...follower, y: follower.y + Math.abs(Math.sin(person.bobPhase)) * .24};
        addTrafficMesh("personBody", actor, person.color);
        addTrafficMesh("personHead", actor, person.headColor);
      }
    }
    const helicopter = trafficSystem.helicopter;
    if (sceneHelicopterIsOpen() && helicopter.visible) {
      addTrafficMesh("heliSkids", helicopter, [.16, .18, .21]);
      addTrafficMesh("heliBody", helicopter, [.88, .90, .93]);
      addTrafficMesh("heliCabin", helicopter, [.15, .24, .34]);
      addTrafficMesh("heliLights", helicopter, [.98, .96, .85], 2);
      addTrafficMesh("heliTailBeacon", helicopter, [.92, .18, .16], 3);
      const mastOffset = -.35 * HELICOPTER_SCALE;
      addTrafficMesh("heliMainRotor", {
        x: helicopter.x + mastOffset * helicopter.cosYaw,
        y: helicopter.y + 4.18 * HELICOPTER_SCALE,
        z: helicopter.z + mastOffset * helicopter.sinYaw,
        cosYaw: helicopter.rotorCos,
        sinYaw: helicopter.rotorSin
      }, [.18, .20, .24]);
    }

    // Software depth buffer keeps large ground faces behind campus details.
    const image = ctx.createImageData(w, h);
    const pixels = image.data;
    const zbuffer = new Float32Array(w*h).fill(Infinity);
    for (let p=0;p<pixels.length;p+=4) {
      pixels[p]=140; pixels[p+1]=143; pixels[p+2]=135; pixels[p+3]=255;
    }
    for (const {face, screen, vertices, depthShift} of visible.concat(pools)) {
      const coords = vertices.map(j => [screen[j]*ratio,screen[j+1]*ratio]);
      const [[ax,ay],[bx,by],[cx,cy]] = coords;
      const denominator = (by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if (Math.abs(denominator)<.001) continue;
      const depths = face.points.map(j => face.positions[j]*depth[0]+face.positions[j+1]*depth[1]+face.positions[j+2]*depth[2]);
      const color = (lampsOn && face.litColor) || face.color;
      const uv = face.poolUv ?? face.edge?.uv;
      const [a, b, c] = vertices;
      const minX=Math.max(0,Math.floor(Math.min(ax,bx,cx))), maxX=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)));
      const minY=Math.max(0,Math.floor(Math.min(ay,by,cy))), maxY=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
      for(let y=minY;y<=maxY;y++) for(let x=minX;x<=maxX;x++) {
        const u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/denominator;
        const v=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/denominator;
        if(u<0||v<0||u+v>1) continue;
        const z=u*depths[0]+v*depths[1]+(1-u-v)*depths[2]+depthShift, index=y*w+x;
        if(z>=zbuffer[index]) continue;
        let pixelColor = color;
        if (uv) {
          const s = u * uv[a] + v * uv[b] + (1-u-v) * uv[c];
          const t = u * uv[a+1] + v * uv[b+1] + (1-u-v) * uv[c+1];
          if (face.poolUv) {
            const opacity = face.poolOpacity * Math.max(0, 1 - Math.hypot(s * 2 - 1, t * 2 - 1)) ** 2;
            pixels[index*4] += (255 - pixels[index*4]) * opacity;
            pixels[index*4+1] += (204 - pixels[index*4+1]) * opacity;
            pixels[index*4+2] += (117 - pixels[index*4+2]) * opacity;
            continue;
          }
          if (Math.min(s, t, 1-s, 1-t) < face.edge.width) pixelColor = face.edge.color;
        }
        zbuffer[index]=z;
        pixels.set(pixelColor,index*4);
      }
    }
    if (sportsTime !== null) {
      const radius = Math.max(.75, .72 * scale * ratio);
      for (const person of sportsPlayersAt(sportsTime, reducedMotion.matches)) {
        const {x, y, z} = person.follower;
        const bob = Math.abs(Math.sin(person.bobPhase)) * .24;
        for (const [offset, size, color] of [[1.25, 1, person.color], [2.5, 1, person.color], [4.1, .8, person.headColor]]) {
          const elevation = y + bob + offset;
          const [sx, sy] = project(x, elevation, z).map(value => value * ratio);
          const pointDepth = x * depth[0] + elevation * depth[1] + z * depth[2];
          const r = radius * size;
          const tint = displayColor(color, .85, [0, 1, 0], currentPreset);
          for (let row = Math.max(0, Math.floor(sy - r)); row < Math.min(h, Math.ceil(sy + r)); row++) {
            for (let col = Math.max(0, Math.floor(sx - r)); col < Math.min(w, Math.ceil(sx + r)); col++) {
              const index = row * w + col;
              if (pointDepth >= zbuffer[index] || Math.hypot(col + .5 - sx, row + .5 - sy) > r) continue;
              zbuffer[index] = pointDepth;
              pixels.set(tint, index * 4);
            }
          }
        }
      }
    }
    ctx.putImageData(image,0,0);

  };
  draw.hasMovingTractors = shapes.some(shape => shape.route);
  draw.updateTraffic = (dt) => {
    trafficSystem.update(dt, {
      quietHours: isRoamingQuietHours(),
      heliQuiet: !sceneHelicopterIsOpen()
    });
  };
  attachTrafficControls(draw, trafficSystem, invalidate);
  return draw;
}

export function createMap(onFrame, onPick) {
  const viewport = $("viewport"), canvas = $("campus"), overview = $("overview"), overviewTint = $("overview-tint");
  // Fixed entry composition; reset reuses this same camera target.
  // Start from the zoom floor already applied while the renderer loads.
  const initial = Object.freeze({
    ...sceneConfig.camera.initial,
    zoom: Math.min(sceneConfig.camera.maxZoom, Math.max(sceneConfig.camera.initial.zoom, coverZoom2d()) * 1.2)
  });
  const view = {...initial};
  const target = {...initial};
  let saved3d = { angle: initial.angle, tilt: initial.tilt };
  let transitionEnd = 0;
  let gpu = false;
  let renderer, mode = "3d", orbit = false, failed = false;
  let dirty = true, last = 0, previousDraw = 0, lastTraffic = 0, picking = false, onScreen = true;
  const pointers = new Map();
  let moved = false;
  const invalidate = () => { dirty = true; };
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const nearestAngle = (from, to) => {
    const tau = Math.PI * 2;
    return to + Math.round((from - to) / tau) * tau;
  };
  const ov = sceneConfig.overview2d;
  const ovCos = Math.cos(ov.angle), ovSin = Math.sin(ov.angle);
  const ovTopRightX = ov.originX + ov.worldWidth * ovCos;
  const ovTopRightZ = ov.originZ + ov.worldWidth * -ovSin;
  const ovBottomLeftX = ov.originX + ov.worldHeight * ovSin;
  const ovBottomLeftZ = ov.originZ + ov.worldHeight * ovCos;

  function camera() {
    const width = viewport.clientWidth, height = viewport.clientHeight;
    const scale = Math.min(width / 2100, height / 1800) * view.zoom;
    const useLivePose = !!renderer && (mode === "3d" || performance.now() < transitionEnd);
    const angle = useLivePose ? view.angle : ov.angle;
    const elevation = useLivePose ? view.tilt : Math.PI / 2;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const rise = Math.sin(elevation), run = Math.cos(elevation);
    const right = [cos, 0, -sin], down = [sin * rise, -run, cos * rise], depth = [-sin * run, -rise, -cos * run];
    const anchor = width < 510 && viewport.classList.contains("details-open") ? height * .33 : height / 2;
    return {width, height, scale, right, down, depth, anchor, center: [view.x, 0, view.z]};
  }
  function project(x, z, y = 0, data = camera()) {
    const dx = x - view.x, dz = z - view.z;
    return {
      x: data.width / 2 + (dx * data.right[0] + dz * data.right[2]) * data.scale,
      y: data.anchor + (dx * data.down[0] + y * data.down[1] + dz * data.down[2]) * data.scale
    };
  }
  function updateOverviewTransform(data) {
    const s0 = project(ov.originX, ov.originZ, 0, data);
    const sU = project(ovTopRightX, ovTopRightZ, 0, data);
    const sV = project(ovBottomLeftX, ovBottomLeftZ, 0, data);
    const a = (sU.x - s0.x) / ov.pixelWidth;
    const b = (sU.y - s0.y) / ov.pixelWidth;
    const c = (sV.x - s0.x) / ov.pixelHeight;
    const d = (sV.y - s0.y) / ov.pixelHeight;
    overview.style.transform = `matrix(${a}, ${b}, ${c}, ${d}, ${s0.x}, ${s0.y})`;
  }
  function coverZoom2d() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    const base = Math.min(w / 2100, h / 1800) || 1;
    const ov = sceneConfig.overview2d;
    return Math.max(sceneConfig.camera.minZoom, Math.max(w / ov.worldWidth, h / ov.worldHeight) / base);
  }
  function activeMinZoom() {
    return renderer && mode === "3d" ? sceneConfig.camera.minZoom : coverZoom2d();
  }
  function clamp2dTarget() {
    if (renderer && mode === "3d") return;
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    const base = Math.min(w / 2100, h / 1800) || 1;
    target.zoom = clamp(target.zoom, activeMinZoom(), sceneConfig.camera.maxZoom);
    const scale = base * target.zoom;
    const ov = sceneConfig.overview2d;
    const sin = Math.sin(ov.angle), cos = Math.cos(ov.angle);
    const right = [cos, 0, -sin], down = [sin, 0, cos];
    const halfW = (w / 2) / scale, halfH = (h / 2) / scale;
    const dx = target.x - ov.originX, dz = target.z - ov.originZ;
    const cu = clamp(dx * right[0] + dz * right[2], Math.min(halfW, ov.worldWidth / 2), Math.max(ov.worldWidth - halfW, ov.worldWidth / 2));
    const cv = clamp(dx * down[0] + dz * down[2], Math.min(halfH, ov.worldHeight / 2), Math.max(ov.worldHeight - halfH, ov.worldHeight / 2));
    target.x = ov.originX + cu * right[0] + cv * down[0];
    target.z = ov.originZ + cu * right[2] + cv * down[2];
  }
  function syncZoomButtons() {
    if ($("zoom-out")) $("zoom-out").disabled = target.zoom <= activeMinZoom() + 0.001;
    if ($("zoom-in")) $("zoom-in").disabled = target.zoom >= sceneConfig.camera.maxZoom - 0.001;
  }
  function syncControls() {
    const in3d = mode === "3d";
    const rotating = in3d && orbit && !failed;
    if (!in3d || !renderer) clamp2dTarget();
    $("mode-3d").disabled = failed;
    $("mode-3d").classList.toggle("active", in3d);
    $("mode-2d").classList.toggle("active", !in3d);
    $("mode-3d").setAttribute("aria-pressed", in3d);
    $("mode-2d").setAttribute("aria-pressed", !in3d);
    $("orbit-button").disabled = !in3d || failed || picking;
    $("orbit-button").setAttribute("aria-pressed", rotating);
    $("orbit-button").setAttribute("aria-label", rotating ? "Pause auto-rotate" : "Start auto-rotate");
    $("orbit-button").title = rotating ? "Pause auto-rotate" : "Start auto-rotate";
    $("map-help").textContent = in3d ? "Drag to rotate · Pinch or scroll to zoom" : "Drag to pan · Pinch or scroll to zoom";
    $("map-status").textContent = failed ? "2D overview · 3D unavailable" : in3d ? renderer ? "Interactive 3D map" : "Loading 3D campus" : "2D campus overview";
    syncZoomButtons();
    invalidate();
  }
  function switchMode(nextMode) {
    if (failed) nextMode = "2d";
    if (nextMode === "2d") {
      if (mode !== "2d") {
        saved3d = { angle: target.angle, tilt: target.tilt };
      }
      mode = "2d";
      orbit = false;
      target.angle = nearestAngle(view.angle, ov.angle);
      target.tilt = Math.PI / 2;
      clamp2dTarget();
      canvas.hidden = !renderer;
      transitionEnd = renderer && !reducedMotion.matches ? performance.now() + 420 : 0;
      if (!transitionEnd) {
        view.angle = ov.angle;
        view.tilt = Math.PI / 2;
        canvas.hidden = true;
      }
      viewport.classList.add("mode-2d");
    } else {
      if (mode === "2d") {
        view.angle = ov.angle;
        view.tilt = Math.PI / 2;
        target.angle = nearestAngle(ov.angle, saved3d.angle);
        target.tilt = saved3d.tilt || initial.tilt;
        target.zoom = clamp(target.zoom, sceneConfig.camera.minZoom, sceneConfig.camera.maxZoom);
      }
      mode = "3d";
      canvas.hidden = false;
      transitionEnd = !reducedMotion.matches ? performance.now() + 420 : 0;
      if (!transitionEnd) {
        view.angle = target.angle;
        view.tilt = target.tilt;
      }
      viewport.classList.remove("mode-2d");
    }
    syncControls();
  }
  loadRenderer(canvas, invalidate).then(draw => { renderer = draw; gpu = !!canvas.getContext("webgl"); syncControls(); }).catch(error => {
    console.warn(error);
    failed = true;
    if (mode === "3d" && target.zoom === initial.zoom) target.zoom = sceneConfig.camera.initial.zoom;
    switchMode("2d");
  });
  canvas.addEventListener("webglcontextlost", () => {
    renderer = null;
    failed = true;
    switchMode("2d");
  });
  new ResizeObserver(() => {
    if (!renderer || mode !== "3d") {
      clamp2dTarget();
      syncZoomButtons();
    }
    invalidate();
  }).observe(viewport);
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }).observe(viewport);
  let wasTransitioning = false;
  let lampPreset = currentPreset;
  let lampsOn = campusLampsOn(Date.now(), lampPreset);
  let sportsActive = sportsAreOpen(campusActivityTime());
  let helicopterActive = sceneHelicopterIsOpen();
  let nextScheduleCheck = 0;
  function frame(time) {
    if (time >= nextScheduleCheck || lampPreset !== currentPreset) {
      nextScheduleCheck = time + 1000;
      lampPreset = currentPreset;
      const wallTime = Date.now();
      const nextLampState = campusLampsOn(wallTime, lampPreset);
      if (nextLampState !== lampsOn) {
        lampsOn = nextLampState;
        dirty = true;
      }
      const activityTime = campusActivityTime(wallTime);
      const nextSportsState = sportsAreOpen(activityTime);
      if (sportsActive !== nextSportsState) {
        sportsActive = nextSportsState;
        dirty = true;
      }
      const nextHelicopterState = campusHelicopterIsOpen(activityTime);
      if (helicopterActive !== nextHelicopterState) {
        helicopterActive = nextHelicopterState;
        dirty = true;
      }
    }
    const now = performance.now();
    const transitioning = now < transitionEnd;
    if (wasTransitioning && !transitioning) dirty = true;
    wasTransitioning = transitioning;
    const elapsed = Math.min(100, time - last);
    const damping = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / (transitioning ? 65 : 90));
    for (const key of ["x","z","angle","tilt","zoom"]) {
      const difference = target[key] - view[key];
      if (Math.abs(difference) > .00001) { view[key] += difference*damping; dirty = true; }
    }
    if (transitioning) dirty = true;
    last = time;
    if (renderer && mode === "3d" && orbit && !picking && elapsed >= 0 && onScreen && !document.hidden) {
      target.angle += elapsed * .00006;
      dirty = true;
    }
    const canDraw = !!renderer && (mode === "3d" || transitioning);
    const showOverview = !renderer || mode === "2d" || transitioning;
    const hasDynamicScene = renderer?.hasCookingSmoke || sportsActive || helicopterActive || (activePresetConfig().rainIntensity || 0) > 0.05;
    const animateTraffic = canDraw && !!renderer.updateTraffic && hasDynamicScene && !reducedMotion.matches;
    const animateScene = canDraw && (sportsActive || renderer.hasMovingTractors) && !reducedMotion.matches;
    const readyInterval = time - previousDraw >= (gpu ? 16 : 160);
    if (!document.hidden && onScreen && ((dirty && (!orbit || readyInterval)) || ((animateTraffic || animateScene) && readyInterval))) {
      const overlayDirty = dirty;
      dirty = false;
      previousDraw = time;
      if (animateTraffic) {
        const dt = lastTraffic ? Math.min(0.1, (time - lastTraffic) / 1000) : 0.016;
        lastTraffic = time;
        renderer.updateTraffic(dt);
      } else if (canDraw) {
        renderer.updateTraffic?.(0);
      }
      const data = camera();
      if (data.width && data.height) {
        canvas.hidden = !canDraw;
        if (canDraw) {
          renderer(data, lampsOn, sportsActive ? campusActivityTime() : null, reducedMotion.matches ? null : time / 1000);
        }
        if (showOverview) {
          updateOverviewTransform(data);
        }
        if (overlayDirty) {
          const north = project(view.x, view.z - 100, 0, data);
          const degrees = Math.atan2(north.x - data.width / 2, data.anchor - north.y) * 180 / Math.PI;
          $("north").style.transform = `rotate(${degrees}deg)`;
          onFrame((x, z, elevation = 0) => project(x, z, mode === "3d" && renderer ? elevation : 0, data), data.width, data.height);
        }
      }
    }
    requestAnimationFrame(frame);
  }
  function stopOrbit() { orbit = false; syncControls(); }
  function zoom(multiplier) {
    target.zoom = clamp(target.zoom * multiplier, activeMinZoom(), sceneConfig.camera.maxZoom);
    clamp2dTarget();
    syncZoomButtons();
    invalidate();
  }
  function unproject(clientX, clientY) {
    const rect = viewport.getBoundingClientRect();
    const data = camera();
    const sx = (clientX - rect.left - data.width / 2) / data.scale;
    const sy = (clientY - rect.top - data.anchor) / data.scale;
    const rise = Math.hypot(data.down[0], data.down[2]);
    return {
      x: Math.round(view.x + sx * data.right[0] + sy * data.down[0] / (rise ** 2)),
      z: Math.round(view.z + sx * data.right[2] + sy * data.down[2] / (rise ** 2))
    };
  }
  viewport.addEventListener("pointerdown", event => {
    if (event.target.closest("button,select,label,.map-popup,#map-hint") || event.button !== 0) return;
    if (!pointers.size) { moved = false; stopOrbit(); }
    if (pointers.size) moved = true;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", event => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    const dx = event.clientX - old.x, dy = event.clientY - old.y;
    const next = {x:event.clientX,y:event.clientY};
    pointers.set(event.pointerId, next);
    if (dx || dy) moved = true;
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const prev = Math.hypot(old.x - other.x, old.y - other.y);
      const dist = Math.hypot(next.x - other.x, next.y - other.y);
      if (prev > 4) zoom(dist / prev);
    } else if (renderer && mode === "3d" && !picking && !event.shiftKey) {
      target.angle -= dx * .006;
      target.tilt = clamp(target.tilt + dy * .004, .4, Math.PI / 2);
    } else {
      const data = camera();
      const vertical = Math.hypot(data.down[0], data.down[2]) ** 2;
      target.x = clamp(target.x - (dx * data.right[0] + dy * data.down[0] / vertical) / data.scale, -676, 676);
      target.z = clamp(target.z - (dx * data.right[2] + dy * data.down[2] / vertical) / data.scale, -800, 800);
      clamp2dTarget();
    }
    invalidate();
  });
  viewport.addEventListener("pointerup", event => {
    if (!pointers.delete(event.pointerId)) return;
    if (picking && !moved) onPick(unproject(event.clientX, event.clientY));
  });
  viewport.addEventListener("pointercancel", event => pointers.delete(event.pointerId));
  viewport.addEventListener("lostpointercapture", event => pointers.delete(event.pointerId));
  viewport.addEventListener("wheel", event => {
    if (event.target.closest(".map-popup")) return;
    event.preventDefault();
    zoom(Math.exp(clamp(-event.deltaY * .0012, -.4, .4)));
  }, {passive:false});
  $("zoom-in").onclick = () => zoom(1.24);
  $("zoom-out").onclick = () => zoom(1 / 1.24);
  $("reset").onclick = () => {
    Object.assign(target, initial);
    if (mode === "2d") target.zoom = sceneConfig.camera.initial.zoom;
    clamp2dTarget();
    syncZoomButtons();
    stopOrbit();
  };
  if ($("compass-reset")) {
    $("compass-reset").onclick = () => {
      if (mode !== "3d") return;
      const fullTurns = Math.round(view.angle / (Math.PI * 2));
      target.angle = fullTurns * Math.PI * 2;
      target.tilt = initial.tilt;
      stopOrbit();
    };
  }
  $("mode-2d").onclick = () => switchMode("2d");
  $("mode-3d").onclick = () => switchMode("3d");
  $("orbit-button").onclick = () => { orbit = !orbit; syncControls(); };
  const presetOrder = () => ["live", "day", "goldenHour", "night"].filter(k => sceneConfig.presets[k]);

  function syncWeatherUI() {
    const info = describeWeatherCode(latestWeather.weatherCode, latestWeather.isDay);
    if ($("weather-icon")) $("weather-icon").textContent = info.icon;
    if ($("weather-temp")) $("weather-temp").textContent = `${latestWeather.temperature}°C`;
    if ($("weather-humidity")) $("weather-humidity").textContent = `${latestWeather.humidity}% RH`;
    if ($("weather-cond")) $("weather-cond").textContent = info.label;
    const badge = $("weather-badge");
    if (badge) {
      const isLive = latestWeather.source === "live";
      badge.textContent = isLive ? "LIVE" : "LOCAL";
      badge.classList.toggle("offline", !isLive);
    }
    const hud = $("weather-overlay");
    if (hud) {
      const srcLabel = latestWeather.source === "live" ? "Live weather" : "Local time estimate";
      hud.setAttribute("title", `${info.label} · ${latestWeather.temperature}°C, ${latestWeather.humidity}% humidity, ${latestWeather.windSpeed || 0} km/h wind (${srcLabel}) · Click to sync & refresh`);
      hud.setAttribute("aria-label", `LPU weather: ${info.label}, ${latestWeather.temperature} degrees Celsius, ${latestWeather.humidity} percent humidity`);
    }
  }

  function applyWeather(weather) {
    latestWeather = weather;
    sceneConfig.presets.live = buildLiveEnvironment(latestWeather, sceneConfig.presets);
    syncWeatherUI();
    syncPresetUI();
  }

  async function refreshWeather(force = false) {
    const weather = await fetchCampusWeather(force);
    applyWeather(weather);
    return weather;
  }

  function syncPresetUI() {
    const p = activePresetConfig();
    const btn = $("lighting-preset");
    if (btn) {
      const iconImg = btn.querySelector(".lighting-preset-icon");
      const emojiEl = btn.querySelector(".lighting-preset-emoji");
      const isLive = currentPreset === "live";
      if (iconImg) iconImg.hidden = !isLive;
      if (emojiEl) {
        emojiEl.hidden = isLive;
        emojiEl.textContent = isLive ? "" : p.icon;
      }
      if (!iconImg && !emojiEl) {
        btn.textContent = isLive ? "🌍" : p.icon;
      }
      const modeName = isLive ? `Live (${p.condition || "Synced"})` : `${p.name} preview`;
      btn.dataset.preset = currentPreset;
      btn.setAttribute("title", `Lighting mood: ${modeName} (Click to change)`);
      btn.setAttribute("aria-label", `Lighting mood: ${modeName}`);
    }
    const atm = compute2dAtmosphere(p);
    overview.style.filter = atm.filter;
    if (overviewTint) overviewTint.style.backgroundColor = atm.tint;
    viewport.style.backgroundColor = themeBackdrop().viewportBg;
    invalidate();
  }

  if ($("lighting-preset")) {
    $("lighting-preset").onclick = () => {
      const keys = presetOrder();
      const nextIdx = (keys.indexOf(currentPreset) + 1) % keys.length;
      currentPreset = keys[nextIdx];
      syncPresetUI();
    };
  }

  if ($("weather-overlay")) {
    $("weather-overlay").onclick = () => {
      currentPreset = "live";
      syncPresetUI();
      if ($("weather-badge")) $("weather-badge").textContent = "SYNC";
      refreshWeather(true);
    };
  }

  if (typeof MutationObserver !== "undefined") {
    new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.attributeName === "data-theme") {
          const nextTheme = document.documentElement.dataset.theme;
          if (!m.oldValue || m.oldValue === nextTheme) continue;
          viewport.style.backgroundColor = themeBackdrop().viewportBg;
          invalidate();
        }
      }
    }).observe(document.documentElement, { attributes: true, attributeOldValue: true, attributeFilter: ["data-theme"] });
  }

  syncWeatherUI();
  syncPresetUI();
  syncControls();
  refreshWeather(true);
  const clockTimer = setInterval(() => {
    if (!document.hidden && currentPreset === "live") {
      applyWeather(syncWeatherClock(latestWeather));
    }
  }, 60 * 1000);
  const weatherTimer = setInterval(() => {
    if (!document.hidden) refreshWeather(true);
  }, 5 * 60 * 1000);
  addEventListener("pagehide", () => {
    clearInterval(clockTimer);
    clearInterval(weatherTimer);
  }, { once: true });
  requestAnimationFrame(frame);
  return {
    redraw: invalidate,
    focus(x, z, zoomLevel) {
      Object.assign(target, {x, z, zoom: clamp(zoomLevel ?? Math.max(view.zoom, 1.3), activeMinZoom(), sceneConfig.camera.maxZoom)});
      clamp2dTarget();
      syncZoomButtons();
      stopOrbit();
    },
    lookDown() {
      if (mode !== "3d" || !renderer) return;
      target.angle = nearestAngle(view.angle, 0);
      target.tilt = Math.PI / 2;
      stopOrbit();
    },
    setPicking(active) {
      picking = active;
      viewport.classList.toggle("picking", active);
      if (active) stopOrbit();
      else syncControls();
    },
    setPreset(name) {
      if (sceneConfig.presets[name]) {
        currentPreset = name;
        syncPresetUI();
      }
    },
    cyclePreset() {
      const keys = presetOrder();
      const nextIdx = (keys.indexOf(currentPreset) + 1) % keys.length;
      currentPreset = keys[nextIdx];
      syncPresetUI();
      return currentPreset;
    },
    getPreset() {
      return currentPreset;
    },
    setEnvironment(customSettings) {
      if (typeof customSettings === "object") {
        Object.assign(activePresetConfig(), customSettings);
        syncPresetUI();
      }
    },
    setWeather(customWeather) {
      if (customWeather && typeof customWeather === "object") {
        currentPreset = "live";
        applyWeather({ ...latestWeather, ...customWeather, source: customWeather.source || "live" });
      }
    },
    getWeather() {
      return { ...latestWeather, preset: currentPreset };
    },
    getConfig() {
      return sceneConfig;
    },
    getTrafficStats() {
      return renderer?.trafficStats ? renderer.trafficStats() : null;
    }
  };
}
