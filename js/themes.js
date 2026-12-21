import { CONFIG, lerp, smoothstep, lerpVec3, mulVec3, rgbStr } from "./config.js";

/* ============================================================================
 * 4 Districts (cycle every 500m)
 * Downtown -> Neon District -> Harbor District -> High-Rise District
 * ============================================================================ */
export const DISTRICTS = [
  {
    id: "downtown",
    name: "Downtown",
    subtitle: "Low Rooftops & Tiled Eaves",
    roofStyle: "tiled",
    roofHalfW: CONFIG.roofHalfW,
    cityHeightMin: 5,
    cityHeightMax: 13,
    neonDensity: 0.08,
    windowDensity: 0.45,
    hasCranes: false,
    roofTint: [1.06, 0.94, 0.88],
    gateColor: "#ff9f1c"
  },
  {
    id: "neon",
    name: "Neon District",
    subtitle: "Bustling Skyline & Glowing Signs",
    roofStyle: "neon",
    roofHalfW: CONFIG.roofHalfW * 0.96,
    cityHeightMin: 12,
    cityHeightMax: 26,
    neonDensity: 0.88,
    windowDensity: 0.92,
    hasCranes: false,
    roofTint: [0.92, 0.92, 1.08],
    gateColor: "#ff4d94"
  },
  {
    id: "harbor",
    name: "Harbor District",
    subtitle: "Warehouses & Gantry Cranes",
    roofStyle: "warehouse",
    roofHalfW: CONFIG.roofHalfW * 1.04,
    cityHeightMin: 6,
    cityHeightMax: 14,
    neonDensity: 0.2,
    windowDensity: 0.35,
    hasCranes: true,
    roofTint: [0.88, 0.98, 1.04],
    gateColor: "#22b8cf"
  },
  {
    id: "highrise",
    name: "High-Rise District",
    subtitle: "Glass Towers & Narrow Ledges",
    roofStyle: "glass",
    roofHalfW: CONFIG.highRiseHalfW,
    cityHeightMin: 18,
    cityHeightMax: 34,
    neonDensity: 0.42,
    windowDensity: 0.95,
    hasCranes: false,
    roofTint: [0.84, 0.98, 1.14],
    gateColor: "#5c7cfa"
  }
];

/* ============================================================================
 * 6 Cities (cycle every 4 districts = 2000m)
 * Tokyo -> Kyoto -> Los Angeles -> New York -> Paris -> Future City
 * ============================================================================ */
export const CITIES = [
  {
    id: "tokyo",
    name: "Tokyo",
    subtitle: "Neon Signs & Tower",
    landmark: "tokyoTower",
    buildingStyle: "tokyo",
    heightScale: 1.05,
    neonBoost: 0.45,
    roofTop: [198, 92, 78],
    roofFront: [196, 198, 212],
    roofLeft: [154, 160, 178],
    roofRight: [216, 220, 232],
    cityBase: [132, 148, 178],
    accent: "#ff3864",
    accent2: "#00e5ff",
    skyTint: [1.0, 1.0, 1.03],
    windowColor: "#ffe394",
    futureGlow: 0
  },
  {
    id: "kyoto",
    name: "Kyoto",
    subtitle: "Tiled Machiya & Pagoda",
    landmark: "pagoda",
    buildingStyle: "kyoto",
    heightScale: 0.62,
    neonBoost: -0.25,
    roofTop: [84, 94, 112],
    roofFront: [224, 212, 192],
    roofLeft: [176, 160, 138],
    roofRight: [238, 228, 210],
    cityBase: [138, 132, 140],
    accent: "#e8593c",
    accent2: "#f59f00",
    skyTint: [1.05, 0.98, 0.93],
    windowColor: "#ffd27d",
    futureGlow: 0
  },
  {
    id: "la",
    name: "Los Angeles",
    subtitle: "Palms & Sunset Boulevards",
    landmark: "palms",
    buildingStyle: "la",
    heightScale: 0.68,
    neonBoost: 0.05,
    roofTop: [228, 146, 98],
    roofFront: [246, 224, 198],
    roofLeft: [208, 178, 154],
    roofRight: [252, 236, 214],
    cityBase: [192, 156, 158],
    accent: "#ff6b9d",
    accent2: "#ff9f43",
    skyTint: [1.14, 0.96, 0.86],
    windowColor: "#ffdf9e",
    futureGlow: 0
  },
  {
    id: "ny",
    name: "New York",
    subtitle: "Skyscrapers & Water Towers",
    landmark: "skyscrapers",
    buildingStyle: "ny",
    heightScale: 1.38,
    neonBoost: 0.15,
    roofTop: [116, 126, 140],
    roofFront: [182, 180, 176],
    roofLeft: [134, 136, 142],
    roofRight: [206, 204, 198],
    cityBase: [122, 134, 152],
    accent: "#ffd43b",
    accent2: "#fab005",
    skyTint: [0.98, 0.99, 1.03],
    windowColor: "#ffea9f",
    futureGlow: 0
  },
  {
    id: "paris",
    name: "Paris",
    subtitle: "Stone Mansards & Eiffel Tower",
    landmark: "eiffel",
    buildingStyle: "paris",
    heightScale: 0.88,
    neonBoost: -0.2,
    roofTop: [96, 118, 142],
    roofFront: [236, 224, 198],
    roofLeft: [196, 182, 156],
    roofRight: [246, 238, 218],
    cityBase: [176, 168, 162],
    accent: "#f7c948",
    accent2: "#e8b954",
    skyTint: [1.04, 1.0, 0.96],
    windowColor: "#ffe5a8",
    futureGlow: 0
  },
  {
    id: "future",
    name: "Future City",
    subtitle: "White Domes & Neon Lines",
    landmark: "futureSpire",
    buildingStyle: "future",
    heightScale: 1.24,
    neonBoost: 0.35,
    roofTop: [228, 242, 255],
    roofFront: [212, 232, 252],
    roofLeft: [152, 188, 230],
    roofRight: [242, 249, 255],
    cityBase: [168, 204, 242],
    accent: "#00f0ff",
    accent2: "#3b82f6",
    skyTint: [0.93, 1.02, 1.14],
    windowColor: "#74f9ff",
    futureGlow: 1
  }
];

/* ============================================================================
 * 4 Time-of-Day Phases (Day -> Sunset -> Night -> Dawn -> Day)
 * ============================================================================ */
export const TIME_PHASES = [
  // 0: Day
  {
    name: "Day",
    skyTop: [72, 156, 228],
    skyMid: [164, 214, 248],
    skyHor: [238, 246, 252],
    ground: [136, 174, 188],
    fog: [192, 224, 244],
    bldgLight: [1.02, 1.02, 1.04],
    cloudRGB: [255, 255, 255],
    cloudAlpha: 0.78,
    starAlpha: 0.0,
    moonAlpha: 0.0,
    sunAlpha: 0.85,
    sunY: 0.22,
    sunColor: "#fff8d6",
    windowAlpha: 0.05,
    neonAlpha: 0.42,
    coinGlow: 0.28,
    isNight: 0
  },
  // 1: Sunset
  {
    name: "Sunset",
    skyTop: [64, 56, 128],
    skyMid: [224, 108, 96],
    skyHor: [255, 196, 122],
    ground: [96, 68, 92],
    fog: [236, 146, 114],
    bldgLight: [0.96, 0.76, 0.72],
    cloudRGB: [255, 198, 168],
    cloudAlpha: 0.68,
    starAlpha: 0.22,
    moonAlpha: 0.0,
    sunAlpha: 0.95,
    sunY: 0.42,
    sunColor: "#ffd27d",
    windowAlpha: 0.52,
    neonAlpha: 0.85,
    coinGlow: 0.52,
    isNight: 0.35
  },
  // 2: Night
  {
    name: "Night",
    skyTop: [10, 16, 44],
    skyMid: [22, 34, 78],
    skyHor: [48, 66, 118],
    ground: [14, 22, 46],
    fog: [30, 46, 86],
    bldgLight: [0.44, 0.48, 0.68],
    cloudRGB: [110, 134, 182],
    cloudAlpha: 0.25,
    starAlpha: 1.0,
    moonAlpha: 0.95,
    sunAlpha: 0.0,
    sunY: 0.56,
    sunColor: "#ffd27d",
    windowAlpha: 0.98,
    neonAlpha: 1.0,
    coinGlow: 1.0,
    isNight: 1.0
  },
  // 3: Dawn
  {
    name: "Dawn",
    skyTop: [62, 84, 152],
    skyMid: [188, 146, 186],
    skyHor: [255, 212, 182],
    ground: [112, 112, 142],
    fog: [222, 186, 184],
    bldgLight: [0.88, 0.84, 0.92],
    cloudRGB: [255, 224, 214],
    cloudAlpha: 0.62,
    starAlpha: 0.32,
    moonAlpha: 0.25,
    sunAlpha: 0.65,
    sunY: 0.39,
    sunColor: "#ffe4c4",
    windowAlpha: 0.34,
    neonAlpha: 0.62,
    coinGlow: 0.46,
    isNight: 0.22
  }
];

/* ============================================================================
 * Smooth Palette Sampler: Time of Day x City x District
 * ============================================================================ */
export function sampleTimeOfDay(meters) {
  const cycle = ((meters % CONFIG.timeOfDayCycleMeters) + CONFIG.timeOfDayCycleMeters) % CONFIG.timeOfDayCycleMeters;
  const phaseLen = CONFIG.timeOfDayCycleMeters / 4; // 400m per phase
  const f = cycle / phaseLen;
  const idxA = Math.floor(f) % 4;
  const idxB = (idxA + 1) % 4;
  const localT = f - Math.floor(f);
  // Hold the core look for first 45% of each phase, then smoothly crossfade
  const blend = localT < 0.45 ? 0 : smoothstep((localT - 0.45) / 0.55);

  const A = TIME_PHASES[idxA];
  const B = TIME_PHASES[idxB];

  return {
    skyTop: lerpVec3(A.skyTop, B.skyTop, blend),
    skyMid: lerpVec3(A.skyMid, B.skyMid, blend),
    skyHor: lerpVec3(A.skyHor, B.skyHor, blend),
    ground: lerpVec3(A.ground, B.ground, blend),
    fog: lerpVec3(A.fog, B.fog, blend),
    bldgLight: lerpVec3(A.bldgLight, B.bldgLight, blend),
    cloudRGB: lerpVec3(A.cloudRGB, B.cloudRGB, blend),
    cloudAlpha: lerp(A.cloudAlpha, B.cloudAlpha, blend),
    starAlpha: lerp(A.starAlpha, B.starAlpha, blend),
    moonAlpha: lerp(A.moonAlpha, B.moonAlpha, blend),
    sunAlpha: lerp(A.sunAlpha, B.sunAlpha, blend),
    sunY: lerp(A.sunY, B.sunY, blend),
    sunColor: blend < 0.5 ? A.sunColor : B.sunColor,
    windowAlpha: lerp(A.windowAlpha, B.windowAlpha, blend),
    neonAlpha: lerp(A.neonAlpha, B.neonAlpha, blend),
    coinGlow: lerp(A.coinGlow, B.coinGlow, blend),
    isNight: lerp(A.isNight, B.isNight, blend),
    phaseName: blend < 0.5 ? A.name : B.name
  };
}

export function getWorldPalette(meters, districtIdx, cityIdx) {
  const tod = sampleTimeOfDay(meters);
  const city = CITIES[cityIdx % CITIES.length];
  const district = DISTRICTS[districtIdx % DISTRICTS.length];

  const skyTopRGB = mulVec3(tod.skyTop, city.skyTint);
  const skyMidRGB = mulVec3(tod.skyMid, city.skyTint);
  const skyHorRGB = mulVec3(tod.skyHor, city.skyTint);

  // Combine city base colors with district tint and time-of-day lighting
  const light = tod.bldgLight;
  const dTint = district.roofTint;

  const roofTopVec = mulVec3(mulVec3(city.roofTop, dTint), light);
  const roofFrontVec = mulVec3(city.roofFront, light);
  const roofLeftVec = mulVec3(city.roofLeft, light);
  const roofRightVec = mulVec3(city.roofRight, light);
  const cityBaseVec = mulVec3(city.cityBase, light);

  return {
    city,
    district,
    tod,
    skyTop: rgbStr(skyTopRGB),
    skyMid: rgbStr(skyMidRGB),
    skyHor: rgbStr(skyHorRGB),
    ground: rgbStr(tod.ground),
    fogRGB: tod.fog,
    roofTopVec,
    roofFrontVec,
    roofLeftVec,
    roofRightVec,
    roofTop: rgbStr(roofTopVec),
    roofFront: rgbStr(roofFrontVec),
    roofLeft: rgbStr(roofLeftVec),
    roofRight: rgbStr(roofRightVec),
    cityRGB: cityBaseVec,
    cloudRGB: rgbStr(tod.cloudRGB),
    cloudAlpha: tod.cloudAlpha,
    starAlpha: tod.starAlpha,
    moonAlpha: tod.moonAlpha,
    sunAlpha: tod.sunAlpha,
    sunY: tod.sunY,
    sunColor: tod.sunColor,
    windowAlpha: tod.windowAlpha,
    neonAlpha: tod.neonAlpha,
    coinGlow: tod.coinGlow,
    isNight: tod.isNight
  };
}

export function getRoofColorsFor(districtIdx, cityIdx, tod, isHighBranch) {
  const city = CITIES[cityIdx % CITIES.length];
  const district = DISTRICTS[districtIdx % DISTRICTS.length];
  const light = tod.bldgLight;
  const dTint = district.roofTint;

  // High-reward route gets a subtle bright warm/gold edge boost for clarity
  const highBoost = isHighBranch ? [1.08, 1.05, 0.96] : [1.0, 1.0, 1.0];

  return {
    top: rgbStr(mulVec3(mulVec3(mulVec3(city.roofTop, dTint), light), highBoost)),
    front: rgbStr(mulVec3(city.roofFront, light)),
    left: rgbStr(mulVec3(city.roofLeft, light)),
    right: rgbStr(mulVec3(city.roofRight, light)),
    city,
    district
  };
}
