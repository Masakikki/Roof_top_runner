import { CONFIG, clamp } from "./config.js";

/* ============================================================================
 * TouchController - Smartphone Swipe-to-Steer & Tap/Hold-to-Jump Handler
 *
 * - Distinguishes tap vs. horizontal swipe using a movement threshold so
 *   swiping never triggers an accidental jump and slight finger jitter still
 *   counts as a tap (or mid-air double jump).
 * - Holding a stationary finger past touchHoldJumpMs commits to a held high
 *   jump while still allowing mid-air horizontal steering adjustments.
 * - Uses incremental drag deltas so reversing direction near screen edges has
 *   no deadzone and supports two-thumb play (swipe + tap simultaneously).
 * ============================================================================ */
export class TouchController {
  constructor(game, getViewportWidth, options = {}) {
    this.game = game;
    this.getViewportWidth = getViewportWidth;
    this.swipeThresholdPx = options.swipeThresholdPx ?? CONFIG.touchSwipeThresholdPx;
    this.holdJumpMs = options.holdJumpMs ?? CONFIG.touchHoldJumpMs;
    this.shortTapReleaseMs = options.shortTapReleaseMs ?? CONFIG.touchShortTapReleaseMs;
    this.dragSpanRatio = options.dragSpanRatio ?? CONFIG.touchDragSpanRatio;
    this.schedule = options.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    this.cancelSchedule = options.clearTimeout ?? ((id) => clearTimeout(id));

    this.pointers = new Map();
    this.shortTapTimer = null;
  }

  _hasActiveJumpHold() {
    for (const entry of this.pointers.values()) {
      if (entry.mode === "jump") return true;
    }
    return false;
  }

  _clearShortTapTimer() {
    if (this.shortTapTimer !== null) {
      this.cancelSchedule(this.shortTapTimer);
      this.shortTapTimer = null;
    }
  }

  _applyDragDelta(dx) {
    const viewW = this.getViewportWidth();
    if (viewW <= 0) return;
    const dragSpan = Math.max(120, viewW * this.dragSpanRatio);
    this.game.controlMode = "mouse";
    this.game.mouseNormX = clamp(this.game.mouseNormX + (dx / dragSpan) * 2, -1, 1);
  }

  onPointerDown(pointerId, clientX, clientY) {
    if (this.game.state !== "playing") return;

    if (this.game.sound && typeof this.game.sound.ensure === "function") {
      this.game.sound.ensure();
    }

    if (this.pointers.has(pointerId)) {
      const prev = this.pointers.get(pointerId);
      if (prev.holdTimer !== null) this.cancelSchedule(prev.holdTimer);
      this.pointers.delete(pointerId);
    }

    const entry = {
      id: pointerId,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      mode: "pending", // "pending" | "jump" | "swipe"
      steeringActive: false,
      holdTimer: null
    };

    entry.holdTimer = this.schedule(() => {
      entry.holdTimer = null;
      if (this.game.state !== "playing" || entry.mode !== "pending") return;
      this._clearShortTapTimer();
      entry.mode = "jump";
      this.game.onJumpPress();
    }, this.holdJumpMs);

    this.pointers.set(pointerId, entry);
  }

  onPointerMove(pointerId, clientX, clientY) {
    const entry = this.pointers.get(pointerId);
    if (!entry) return;
    if (this.game.state !== "playing") {
      this.reset();
      return;
    }

    const totalDx = clientX - entry.startX;

    if (entry.mode === "pending") {
      if (Math.abs(totalDx) >= this.swipeThresholdPx) {
        if (entry.holdTimer !== null) {
          this.cancelSchedule(entry.holdTimer);
          entry.holdTimer = null;
        }
        entry.mode = "swipe";
        entry.steeringActive = true;
        const effectiveStart = entry.startX + Math.sign(totalDx) * (this.swipeThresholdPx * 0.5);
        this._applyDragDelta(clientX - effectiveStart);
        entry.lastX = clientX;
      }
      return;
    }

    if (entry.mode === "swipe") {
      const stepDx = clientX - entry.lastX;
      entry.lastX = clientX;
      if (stepDx !== 0) {
        this._applyDragDelta(stepDx);
      }
      return;
    }

    if (entry.mode === "jump") {
      if (!entry.steeringActive) {
        if (Math.abs(totalDx) >= this.swipeThresholdPx) {
          entry.steeringActive = true;
          entry.lastX = clientX;
        }
      } else {
        const stepDx = clientX - entry.lastX;
        entry.lastX = clientX;
        if (stepDx !== 0) {
          this._applyDragDelta(stepDx);
        }
      }
    }
  }

  onPointerUp(pointerId) {
    const entry = this.pointers.get(pointerId);
    if (!entry) return;
    if (entry.holdTimer !== null) {
      this.cancelSchedule(entry.holdTimer);
      entry.holdTimer = null;
    }
    this.pointers.delete(pointerId);

    if (entry.mode === "pending") {
      if (this.game.state === "playing") {
        this._clearShortTapTimer();
        this.game.onJumpPress();
        this.shortTapTimer = this.schedule(() => {
          this.shortTapTimer = null;
          if (!this._hasActiveJumpHold()) {
            this.game.onJumpRelease();
          }
        }, this.shortTapReleaseMs);
      }
      return;
    }

    if (entry.mode === "jump") {
      if (!this._hasActiveJumpHold()) {
        this.game.onJumpRelease();
      }
    }
  }

  onPointerCancel(pointerId) {
    const entry = this.pointers.get(pointerId);
    if (!entry) return;
    if (entry.holdTimer !== null) {
      this.cancelSchedule(entry.holdTimer);
      entry.holdTimer = null;
    }
    const wasJump = entry.mode === "jump";
    this.pointers.delete(pointerId);
    if (wasJump && !this._hasActiveJumpHold()) {
      this.game.onJumpRelease();
    }
  }

  reset() {
    let hadJump = false;
    for (const entry of this.pointers.values()) {
      if (entry.holdTimer !== null) {
        this.cancelSchedule(entry.holdTimer);
        entry.holdTimer = null;
      }
      if (entry.mode === "jump") hadJump = true;
    }
    this.pointers.clear();
    const hadShortTap = this.shortTapTimer !== null;
    this._clearShortTapTimer();
    if (hadJump || hadShortTap) {
      this.game.onJumpRelease();
    }
  }
}
