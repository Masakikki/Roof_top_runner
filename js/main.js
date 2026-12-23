import { clamp } from "./config.js";
import { applyStaticI18n, isTouchUI, setTouchUI } from "./i18n.js";
import { SoundEngine } from "./audio.js";
import { RooftopRunner } from "./game.js";
import { GameRenderer } from "./render.js";
import { TouchButtonController } from "./touch.js";

/* ============================================================================
 * Entry Point: DOM Wiring, Desktop & Touch Button Controls & Main Loop
 * ============================================================================ */
const canvas = document.getElementById("game");
const wrapEl = document.getElementById("wrap");

const dom = {
  distVal: document.getElementById("distVal"),
  scoreVal: document.getElementById("scoreVal"),
  locationPill: document.getElementById("locationPill"),
  locationVal: document.getElementById("locationVal"),
  warpNextLabel: document.getElementById("warpNextLabel"),
  warpRemainVal: document.getElementById("warpRemainVal"),
  warpProgressFill: document.getElementById("warpProgressFill"),
  muteBtn: document.getElementById("muteBtn"),
  comboBox: document.getElementById("comboBox"),
  comboText: document.getElementById("comboText"),
  comboBarFill: document.getElementById("comboBarFill"),
  feverText: document.getElementById("feverText"),
  feverBarFill: document.getElementById("feverBarFill"),
  warpBanner: document.getElementById("warpBanner"),
  warpMilestone: document.getElementById("warpMilestone"),
  warpTitle: document.getElementById("warpTitle"),
  warpSub: document.getElementById("warpSub"),
  birdBanner: document.getElementById("birdBanner"),
  touchControls: document.getElementById("touchControls"),
  touchLeftBtn: document.getElementById("touchLeftBtn"),
  touchRightBtn: document.getElementById("touchRightBtn"),
  touchJumpBtn: document.getElementById("touchJumpBtn"),
  playHint: document.getElementById("playHint"),
  titleOverlay: document.getElementById("titleOverlay"),
  resultOverlay: document.getElementById("resultOverlay"),
  titleBestChip: document.getElementById("titleBestChip"),
  newBestTag: document.getElementById("newBestTag"),
  resultDist: document.getElementById("resultDist"),
  resultCoins: document.getElementById("resultCoins"),
  resultScore: document.getElementById("resultScore"),
  resultBest: document.getElementById("resultBest"),
  statCombo: document.getElementById("statCombo"),
  statNear: document.getElementById("statNear"),
  statPerfect: document.getElementById("statPerfect"),
  statCity: document.getElementById("statCity")
};

const sound = new SoundEngine();
const game = new RooftopRunner(sound);
const renderer = new GameRenderer(canvas, wrapEl, dom);
const touchButtons = new TouchButtonController(game, {
  left: dom.touchLeftBtn,
  right: dom.touchRightBtn,
  jump: dom.touchJumpBtn
});

function setTouchUIMode(enabled) {
  if (isTouchUI() !== enabled) {
    setTouchUI(enabled);
    applyStaticI18n();
    if (!enabled) {
      touchButtons.reset();
    }
    renderer.syncHUD(game);
  }
}

function startGame() {
  touchButtons.reset();
  renderer.hideAllOverlays();
  game.mouseNormX = 0;
  game.lastMousePx = null;
  game.start();
}

game.onGameOver = (finalScore) => {
  touchButtons.reset();
  renderer.showResult(game, finalScore);
};

// Buttons
document.getElementById("startBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  startGame();
});

document.getElementById("retryBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  startGame();
});

document.getElementById("shareXBtn").addEventListener("click", async (e) => {
  e.stopPropagation();
  const shareText = renderer.buildShareText(game);
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ text: shareText });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
    }
  }
  const shareUrl = renderer.buildShareUrl(game);
  window.open(shareUrl, "_blank", "noopener,noreferrer");
});

document.getElementById("toTitleBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  touchButtons.reset();
  renderer.showTitleOverlay();
  game.reset("title");
  renderer.refreshBestLabels(game.best);
});

dom.muteBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
dom.muteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  sound.toggleMute();
  renderer.refreshMuteButton(sound.muted);
});

// On-Screen Touch Buttons (Touch Devices Only, Shown During Gameplay)
function bindTouchButton(el, action) {
  if (!el) return;
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.pointerType === "touch") setTouchUIMode(true);
    try {
      if (typeof el.setPointerCapture === "function") {
        el.setPointerCapture(e.pointerId);
      }
    } catch (_) {}
    touchButtons.press(action, e.pointerId);
  });
  const onRelease = (e) => {
    e.stopPropagation();
    touchButtons.release(action, e.pointerId);
  };
  el.addEventListener("pointerup", onRelease);
  el.addEventListener("pointercancel", onRelease);
  el.addEventListener("lostpointercapture", onRelease);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}

bindTouchButton(dom.touchLeftBtn, "left");
bindTouchButton(dom.touchRightBtn, "right");
bindTouchButton(dom.touchJumpBtn, "jump");

// Desktop Mouse Steering & Jump (Touch uses on-screen buttons only; no swipe/flick)
function updateMouseSteering(clientX) {
  if (game.state === "playing" && !game.p.onRoof) return;
  const rect = wrapEl.getBoundingClientRect();
  if (rect.width <= 0) return;
  game.mouseNormX = clamp(((clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
}

wrapEl.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") {
    setTouchUIMode(true);
    return;
  }

  if (e.pointerType === "mouse") {
    setTouchUIMode(false);
  }
  if (e.target.closest("button")) return;
  if (e.button !== undefined && e.button !== 0) return;
  if (game.state === "playing") {
    if (game.p.onRoof) {
      game.controlMode = "mouse";
      updateMouseSteering(e.clientX);
    }
    game.onJumpPress();
  }
});

window.addEventListener("pointerup", (e) => {
  if (e.pointerType === "touch") {
    touchButtons.releasePointer(e.pointerId);
    return;
  }
  game.onJumpRelease();
});

window.addEventListener("pointercancel", (e) => {
  if (e.pointerType === "touch") {
    touchButtons.releasePointer(e.pointerId);
    return;
  }
  game.onJumpRelease();
});

window.addEventListener("blur", () => {
  touchButtons.reset();
  game.onJumpRelease();
  game.keys.left = false;
  game.keys.right = false;
});

wrapEl.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  if (game.state === "playing" && !game.p.onRoof) return;
  if (game.lastMousePx === null || Math.abs(e.clientX - game.lastMousePx) > 4) {
    game.lastMousePx = e.clientX;
    if (!game.keys.left && !game.keys.right) {
      game.controlMode = "mouse";
    }
  }
  updateMouseSteering(e.clientX);
});

// Prevent mobile scroll, pull-to-refresh, pinch-zoom & double-tap zoom during gameplay
wrapEl.addEventListener(
  "touchmove",
  (e) => {
    if (game.state === "playing") {
      e.preventDefault();
    }
  },
  { passive: false }
);
wrapEl.addEventListener("gesturestart", (e) => e.preventDefault());
wrapEl.addEventListener("dblclick", (e) => {
  if (game.state === "playing") e.preventDefault();
});

// Keyboard Controls (Space to Jump / Double Jump, A/D to Steer, M to Mute)
window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    if (e.repeat) return;
    setTouchUIMode(false);
    if (game.state === "title") {
      startGame();
      return;
    }
    if (game.state === "over") {
      if (game.overCooldown <= 0) startGame();
      return;
    }
    if (game.state === "playing") {
      game.onJumpPress();
    }
    return;
  }

  if (e.code === "Enter" && !e.repeat) {
    if (game.state === "title") startGame();
    else if (game.state === "over" && game.overCooldown <= 0) startGame();
    return;
  }

  if (e.code === "KeyA") {
    e.preventDefault();
    setTouchUIMode(false);
    game.keys.left = true;
    game.controlMode = "keyboard";
  }
  if (e.code === "KeyD") {
    e.preventDefault();
    setTouchUIMode(false);
    game.keys.right = true;
    game.controlMode = "keyboard";
  }
  if (e.code === "KeyM" && !e.repeat) {
    sound.toggleMute();
    renderer.refreshMuteButton(sound.muted);
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    game.onJumpRelease();
  }
  if (e.code === "KeyA") game.keys.left = false;
  if (e.code === "KeyD") game.keys.right = false;
});

window.addEventListener("resize", () => renderer.resize());

// Initial UI setup
applyStaticI18n();
renderer.refreshBestLabels(game.best);
renderer.refreshMuteButton(sound.muted);
renderer.syncHUD(game);

// Main animation loop (schedule next frame first so loop stays resilient)
let lastTime = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  game.update(dt);
  renderer.updateBackdrop(dt);
  renderer.draw(game);
  renderer.syncHUD(game);
}
requestAnimationFrame(loop);
