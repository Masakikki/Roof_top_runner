/* ============================================================================
 * CONFIG - Centralized tunable parameters for Rooftop Runner
 * ============================================================================ */
export const CONFIG = {
  // Forward speed & pacing
  runSpeed: 16.5,             // Base forward speed (world units / sec)
  speedRampMax: 7.5,          // Max extra speed added over long runs
  speedRampDist: 3500,        // Distance (m) to reach max speed
  metersPerUnit: 1.25,        // World units to meters (500m ~ 24s at base speed)

  // Variable Jump & Double Jump physics (no gliding / no umbrella)
  gravity: 40.0,              // Standard falling gravity
  jumpHoldGravity: 21.5,      // Reduced gravity while holding jump button on ascent
  jumpVelocity: 12.6,         // Initial upward impulse on ground jump
  jumpHoldMax: 0.25,          // Max seconds hold extends jump apex
  jumpCutVelocity: 5.2,       // Upward velocity cap when releasing jump early
  doubleJumpVelocity: 11.8,   // Upward impulse for mid-air double jump
  doubleJumpHoldMax: 0.16,    // Max hold window for double jump
  maxFallSpeed: 28.0,         // Terminal fall speed
  coyoteTime: 0.11,           // Grace period to jump right after running off an edge
  jumpBufferTime: 0.13,       // Pre-landing jump input buffer
  fallCamFreezeDrop: 0.55,    // Depth below local rooftops where camera stops following downward
  fallGameOverDrop: 8.8,      // Fall depth below reference roof height for game over

  // Lateral steering (Mouse & Keyboard) - calmer speeds for fine positioning
  lateralSpeed: 10.2,         // Keyboard lateral speed
  mouseTrackGain: 5.4,        // Mouse steering responsiveness
  steerRangeNormal: 4.5,      // Lateral range around active corridor on normal/curved runs
  steerRangeSplit: 6.4,       // Wider lateral range at branch choice point
  roofEdgeGrace: 0.34,        // Forgiving lateral edge margin when landing

  // Touch controls (Swipe left/right to steer, Flick up to jump & double jump)
  touchSwipeThresholdPx: 14,       // Horizontal drag distance (px) to classify as swipe
  touchFlickUpThresholdPx: 22,     // Upward drag distance (px) to trigger initial flick jump
  touchFlickUpDominance: 1.2,      // Required upward-to-horizontal ratio for initial flick
  touchFlickMaxDurationMs: 320,    // Max gesture window (ms) for an initial upward flick
  touchDragFlickUpThresholdPx: 26, // Upward stroke (px) to trigger jump mid-drag without lifting
  touchDragFlickDominance: 1.45,   // Stricter upward ratio mid-drag to prevent diagonal false jumps
  touchDragFlickWindowMs: 160,     // Recent sample window (ms) for mid-drag upward flick
  touchDragFlickMinVel: 0.25,      // Min upward speed (px/ms) for mid-drag flick
  touchFlickCooldownMs: 180,       // Cooldown (ms) preventing one flick from double-triggering
  touchFlickJumpHoldMs: 260,       // Auto-release window (ms) so flick jump achieves full jump arc
  touchDragSpanRatio: 0.65,        // Fraction of viewport width mapping to full -1..+1 steering range

  // Rooftop & gap generation
  roofHalfW: 3.45,            // Standard single-lane half-width
  highRiseHalfW: 2.55,        // Narrower rooftops in High-Rise district
  branchSplitOffset: 3.8,     // Initial half-separation of Left/Right branches
  branchStepShift: 3.2,       // Extra outward divergence per branch pair (irreversible!)
  branchHalfW: 2.38,          // Half-width of each branched rooftop
  branchCurveStrength: 0.0018,// Gentle pseudo-3D visual curvature intensity during branch turns
  branchCurveSmoothRate: 2.4, // Smoothing speed for entering/exiting curves
  branchCurveEaseInRatio: 0.32,  // Portion of branch length to smoothly ramp into curve
  branchCurveEaseOutRatio: 0.36, // Portion of branch length to smoothly ramp back to straight
  roofMinLen: 12.5,
  roofMaxLen: 20.5,
  gapMin: 5.2,
  gapMax: 9.6,
  gapGrowDist: 1600,
  perfectEdgeMargin: 2.0,     // Distance from front/back roof edge for PERFECT landing

  // Route branching cadence (irreversible branching tree)
  branchStartDist: 115,       // First route branch starts after this many meters
  branchIntervalMeters: 125,  // Minimum meters of open running after a branch before the next branch
  branchPairsCount: 3,        // Number of diverging roof pairs per branch
  normalRoofsBetweenBranches: 3, // Minimum straight rooftops between consecutive branches
  highRouteBoostY: 1.85,      // Vertical elevation of High Risk/Reward route
  lowRouteDropY: -0.5,        // Vertical offset of Low Safe route

  // Scoring, coins, combo & fever
  coinScore: 10,
  nearMissScore: 25,
  perfectScore: 30,
  comboWindow: 3.5,           // Generous seconds allowed between sparser coins to keep combo alive
  comboMultStep: 4,           // Multiplier = 1 + floor(combo / 4)
  feverCombo: 6,              // Achievable combo threshold to trigger Fever with sparser coins
  feverDuration: 6.0,         // Fever duration in seconds (x2 score)
  coinCollectRadius: 1.52,

  // Coin spawn density & counts (cleaner skyline, intentional collection)
  coinInitialCount: 3,        // Opening runway coins
  coinArcChance: 0.42,        // Probability of a coin arc over a normal gap
  coinLineChance: 0.38,       // Probability of a coin line on a normal rooftop
  coinArcCount: 3,            // Coins per gap arc
  coinLineCount: 2,           // Coins per rooftop line
  coinBranchHighArcCount: 3,  // Coins per gap arc on High-Reward branch
  coinBranchHighLineCount: 2, // Coins per roof line on High-Reward branch
  coinBranchLowLineCount: 1,  // Coins per roof on Safe Low branch
  coinPrepGuideCount: 1,      // Guide coins per side on branch prep roof
  coinGateLineCount: 3,       // Coins leading through a warp gate

  // Milestones, District Warps & City Warps
  milestoneStep: 500,         // Milestone & District Warp interval (meters)
  districtWarpStep: 500,      // District changes every 500m
  districtsPerCity: 4,        // City changes every 4 districts (2000m)
  cityWarpFxDuration: 2.8,    // Duration (s) of grand City Warp visual transition
  timeOfDayCycleMeters: 1600, // Full Day -> Sunset -> Night -> Dawn cycle (m)

  // Incoming Birds (obstacles)
  birdStartDist: 70,          // Start spawning ambient birds after this distance
  birdIntervalMin: 1.9,
  birdIntervalMax: 3.9,
  birdSpeed: 15.0,            // Additional approach speed toward player
  birdHitRadius: 1.02,
  birdNearMissRadius: 2.55,
  birdStaggerDuration: 0.45,  // Brief stumble/knockdown duration on hit (not instant death)
  birdKnockdownVy: -6.8,      // Downward velocity nudge when struck mid-air

  // Camera & perspective projection
  camH: 3.45,
  camBack: 10.6,
  camFollowX: 0.72,
  camFollowY: 0.65,
  focal: 1.12,
  horizonRatio: 0.44,

  // LocalStorage keys
  storageBestKey: "rooftopRunner_best_v1",
  storageMuteKey: "rooftopRunner_muted_v1",

  // Share links
  shareUrl: "https://x.gd/bBNYg",
  shareIntentBaseUrl: "https://twitter.com/intent/tweet?text="
};

export const RAINBOW_COLORS = [
  "#ff4d6d",
  "#ff9f1c",
  "#ffd43b",
  "#38d9a9",
  "#4dabf7",
  "#9775fa"
];

/* ============================================================================
 * Shared Math & Storage Utilities
 * ============================================================================ */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function lerpVec3(a, b, t) {
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t)
  ];
}

export function mulVec3(c, tint) {
  return [
    clamp(c[0] * tint[0], 0, 255),
    clamp(c[1] * tint[1], 0, 255),
    clamp(c[2] * tint[2], 0, 255)
  ];
}

export function rgbStr(c, alpha) {
  const r = Math.round(clamp(c[0], 0, 255));
  const g = Math.round(clamp(c[1], 0, 255));
  const b = Math.round(clamp(c[2], 0, 255));
  if (alpha !== undefined) {
    return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
  }
  return "rgb(" + r + "," + g + "," + b + ")";
}

export function safeGetStorage(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch (e) {
    return fallback;
  }
}

export function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (e) {
    // Ignore storage failures in restricted contexts
  }
}
