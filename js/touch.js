/* ============================================================================
 * TouchButtonController - On-Screen Multi-Touch Button Input Handler
 *
 * - Left / Right buttons move the runner only while held (and grounded) and
 *   stop immediately on release.
 * - Jump button triggers ground jump, mid-air double jump, and variable-height
 *   high jump when held.
 * - Tracks pointer IDs per button so holding Left/Right and tapping/holding
 *   Jump simultaneously works smoothly without interference.
 * ============================================================================ */
export class TouchButtonController {
  constructor(game, buttons = {}) {
    this.game = game;
    this.buttons = buttons; // { left?: Element, right?: Element, jump?: Element }
    this.active = {
      left: new Set(),
      right: new Set(),
      jump: new Set()
    };
  }

  _syncPressedClass(action) {
    const el = this.buttons[action];
    if (el && el.classList) {
      el.classList.toggle("pressed", this.active[action].size > 0);
    }
  }

  press(action, pointerId) {
    const set = this.active[action];
    if (!set || this.game.state !== "playing") return;

    if (this.game.sound && typeof this.game.sound.ensure === "function") {
      this.game.sound.ensure();
    }

    const wasEmpty = set.size === 0;
    set.add(pointerId);
    this._syncPressedClass(action);

    if (action === "left") {
      this.game.keys.left = true;
      this.game.controlMode = "keyboard";
    } else if (action === "right") {
      this.game.keys.right = true;
      this.game.controlMode = "keyboard";
    } else if (action === "jump" && wasEmpty) {
      this.game.onJumpPress();
    }
  }

  release(action, pointerId) {
    const set = this.active[action];
    if (!set || !set.has(pointerId)) return;

    set.delete(pointerId);
    this._syncPressedClass(action);

    if (set.size > 0) return;

    if (action === "left") {
      this.game.keys.left = false;
    } else if (action === "right") {
      this.game.keys.right = false;
    } else if (action === "jump") {
      this.game.onJumpRelease();
    }
  }

  releasePointer(pointerId) {
    this.release("left", pointerId);
    this.release("right", pointerId);
    this.release("jump", pointerId);
  }

  reset() {
    const hadLeft = this.active.left.size > 0;
    const hadRight = this.active.right.size > 0;
    const hadJump = this.active.jump.size > 0;

    this.active.left.clear();
    this.active.right.clear();
    this.active.jump.clear();

    this._syncPressedClass("left");
    this._syncPressedClass("right");
    this._syncPressedClass("jump");

    if (hadLeft) this.game.keys.left = false;
    if (hadRight) this.game.keys.right = false;
    if (hadJump) this.game.onJumpRelease();
  }
}
