import { CONFIG, clamp } from "./config.js";

/* ============================================================================
 * TouchController - Smartphone Swipe-to-Steer & Flick-Up-to-Jump Handler
 *
 * - Classifies each touch by movement direction:
 *   - Quick upward flick (-dy >= threshold & upward-dominant) -> jump / double jump
 *   - Horizontal drag (|dx| >= threshold & |dx| >= upDist) -> steer while grounded
 *   - Stationary taps do not trigger jumps
 * - Uses incremental drag deltas so reversing direction near screen edges has
 *   no deadzone and supports two-thumb play (swipe + flick simultaneously).
 * ============================================================================ */
export class TouchController {
  constructor(game, getViewportWidth, options = {}) {
    this.game = game;
    this.getViewportWidth = getViewportWidth;
    this.swipeThresholdPx = options.swipeThresholdPx ?? CONFIG.touchSwipeThresholdPx;
    this.flickUpThresholdPx = options.flickUpThresholdPx ?? CONFIG.touchFlickUpThresholdPx;
    this.flickUpDominance = options.flickUpDominance ?? CONFIG.touchFlickUpDominance;
    this.flickMaxDurationMs = options.flickMaxDurationMs ?? CONFIG.touchFlickMaxDurationMs;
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

  _triggerFlickJump() {
    if (this.game.state !== "playing") return;
    this._clearFlickReleaseTimer();
    this.game.onJumpPress();
    this.flickReleaseTimer = this.schedule(() => {
      this.flickReleaseTimer = null;
      this.game.onJumpRelease();
    }, this.flickJumpHoldMs);
  }

  _applyDragDelta(dx) {
    if (!this.game.p || !this.game.p.onRoof) return;
    const viewW = this.getViewportWidth();
    if (viewW <= 0) return;
    const dragSpan = Math.max(120, viewW * this.dragSpanRatio);
    this.game.controlMode = "mouse";
    this.game.mouseNormX = clamp(this.game.mouseNormX + (dx / dragSpan) * 2, -1, 1);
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
      entry.mode = "flickJump";
      this._triggerFlickJump();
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
      mode: "pending" // "pending" | "flickJump" | "swipe"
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

    // Catch ultra-fast single-frame upward flicks where final coords arrive on pointerup
    if (
      entry.mode === "pending" &&
      this.game.state === "playing" &&
      clientX !== undefined &&
      clientY !== undefined
    ) {
      this._tryClassifyPending(entry, clientX, clientY, false);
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
