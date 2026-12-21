import { clamp } from "./config.js";
import { applyStaticI18n } from "./i18n.js";
import { SoundEngine } from "./audio.js";
import { RooftopRunner } from "./game.js";
import { GameRenderer } from "./render.js";

/* ============================================================================
 * Entry Point: DOM Wiring, Desktop Controls & Main Loop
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

function startGame() {
  renderer.hideAllOverlays();
  game.mouseNormX = 0;
  game.lastMousePx = null;
  game.start();
}

game.onGameOver = (finalScore) => {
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

document.getElementById("shareXBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  const shareUrl = renderer.buildShareUrl(game);
  window.open(shareUrl, "_blank", "noopener,noreferrer");
});

document.getElementById("toTitleBtn").addEventListener("click", (e) => {
  e.stopPropagation();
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

// Mouse / Pointer Steering & Jump
function updateMouseSteering(clientX) {
  const rect = wrapEl.getBoundingClientRect();
  if (rect.width <= 0) return;
  game.mouseNormX = clamp(((clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
}

wrapEl.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button")) return;
  if (e.button !== undefined && e.button !== 0) return;
  if (game.state === "playing") {
    game.controlMode = "mouse";
    updateMouseSteering(e.clientX);
    game.onJumpPress();
  }
});

window.addEventListener("pointerup", () => {
  game.onJumpRelease();
});

window.addEventListener("pointercancel", () => {
  game.onJumpRelease();
});

window.addEventListener("blur", () => {
  game.onJumpRelease();
  game.keys.left = false;
  game.keys.right = false;
});

wrapEl.addEventListener("pointermove", (e) => {
  if (game.lastMousePx === null || Math.abs(e.clientX - game.lastMousePx) > 4) {
    game.lastMousePx = e.clientX;
    if (!game.keys.left && !game.keys.right) {
      game.controlMode = "mouse";
    }
  }
  updateMouseSteering(e.clientX);
});

// Keyboard Controls (Space to Jump / Double Jump, ←→ or A/D to Steer, M to Mute)
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    e.preventDefault();
    if (e.repeat) return;
    if (game.state === "title") {
      if (e.code === "Space") startGame();
      return;
    }
    if (game.state === "over") {
      if (e.code === "Space" && game.overCooldown <= 0) startGame();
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

  if (e.code === "ArrowLeft" || e.code === "KeyA") {
    e.preventDefault();
    game.keys.left = true;
    game.controlMode = "keyboard";
  }
  if (e.code === "ArrowRight" || e.code === "KeyD") {
    e.preventDefault();
    game.keys.right = true;
    game.controlMode = "keyboard";
  }
  if (e.code === "KeyM" && !e.repeat) {
    sound.toggleMute();
    renderer.refreshMuteButton(sound.muted);
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
    game.onJumpRelease();
  }
  if (e.code === "ArrowLeft" || e.code === "KeyA") game.keys.left = false;
  if (e.code === "ArrowRight" || e.code === "KeyD") game.keys.right = false;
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
