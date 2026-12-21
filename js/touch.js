import { CONFIG, clamp } from "./config.js";

/* ============================================================================
 * TouchController - Smartphone Swipe-to-Steer & Flick-Up-to-Jump Handler
 *
 * - Classifies touches by movement direction:
 *   - Quick upward flick (-dy >= threshold & upward-dominant) -> jump / double jump
 *   - Horizontal drag (|dx| >= threshold & |dx| >= upDist) -> steer while grounded
 *   - Stationary taps do not trigger jumps
 * - Supports continuous one-finger play: flicking sharply upward during an
 *   ongoing left/right drag triggers a jump (or mid-air double jump) without
 *   lifting the finger, and horizontal dragging continues seamlessly afterward.
 * - Uses stricter upward dominance + velocity checks mid-drag so diagonal
 *   swipes never cause accidental jumps.
 * ============================================================================ */
export class TouchController {
  constructor(game, getViewportWidth, options = {}) {
    this.game = game;
    this.getViewportWidth = getViewportWidth;
    this.swipeThresholdPx = options.swipeThresholdPx ?? CONFIG.touchSwipeThresholdPx;
    this.flickUpThresholdPx = options.flickUpThresholdPx ?? CONFIG.touchFlickUpThresholdPx;
    this.flickUpDominance = options.flickUpDominance ?? CONFIG.touchFlickUpDominance;
    this.flickMaxDurationMs = options.flickMaxDurationMs ?? CONFIG.touchFlickMaxDurationMs;
    this.dragFlickUpThresholdPx =
      options.dragFlickUpThresholdPx ?? CONFIG.touchDragFlickUpThresholdPx;
    this.dragFlickDominance = options.dragFlickDominance ?? CONFIG.touchDragFlickDominance;
    this.dragFlickWindowMs = options.dragFlickWindowMs ?? CONFIG.touchDragFlickWindowMs;
    this.dragFlickMinVel = options.dragFlickMinVel ?? CONFIG.touchDragFlickMinVel;
    this.flickCooldownMs = options.flickCooldownMs ?? CONFIG.touchFlickCooldownMs;
    this.flickJumpHoldMs = options.flickJumpHoldMs ?? CONFIG.touchFlickJumpHoldMs;
    this.dragSpanRatio = options.dragSpanRatio ?? CONFIG.touchDragSpanRatio;
    this.now = options.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
    this.schedule = options.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    this.cancelSchedule = options.clearTimeout ?? ((id) => clearTimeout(id));

    this.pointers = new Map();
    this.flickReleaseTimer = null;
  }

  _clearFlickReleaseTimer() {
    if (this.flickReleaseTimer !== null) {
      this.cancelSchedule(this.flickReleaseTimer);
      this.flickReleaseTimer = null;
    }
  }

  _triggerFlickJump(entry, clientX, clientY, tNow) {
    if (this.game.state !== "playing") return;
    this._clearFlickReleaseTimer();
    this.game.onJumpPress();
    this.flickReleaseTimer = this.schedule(() => {
      this.flickReleaseTimer = null;
      this.game.onJumpRelease();
    }, this.flickJumpHoldMs);

    // Keep pointer in continuous drag mode so player can keep dragging after landing
    // or flick upward again in mid-air after cooldown without lifting their finger.
    entry.mode = "swipe";
    entry.lastX = clientX;
    entry.flickCooldownUntil = tNow + this.flickCooldownMs;
    entry.samples = [];
  }

  _applyDragDelta(dx) {
    if (!this.game.p || !this.game.p.onRoof) return;
    const viewW = this.getViewportWidth();
    if (viewW <= 0) return;
    const dragSpan = Math.max(120, viewW * this.dragSpanRatio);
    this.game.controlMode = "mouse";
    this.game.mouseNormX = clamp(this.game.mouseNormX + (dx / dragSpan) * 2, -1, 1);
  }

  _recordSample(entry, clientX, clientY, tNow) {
    entry.samples.push({ x: clientX, y: clientY, t: tNow });
    const cutoff = tNow - this.dragFlickWindowMs;
    while (entry.samples.length > 1 && entry.samples[0].t < cutoff) {
      entry.samples.shift();
    }
  }

  _tryDetectMidDragFlick(entry, clientX, clientY, tNow) {
    if (tNow < entry.flickCooldownUntil) return false;

    const cutoff = tNow - this.dragFlickWindowMs;
    const minSampleTime = Math.max(cutoff, entry.flickCooldownUntil);

    for (let i = entry.samples.length - 1; i >= 0; i--) {
      const s = entry.samples[i];
      if (s.t < minSampleTime) break;

      const dt = tNow - s.t;
      if (dt > this.dragFlickWindowMs) break;

      const upDist = s.y - clientY;
      if (upDist < this.dragFlickUpThresholdPx) continue;

      const absDx = Math.abs(clientX - s.x);
      if (upDist <= absDx * this.dragFlickDominance) continue;

      const upVel = upDist / Math.max(1, dt);
      if (upVel < this.dragFlickMinVel) continue;

      this._triggerFlickJump(entry, clientX, clientY, tNow);
      return true;
    }

    return false;
  }

  _tryClassifyPending(entry, clientX, clientY, allowSwipe) {
    const tNow = this.now();

    // Refresh flick window if the finger rested or moved downward before flicking up
    if (clientY > entry.flickStartY || tNow - entry.flickStartTime > this.flickMaxDurationMs) {
      entry.flickStartX = clientX;
      entry.flickStartY = clientY;
      entry.flickStartTime = tNow;
    }

    const flickDx = clientX - entry.flickStartX;
    const flickUpDist = entry.flickStartY - clientY;
    const absFlickDx = Math.abs(flickDx);
    const flickElapsed = tNow - entry.flickStartTime;

    if (
      flickUpDist >= this.flickUpThresholdPx &&
      flickUpDist > absFlickDx * this.flickUpDominance &&
      flickElapsed <= this.flickMaxDurationMs
    ) {
      this._triggerFlickJump(entry, clientX, clientY, tNow);
      return;
    }

    if (!allowSwipe) return;

    const totalDx = clientX - entry.startX;
    const totalUpDist = Math.max(0, entry.startY - clientY);
    const absTotalDx = Math.abs(totalDx);

    if (absTotalDx >= this.swipeThresholdPx && absTotalDx >= totalUpDist) {
      entry.mode = "swipe";
      const effectiveStart = entry.startX + Math.sign(totalDx) * (this.swipeThresholdPx * 0.5);
      this._applyDragDelta(clientX - effectiveStart);
      entry.lastX = clientX;
      entry.samples = [{ x: clientX, y: clientY, t: tNow }];
    }
  }

  onPointerDown(pointerId, clientX, clientY) {
    if (this.game.state !== "playing") return;

    if (this.game.sound && typeof this.game.sound.ensure === "function") {
      this.game.sound.ensure();
    }

    const tNow = this.now();
    this.pointers.set(pointerId, {
      id: pointerId,
      startX: clientX,
      startY: clientY,
      flickStartX: clientX,
      flickStartY: clientY,
      flickStartTime: tNow,
      lastX: clientX,
      flickCooldownUntil: 0,
      samples: [{ x: clientX, y: clientY, t: tNow }],
      mode: "pending" // "pending" | "swipe"
    });
  }

  onPointerMove(pointerId, clientX, clientY) {
    const entry = this.pointers.get(pointerId);
    if (!entry) return;
    if (this.game.state !== "playing") {
      this.reset();
      return;
    }

    if (entry.mode === "pending") {
      this._tryClassifyPending(entry, clientX, clientY, true);
      return;
    }

    if (entry.mode === "swipe") {
      const tNow = this.now();
      const jumped = this._tryDetectMidDragFlick(entry, clientX, clientY, tNow);
      if (jumped) return;

      if (tNow >= entry.flickCooldownUntil) {
        this._recordSample(entry, clientX, clientY, tNow);
      }

      const stepDx = clientX - entry.lastX;
      entry.lastX = clientX;
      if (stepDx !== 0) {
        this._applyDragDelta(stepDx);
      }
    }
  }

  onPointerUp(pointerId, clientX, clientY) {
    const entry = this.pointers.get(pointerId);
    if (!entry) return;
    this.pointers.delete(pointerId);

    if (this.game.state !== "playing" || clientX === undefined || clientY === undefined) {
      return;
    }

    // Catch ultra-fast single-frame upward flicks where final coords arrive on pointerup
    if (entry.mode === "pending") {
      this._tryClassifyPending(entry, clientX, clientY, false);
    } else if (entry.mode === "swipe") {
      this._tryDetectMidDragFlick(entry, clientX, clientY, this.now());
    }
  }

  onPointerCancel(pointerId) {
    this.pointers.delete(pointerId);
  }

  reset() {
    this.pointers.clear();
    const hadFlickTimer = this.flickReleaseTimer !== null;
    this._clearFlickReleaseTimer();
    if (hadFlickTimer) {
      this.game.onJumpRelease();
    }
  }
}
