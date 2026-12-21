import {
  CONFIG,
  RAINBOW_COLORS,
  clamp,
  lerp,
  smoothstep,
  safeGetStorage,
  safeSetStorage
} from "./config.js";
import { t, getCityText, getDistrictText } from "./i18n.js";
import { DISTRICTS, CITIES } from "./themes.js";

/* ============================================================================
 * RooftopRunner - Parkour Physics, Irreversible Curving Tree Branches & Warps
 * ============================================================================ */
export class RooftopRunner {
  constructor(sound) {
    this.sound = sound;
    this.best = parseInt(safeGetStorage(CONFIG.storageBestKey, "0"), 10) || 0;
    this.onGameOver = null;

    // Input state
    this.jumpHeld = false;
    this.keys = { left: false, right: false };
    this.controlMode = "mouse"; // "mouse" or "keyboard"
    this.mouseNormX = 0;        // -1..1 across canvas
    this.lastMousePx = null;

    this.reset("title");
  }

  get distMeters() {
    return Math.floor(Math.max(0, this.maxDistUnits) * CONFIG.metersPerUnit);
  }

  get score() {
    return this.distMeters + this.bonusScore;
  }

  get currentCity() {
    return CITIES[this.cityIdx % CITIES.length];
  }

  get currentDistrict() {
    return DISTRICTS[this.districtIdx % DISTRICTS.length];
  }

  reset(initialState) {
    this.state = initialState || "title";
    this.time = 0;
    this.playTime = 0;
    this.maxDistUnits = 0;
    this.bonusScore = 0;
    this.coinsCollected = 0;
    this.isNewBest = false;

    // Combo & Fever
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.fever = 0;
    this.nearMissCount = 0;
    this.perfectCount = 0;

    // District & City Progression
    this.districtIdx = 0;
    this.cityIdx = 0;
    this.genDistrictIdx = 0;
    this.genCityIdx = 0;
    this.nextGateMeters = CONFIG.districtWarpStep;

    // Course & Tree-Branching State
    this.genMode = "normal"; // "normal" | "branchSplit"
    this.normalCount = 0;
    this.trackCenterX = 0;
    this.activeCorridorX = 0;
    this.prevCorridorX = 0;
    this.visualCurve = 0;    // Pseudo-3D lateral curve intensity (negative=left, positive=right)
    this.horizonPan = 0;     // Cumulative horizontal pan of distant skyline landmarks
    this.pendingBranch = null;
    this.branches = [];      // Recent branch history for corridor interpolation & cleanup
    this.branchChoices = []; // Track sequence of committed choices (-1 left, +1 right)
    this.nextBranchId = 1;
    this.lastBranchEndDistM = -9999;

    this.nextZ = 10;
    this.lastBaseTop = 0;
    this.refRoofTop = 0;

    // Jump, Fall Camera & Stagger Timers
    this.jumpHoldTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.birdStagger = 0;
    this.nextBirdTimer = 2.4;
    this.isFalling = false;
    this.fallFreezeY = 0;
    this.wallHit = false;
    this.wallHitTimer = 0;
    this.wallHitStartY = 0;
    this.wallBounceVz = 0;
    this.wallBumpCooldown = 0;

    // Banners & Camera Juice
    this.warpBanner = null;
    this.cityWarpFx = 0;
    this.cityWarpAccent = "#ffd43b";
    this.birdAlertTimer = 0;
    this.shake = 0;
    this.flashAlpha = 0;
    this.flashColor = "#ffffff";
    this.flashDecay = 1.35;
    this.overCooldown = 0;

    // World Entities
    this.roofs = [];
    this.coins = [];
    this.birds = [];
    this.gates = [];
    this.signboards = [];
    this.particles = [];
    this.popups = [];
    this.trail = [];

    // Player State (feet at y = roof.top)
    this.p = {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      onRoof: true,
      doubleJumped: false,
      doubleJumpSpin: 0,
      runPhase: 0,
      tilt: 0,
      landSquash: 0,
      scarf: []
    };
    for (let i = 0; i < 7; i++) {
      this.p.scarf.push({ x: 0, y: 1.32, z: i * 0.14 });
    }

    // Camera tracking
    this.camX = 0;
    this.camY = 0;

    // Flanking city buildings (stored with offsetX from active corridor so they wrap around curves!)
    this.cityBuildings = [];
    for (let i = 0; i < 72; i++) {
      const side = i % 2 ? 1 : -1;
      const offsetX = 16.5 + Math.random() * 28;
      this.cityBuildings.push(this._makeCityBuilding(side, offsetX, -Math.random() * 195 + 24, 0, 0));
    }

    // Generate initial safe runway & upcoming course
    this._spawnInitialRunway();
    this._ensureCourseAhead();
  }

  start() {
    this.sound.ensure();
    this.jumpHeld = false;
    this.reset("playing");
    this.sound.playJump();
  }

  /* ==========================================================================
   * Corridor Centerline Lookup (follows committed tree branches smoothly)
   * ========================================================================== */
  getCorridorX(z) {
    // Walk committed branches in order to compute smooth corridor X at any z
    let x = 0;
    for (let i = 0; i < this.branches.length; i++) {
      const br = this.branches[i];
      if (br.chosenSide === 0) {
        // Uncommitted branch ahead: corridor stays centered at baseX until choice
        if (z <= br.prepZStart) return br.baseX;
        continue;
      }
      const exitX = br.chosenSide < 0 ? br.leftExitX : br.rightExitX;
      if (z >= br.prepZStart) {
        return br.baseX;
      }
      if (z <= br.endZ) {
        x = exitX;
        continue;
      }
      // Smoothly follow the chosen branch from player's commit X at commitZ -> exitX at endZ (C1 smooth S-curve!)
      const startX = br.commitX !== undefined ? br.commitX : br.baseX + br.chosenSide * CONFIG.branchSplitOffset;
      if (z > br.commitZ) {
        const t0 = smoothstep((br.prepZStart - z) / Math.max(1, br.prepZStart - br.commitZ));
        return lerp(br.baseX, startX, t0);
      }
      const t1 = smoothstep((br.commitZ - z) / Math.max(1, br.commitZ - br.endZ));
      return lerp(startX, exitX, t1);
    }
    return this.branches.length > 0 ? x : this.trackCenterX;
  }

  getActiveBranchAt(z) {
    for (let i = this.branches.length - 1; i >= 0; i--) {
      const br = this.branches[i];
      if (z <= br.prepZStart + 14 && z >= br.endZ - 8) {
        return br;
      }
    }
    return null;
  }

  /* ==========================================================================
   * Jump Input Handlers (Variable Jump + Single Mid-Air Double Jump)
   * ========================================================================== */
  onJumpPress() {
    if (this.state !== "playing" || this.wallHit) return;
    this.sound.ensure();
    this.jumpHeld = true;
    this.jumpBufferTimer = CONFIG.jumpBufferTime;
    this._tryConsumeJump();
  }

  onJumpRelease() {
    this.jumpHeld = false;
    this.jumpHoldTimer = 0;
    if (this.state === "playing" && !this.p.onRoof && this.p.vy > CONFIG.jumpCutVelocity) {
      this.p.vy = lerp(this.p.vy, CONFIG.jumpCutVelocity, 0.58);
    }
  }

  _tryConsumeJump() {
    const p = this.p;
    if (this.jumpBufferTimer <= 0) return false;

    // 1. Grounded jump (or coyote-time jump right after leaving a ledge)
    if (p.onRoof || this.coyoteTimer > 0) {
      p.onRoof = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      p.vy = CONFIG.jumpVelocity;
      p.doubleJumped = false;
      p.doubleJumpSpin = 0;
      p.landSquash = -0.25;
      this.jumpHoldTimer = CONFIG.jumpHoldMax;
      this.sound.playJump();
      this.burst(p.x, p.y + 0.1, p.z, 7, "dust");
      return true;
    }

    // 2. Single mid-air Double Jump (resets on landing)
    if (!p.doubleJumped && this.birdStagger <= 0.16) {
      this.jumpBufferTimer = 0;
      p.doubleJumped = true;
      p.doubleJumpSpin = 1.0;
      p.vy = CONFIG.doubleJumpVelocity;
      this.jumpHoldTimer = CONFIG.doubleJumpHoldMax;
      this.sound.playDoubleJump();
      this.burst(p.x, p.y + 0.25, p.z, 14, this.fever > 0 ? "rainbow" : "air");
      return true;
    }

    return false;
  }

  /* ==========================================================================
   * Procedural Course Generator (Straight, Tree Branches, Signboards, Gates)
   * ========================================================================== */
  _makeCityBuilding(side, offsetX, z, districtIdx, cityIdx) {
    const dist = DISTRICTS[districtIdx % DISTRICTS.length];
    const city = CITIES[cityIdx % CITIES.length];
    const baseH = lerp(dist.cityHeightMin, dist.cityHeightMax, Math.random());
    const h = clamp(baseH * (city.heightScale || 1.0), 4.5, 42);
    const w = dist.roofStyle === "warehouse"
      ? 6.2 + Math.random() * 5.2
      : city.buildingStyle === "kyoto"
        ? 4.6 + Math.random() * 3.8
        : 4.0 + Math.random() * 5.2;
    const neonChance = clamp(dist.neonDensity + (city.neonBoost || 0), 0, 0.96);
    return {
      side,
      offsetX,
      h,
      w,
      z,
      shade: 0.84 + Math.random() * 0.32,
      seed: Math.floor(Math.random() * 10000),
      districtIdx,
      cityIdx,
      hasNeon: Math.random() < neonChance,
      neonSide: Math.random() < 0.5 ? -1 : 1,
      neonHueIdx: Math.floor(Math.random() * 5),
      hasCrane: dist.hasCranes && offsetX < 28 && Math.random() < 0.42,
      hasPalm: city.buildingStyle === "la" && offsetX < 27 && Math.random() < 0.65
    };
  }

  _makeRoofProps(cx, halfW, zStart, zEnd, districtIdx, cityIdx) {
    const props = [];
    const len = zEnd - zStart;
    if (len < 6) return props;
    const dist = DISTRICTS[districtIdx % DISTRICTS.length];
    const city = CITIES[(cityIdx || 0) % CITIES.length];
    const count = dist.roofStyle === "glass" ? 1 : 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const edgeSide = i % 2 === 0 ? -1 : 1;
      const px = cx + edgeSide * (halfW - 0.52 - Math.random() * 0.42);
      const pz = zStart + 1.8 + Math.random() * Math.max(1, len - 3.6);
      props.push({
        x: px,
        z: pz,
        w: 0.36 + Math.random() * 0.22,
        h: dist.roofStyle === "warehouse" ? 0.62 + Math.random() * 0.45 : 0.45 + Math.random() * 0.4,
        style: dist.roofStyle,
        cityStyle: city.buildingStyle,
        variant: i % 2
      });
    }
    return props;
  }

  _spawnInitialRunway() {
    const zEnd = 10;
    const zStart = -24;
    this.roofs.push({
      cx: 0,
      halfW: CONFIG.roofHalfW + 0.35,
      top: 0,
      zStart,
      zEnd,
      kind: "normal",
      isHighBranch: false,
      branchId: 0,
      branchSide: 0,
      districtIdx: 0,
      cityIdx: 0,
      props: this._makeRoofProps(0, CONFIG.roofHalfW + 0.35, zStart, zEnd, 0, 0)
    });
    for (let i = 0; i < CONFIG.coinInitialCount; i++) {
      this.coins.push({
        x: 0,
        y: 1.05,
        z: -8 - i * 3.8,
        taken: false,
        phase: i * 0.45
      });
    }
    this.nextZ = zStart;
    this.lastBaseTop = 0;
  }

  _ensureCourseAhead() {
    const horizonZ = this.p.z - 195;
    let safety = 0;
    while (this.nextZ > horizonZ && safety < 40) {
      // Hold generation beyond an uncommitted Y-fork until the player chooses Left or Right!
      // (All 3 diverging pairs are already pre-generated ~70u ahead of the signboard.)
      if (this.pendingBranch) break;
      safety++;
      this._spawnNextSegment();
    }
  }

  _currentSpeedFactor() {
    const distM = Math.max(0, -this.nextZ) * CONFIG.metersPerUnit;
    const speedBonus = CONFIG.speedRampMax * clamp(distM / CONFIG.speedRampDist, 0, 1);
    return (CONFIG.runSpeed + speedBonus) / CONFIG.runSpeed;
  }

  _spawnCoinLine(x, topY, zFrom, zTo, count) {
    if (count <= 0) return;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      this.coins.push({
        x,
        y: topY + 1.05,
        z: lerp(zFrom, zTo, t),
        taken: false,
        phase: i * 0.45
      });
    }
  }

  _spawnCoinArc(xFrom, xTo, yFrom, yTo, zFrom, zTo, count, arcHeight) {
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / (count + 1);
      const arc = Math.sin(t * Math.PI) * arcHeight;
      this.coins.push({
        x: lerp(xFrom, xTo, t),
        y: lerp(yFrom, yTo, t) + 1.18 + arc,
        z: lerp(zFrom, zTo, t),
        taken: false,
        phase: i * 0.5
      });
    }
  }

  _spawnNextSegment() {
    const nextGateZ = -this.nextGateMeters / CONFIG.metersPerUnit;
    const distToGate = this.nextZ - nextGateZ;
    const speedScale = this._currentSpeedFactor();
    const genDistM = Math.max(0, -this.nextZ) * CONFIG.metersPerUnit;
    const progress = clamp(genDistM / CONFIG.gapGrowDist, 0, 1);

    // Priority 1: Always place District / City Warp Gates on a clean STRAIGHT section
    if (distToGate <= 34) {
      this._spawnWarpGateRoof(nextGateZ);
      return;
    }

    // Priority 2: Spawn a new Irreversible Tree Branch (Signboard Prep + 3 Diverging Pairs)
    // Only if there is ample room before the next 500m Warp Gate!
    if (this.genMode === "branchSplit" && distToGate > 98) {
      this._spawnBranchTreeFork(speedScale, progress);
      return;
    }
    if (this.genMode === "branchSplit" && distToGate <= 98) {
      this.genMode = "normal";
    }

    // Priority 3: Standard Straight Rooftop along current trackCenterX
    const dist = DISTRICTS[this.genDistrictIdx % DISTRICTS.length];
    const gap = lerp(CONFIG.gapMin, CONFIG.gapMax, 0.24 + 0.76 * progress) * (0.84 + Math.random() * 0.3) * clamp(speedScale, 1, 1.24);
    const len = lerp(CONFIG.roofMaxLen, CONFIG.roofMinLen, progress * 0.42) * (0.85 + Math.random() * 0.3);

    const prevTop = this.lastBaseTop;
    const deltaY = (Math.random() - 0.48) * 2.3;
    const top = clamp(prevTop + deltaY, -2.0, 2.5);
    this.lastBaseTop = top;

    const zEnd = this.nextZ - gap;
    const zStart = zEnd - len;
    const cx = this.trackCenterX;

    this.roofs.push({
      cx,
      halfW: dist.roofHalfW,
      top,
      zStart,
      zEnd,
      kind: "normal",
      isHighBranch: false,
      branchId: 0,
      branchSide: 0,
      districtIdx: this.genDistrictIdx,
      cityIdx: this.genCityIdx,
      props: this._makeRoofProps(cx, dist.roofHalfW, zStart, zEnd, this.genDistrictIdx, this.genCityIdx)
    });

    const laneX = cx + (Math.random() - 0.5) * (dist.roofHalfW * 0.9);
    const spawnedArc = Math.random() < CONFIG.coinArcChance;
    if (spawnedArc) {
      this._spawnCoinArc(lerp(cx, laneX, 0.5), laneX, prevTop, top, this.nextZ, zEnd, CONFIG.coinArcCount, 1.8);
    }
    // Avoid cluttering the same roof with both a full gap arc and a long roof line
    if (!spawnedArc && Math.random() < CONFIG.coinLineChance) {
      const lineX = cx + (Math.random() - 0.5) * (dist.roofHalfW * 0.9);
      this._spawnCoinLine(lineX, top, zEnd - 3.0, zStart + 3.0, CONFIG.coinLineCount);
    }

    this.nextZ = zStart;
    this.normalCount++;

    // Schedule next tree branch only after ample straight running & with room before next gate
    const distAfter = this.nextZ - nextGateZ;
    const nextGenDistM = Math.max(0, -this.nextZ) * CONFIG.metersPerUnit;
    const distSinceLastBranch = nextGenDistM - this.lastBranchEndDistM;
    const minRoofs = this.lastBranchEndDistM < 0 ? 2 : CONFIG.normalRoofsBetweenBranches;
    if (
      this.state === "playing" &&
      nextGenDistM >= CONFIG.branchStartDist &&
      distSinceLastBranch >= CONFIG.branchIntervalMeters &&
      this.normalCount >= minRoofs &&
      distAfter > 98
    ) {
      this.genMode = "branchSplit";
    }
  }

  _spawnBranchTreeFork(speedScale, progress) {
    const baseX = this.trackCenterX;
    const gapToPrep = CONFIG.gapMin * 1.02 * clamp(speedScale, 1, 1.18);
    const prepLen = 18.0;
    const baseTop = clamp(this.lastBaseTop, -1.0, 1.7);
    this.lastBaseTop = baseTop;

    const prepZEnd = this.nextZ - gapToPrep;
    const prepZStart = prepZEnd - prepLen;
    const prepHalfW = 4.65;

    // 1. Branch Approach Roof with 3D Warning Signboard
    this.roofs.push({
      cx: baseX,
      halfW: prepHalfW,
      top: baseTop,
      zStart: prepZStart,
      zEnd: prepZEnd,
      kind: "prep",
      isHighBranch: false,
      branchId: 0,
      branchSide: 0,
      districtIdx: this.genDistrictIdx,
      cityIdx: this.genCityIdx,
      props: this._makeRoofProps(baseX, prepHalfW, prepZStart, prepZEnd, this.genDistrictIdx, this.genCityIdx)
    });

    const highSide = Math.random() < 0.5 ? -1 : 1; // -1 = Left High, +1 = Right High
    const branchId = this.nextBranchId++;

    this.signboards.push({
      x: baseX,
      y: baseTop,
      z: prepZStart + 6.4,
      highSide
    });

    // Guiding coins fanning toward Left and Right edges of Prep Roof
    this._spawnCoinLine(baseX - 2.3, baseTop, prepZStart + 3.2, prepZStart + 1.4, CONFIG.coinPrepGuideCount);
    this._spawnCoinLine(baseX + 2.3, baseTop, prepZStart + 3.2, prepZStart + 1.4, CONFIG.coinPrepGuideCount);

    // 2. Pre-generate 3 Diverging Pairs of Rooftops (Y-Fork!)
    //    Left diverges outward (-3.9 -> -7.5 -> -11.1), Right diverges outward (+3.9 -> +7.5 -> +11.1)
    let cursorZ = prepZStart;
    let prevLeftX = baseX - 2.3;
    let prevRightX = baseX + 2.3;
    let prevLeftTop = baseTop;
    let prevRightTop = baseTop;

    let leftExitX = baseX;
    let rightExitX = baseX;
    let leftExitTop = baseTop;
    let rightExitTop = baseTop;
    let commitZ = prepZStart - 4.0;

    const pairs = CONFIG.branchPairsCount;
    for (let i = 0; i < pairs; i++) {
      const shift = CONFIG.branchSplitOffset + i * CONFIG.branchStepShift;
      const leftX = baseX - shift;
      const rightX = baseX + shift;

      const baseGap = lerp(CONFIG.gapMin, CONFIG.gapMax * 0.78, progress) * clamp(speedScale, 1, 1.18);
      const len = 14.5 + (i === pairs - 1 ? 3.0 : 1.5);
      const highGap = i === 0 ? CONFIG.gapMin * 1.02 : baseGap * 0.96;
      const lowGap = baseGap * 0.84;

      const highTop = clamp(
        baseTop + CONFIG.highRouteBoostY + (i === 2 ? -0.4 : (i === 1 ? 0.25 : 0)),
        -1.2,
        3.6
      );
      const lowTop = clamp(
        baseTop + CONFIG.lowRouteDropY + (i === 2 ? 0.2 : 0),
        -2.0,
        2.0
      );

      const leftIsHigh = highSide < 0;
      const leftTop = leftIsHigh ? highTop : lowTop;
      const rightTop = leftIsHigh ? lowTop : highTop;

      const leftGap = leftIsHigh ? highGap : lowGap;
      const rightGap = leftIsHigh ? lowGap : highGap;

      const zEndLeft = cursorZ - leftGap;
      const zStartLeft = zEndLeft - (len + (Math.max(leftGap, rightGap) - leftGap));
      const zEndRight = cursorZ - rightGap;
      const zStartRight = zEndRight - (len + (Math.max(leftGap, rightGap) - rightGap));

      if (i === 0) {
        commitZ = Math.max(zEndLeft, zEndRight) + 1.2;
      }

      // Left Branch Roof
      this.roofs.push({
        cx: leftX,
        halfW: CONFIG.branchHalfW + (leftIsHigh ? 0 : 0.2),
        top: leftTop,
        zStart: zStartLeft,
        zEnd: zEndLeft,
        kind: leftIsHigh ? "branchHigh" : "branchLow",
        isHighBranch: leftIsHigh,
        branchId,
        branchSide: -1,
        districtIdx: this.genDistrictIdx,
        cityIdx: this.genCityIdx,
        props: this._makeRoofProps(leftX, CONFIG.branchHalfW, zStartLeft, zEndLeft, this.genDistrictIdx, this.genCityIdx)
      });

      // Right Branch Roof
      this.roofs.push({
        cx: rightX,
        halfW: CONFIG.branchHalfW + (!leftIsHigh ? 0 : 0.2),
        top: rightTop,
        zStart: zStartRight,
        zEnd: zEndRight,
        kind: !leftIsHigh ? "branchHigh" : "branchLow",
        isHighBranch: !leftIsHigh,
        branchId,
        branchSide: 1,
        districtIdx: this.genDistrictIdx,
        cityIdx: this.genCityIdx,
        props: this._makeRoofProps(rightX, CONFIG.branchHalfW, zStartRight, zEndRight, this.genDistrictIdx, this.genCityIdx)
      });

      // Coins & Birds tailored to High (Coins++ / Birds+) vs Low (Safe)
      if (leftIsHigh) {
        if (i !== 1) {
          this._spawnCoinArc(prevLeftX, leftX, prevLeftTop, leftTop, cursorZ, zEndLeft, CONFIG.coinBranchHighArcCount, 1.9);
        }
        this._spawnCoinLine(leftX, leftTop, zEndLeft - 3.0, zStartLeft + 3.0, CONFIG.coinBranchHighLineCount);
        if (i % 2 === 0) {
          this._spawnCoinLine(rightX, rightTop, zEndRight - 4.0, zStartRight + 4.0, CONFIG.coinBranchLowLineCount);
        }
      } else {
        if (i !== 1) {
          this._spawnCoinArc(prevRightX, rightX, prevRightTop, rightTop, cursorZ, zEndRight, CONFIG.coinBranchHighArcCount, 1.9);
        }
        this._spawnCoinLine(rightX, rightTop, zEndRight - 3.0, zStartRight + 3.0, CONFIG.coinBranchHighLineCount);
        if (i % 2 === 0) {
          this._spawnCoinLine(leftX, leftTop, zEndLeft - 4.0, zStartLeft + 4.0, CONFIG.coinBranchLowLineCount);
        }
      }

      // High-Route patrolling birds (paired along the high branch's curved path!)
      if (i < 2) {
        const hx = leftIsHigh ? leftX : rightX;
        const hTop = leftIsHigh ? leftTop : rightTop;
        const hStart = leftIsHigh ? zStartLeft : zStartRight;
        this.birds.push({
          x: hx + (Math.random() - 0.5) * 1.6,
          y: hTop + 1.4 + Math.random() * 1.2,
          z: hStart - 24 - i * 10,
          wingPhase: Math.random() * Math.PI * 2,
          bobPhase: Math.random() * Math.PI * 2,
          passed: false,
          hit: false,
          speedMult: 0.7,
          branchId,
          branchSide: highSide,
          followCorridor: false
        });
      }

      prevLeftX = leftX;
      prevRightX = rightX;
      prevLeftTop = leftTop;
      prevRightTop = rightTop;
      leftExitX = leftX;
      rightExitX = rightX;
      leftExitTop = leftTop;
      rightExitTop = rightTop;
      cursorZ = Math.min(zStartLeft, zStartRight);
    }

    const branchObj = {
      id: branchId,
      baseX,
      baseTop,
      prepZStart,
      commitZ,
      endZ: cursorZ,
      highSide,
      chosenSide: 0,
      leftExitX,
      rightExitX,
      leftExitTop,
      rightExitTop
    };

    this.branches.push(branchObj);
    this.pendingBranch = branchObj;
    this.nextZ = cursorZ;
    this.normalCount = 0;
    this.genMode = "normal";
  }

  _spawnWarpGateRoof(gateZ) {
    const cx = this.trackCenterX;
    const gap = Math.max(4.8, Math.min(7.8, this.nextZ - (gateZ + 10)));
    const zEnd = Math.min(this.nextZ - Math.max(4.5, gap * 0.5), gateZ + 12);
    const zStart = gateZ - 15;
    const top = clamp(this.lastBaseTop, -0.8, 1.5);
    this.lastBaseTop = top;

    const nextDistrictIdx = (this.genDistrictIdx + 1) % DISTRICTS.length;
    const isCityWarp = nextDistrictIdx === 0;
    const nextCityIdx = isCityWarp ? (this.genCityIdx + 1) % CITIES.length : this.genCityIdx;

    // Pre-gate straight approach deck
    this.roofs.push({
      cx,
      halfW: 4.4,
      top,
      zStart: gateZ,
      zEnd: Math.max(gateZ + 6, zEnd),
      kind: "gateApproach",
      isHighBranch: false,
      branchId: 0,
      branchSide: 0,
      districtIdx: this.genDistrictIdx,
      cityIdx: this.genCityIdx,
      props: []
    });

    // Post-gate straight exit deck in the NEW district / city style
    this.roofs.push({
      cx,
      halfW: 4.4,
      top,
      zStart,
      zEnd: gateZ,
      kind: "gateExit",
      isHighBranch: false,
      branchId: 0,
      branchSide: 0,
      districtIdx: nextDistrictIdx,
      cityIdx: nextCityIdx,
      props: []
    });

    // Glowing Warp Gate centered squarely on this straight runway!
    this.gates.push({
      cx,
      z: gateZ,
      y: top,
      halfW: 4.2,
      height: isCityWarp ? 7.2 : 5.8,
      meters: this.nextGateMeters,
      isCityWarp,
      nextDistrictIdx,
      nextCityIdx,
      color: isCityWarp ? CITIES[nextCityIdx].accent : DISTRICTS[nextDistrictIdx].gateColor,
      triggered: false
    });

    this._spawnCoinLine(cx, top, Math.max(gateZ + 6, zEnd) - 2.5, zStart + 2.5, CONFIG.coinGateLineCount);

    this.genDistrictIdx = nextDistrictIdx;
    this.genCityIdx = nextCityIdx;
    this.nextGateMeters += CONFIG.districtWarpStep;
    this.nextZ = zStart;
    this.normalCount = 0;
    this.genMode = "normal";
  }

  /* ==========================================================================
   * Ambient Birds, Particles & Popups
   * ========================================================================== */
  _spawnAmbientBird() {
    // Avoid spawning stray ambient birds in the middle of an uncommitted Y-fork
    if (this.pendingBranch) return;
    const p = this.p;
    const spawnZ = p.z - 92 - Math.random() * 20;
    const laneCenter = this.getCorridorX(spawnZ);
    const offset = (Math.random() - 0.5) * 4.4;
    const targetY = clamp(this.refRoofTop + 1.3 + Math.random() * 2.6, this.refRoofTop + 1.1, this.refRoofTop + 4.5);

    this.birds.push({
      x: laneCenter + offset,
      y: targetY,
      z: spawnZ,
      wingPhase: Math.random() * Math.PI * 2,
      bobPhase: Math.random() * Math.PI * 2,
      passed: false,
      hit: false,
      speedMult: 1.0,
      branchId: 0,
      branchSide: 0,
      followCorridor: true
    });
  }

  burst(x, y, z, count, mode) {
    for (let i = 0; i < count; i++) {
      let col = "#ffd43b";
      if (mode === "rainbow") col = RAINBOW_COLORS[i % RAINBOW_COLORS.length];
      else if (mode === "gold") col = i % 2 ? "#ffd43b" : "#fff3bf";
      else if (mode === "feather") col = i % 2 ? "#ffffff" : "#ff6b6b";
      else if (mode === "dust") col = "#e9f2fa";
      else if (mode === "air") col = i % 2 ? "#ffffff" : "#74c0fc";
      else if (mode === "nearmiss") col = i % 2 ? "#38d9a9" : "#ffffff";
      else if (mode === "warp") col = i % 2 ? "#00f0ff" : "#ffffff";

      const spread = mode === "rainbow" || mode === "warp" ? 11.5 : 7.5;
      this.particles.push({
        x, y, z,
        vx: (Math.random() - 0.5) * spread,
        vy: 1.5 + Math.random() * (mode === "rainbow" || mode === "warp" ? 9.5 : 5.5),
        vz: (Math.random() - 0.5) * spread,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        size: mode === "rainbow" || mode === "warp" ? 0.17 : 0.12,
        c: col
      });
    }
  }

  addPopup(x, y, z, text, color, scale) {
    this.popups.push({
      x, y, z,
      text,
      color: color || "#ffd43b",
      scale: scale || 1,
      life: 1.05,
      maxLife: 1.05
    });
  }

  /* ==========================================================================
   * Main Simulation Update
   * ========================================================================== */
  update(dt) {
    this.time += dt;
    const p = this.p;

    if (this.state === "title") {
      this._updateTitleDemo(dt);
      return;
    }

    if (this.state === "over") {
      if (this.overCooldown > 0) this.overCooldown -= dt;
      this._updateAmbientFX(dt);
      return;
    }

    // === PLAYING STATE ===
    this.playTime += dt;
    const distM = this.distMeters;

    // Timers
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.combo = 0;
      }
    }
    if (this.fever > 0) this.fever = Math.max(0, this.fever - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.birdStagger > 0) this.birdStagger = Math.max(0, this.birdStagger - dt);
    if (this.wallBumpCooldown > 0) this.wallBumpCooldown = Math.max(0, this.wallBumpCooldown - dt);
    if (this.birdAlertTimer > 0) this.birdAlertTimer = Math.max(0, this.birdAlertTimer - dt);
    if (this.warpBanner) {
      this.warpBanner.timer -= dt;
      if (this.warpBanner.timer <= 0) this.warpBanner = null;
    }

    // Forward speed ramps gently with distance (on front-wall bonk, rebound gently away from the wall instead of freezing!)
    const speedBonus = CONFIG.speedRampMax * clamp(distM / CONFIG.speedRampDist, 0, 1);
    const staggerSlow = this.birdStagger > 0 ? 0.84 : 1.0;
    const prevX = p.x;
    const prevZ = p.z;
    let forwardSpeed = 0;
    if (this.wallHit) {
      this.wallHitTimer += dt;
      // Rebound smoothly backward (+z) away from the wall face so player never clips through and scene stays alive
      p.z += this.wallBounceVz * dt;
      this.wallBounceVz = lerp(this.wallBounceVz, 0, Math.min(1, dt * 4.5));
    } else {
      forwardSpeed = (CONFIG.runSpeed + speedBonus) * staggerSlow;
      p.z -= forwardSpeed * dt;
      if (-p.z > this.maxDistUnits) this.maxDistUnits = -p.z;
    }

    // Check irreversible branch commitment as player leaps off Prep Roof!
    this._checkBranchCommitment();

    // Corridor centerline & sweeping pseudo-3D visual curvature (smoothly eased, zero jump!)
    const prevCorridorX = this.activeCorridorX;
    const targetCorridorX = this.getCorridorX(p.z);
    this.activeCorridorX = lerp(this.activeCorridorX, targetCorridorX, Math.min(1, dt * 6.5));
    const corridorDelta = this.activeCorridorX - prevCorridorX;
    this.prevCorridorX = this.activeCorridorX;

    const activeBranch = this.getActiveBranchAt(p.z);
    const inCommittedCurve = !!(
      activeBranch &&
      activeBranch.chosenSide !== 0 &&
      p.z <= activeBranch.commitZ + 2 &&
      p.z >= activeBranch.endZ - 6
    );
    const nearUncommittedSplit = !!(
      activeBranch &&
      activeBranch.chosenSide === 0 &&
      p.z <= activeBranch.prepZStart + 18
    );

    // Smooth C1 S-curve envelope: eases gently into the bend and unwinds smoothly back to straight
    let targetCurve = 0;
    if (inCommittedCurve) {
      const curveStartZ = activeBranch.commitZ + 2;
      const curveEndZ = activeBranch.endZ - 6;
      const t = clamp((curveStartZ - p.z) / Math.max(1, curveStartZ - curveEndZ), 0, 1);
      const easeIn = smoothstep(t / Math.max(0.05, CONFIG.branchCurveEaseInRatio));
      const easeOut = smoothstep((1 - t) / Math.max(0.05, CONFIG.branchCurveEaseOutRatio));
      targetCurve = activeBranch.chosenSide * CONFIG.branchCurveStrength * easeIn * easeOut;
    }
    this.visualCurve = lerp(this.visualCurve, targetCurve, Math.min(1, dt * CONFIG.branchCurveSmoothRate));
    this.horizonPan += this.visualCurve * forwardSpeed * dt * 260;

    // Lateral Steering around the active corridor (grounded only: Mouse/Touch OR Keyboard ←→ / A・D)
    const steerRange = nearUncommittedSplit ? CONFIG.steerRangeSplit : CONFIG.steerRangeNormal;
    let steerVel = 0;
    const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);

    if (p.onRoof && !this.wallHit) {
      if (keyDir !== 0) {
        this.controlMode = "keyboard";
        steerVel = keyDir * CONFIG.lateralSpeed;
      } else if (this.controlMode === "mouse") {
        const targetX = this.activeCorridorX + this.mouseNormX * (steerRange + 0.35);
        const diff = targetX - p.x;
        steerVel = clamp(diff * CONFIG.mouseTrackGain, -CONFIG.lateralSpeed * 1.15, CONFIG.lateralSpeed * 1.15);
      }
      p.vx = lerp(p.vx, steerVel, Math.min(1, dt * 11));
    } else if (!this.wallHit) {
      // Disallow lateral movement while jumping or falling
      p.vx = 0;
    } else {
      p.vx = lerp(p.vx, 0, Math.min(1, dt * 11));
    }

    // Gently carry player along curved track drift in keyboard mode or while airborne
    // so relative lane offset stays intact across curved branch gaps without mid-air steering
    if ((this.controlMode === "keyboard" || !p.onRoof) && inCommittedCurve && !this.isFalling && !this.wallHit) {
      p.x += corridorDelta;
    }
    p.x = clamp(
      p.x + p.vx * dt,
      this.activeCorridorX - steerRange,
      this.activeCorridorX + steerRange
    );
    p.tilt = clamp(p.vx / CONFIG.lateralSpeed + this.visualCurve * 42, -1, 1);

    // Vertical Physics & Multi-Lane Rooftop Landing
    const prevY = p.y;
    const localFloorY = this._getMinNearbyRoofTop(p.z);

    if (p.onRoof) {
      const support = this._findSupportingRoof(p.x, p.z, p.y);
      if (!support) {
        p.onRoof = false;
        this.coyoteTimer = CONFIG.coyoteTime;
      } else {
        p.y = support.top;
        p.vy = 0;
        this.refRoofTop = support.top;
        this.isFalling = false;
        p.runPhase += forwardSpeed * dt * 0.85;
      }
      if (this.jumpBufferTimer > 0) this._tryConsumeJump();
    } else {
      let g = CONFIG.gravity;
      if (this.jumpHeld && this.jumpHoldTimer > 0 && p.vy > 0) {
        g = CONFIG.jumpHoldGravity;
        this.jumpHoldTimer = Math.max(0, this.jumpHoldTimer - dt);
      }
      p.vy = Math.max(-CONFIG.maxFallSpeed, p.vy - g * dt);
      p.y += p.vy * dt;

      if (p.doubleJumpSpin > 0) {
        p.doubleJumpSpin = Math.max(0, p.doubleJumpSpin - dt * 3.1);
      }

      // Swept landing check (top surface always takes priority if clearing the ledge!)
      if (!this.wallHit && p.vy <= 0) {
        const landing = this._findLandingRoof(p.x, p.z, prevY, p.y);
        if (landing) {
          p.onRoof = true;
          p.y = landing.top;
          p.vy = 0;
          p.doubleJumped = false;
          p.doubleJumpSpin = 0;
          p.landSquash = 0.32;
          this.refRoofTop = landing.top;
          this.isFalling = false;

          const distFromFront = Math.abs(landing.zEnd - p.z);
          const distFromBack = Math.abs(p.z - landing.zStart);
          const isPerfect =
            distFromFront <= CONFIG.perfectEdgeMargin ||
            distFromBack <= CONFIG.perfectEdgeMargin * 0.7;

          if (isPerfect) {
            const mult = this.fever > 0 ? 2 : 1;
            this.bonusScore += CONFIG.perfectScore * mult;
            this.perfectCount++;
            this.sound.playLand(true);
            this.burst(p.x, p.y + 0.15, p.z, 20, "gold");
            this.shake = Math.max(this.shake, 0.2);
            this.addPopup(
              p.x,
              p.y + 2.3,
              p.z,
              t(mult > 1 ? "popupPerfectFever" : "popupPerfect"),
              "#ffd43b",
              1.18
            );
          } else {
            this.sound.playLand(false);
            this.burst(p.x, p.y + 0.1, p.z, 8, this.fever > 0 ? "rainbow" : "dust");
            this.shake = Math.max(this.shake, 0.07);
          }

          if (this.jumpBufferTimer > 0) {
            this._tryConsumeJump();
          }
        }
      }

      // Building Wall Collision (front face & left/right side walls when below roof ledge)
      if (!p.onRoof && !this.wallHit) {
        this._resolveWallCollisions(prevX, prevY, prevZ);
      }

      // Detect falling below rooftops -> freeze camera at rooftop height!
      if (!p.onRoof && (this.wallHit || p.y < localFloorY - CONFIG.fallCamFreezeDrop)) {
        if (!this.isFalling) {
          this.isFalling = true;
          this.fallFreezeY = localFloorY;
        }
      } else {
        this.isFalling = false;
      }

      // Game Over once fallen well below rooftops (plus crisp bounded timeout after a front-wall bonk)
      const fellBelowRoofs = p.y < localFloorY - CONFIG.fallGameOverDrop;
      const wallFallDone = this.wallHit && (p.y < this.wallHitStartY - 5.8 || this.wallHitTimer >= 0.78);
      if (fellBelowRoofs || wallFallDone) {
        this._endRun();
        return;
      }
    }

    // Smooth landing squash & scarf trail
    p.landSquash = lerp(p.landSquash, 0, Math.min(1, dt * 12));
    this._updateScarf(dt, forwardSpeed);

    // Camera Tracking: follow normally on roofs / jumps / double-jumps,
    // STOP following downward when falling so the runner visibly plunges off the bottom!
    if (this.isFalling) {
      // Anchor camera cleanly at the rooftop height while player falls away below
      this.camY = lerp(this.camY, this.fallFreezeY, Math.min(1, dt * 8.0));
    } else {
      const targetCamX = lerp(this.activeCorridorX, p.x, CONFIG.camFollowX);
      const targetCamY = p.onRoof ? p.y : lerp(this.refRoofTop, p.y, CONFIG.camFollowY);
      this.camX = lerp(this.camX, targetCamX, Math.min(1, dt * 8.0));
      this.camY = lerp(this.camY, targetCamY, Math.min(1, dt * 6.8));
    }

    // Coins, Warp Gates, Birds & Fever Trail
    this._updateCoins();
    this._updateGates(prevZ);
    this._updateBirds(dt, distM);

    if (this.fever > 0) {
      this.trail.push({ x: p.x, y: p.y + 1.15, z: p.z + 0.35, life: 0.45 });
      if (Math.random() < dt * 28) {
        this.burst(p.x, p.y + 0.8, p.z + 0.4, 2, "rainbow");
      }
    }
    for (const tr of this.trail) tr.life -= dt;
    this.trail = this.trail.filter((tr) => tr.life > 0);

    // Generate course ahead & cull behind
    this._ensureCourseAhead();
    this.roofs = this.roofs.filter((r) => r.zStart <= p.z + 26);
    this.signboards = this.signboards.filter((s) => s.z <= p.z + 18);
    this.gates = this.gates.filter((g) => g.z <= p.z + 20);
    // Prune very old branch records (keep recent ones for corridor lookup)
    while (this.branches.length > 6 && this.branches[0].endZ > p.z + 60) {
      this.branches.shift();
    }
    this._recycleCityBuildings();

    this._updateAmbientFX(dt);
  }

  _checkBranchCommitment() {
    const br = this.pendingBranch;
    if (!br) return;
    if (this.p.z <= br.commitZ) {
      // Lock player's irreversible choice based on which side of the split they moved to
      const chosen = this.p.x < br.baseX ? -1 : 1;
      br.chosenSide = chosen;
      br.commitX = clamp(this.p.x, br.baseX - CONFIG.branchSplitOffset - 1.5, br.baseX + CONFIG.branchSplitOffset + 1.5);
      this.pendingBranch = null;
      this.branchChoices.push(chosen);

      // Advance logical course anchor to the exit of the chosen branch (forms endless tree!)
      this.trackCenterX = chosen < 0 ? br.leftExitX : br.rightExitX;
      this.lastBaseTop = chosen < 0 ? br.leftExitTop : br.rightExitTop;
      this.lastBranchEndDistM = Math.max(0, -br.endZ) * CONFIG.metersPerUnit;
      this.nextZ = br.endZ;
      this.normalCount = 0;
      this.genMode = "normal";

      // Immediately generate the continuation (next tree branch or straight warp gate) ahead!
      this._ensureCourseAhead();
    }
  }

  _getMinNearbyRoofTop(pz) {
    let minTop = Infinity;
    for (let i = 0; i < this.roofs.length; i++) {
      const r = this.roofs[i];
      if (
        pz <= r.zEnd + 9 &&
        pz >= r.zStart - 9 &&
        Math.abs(r.cx - this.activeCorridorX) <= 7.5
      ) {
        if (r.top < minTop) minTop = r.top;
      }
    }
    return minTop === Infinity ? this.refRoofTop : minTop;
  }

  _updateTitleDemo(dt) {
    const p = this.p;
    const speed = 11.5;
    p.z -= speed * dt;
    p.x = Math.sin(this.time * 0.65) * 1.3;
    p.tilt = Math.cos(this.time * 0.65) * 0.25;

    const roof = this._findSupportingRoof(p.x, p.z, p.y);
    if (roof) {
      p.onRoof = true;
      p.y = lerp(p.y, roof.top, Math.min(1, dt * 10));
      p.vy = 0;
      p.runPhase += speed * dt * 0.85;
    } else {
      if (p.onRoof) {
        p.onRoof = false;
        p.vy = 11.5;
      }
      p.vy -= 30 * dt;
      p.y += p.vy * dt;
      const land = this.roofs.find(
        (r) => p.z <= r.zEnd && p.z >= r.zStart && Math.abs(p.x - r.cx) <= r.halfW
      );
      if (land && p.y <= land.top) {
        p.y = land.top;
        p.vy = 0;
        p.onRoof = true;
      }
      if (p.y < -3) p.y = 0.5;
    }

    this.camX = lerp(this.camX, p.x * 0.6, Math.min(1, dt * 6));
    this.camY = lerp(this.camY, p.y, Math.min(1, dt * 5));
    this._updateScarf(dt, speed);

    this._ensureCourseAhead();
    this.roofs = this.roofs.filter((r) => r.zStart <= p.z + 24);
    this.coins = this.coins.filter((c) => c.z <= p.z + 18);
    this.signboards = this.signboards.filter((s) => s.z <= p.z + 18);
    this.gates = this.gates.filter((g) => g.z <= p.z + 18);
    this._recycleCityBuildings();
  }

  _findSupportingRoof(px, pz, py) {
    for (let i = 0; i < this.roofs.length; i++) {
      const r = this.roofs[i];
      if (
        pz <= r.zEnd + 0.15 &&
        pz >= r.zStart - 0.15 &&
        Math.abs(px - r.cx) <= r.halfW + CONFIG.roofEdgeGrace &&
        Math.abs(py - r.top) <= 0.65
      ) {
        return r;
      }
    }
    return null;
  }

  _resolveWallCollisions(prevX, prevY, prevZ) {
    const p = this.p;
    for (let i = 0; i < this.roofs.length; i++) {
      const r = this.roofs[i];
      // Only collide with vertical walls when strictly below the roof's top landing ledge
      if (p.y >= r.top - 0.52 || p.y < r.top - 16.5) continue;

      // 1. Front Wall Hit (jumped short of the building's front face at zEnd)
      if (
        prevZ >= r.zEnd + 0.02 &&
        p.z <= r.zEnd + 0.38 &&
        Math.abs(p.x - r.cx) <= r.halfW + 0.16
      ) {
        p.z = r.zEnd + 0.4;
        this.wallHit = true;
        this.wallHitTimer = 0;
        this.wallHitStartY = p.y;
        this.wallBounceVz = 6.2; // Gentle bounce back off the wall face (never clips through!)
        p.vy = Math.min(p.vy, -5.2);
        p.vx = clamp(p.vx * -0.35, -3.0, 3.0);
        p.doubleJumped = true;
        this.jumpHoldTimer = 0;
        this.isFalling = true;
        // Keep camera at current/roof level without yanking it upward above the player
        this.fallFreezeY = Math.min(this.camY, r.top);
        this.shake = Math.max(this.shake, 0.34);
        this.sound.playWallHit();
        this.burst(p.x, p.y + 0.9, r.zEnd + 0.28, 16, "dust");
        this.addPopup(p.x, p.y + 1.9, r.zEnd + 0.28, t("popupWallHit"), "#ff8787", 1.1);
        return;
      }

      // 2. Side Wall Hit (steered horizontally into left/right side of a building while below roof top)
      if (
        p.z < r.zEnd + 0.22 &&
        p.z > r.zStart - 0.15 &&
        Math.abs(p.x - r.cx) < r.halfW + 0.24
      ) {
        const pushLeft = prevX < r.cx;
        p.x = pushLeft ? r.cx - r.halfW - 0.28 : r.cx + r.halfW + 0.28;
        p.vx = pushLeft ? -4.2 : 4.2;
        if (this.wallBumpCooldown <= 0) {
          this.wallBumpCooldown = 0.4;
          this.shake = Math.max(this.shake, 0.22);
          this.sound.playWallHit();
          this.burst(p.x, p.y + 0.85, p.z, 10, "dust");
          this.addPopup(p.x, p.y + 1.7, p.z, t("popupWallHit"), "#ffa8a8", 0.98);
        }
      }
    }
  }

  _findLandingRoof(px, pz, prevY, curY) {
    let best = null;
    for (let i = 0; i < this.roofs.length; i++) {
      const r = this.roofs[i];
      if (
        pz <= r.zEnd + 0.35 &&
        pz >= r.zStart - 0.2 &&
        Math.abs(px - r.cx) <= r.halfW + CONFIG.roofEdgeGrace &&
        prevY >= r.top - 0.55 &&
        curY <= r.top + 0.4
      ) {
        if (!best || r.top > best.top) best = r;
      }
    }
    return best;
  }

  _updateScarf(dt, forwardSpeed) {
    const p = this.p;
    const neckX = p.x;
    const neckY = p.y + 1.32 + (p.onRoof ? Math.abs(Math.sin(p.runPhase)) * 0.06 : 0);
    const neckZ = p.z + 0.08;
    p.scarf[0].x = neckX;
    p.scarf[0].y = neckY;
    p.scarf[0].z = neckZ;

    const segDist = 0.14;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      const flutterX = Math.sin(this.time * 16 - i * 0.85) * (0.045 + i * 0.014) - p.tilt * 0.085 + 0.04;
      const flutterY = Math.cos(this.time * 13 - i * 0.7) * 0.03 - 0.065 - clamp(p.vy * 0.01, -0.09, 0.11);
      const targetX = prev.x + flutterX;
      const targetY = prev.y + flutterY;
      const targetZ = prev.z + segDist * clamp(forwardSpeed / 18, 0.8, 1.15);
      const follow = Math.min(1, dt * 24);
      cur.x = lerp(cur.x, targetX, follow);
      cur.y = lerp(cur.y, targetY, follow);
      cur.z = lerp(cur.z, targetZ, follow);
    }
  }

  _updateCoins() {
    const p = this.p;
    const bodyY = p.y + 0.95;

    for (const c of this.coins) {
      if (c.taken) continue;
      const d = Math.hypot(c.x - p.x, c.y - bodyY, c.z - p.z);
      if (d < CONFIG.coinCollectRadius) {
        c.taken = true;
        this.coinsCollected++;
        this.combo++;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.comboTimer = CONFIG.comboWindow;

        const comboMult = 1 + Math.floor(this.combo / CONFIG.comboMultStep);
        const feverMult = this.fever > 0 ? 2 : 1;
        const gain = CONFIG.coinScore * comboMult * feverMult;
        this.bonusScore += gain;

        this.sound.playCoin(this.combo, this.fever > 0);
        this.burst(c.x, c.y, c.z, this.fever > 0 ? 18 : 10, this.fever > 0 ? "rainbow" : "gold");
        this.addPopup(
          c.x,
          c.y + 0.9,
          c.z,
          "+" + gain,
          this.fever > 0 ? "#ff6b9d" : "#ffd43b",
          this.fever > 0 ? 1.12 : 1.0
        );

        if (this.combo > 0 && this.combo % CONFIG.feverCombo === 0) {
          this.fever = CONFIG.feverDuration;
          this.sound.playFever();
          this.shake = Math.max(this.shake, 0.28);
          this.flashColor = "#ffe3f1";
          this.flashAlpha = 0.28;
          this.burst(p.x, p.y + 1.4, p.z, 52, "rainbow");
          this.addPopup(p.x, p.y + 2.6, p.z, t("popupFever"), "#ff4d94", 1.35);
        }
      }
    }

    this.coins = this.coins.filter((c) => !c.taken && c.z < p.z + 16);
  }

  _updateGates(prevZ) {
    const p = this.p;
    for (const g of this.gates) {
      if (!g.triggered && prevZ >= g.z && p.z <= g.z) {
        g.triggered = true;
        this.districtIdx = g.nextDistrictIdx;
        this.cityIdx = g.nextCityIdx;

        const newCity = CITIES[this.cityIdx % CITIES.length];
        const newDistrict = DISTRICTS[this.districtIdx % DISTRICTS.length];
        const cityText = getCityText(newCity.id);
        const districtText = getDistrictText(newDistrict.id);

        if (g.isCityWarp) {
          // Grand City Warp transition (bright white flash + light tunnel + large banner; gameplay never pauses!)
          this.flashColor = "#ffffff";
          this.flashAlpha = 0.92;
          this.flashDecay = 0.85;
          this.cityWarpFx = CONFIG.cityWarpFxDuration;
          this.cityWarpAccent = newCity.accent;
          this.shake = Math.max(this.shake, 0.5);
          this.sound.playCityWarp();
          this.burst(p.x, p.y + 1.8, p.z - 2, 85, "rainbow");
          this.burst(p.x, p.y + 1.6, p.z - 2, 42, "gold");
          this.warpBanner = {
            title: t("warpCityTitle", cityText.name),
            subtitle: t("warpCitySub", cityText.subtitle, districtText.name),
            milestoneText: t("warpCityMilestone", g.meters),
            isCityWarp: true,
            timer: 3.8,
            maxTimer: 3.8
          };
        } else {
          // Lighter District Warp transition
          this.flashColor = g.color;
          this.flashAlpha = 0.38;
          this.flashDecay = 1.45;
          this.shake = Math.max(this.shake, 0.28);
          this.sound.playDistrictWarp();
          this.burst(p.x, p.y + 1.5, p.z - 2, 48, "rainbow");
          this.burst(p.x, p.y + 1.5, p.z - 2, 20, "warp");
          this.warpBanner = {
            title: t("warpDistrictTitle", districtText.name),
            subtitle: t("warpDistrictSub", cityText.name, districtText.subtitle),
            milestoneText: t("warpDistrictMilestone", g.meters),
            isCityWarp: false,
            timer: 2.6,
            maxTimer: 2.6
          };
        }

        for (const b of this.cityBuildings) {
          if (b.z < p.z - 20) {
            const fresh = this._makeCityBuilding(b.side, b.offsetX, b.z, this.districtIdx, this.cityIdx);
            Object.assign(b, fresh);
          }
        }
      }
    }
  }

  _updateBirds(dt, distM) {
    const p = this.p;
    const bodyY = p.y + 0.95;

    if (distM >= CONFIG.birdStartDist) {
      this.nextBirdTimer -= dt;
      if (this.nextBirdTimer <= 0) {
        this._spawnAmbientBird();
        const progress = clamp((distM - CONFIG.birdStartDist) / 1800, 0, 1);
        const minI = lerp(CONFIG.birdIntervalMin + 1.0, CONFIG.birdIntervalMin, progress);
        const maxI = lerp(CONFIG.birdIntervalMax + 0.7, CONFIG.birdIntervalMax - 0.5, progress);
        this.nextBirdTimer = lerp(minI, maxI, Math.random());
      }
    }

    for (const b of this.birds) {
      const prevBZ = b.z;
      b.z += CONFIG.birdSpeed * (b.speedMult || 1.0) * dt;
      // Ambient birds smoothly follow the curving corridor centerline toward the runner
      if (b.followCorridor) {
        b.x += this.getCorridorX(b.z) - this.getCorridorX(prevBZ);
      }
      b.wingPhase += dt * 15;
      b.bobPhase += dt * 4.5;
      const by = b.y + Math.sin(b.bobPhase) * 0.24;

      if (!b.hit) {
        const d3 = Math.hypot(b.x - p.x, by - bodyY, (b.z - p.z) * 0.78);
        if (d3 < CONFIG.birdHitRadius) {
          b.hit = true;
          b.passed = true;

          this.combo = 0;
          this.comboTimer = 0;
          this.fever = 0;
          this.birdStagger = CONFIG.birdStaggerDuration;
          this.birdAlertTimer = 1.4;
          this.jumpHoldTimer = 0;

          if (!p.onRoof) {
            p.vy = Math.min(p.vy, CONFIG.birdKnockdownVy);
          } else {
            p.vx += (p.x >= b.x ? 1 : -1) * 5.2;
          }

          this.shake = Math.max(this.shake, 0.42);
          this.flashColor = "#ff5964";
          this.flashAlpha = 0.28;
          this.sound.playBirdHit();
          this.burst(b.x, by, b.z, 24, "feather");
          this.addPopup(p.x, p.y + 2.3, p.z, t("popupBirdHit"), "#ff4d6d", 1.2);
        } else if (!b.passed && b.z >= p.z) {
          b.passed = true;
          const dPlane = Math.hypot(b.x - p.x, by - bodyY);
          if (dPlane < CONFIG.birdNearMissRadius) {
            const mult = this.fever > 0 ? 2 : 1;
            this.bonusScore += CONFIG.nearMissScore * mult;
            this.nearMissCount++;
            this.sound.playNearMiss();
            this.burst(p.x, bodyY + 0.3, p.z, 16, "nearmiss");
            this.addPopup(
              p.x,
              p.y + 2.2,
              p.z,
              t(mult > 1 ? "popupNearMissFever" : "popupNearMiss"),
              "#38d9a9",
              1.18
            );
          }
        }
      }
    }

    this.birds = this.birds.filter((b) => b.z < p.z + 18);
  }

  _recycleCityBuildings() {
    const p = this.p;
    const upcomingGate = this.gates.find((g) => !g.triggered);
    for (const c of this.cityBuildings) {
      if (c.z > p.z + 28) {
        const newZ = c.z - 210;
        let dIdx = this.districtIdx;
        let cIdx = this.cityIdx;
        if (upcomingGate && newZ < upcomingGate.z) {
          dIdx = upcomingGate.nextDistrictIdx;
          cIdx = upcomingGate.nextCityIdx;
        }
        Object.assign(c, this._makeCityBuilding(c.side, 16.5 + Math.random() * 28, newZ, dIdx, cIdx));
      }
    }
  }

  _updateAmbientFX(dt) {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.4);
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * (this.flashDecay || 1.35));
    if (this.cityWarpFx > 0) this.cityWarpFx = Math.max(0, this.cityWarpFx - dt);

    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy -= 14.0 * dt;
      pt.z += pt.vz * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    for (const pp of this.popups) {
      pp.y += 2.4 * dt;
      pp.life -= dt;
    }
    this.popups = this.popups.filter((pp) => pp.life > 0);
  }

  _endRun() {
    this.state = "over";
    this.overCooldown = 0.4;
    this.shake = 0.45;
    this.sound.playGameOver();

    const finalScore = this.score;
    if (finalScore > this.best) {
      this.best = finalScore;
      this.isNewBest = true;
      safeSetStorage(CONFIG.storageBestKey, this.best);
    }
    if (typeof this.onGameOver === "function") {
      this.onGameOver(finalScore);
    }
  }
}
