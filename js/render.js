import {
  CONFIG,
  RAINBOW_COLORS,
  clamp,
  lerp,
  rgbStr
} from "./config.js";
import { t, getCityText, getDistrictText, isTouchUI } from "./i18n.js";
import {
  DISTRICTS,
  CITIES,
  getWorldPalette,
  getRoofColorsFor
} from "./themes.js";

const NEON_SIGN_COLORS = ["#ff3864", "#00f0ff", "#ffd43b", "#ff6b9d", "#51cf66"];

/* ============================================================================
 * GameRenderer - Manual Perspective Pseudo-3D Canvas 2D Engine & HUD Sync
 * ============================================================================ */
export class GameRenderer {
  constructor(canvas, wrapEl, dom) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.wrapEl = wrapEl;
    this.dom = dom;
    this.dpr = 1;
    this.viewW = 960;
    this.viewH = 600;

    // Decorative sky elements
    this.stars = [];
    for (let i = 0; i < 85; i++) {
      this.stars.push({
        u: Math.random(),
        v: Math.random() * 0.52,
        r: 0.7 + Math.random() * 1.7,
        phase: Math.random() * Math.PI * 2
      });
    }
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      this.clouds.push({
        u: Math.random(),
        v: 0.08 + Math.random() * 0.25,
        scale: 0.65 + Math.random() * 0.9,
        speed: 0.004 + Math.random() * 0.009
      });
    }

    this.resize();
  }

  resize() {
    const w = Math.max(320, this.wrapEl.clientWidth);
    const h = Math.max(240, this.wrapEl.clientHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
  }

  updateBackdrop(dt) {
    for (const cl of this.clouds) {
      cl.u = (cl.u + cl.speed * dt) % 1.25;
    }
  }

  /* ==========================================================================
   * Perspective Projection & 3D Primitives
   * ========================================================================== */
  proj(game, x, y, z) {
    const W = this.viewW;
    const H = this.viewH;
    const dz = (game.p.z + CONFIG.camBack) - z;
    if (dz < 0.55) return null;
    const s = (H * CONFIG.focal) / dz;
    const dzAhead = Math.max(0, game.p.z - z);
    const curveOffset = (game.visualCurve || 0) * dzAhead * dzAhead;
    const camX = game.camX;
    const camY = game.camY + CONFIG.camH;
    return {
      x: W * 0.5 + (x + curveOffset - camX) * s,
      y: H * CONFIG.horizonRatio - (y - camY) * s,
      s,
      dz
    };
  }

  poly(pts, fill) {
    if (!pts || pts.some((q) => !q)) return;
    const ctx = this.ctx;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
  }

  box(game, cx, top, bottom, zStart, zEnd, halfW, cols) {
    const nearZ = game.p.z + CONFIG.camBack - 0.65;
    if (zStart >= nearZ) return null;
    const clippedEnd = Math.min(zEnd, nearZ);
    const frontVisible = zEnd <= nearZ;

    const a = this.proj(game, cx - halfW, top, clippedEnd);
    const b = this.proj(game, cx + halfW, top, clippedEnd);
    const c = this.proj(game, cx + halfW, top, zStart);
    const d = this.proj(game, cx - halfW, top, zStart);
    const c2 = this.proj(game, cx + halfW, bottom, zStart);
    const d2 = this.proj(game, cx - halfW, bottom, zStart);
    const a2 = this.proj(game, cx - halfW, bottom, clippedEnd);
    const b2 = this.proj(game, cx + halfW, bottom, clippedEnd);

    // Draw visible sides cleanly based on camera relative X
    if (game.camX < cx + halfW) this.poly([a, d, d2, a2], cols.left);
    if (game.camX > cx - halfW) this.poly([b, c, c2, b2], cols.right);
    // Near front wall facing camera (only when roof leading edge is still in front of near plane)
    if (frontVisible) this.poly([a, b, b2, a2], cols.front);
    // Top roof surface
    this.poly([a, b, c, d], cols.top);
    return { a, b, c, d, a2, b2, frontVisible };
  }

  /* ==========================================================================
   * Main Scene Render
   * ========================================================================== */
  draw(game) {
    const ctx = this.ctx;
    const W = this.viewW;
    const H = this.viewH;
    const meters = game.state === "title" ? (game.time * 24) % CONFIG.timeOfDayCycleMeters : game.distMeters;
    const pal = getWorldPalette(meters, game.districtIdx, game.cityIdx);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Screen shake
    if (game.shake > 0.005) {
      const mag = game.shake * 14;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Sky Gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.88);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(0.55, pal.skyMid);
    sky.addColorStop(1, pal.skyHor);
    ctx.fillStyle = sky;
    ctx.fillRect(-24, -24, W + 48, H + 48);

    // 2. Stars, Sun & Moon
    this._drawCelestials(game, pal, W, H);

    // 3. Soft Clouds
    this._drawClouds(pal, W, H);

    // 4. Distant City Horizon & Iconic City Landmark
    this._drawCityLandmark(game, pal, W, H);

    // 5. Distant Ground / Harbor Water Haze
    const groundY = H * 0.64;
    const gGrad = ctx.createLinearGradient(0, groundY, 0, H);
    gGrad.addColorStop(0, pal.skyHor);
    if (pal.district.id === "harbor") {
      gGrad.addColorStop(0.24, pal.isNight > 0.5 ? "#122b4a" : "#2f7fa3");
      gGrad.addColorStop(1, pal.isNight > 0.5 ? "#0b1a30" : "#1d5b7a");
    } else {
      gGrad.addColorStop(0.24, pal.ground);
      gGrad.addColorStop(1, pal.ground);
    }
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, groundY, W, H - groundY);

    // 6. Depth-sorted World Geometry (Flanking City, Rooftops, Signboards, Gates, Coins & Birds)
    const drawList = [];
    for (const c of game.cityBuildings) {
      drawList.push({
        z: c.z - 0.4,
        fn: () => this._drawCityBuilding(game, c, pal)
      });
    }
    for (const r of game.roofs) {
      drawList.push({
        z: r.zStart,
        fn: () => this._drawRoof(game, r, pal)
      });
    }
    for (const sb of game.signboards) {
      drawList.push({
        z: sb.z + 0.08,
        fn: () => this._drawSignboard(game, sb)
      });
    }
    for (const g of game.gates) {
      drawList.push({
        z: g.z + 0.12,
        fn: () => this._drawGate(game, g)
      });
    }
    for (const coin of game.coins) {
      drawList.push({
        z: coin.z + 0.15,
        fn: () => this._drawCoin(game, coin, pal)
      });
    }
    for (const bird of game.birds) {
      drawList.push({
        z: bird.z + 0.2,
        fn: () => this._drawBird(game, bird)
      });
    }
    drawList.sort((a, b) => a.z - b.z);
    for (let i = 0; i < drawList.length; i++) drawList[i].fn();

    // 7. Player Landing Shadow
    this._drawPlayerShadow(game);

    // 8. Fever Rainbow Trail
    if (game.trail.length > 1) {
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 1; i < game.trail.length; i++) {
        const q1 = this.proj(game, game.trail[i - 1].x, game.trail[i - 1].y, game.trail[i - 1].z);
        const q2 = this.proj(game, game.trail[i].x, game.trail[i].y, game.trail[i].z);
        if (!q1 || !q2) continue;
        ctx.globalAlpha = clamp(game.trail[i].life * 1.5, 0, 0.78);
        ctx.strokeStyle = RAINBOW_COLORS[i % RAINBOW_COLORS.length];
        ctx.lineWidth = Math.max(3, 0.28 * q2.s);
        ctx.beginPath();
        ctx.moveTo(q1.x, q1.y);
        ctx.lineTo(q2.x, q2.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11. Particles
    for (const pt of game.particles) {
      const q = this.proj(game, pt.x, pt.y, pt.z);
      if (!q) continue;
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.c;
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(1.8, pt.size * q.s), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 12. Humanoid Parkour Runner & Dynamic Red Scarf
    this._drawPlayer(game);

    // 13. Floating 3D Score & Event Popups
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const pp of game.popups) {
      const q = this.proj(game, pp.x, pp.y, pp.z);
      if (!q) continue;
      const alpha = clamp(pp.life / pp.maxLife, 0, 1);
      const fontSize = Math.round(clamp(0.48 * q.s * pp.scale, 15, 32));
      ctx.globalAlpha = alpha;
      ctx.font = "900 " + fontSize + "px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = "rgba(12, 18, 32, 0.9)";
      ctx.strokeText(pp.text, q.x, q.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, q.x, q.y);
    }
    ctx.restore();

    // 14. Fever Glowing Rainbow Frame
    if (game.fever > 0) {
      this._drawFeverEdgeGlow(game, W, H);
    }

    // 14b. Grand City Warp Light-Tunnel & Portal Rings (visual-only, gameplay stays live!)
    if (game.cityWarpFx > 0) {
      this._drawCityWarpFX(game, W, H);
    }

    // 15. Warp / Hit Screen Flash
    if (game.flashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = clamp(game.flashAlpha, 0, 0.92);
      ctx.fillStyle = game.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ==========================================================================
   * Sky, Clouds & City Landmarks
   * ========================================================================== */
  _drawCelestials(game, pal, W, H) {
    const ctx = this.ctx;

    // Stars
    if (pal.starAlpha > 0.02) {
      ctx.save();
      for (const st of this.stars) {
        const tw = 0.55 + 0.45 * Math.sin(game.time * 2.8 + st.phase);
        ctx.globalAlpha = pal.starAlpha * tw;
        ctx.fillStyle = "#fff9e6";
        ctx.beginPath();
        ctx.arc(st.u * W, st.v * H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Sun glow (Day / Sunset / Dawn)
    if (pal.sunAlpha > 0.03) {
      ctx.save();
      const sx = W * 0.76;
      const sy = H * pal.sunY;
      const r = Math.min(W, H) * 0.065;
      const halo = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 3.4);
      halo.addColorStop(0, pal.sunColor);
      halo.addColorStop(0.35, "rgba(255, 224, 150, 0.38)");
      halo.addColorStop(1, "rgba(255, 224, 150, 0)");
      ctx.globalAlpha = pal.sunAlpha;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 3.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sunColor;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crescent Moon (Night / Dawn)
    if (pal.moonAlpha > 0.03) {
      ctx.save();
      ctx.globalAlpha = pal.moonAlpha;
      const mx = W * 0.22;
      const my = H * 0.17;
      ctx.fillStyle = "#fff7cc";
      ctx.beginPath();
      ctx.arc(mx, my, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.skyTop;
      ctx.beginPath();
      ctx.arc(mx + 8, my - 5, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawClouds(pal, W, H) {
    if (pal.cloudAlpha <= 0.04) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = pal.cloudRGB;
    ctx.globalAlpha = pal.cloudAlpha * 0.58;
    for (const cl of this.clouds) {
      const cx = (cl.u - 0.12) * W;
      const cy = cl.v * H;
      const r = 24 * cl.scale;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.9, cy - r * 0.24, r * 0.8, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.75, cy + r * 0.05, r * 0.72, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.85, cy + r * 0.12, r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawCityLandmark(game, pal, W, H) {
    const ctx = this.ctx;
    const horY = H * 0.64;
    const rawPan = -(game.camX * 2.2 + (game.horizonPan || 0));
    // Gently wrap landmark pan so iconic skyline stays nicely framed even after many turns
    const parallaxX = ((rawPan + W * 0.5) % W + W) % W - W * 0.5;
    const landmark = pal.city.landmark;

    ctx.save();
    // Base distant skyline band
    const silColor = rgbStr([
      lerp(pal.cityRGB[0] * 0.75, pal.fogRGB[0], 0.42),
      lerp(pal.cityRGB[1] * 0.75, pal.fogRGB[1], 0.42),
      lerp(pal.cityRGB[2] * 0.75, pal.fogRGB[2], 0.42)
    ]);
    ctx.fillStyle = silColor;

    // Gentle distant city blocks along horizon
    for (let i = 0; i < 18; i++) {
      const bx = (i / 18) * W + parallaxX * 0.4;
      const bw = W / 16;
      const bh = 22 + ((i * 37) % 48);
      ctx.fillRect(bx, horY - bh, bw * 0.82, bh + 6);
    }

    const cx = W * 0.5 + parallaxX;

    if (landmark === "tokyoTower") {
      // Iconic Red & White Tokyo Tower on the skyline
      const tx = cx + W * 0.16;
      const th = Math.min(H * 0.36, 210);
      ctx.strokeStyle = pal.isNight > 0.4 ? "#ff5c4d" : "#e03e2f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tx - th * 0.16, horY);
      ctx.quadraticCurveTo(tx - th * 0.04, horY - th * 0.55, tx, horY - th);
      ctx.quadraticCurveTo(tx + th * 0.04, horY - th * 0.55, tx + th * 0.16, horY);
      ctx.stroke();

      // Cross braces & observation decks
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(tx - th * 0.075, horY - th * 0.45, th * 0.15, 7);
      ctx.fillStyle = "#ff4d4d";
      ctx.fillRect(tx - th * 0.045, horY - th * 0.7, th * 0.09, 6);
      // Spire tip & glowing beacon
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx, horY - th);
      ctx.lineTo(tx, horY - th - 22);
      ctx.stroke();
      ctx.fillStyle = "#ff3864";
      ctx.beginPath();
      ctx.arc(tx, horY - th - 22, 3.5 + Math.sin(game.time * 5) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (landmark === "pagoda") {
      // Kyoto Five-Story Pagoda (五重塔) + soft mountain ridge
      ctx.fillStyle = rgbStr([
        lerp(pal.cityRGB[0] * 0.65, pal.fogRGB[0], 0.5),
        lerp(pal.cityRGB[1] * 0.72, pal.fogRGB[1], 0.5),
        lerp(pal.cityRGB[2] * 0.72, pal.fogRGB[2], 0.5)
      ]);
      ctx.beginPath();
      ctx.moveTo(0, horY);
      ctx.quadraticCurveTo(W * 0.28, horY - 82, W * 0.56, horY - 24);
      ctx.quadraticCurveTo(W * 0.82, horY - 76, W, horY - 12);
      ctx.lineTo(W, horY + 10);
      ctx.lineTo(0, horY + 10);
      ctx.closePath();
      ctx.fill();

      const px = cx - W * 0.16;
      const baseH = Math.min(H * 0.3, 175);
      for (let tier = 0; tier < 5; tier++) {
        const ty = horY - 16 - tier * (baseH * 0.16);
        const tw = (52 - tier * 6) * (baseH / 165);
        // Wooden core
        ctx.fillStyle = pal.isNight > 0.4 ? "#5a3228" : "#8c4a38";
        ctx.fillRect(px - tw * 0.45, ty - 14, tw * 0.9, 16);
        // Curved tiled eave
        ctx.fillStyle = "#2b3445";
        ctx.beginPath();
        ctx.moveTo(px - tw, ty - 8);
        ctx.quadraticCurveTo(px, ty - 22, px + tw, ty - 8);
        ctx.lineTo(px + tw * 0.82, ty - 3);
        ctx.lineTo(px - tw * 0.82, ty - 3);
        ctx.closePath();
        ctx.fill();
      }
      // Sorin spire
      ctx.strokeStyle = "#f59f00";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, horY - 16 - 5 * (baseH * 0.16));
      ctx.lineTo(px, horY - 16 - 5 * (baseH * 0.16) - 24);
      ctx.stroke();
    } else if (landmark === "palms") {
      // Los Angeles: Coastal hills + palm tree silhouettes along horizon
      const palmXs = [0.14, 0.24, 0.34, 0.68, 0.78, 0.87];
      for (let i = 0; i < palmXs.length; i++) {
        const px = W * palmXs[i] + parallaxX * 0.6;
        const ph = 64 + (i % 3) * 24;
        const curve = (i % 2 ? 1 : -1) * 10;
        ctx.strokeStyle = pal.isNight > 0.5 ? "#1b2840" : "#4a4352";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(px, horY + 4);
        ctx.quadraticCurveTo(px + curve, horY - ph * 0.5, px + curve * 1.4, horY - ph);
        ctx.stroke();

        const tx = px + curve * 1.4;
        const ty = horY - ph;
        ctx.lineWidth = 3;
        for (let f = 0; f < 6; f++) {
          const ang = -Math.PI * 0.15 + (f / 5) * Math.PI * 1.3;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(
            tx + Math.cos(ang) * 18,
            ty - 12 + Math.sin(ang) * 6,
            tx + Math.cos(ang) * 30,
            ty + 8 + Math.sin(ang) * 10
          );
          ctx.stroke();
        }
      }
    } else if (landmark === "skyscrapers") {
      // New York: Iconic stepped skyscrapers & Empire State spire
      const towers = [
        { dx: -0.22, w: 34, h: 120 },
        { dx: -0.14, w: 42, h: 165 },
        { dx: 0.13, w: 46, h: 190, spire: true },
        { dx: 0.23, w: 38, h: 140 }
      ];
      for (const tw of towers) {
        const tx = cx + W * tw.dx;
        ctx.fillStyle = silColor;
        ctx.fillRect(tx - tw.w * 0.5, horY - tw.h, tw.w, tw.h + 8);
        ctx.fillRect(tx - tw.w * 0.34, horY - tw.h - 24, tw.w * 0.68, 26);
        if (tw.spire) {
          ctx.fillRect(tx - tw.w * 0.18, horY - tw.h - 44, tw.w * 0.36, 22);
          ctx.strokeStyle = "#ffd43b";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(tx, horY - tw.h - 44);
          ctx.lineTo(tx, horY - tw.h - 76);
          ctx.stroke();
        }
        if (pal.windowAlpha > 0.2) {
          ctx.fillStyle = pal.city.windowColor;
          ctx.globalAlpha = pal.windowAlpha * 0.75;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 3; c++) {
              if ((r + c) % 3 === 0) continue;
              ctx.fillRect(tx - tw.w * 0.36 + c * (tw.w * 0.28), horY - tw.h + 10 + r * 13, 5, 7);
            }
          }
          ctx.globalAlpha = 1;
        }
      }
    } else if (landmark === "eiffel") {
      // Paris: Eiffel Tower silhouette
      const ex = cx - W * 0.15;
      const eh = Math.min(H * 0.38, 220);
      ctx.strokeStyle = pal.isNight > 0.4 ? "#c9a66b" : "#5c5766";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(ex - eh * 0.2, horY);
      ctx.quadraticCurveTo(ex - eh * 0.05, horY - eh * 0.45, ex, horY - eh);
      ctx.quadraticCurveTo(ex + eh * 0.05, horY - eh * 0.45, ex + eh * 0.2, horY);
      ctx.stroke();

      // Iconic bottom arch
      ctx.beginPath();
      ctx.arc(ex, horY, eh * 0.11, Math.PI, 0);
      ctx.stroke();

      // Observation decks
      ctx.fillStyle = pal.isNight > 0.4 ? "#ffe08a" : "#6c6678";
      ctx.fillRect(ex - eh * 0.11, horY - eh * 0.28, eh * 0.22, 6);
      ctx.fillRect(ex - eh * 0.065, horY - eh * 0.54, eh * 0.13, 5);
      // Top sparkle
      if (pal.isNight > 0.3) {
        ctx.fillStyle = "#fff3bf";
        ctx.beginPath();
        ctx.arc(ex, horY - eh, 4 + Math.sin(game.time * 7) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (landmark === "futureSpire") {
      // Future City: White & Cyan sleek spires + glowing holographic ring
      const fx = cx + W * 0.14;
      const fh = Math.min(H * 0.4, 230);
      ctx.fillStyle = pal.isNight > 0.4 ? "#d8ecff" : "#ffffff";
      ctx.beginPath();
      ctx.moveTo(fx - 26, horY);
      ctx.lineTo(fx - 8, horY - fh);
      ctx.lineTo(fx + 8, horY - fh);
      ctx.lineTo(fx + 26, horY);
      ctx.closePath();
      ctx.fill();

      // Neon cyan vertical beam & floating holo ring
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx, horY);
      ctx.lineTo(fx, horY - fh - 30);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(fx, horY - fh * 0.62, 54, 13, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Second futuristic arch on left
      const ax = cx - W * 0.2;
      ctx.strokeStyle = "#5c7cfa";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(ax, horY, 72, Math.PI, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  /* ==========================================================================
   * Flanking City Buildings (District + City + Night Windows + Neon + Cranes)
   * ========================================================================== */
  _drawCityBuilding(game, c, pal) {
    const dz = (game.p.z + CONFIG.camBack) - c.z;
    if (dz < 1 || dz > 195) return;

    const fog = clamp((dz - 35) / 150, 0, 0.8);
    const bCity = CITIES[c.cityIdx % CITIES.length];
    const bDist = DISTRICTS[c.districtIdx % DISTRICTS.length];
    const light = pal.tod.bldgLight;
    const base = [
      bCity.cityBase[0] * light[0],
      bCity.cityBase[1] * light[1],
      bCity.cityBase[2] * light[2]
    ];
    const f = pal.fogRGB;

    const shadeCol = (mul) => {
      const r = lerp(clamp(base[0] * c.shade * mul, 0, 255), f[0], fog);
      const g = lerp(clamp(base[1] * c.shade * mul, 0, 255), f[1], fog);
      const b = lerp(clamp(base[2] * c.shade * mul, 0, 255), f[2], fog);
      return rgbStr([r, g, b]);
    };

    const topY = c.h - 6;
    const botY = -28;
    const corridorX = game.getCorridorX(c.z);
    const bx = corridorX + c.side * c.offsetX;

    this.box(game, bx, topY, botY, c.z - c.w / 2, c.z + c.w / 2, c.w / 2, {
      top: shadeCol(1.18),
      front: shadeCol(0.92),
      left: shadeCol(0.78),
      right: shadeCol(1.06)
    });

    const ctx = this.ctx;

    // Glass skyscraper reflection streaks (High-Rise) or Future City glowing lines
    if ((bDist.roofStyle === "glass" || bCity.futureGlow > 0) && dz < 130) {
      const topL = this.proj(game, bx - c.w * 0.42, topY - 0.5, c.z + c.w / 2 + 0.03);
      const botL = this.proj(game, bx - c.w * 0.42, Math.max(botY, -12), c.z + c.w / 2 + 0.03);
      if (topL && botL) {
        ctx.save();
        ctx.strokeStyle = bCity.futureGlow > 0 ? "#00f0ff" : "rgba(210, 240, 255, 0.55)";
        ctx.globalAlpha = (1 - fog) * (bCity.futureGlow > 0 ? 0.85 : 0.45);
        ctx.lineWidth = Math.max(1.5, 0.14 * topL.s);
        ctx.beginPath();
        ctx.moveTo(topL.x, topL.y);
        ctx.lineTo(botL.x, botL.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Lit windows at Sunset & Night
    if (pal.windowAlpha > 0.08 && dz < 120) {
      const rows = Math.min(7, Math.floor((topY - Math.max(botY, -10)) / 3.0));
      const faceZ = c.z + c.w / 2 + 0.03;
      ctx.save();
      ctx.globalAlpha = pal.windowAlpha * bDist.windowDensity * (1 - fog) * 0.9;
      ctx.fillStyle = bCity.windowColor;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < 2; col++) {
          if (((c.seed + r * 7 + col * 13) % 5) === 0) continue;
          const wx = bx + (col === 0 ? -c.w * 0.22 : c.w * 0.22);
          const wy = topY - 1.5 - r * 2.6;
          const q = this.proj(game, wx, wy, faceZ);
          if (!q) continue;
          const ww = Math.max(1.6, 0.36 * q.s);
          const wh = Math.max(2.2, 0.5 * q.s);
          ctx.fillRect(q.x - ww * 0.5, q.y - wh * 0.5, ww, wh);
        }
      }
      ctx.restore();
    }

    // Glowing Vertical Neon Signboards (especially Neon District & Tokyo)
    if (c.hasNeon && dz < 115) {
      const signX = bx - c.side * (c.w * 0.55);
      const qTop = this.proj(game, signX, topY - 1.0, c.z);
      const qBot = this.proj(game, signX, topY - 6.2, c.z);
      if (qTop && qBot) {
        const neonCol = NEON_SIGN_COLORS[c.neonHueIdx % NEON_SIGN_COLORS.length];
        const wPx = Math.max(3, 0.55 * qTop.s);
        ctx.save();
        ctx.globalAlpha = clamp(pal.neonAlpha * (1 - fog), 0.2, 1);
        ctx.fillStyle = neonCol;
        ctx.shadowColor = neonCol;
        ctx.shadowBlur = pal.isNight > 0.3 ? 12 : 4;
        ctx.fillRect(qTop.x - wPx * 0.5, qTop.y, wPx, Math.max(8, qBot.y - qTop.y));
        ctx.restore();
      }
    }

    // Harbor Gantry Cranes (Harbor District)
    if (c.hasCrane && dz < 135) {
      const craneBase = this.proj(game, bx, topY, c.z);
      const craneTop = this.proj(game, bx, topY + 12.5, c.z);
      const boomTip = this.proj(game, bx - c.side * 9.5, topY + 15.2, c.z);
      const hookBot = this.proj(game, bx - c.side * 7.8, topY + 8.5, c.z);
      if (craneBase && craneTop && boomTip && hookBot) {
        ctx.save();
        ctx.globalAlpha = 1 - fog * 0.85;
        ctx.strokeStyle = "#f06529";
        ctx.lineWidth = Math.max(2, 0.24 * craneTop.s);
        ctx.beginPath();
        ctx.moveTo(craneBase.x, craneBase.y);
        ctx.lineTo(craneTop.x, craneTop.y);
        ctx.lineTo(boomTip.x, boomTip.y);
        ctx.stroke();

        // Hanging steel cable
        ctx.strokeStyle = "#ced4da";
        ctx.lineWidth = Math.max(1, 0.08 * craneTop.s);
        ctx.beginPath();
        ctx.moveTo(boomTip.x, boomTip.y);
        ctx.lineTo(hookBot.x, hookBot.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // City-Specific Background Building Silhouettes & Shapes (Visual Only)
    if (dz < 145) {
      const cStyle = bCity.buildingStyle;
      const faceZ = c.z + c.w * 0.5 + 0.04;
      const qTL = this.proj(game, bx - c.w * 0.5, topY, faceZ);
      const qTR = this.proj(game, bx + c.w * 0.5, topY, faceZ);

      if (qTL && qTR) {
        const bw = qTR.x - qTL.x;
        const midX = (qTL.x + qTR.x) * 0.5;
        ctx.save();
        ctx.globalAlpha = 1 - fog * 0.82;

        if (cStyle === "kyoto") {
          // Kyoto: Dark sloped tiled machiya gable roof (切妻瓦屋根)
          const ridgeH = Math.max(4, 1.55 * qTL.s);
          const eaveOut = Math.max(2, 0.35 * qTL.s);
          ctx.fillStyle = "#2b3446";
          ctx.beginPath();
          ctx.moveTo(qTL.x - eaveOut, qTL.y + 1);
          ctx.lineTo(midX, qTL.y - ridgeH);
          ctx.lineTo(qTR.x + eaveOut, qTR.y + 1);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = "#5c687d";
          ctx.lineWidth = Math.max(1, 0.08 * qTL.s);
          ctx.stroke();
        } else if (cStyle === "ny") {
          // New York: Art-Deco stepped skyscraper crown + spire + yellow accent strip
          const stepH = Math.max(4, 2.2 * qTL.s);
          ctx.fillStyle = shadeCol(1.06);
          ctx.fillRect(midX - bw * 0.34, qTL.y - stepH, bw * 0.68, stepH + 1);
          ctx.fillRect(midX - bw * 0.16, qTL.y - stepH * 1.75, bw * 0.32, stepH * 0.8);
          // Yellow accent band
          ctx.fillStyle = "#ffd43b";
          ctx.fillRect(qTL.x + bw * 0.06, qTL.y + Math.max(2, 0.25 * qTL.s), bw * 0.88, Math.max(2, 0.2 * qTL.s));
          // Spire antenna on taller towers
          if ((c.seed % 3) === 0) {
            ctx.strokeStyle = "#ffd43b";
            ctx.lineWidth = Math.max(1.2, 0.08 * qTL.s);
            ctx.beginPath();
            ctx.moveTo(midX, qTL.y - stepH * 1.75);
            ctx.lineTo(midX, qTL.y - stepH * 3.1);
            ctx.stroke();
          }
        } else if (cStyle === "paris") {
          // Paris: Sloped slate-blue Mansard roof (マンサード屋根) + limestone masonry bands
          const mansH = Math.max(4, 1.7 * qTL.s);
          ctx.fillStyle = "#485c74";
          ctx.beginPath();
          ctx.moveTo(qTL.x - 1, qTL.y + 1);
          ctx.lineTo(qTL.x + bw * 0.16, qTL.y - mansH);
          ctx.lineTo(qTR.x - bw * 0.16, qTR.y - mansH);
          ctx.lineTo(qTR.x + 1, qTR.y + 1);
          ctx.closePath();
          ctx.fill();
          // Tiny dormer accent lights on Mansard roof
          ctx.fillStyle = "#ffe5a8";
          const dw = Math.max(2, bw * 0.1);
          ctx.fillRect(midX - bw * 0.22, qTL.y - mansH * 0.58, dw, Math.max(2.5, mansH * 0.38));
          ctx.fillRect(midX + bw * 0.12, qTL.y - mansH * 0.58, dw, Math.max(2.5, mansH * 0.38));
          // Horizontal stone cornice trim
          ctx.strokeStyle = "rgba(255, 248, 232, 0.5)";
          ctx.lineWidth = Math.max(1.2, 0.08 * qTL.s);
          ctx.beginPath();
          ctx.moveTo(qTL.x, qTL.y + 1);
          ctx.lineTo(qTR.x, qTR.y + 1);
          ctx.stroke();
        } else if (cStyle === "future") {
          // Future City: Sleek rounded white-and-blue dome crown + glowing cyan ring
          const domeR = Math.max(4, bw * 0.5);
          ctx.fillStyle = pal.isNight > 0.4 ? "#cde8ff" : "#f0f7ff";
          ctx.beginPath();
          ctx.ellipse(midX, qTL.y + 1, domeR, Math.max(4, 1.8 * qTL.s), 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#00f0ff";
          ctx.lineWidth = Math.max(1.5, 0.1 * qTL.s);
          ctx.beginPath();
          ctx.moveTo(qTL.x, qTL.y);
          ctx.lineTo(qTR.x, qTR.y);
          ctx.stroke();
        } else if (cStyle === "la" && c.hasPalm) {
          // Los Angeles: 3D Boulevard Palm Tree beside low sunlit buildings
          const palmX = bx - c.side * (c.w * 0.65);
          const qPBase = this.proj(game, palmX, topY - 4.0, c.z);
          const qPTop = this.proj(game, palmX - c.side * 0.8, topY + 4.8, c.z);
          if (qPBase && qPTop) {
            ctx.strokeStyle = "#6e4e37";
            ctx.lineWidth = Math.max(2, 0.24 * qPTop.s);
            ctx.beginPath();
            ctx.moveTo(qPBase.x, qPBase.y);
            ctx.quadraticCurveTo(
              (qPBase.x + qPTop.x) * 0.5 - c.side * 4,
              (qPBase.y + qPTop.y) * 0.5,
              qPTop.x,
              qPTop.y
            );
            ctx.stroke();
            const frondLen = Math.max(6, 1.65 * qPTop.s);
            ctx.strokeStyle = pal.isNight > 0.5 ? "#1f5a44" : "#2d8a5e";
            ctx.lineWidth = Math.max(1.8, 0.14 * qPTop.s);
            for (let f = 0; f < 6; f++) {
              const ang = -Math.PI * 0.12 + (f / 5) * Math.PI * 1.24;
              ctx.beginPath();
              ctx.moveTo(qPTop.x, qPTop.y);
              ctx.quadraticCurveTo(
                qPTop.x + Math.cos(ang) * frondLen * 0.55,
                qPTop.y - frondLen * 0.35,
                qPTop.x + Math.cos(ang) * frondLen,
                qPTop.y + frondLen * 0.28
              );
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }
    }
  }

  /* ==========================================================================
   * Rooftops with District & City Architectural Details
   * ========================================================================== */
  _drawRoof(game, r, pal) {
    const rCols = getRoofColorsFor(r.districtIdx, r.cityIdx, pal.tod, r.isHighBranch);
    const corners = this.box(game, r.cx, r.top, r.top - 16, r.zStart, r.zEnd, r.halfW, rCols);
    const ctx = this.ctx;
    const style = rCols.district.roofStyle;

    // 1. District Surface Details
    const nearZ = game.p.z + CONFIG.camBack - 0.65;
    const clippedEnd = Math.min(r.zEnd, nearZ);
    if (style === "tiled" || rCols.city.id === "kyoto") {
      // Tiled roof horizontal rib lines (瓦屋根)
      ctx.save();
      ctx.strokeStyle = "rgba(25, 32, 48, 0.22)";
      ctx.lineWidth = 1.5;
      const step = 2.6;
      for (let z = r.zStart + step; z < clippedEnd - 0.4; z += step) {
        const p1 = this.proj(game, r.cx - r.halfW + 0.15, r.top + 0.02, z);
        const p2 = this.proj(game, r.cx + r.halfW - 0.15, r.top + 0.02, z);
        if (p1 && p2) {
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (style === "warehouse") {
      // Corrugated metal stripes along length
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 1.4;
      for (let s = -2; s <= 2; s++) {
        const lx = r.cx + (s / 2.5) * (r.halfW - 0.3);
        const p1 = this.proj(game, lx, r.top + 0.02, clippedEnd);
        const p2 = this.proj(game, lx, r.top + 0.02, r.zStart);
        if (p1 && p2) {
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (style === "neon" || rCols.city.futureGlow > 0) {
      // Glowing neon side rails along rooftop edges
      const neonCol = rCols.city.futureGlow > 0 ? "#00f0ff" : rCols.city.accent;
      if (corners && corners.a && corners.d && corners.b && corners.c) {
        ctx.save();
        ctx.strokeStyle = neonCol;
        ctx.lineWidth = Math.max(2, 0.09 * corners.d.s);
        ctx.globalAlpha = clamp(pal.neonAlpha + 0.25, 0.45, 1);
        ctx.beginPath();
        ctx.moveTo(corners.a.x, corners.a.y);
        ctx.lineTo(corners.d.x, corners.d.y);
        ctx.moveTo(corners.b.x, corners.b.y);
        ctx.lineTo(corners.c.x, corners.c.y);
        ctx.stroke();
        ctx.restore();
      }
    } else if (style === "glass") {
      // Sleek high-rise parapet edge & helipad circle
      const midZ = (r.zStart + r.zEnd) * 0.5;
      const qMid = this.proj(game, r.cx, r.top + 0.03, midZ);
      if (qMid && qMid.dz < 95) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
        ctx.lineWidth = Math.max(1.5, 0.08 * qMid.s);
        ctx.beginPath();
        ctx.ellipse(qMid.x, qMid.y, r.halfW * 0.52 * qMid.s, r.halfW * 0.16 * qMid.s, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Crisp Leading-Edge Highlight (crucial for jumping & PERFECT landing readability!)
    if (corners && corners.frontVisible && corners.a && corners.b) {
      ctx.save();
      ctx.strokeStyle = r.isHighBranch
        ? "rgba(255, 224, 102, 0.92)"
        : (rCols.city.futureGlow > 0 ? "rgba(0, 240, 255, 0.9)" : "rgba(255, 250, 238, 0.8)");
      ctx.lineWidth = Math.max(2, 0.1 * corners.a.s);
      ctx.beginPath();
      ctx.moveTo(corners.a.x, corners.a.y);
      ctx.lineTo(corners.b.x, corners.b.y);
      ctx.stroke();
      ctx.restore();
    }

    // 2b. City-Specific Rooftop Edge Trim (Visual Accent Only)
    const cityStyle = rCols.city.buildingStyle;
    if (corners && corners.a && corners.d && corners.b && corners.c) {
      if (cityStyle === "ny") {
        // New York: Bold yellow rooftop safety accent stripes along edges
        ctx.save();
        ctx.strokeStyle = "#ffd43b";
        ctx.lineWidth = Math.max(1.8, 0.08 * corners.d.s);
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(corners.a.x, corners.a.y);
        ctx.lineTo(corners.d.x, corners.d.y);
        ctx.moveTo(corners.b.x, corners.b.y);
        ctx.lineTo(corners.c.x, corners.c.y);
        ctx.stroke();
        ctx.restore();
      } else if (cityStyle === "paris") {
        // Paris: Warm cream limestone coping trim
        ctx.save();
        ctx.strokeStyle = "rgba(248, 238, 214, 0.78)";
        ctx.lineWidth = Math.max(1.6, 0.075 * corners.d.s);
        ctx.beginPath();
        ctx.moveTo(corners.a.x, corners.a.y);
        ctx.lineTo(corners.d.x, corners.d.y);
        ctx.moveTo(corners.b.x, corners.b.y);
        ctx.lineTo(corners.c.x, corners.c.y);
        ctx.stroke();
        ctx.restore();
      } else if (cityStyle === "future") {
        // Future City: Glowing electric-blue centerline guide strip
        const cNear = this.proj(game, r.cx, r.top + 0.03, clippedEnd);
        const cFar = this.proj(game, r.cx, r.top + 0.03, r.zStart);
        if (cNear && cFar) {
          ctx.save();
          ctx.strokeStyle = "#00f0ff";
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = Math.max(1.5, 0.07 * cFar.s);
          ctx.beginPath();
          ctx.moveTo(cNear.x, cNear.y);
          ctx.lineTo(cFar.x, cFar.y);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 3. Lit front-wall windows on playable buildings at Sunset & Night
    if (pal.windowAlpha > 0.12 && corners && corners.frontVisible && corners.a && corners.a.dz < 110) {
      const cols = Math.max(2, Math.floor(r.halfW * 1.1));
      ctx.save();
      ctx.fillStyle = rCols.city.windowColor;
      ctx.globalAlpha = pal.windowAlpha * 0.85;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < cols; col++) {
          const u = (col + 0.5) / cols;
          const wx = lerp(r.cx - r.halfW * 0.8, r.cx + r.halfW * 0.8, u);
          const wy = r.top - 1.8 - row * 2.5;
          const q = this.proj(game, wx, wy, r.zEnd + 0.03);
          if (!q) continue;
          const ww = Math.max(2, 0.42 * q.s);
          const wh = Math.max(2.5, 0.56 * q.s);
          ctx.fillRect(q.x - ww * 0.5, q.y - wh * 0.5, ww, wh);
        }
      }
      ctx.restore();
    }

    // 4. City-Specific Rooftop Decorative Props (kept safely on outer edges, visual only)
    for (const pr of r.props) {
      this._drawRoofProp(game, r, pr, rCols.city, pal);
    }
  }

  _drawRoofProp(game, r, pr, city, pal) {
    const ctx = this.ctx;
    const cStyle = pr.cityStyle || city.buildingStyle;
    const q = this.proj(game, pr.x, r.top, pr.z);
    if (!q || q.dz > 135) return;
    const s = q.s;

    if (cStyle === "ny") {
      if (pr.variant === 0) {
        // New York: Iconic wooden rooftop Water Tower (給水塔) on stilts
        const qTank = this.proj(game, pr.x, r.top + 1.05, pr.z);
        if (!qTank) return;
        const rw = Math.max(3, 0.42 * s);
        const rh = Math.max(4, 0.65 * s);
        ctx.save();
        ctx.strokeStyle = "#495057";
        ctx.lineWidth = Math.max(1.2, 0.07 * s);
        ctx.beginPath();
        ctx.moveTo(q.x - rw * 0.65, q.y);
        ctx.lineTo(qTank.x - rw * 0.5, qTank.y + rh * 0.5);
        ctx.moveTo(q.x + rw * 0.65, q.y);
        ctx.lineTo(qTank.x + rw * 0.5, qTank.y + rh * 0.5);
        ctx.stroke();
        ctx.fillStyle = "#9c7248";
        ctx.fillRect(qTank.x - rw * 0.75, qTank.y - rh * 0.45, rw * 1.5, rh);
        ctx.fillStyle = "#5c4b3b";
        ctx.beginPath();
        ctx.moveTo(qTank.x - rw * 0.85, qTank.y - rh * 0.45);
        ctx.lineTo(qTank.x, qTank.y - rh * 1.05);
        ctx.lineTo(qTank.x + rw * 0.85, qTank.y - rh * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        // New York: Rooftop Stairwell Penthouse (階段室) with clear doorway & cap
        const pw = Math.max(5, 0.72 * s);
        const ph = Math.max(5, 0.78 * s);
        ctx.save();
        ctx.fillStyle = "#9aa5b1";
        ctx.fillRect(q.x - pw * 0.5, q.y - ph, pw, ph);
        // Roof cap overhang
        ctx.fillStyle = "#52606d";
        ctx.fillRect(q.x - pw * 0.58, q.y - ph - Math.max(1.5, 0.1 * s), pw * 1.16, Math.max(2, 0.14 * s));
        // Clear rooftop access door
        ctx.fillStyle = "#2b3642";
        ctx.fillRect(q.x - pw * 0.2, q.y - ph * 0.72, pw * 0.4, ph * 0.72);
        ctx.restore();
      }
      return;
    }

    if (cStyle === "kyoto") {
      // Kyoto: Traditional warm paper lantern post (行灯)
      const qTop = this.proj(game, pr.x, r.top + 0.95, pr.z);
      if (!qTop) return;
      ctx.save();
      ctx.strokeStyle = "#4a3728";
      ctx.lineWidth = Math.max(1.5, 0.09 * s);
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(qTop.x, qTop.y);
      ctx.stroke();
      const lr = Math.max(2.6, 0.26 * s);
      ctx.fillStyle = "#ffd98a";
      ctx.fillRect(qTop.x - lr * 0.7, qTop.y - lr * 0.9, lr * 1.4, lr * 1.5);
      ctx.fillStyle = "#2b3446";
      ctx.beginPath();
      ctx.moveTo(qTop.x - lr * 1.15, qTop.y - lr * 0.85);
      ctx.lineTo(qTop.x, qTop.y - lr * 1.45);
      ctx.lineTo(qTop.x + lr * 1.15, qTop.y - lr * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (cStyle === "la") {
      // Los Angeles: Potted rooftop mini-palm planter
      const qTop = this.proj(game, pr.x, r.top + 0.9, pr.z);
      if (!qTop) return;
      ctx.save();
      ctx.fillStyle = "#d97757";
      const pw = Math.max(3, 0.34 * s);
      ctx.fillRect(q.x - pw * 0.7, q.y - pw * 0.8, pw * 1.4, pw * 0.85);
      ctx.strokeStyle = "#2d8a5e";
      ctx.lineWidth = Math.max(1.5, 0.1 * s);
      for (let f = -2; f <= 2; f++) {
        ctx.beginPath();
        ctx.moveTo(q.x, q.y - pw * 0.75);
        ctx.quadraticCurveTo(q.x + f * pw * 0.6, qTop.y - pw * 0.5, q.x + f * pw * 1.15, qTop.y + pw * 0.15);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (cStyle === "paris") {
      // Paris: Limestone chimney stack with terracotta pots
      this.box(game, pr.x, r.top + 0.75, r.top, pr.z - 0.3, pr.z + 0.3, 0.32, {
        top: "#e6dac4",
        front: "#d8cab0",
        left: "#bfb096",
        right: "#ece2ce"
      });
      const qPot = this.proj(game, pr.x, r.top + 0.92, pr.z);
      if (qPot) {
        ctx.fillStyle = "#c86b46";
        const pw = Math.max(2, 0.13 * s);
        ctx.fillRect(qPot.x - pw * 1.5, qPot.y - pw, pw, pw * 1.6);
        ctx.fillRect(qPot.x + pw * 0.5, qPot.y - pw, pw, pw * 1.6);
      }
      return;
    }

    if (cStyle === "future") {
      if (pr.variant === 0) {
        // Future City: Rounded white-and-cyan glowing energy dome pod
        const dr = Math.max(3, 0.45 * s);
        ctx.save();
        ctx.fillStyle = "#eaf6ff";
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, dr, dr * 0.75, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = Math.max(1.4, 0.08 * s);
        ctx.stroke();
        ctx.restore();
      } else {
        // Future City: Sleek grounded cyan communication spire
        const qTip = this.proj(game, pr.x, r.top + 1.45, pr.z);
        if (!qTip) return;
        ctx.save();
        ctx.strokeStyle = "#d8f5ff";
        ctx.lineWidth = Math.max(1.6, 0.09 * s);
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.lineTo(qTip.x, qTip.y);
        ctx.stroke();
        ctx.fillStyle = "#00f0ff";
        ctx.beginPath();
        ctx.arc(qTip.x, qTip.y, Math.max(2, 0.11 * s), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      return;
    }

    // Tokyo (default): Grounded Rooftop TV/Radio Antenna (variant 0) or Cylindrical Vent Stack (variant 1)
    if (pr.variant === 0) {
      const qTip = this.proj(game, pr.x, r.top + 1.65, pr.z);
      if (!qTip) return;
      ctx.save();
      // Tripod base & slender steel antenna mast
      ctx.strokeStyle = "#4b5c70";
      ctx.lineWidth = Math.max(1.6, 0.085 * s);
      ctx.beginPath();
      ctx.moveTo(q.x - 0.24 * s, q.y);
      ctx.lineTo(q.x, q.y - 0.35 * s);
      ctx.lineTo(q.x + 0.24 * s, q.y);
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(qTip.x, qTip.y);
      ctx.stroke();
      // Horizontal TV dipole crossbars
      const midY1 = lerp(q.y, qTip.y, 0.62);
      const midY2 = lerp(q.y, qTip.y, 0.82);
      ctx.strokeStyle = "#6c7f94";
      ctx.lineWidth = Math.max(1.2, 0.06 * s);
      ctx.beginPath();
      ctx.moveTo(q.x - 0.36 * s, midY1);
      ctx.lineTo(q.x + 0.36 * s, midY1);
      ctx.moveTo(q.x - 0.24 * s, midY2);
      ctx.lineTo(q.x + 0.24 * s, midY2);
      ctx.stroke();
      // Subtle red beacon tip
      ctx.fillStyle = "#ff4d6d";
      ctx.beginPath();
      ctx.arc(qTip.x, qTip.y, Math.max(1.8, 0.09 * s), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      // Cylindrical rooftop ventilation stack (換気塔) with conical rain hood
      const vw = Math.max(3.5, 0.36 * s);
      const vh = Math.max(5, 0.72 * s);
      ctx.save();
      ctx.fillStyle = "#adb5bd";
      ctx.fillRect(q.x - vw * 0.5, q.y - vh, vw, vh);
      // Dark louver vent band
      ctx.fillStyle = "#495057";
      ctx.fillRect(q.x - vw * 0.52, q.y - vh * 0.78, vw * 1.04, vh * 0.22);
      // Conical metal rain cap
      ctx.fillStyle = "#6c757d";
      ctx.beginPath();
      ctx.moveTo(q.x - vw * 0.78, q.y - vh);
      ctx.lineTo(q.x, q.y - vh - vw * 0.55);
      ctx.lineTo(q.x + vw * 0.78, q.y - vh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /* ==========================================================================
   * 3D Route Branch Preview Signboard (Arrows + Coin/Bird Icons)
   * ========================================================================== */
  _drawSignboard(game, sb) {
    const qBaseL = this.proj(game, sb.x - 3.3, sb.y, sb.z);
    const qBaseR = this.proj(game, sb.x + 3.3, sb.y, sb.z);
    const qTopL = this.proj(game, sb.x - 3.3, sb.y + 4.2, sb.z);
    const qTopR = this.proj(game, sb.x + 3.3, sb.y + 4.2, sb.z);
    if (!qBaseL || !qBaseR || !qTopL || !qTopR) return;
    if (qTopL.dz > 145) return;

    const ctx = this.ctx;
    const s = qTopL.s;
    const boardW = qTopR.x - qTopL.x;
    const boardH = Math.max(18, 1.85 * s);
    const boardX = qTopL.x;
    const boardY = qTopL.y - boardH * 0.25;

    ctx.save();
    // Twin support gantry poles
    ctx.strokeStyle = "#3b4c63";
    ctx.lineWidth = Math.max(2.5, 0.16 * s);
    ctx.beginPath();
    ctx.moveTo(qBaseL.x, qBaseL.y);
    ctx.lineTo(qTopL.x, boardY + boardH);
    ctx.moveTo(qBaseR.x, qBaseR.y);
    ctx.lineTo(qTopR.x, boardY + boardH);
    ctx.stroke();

    // Main Signboard Frame (bright, high-contrast highway-style panel - never black/muddy!)
    ctx.fillStyle = "#1f3a5f";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(2.2, 0.1 * s);
    this._roundRect(ctx, boardX, boardY, boardW, boardH, Math.max(5, 0.24 * s));
    ctx.fill();

    // Draw Left & Right Half Panels inside crisp clipped frame
    const midX = boardX + boardW * 0.5;
    const leftIsHigh = sb.highSide < 0;
    this._drawSignHalf(ctx, boardX + 2, boardY + 2, boardW * 0.5 - 3, boardH - 4, -1, leftIsHigh);
    this._drawSignHalf(ctx, midX + 1, boardY + 2, boardW * 0.5 - 3, boardH - 4, 1, !leftIsHigh);

    // Center white divider & crisp outer border
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.8, 0.08 * s);
    ctx.beginPath();
    ctx.moveTo(midX, boardY + 2);
    ctx.lineTo(midX, boardY + boardH - 2);
    ctx.stroke();

    this._roundRect(ctx, boardX, boardY, boardW, boardH, Math.max(5, 0.24 * s));
    ctx.stroke();
    ctx.restore();
  }

  _drawSignHalf(ctx, x, y, w, h, sideDir, isHigh) {
    ctx.save();
    // Bright, unmistakable route color coding: warm amber-red (High Coins + Birds) vs crisp teal-green (Safe)
    ctx.fillStyle = isHigh ? "#7a3b14" : "#125c4c";
    ctx.fillRect(x, y, w, h);

    const cy = y + h * 0.52;
    const arrowX = sideDir < 0 ? x + w * 0.22 : x + w * 0.78;
    const arrowR = Math.min(w * 0.16, h * 0.3);

    // Bold Directional Arrow (← or →)
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(arrowX + sideDir * arrowR, cy);
    ctx.lineTo(arrowX - sideDir * arrowR * 0.55, cy - arrowR * 0.88);
    ctx.lineTo(arrowX - sideDir * arrowR * 0.55, cy + arrowR * 0.88);
    ctx.closePath();
    ctx.fill();

    const iconCenterX = sideDir < 0 ? x + w * 0.64 : x + w * 0.36;

    if (isHigh) {
      // HIGH ROUTE: 3 Bright Gold Coins + High-Contrast Red/White Bird Icon
      const coinR = Math.max(3, h * 0.145);
      for (let i = -1; i <= 1; i++) {
        ctx.fillStyle = "#ffd43b";
        ctx.beginPath();
        ctx.arc(iconCenterX + i * (coinR * 2.1), cy - h * 0.18, coinR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff3bf";
        ctx.lineWidth = Math.max(1, coinR * 0.25);
        ctx.stroke();
      }
      // Crisp Bird Hazard Icon below coins
      const bw = Math.max(6, h * 0.25);
      const by = cy + h * 0.22;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(2.6, h * 0.12);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(iconCenterX - bw, by - bw * 0.25);
      ctx.quadraticCurveTo(iconCenterX - bw * 0.4, by - bw * 0.65, iconCenterX, by);
      ctx.quadraticCurveTo(iconCenterX + bw * 0.4, by - bw * 0.65, iconCenterX + bw, by - bw * 0.25);
      ctx.stroke();
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = Math.max(1.8, h * 0.08);
      ctx.stroke();
    } else {
      // LOW SAFE ROUTE: Gold Coin + Bold Mint Checkmark
      const coinR = Math.max(3.2, h * 0.16);
      ctx.fillStyle = "#ffd43b";
      ctx.beginPath();
      ctx.arc(iconCenterX - coinR * 1.35, cy, coinR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff3bf";
      ctx.lineWidth = Math.max(1, coinR * 0.22);
      ctx.stroke();

      const cr = Math.max(4.5, h * 0.19);
      const cx = iconCenterX + coinR * 1.3;
      ctx.strokeStyle = "#63e6be";
      ctx.lineWidth = Math.max(2.4, h * 0.11);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(cx - cr * 0.7, cy);
      ctx.lineTo(cx - cr * 0.1, cy + cr * 0.65);
      ctx.lineTo(cx + cr * 0.85, cy - cr * 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ==========================================================================
   * 3D Glowing District Warp & City Warp Gates
   * ========================================================================== */
  _drawGate(game, g) {
    const gx = g.cx || 0;
    const qBL = this.proj(game, gx - g.halfW, g.y, g.z);
    const qBR = this.proj(game, gx + g.halfW, g.y, g.z);
    const qTL = this.proj(game, gx - g.halfW, g.y + g.height, g.z);
    const qTR = this.proj(game, gx + g.halfW, g.y + g.height, g.z);
    if (!qBL || !qBR || !qTL || !qTR) return;
    if (qTL.dz > 170) return;

    const ctx = this.ctx;
    const s = qTL.s;
    const pulse = 0.75 + 0.25 * Math.sin(game.time * 8);
    const mainCol = g.isCityWarp ? "#ffd43b" : g.color;

    ctx.save();
    // Translucent shimmering portal curtain
    const grad = ctx.createLinearGradient(qTL.x, qTL.y, qBL.x, qBL.y);
    grad.addColorStop(0, g.isCityWarp ? "rgba(255, 212, 59, 0.36)" : "rgba(0, 240, 255, 0.28)");
    grad.addColorStop(0.5, g.isCityWarp ? "rgba(255, 77, 148, 0.26)" : "rgba(255, 255, 255, 0.16)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0.05)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(qTL.x, qTL.y);
    ctx.lineTo(qTR.x, qTR.y);
    ctx.lineTo(qBR.x, qBR.y);
    ctx.lineTo(qBL.x, qBL.y);
    ctx.closePath();
    ctx.fill();

    // Glowing Twin Pillars & Top Archway
    ctx.shadowColor = mainCol;
    ctx.shadowBlur = g.isCityWarp ? 22 : 14;
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = Math.max(3.5, (g.isCityWarp ? 0.34 : 0.24) * s);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(qBL.x, qBL.y);
    ctx.lineTo(qTL.x, qTL.y);
    ctx.lineTo(qTR.x, qTR.y);
    ctx.lineTo(qBR.x, qBR.y);
    ctx.stroke();

    // Bright white inner core
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.5, 0.09 * s);
    ctx.globalAlpha = pulse;
    ctx.beginPath();
    ctx.moveTo(qBL.x, qBL.y);
    ctx.lineTo(qTL.x, qTL.y);
    ctx.lineTo(qTR.x, qTR.y);
    ctx.lineTo(qBR.x, qBR.y);
    ctx.stroke();

    // Extra Grand Outer Ring for City Warp (every 2000m)
    if (g.isCityWarp) {
      const midX = (qTL.x + qTR.x) * 0.5;
      const midY = (qTL.y + qBL.y) * 0.5;
      const rx = (qTR.x - qTL.x) * 0.58;
      const ry = (qBL.y - qTL.y) * 0.58;
      ctx.strokeStyle = RAINBOW_COLORS[Math.floor(game.time * 8) % RAINBOW_COLORS.length];
      ctx.lineWidth = Math.max(2.5, 0.16 * s);
      ctx.beginPath();
      ctx.ellipse(midX, midY, Math.max(6, rx), Math.max(6, ry), 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Overhead Label (Next District or Next City)
    const labelX = (qTL.x + qTR.x) * 0.5;
    const labelY = qTL.y - Math.max(10, 0.55 * s);
    const fontSize = Math.round(clamp(0.46 * s, 10, 24));
    const nextCity = CITIES[g.nextCityIdx % CITIES.length];
    const nextDist = DISTRICTS[g.nextDistrictIdx % DISTRICTS.length];
    const text = g.isCityWarp
      ? t("gateCityWarp", getCityText(nextCity.id).name)
      : t("gateDistrictWarp", g.meters, getDistrictText(nextDist.id).name);

    ctx.shadowBlur = 8;
    ctx.font = "900 " + fontSize + "px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "rgba(10, 16, 30, 0.9)";
    ctx.strokeText(text, labelX, labelY);
    ctx.fillStyle = g.isCityWarp ? "#fff3bf" : "#ffffff";
    ctx.fillText(text, labelX, labelY);

    ctx.restore();
  }

  /* ==========================================================================
   * Player Shadow, Glowing Coins & Birds
   * ========================================================================== */
  _drawPlayerShadow(game) {
    const p = game.p;
    const roof = game.roofs.find(
      (r) =>
        p.z <= r.zEnd + 0.2 &&
        p.z >= r.zStart - 0.15 &&
        Math.abs(p.x - r.cx) <= r.halfW + CONFIG.roofEdgeGrace
    );
    if (!roof) return;
    const hAbove = Math.max(0, p.y - roof.top);
    if (hAbove > 11) return;
    const q = this.proj(game, p.x, roof.top + 0.03, p.z);
    if (!q) return;

    const ctx = this.ctx;
    const scale = clamp(1 - hAbove / 11, 0.3, 1);
    ctx.save();
    ctx.globalAlpha = 0.38 * scale;
    ctx.fillStyle = "#0e1a2b";
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, 0.56 * q.s * scale, 0.18 * q.s * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawCoin(game, coin, pal) {
    const bob = Math.sin(game.time * 4.5 + coin.phase) * 0.14;
    const q = this.proj(game, coin.x, coin.y + bob, coin.z);
    if (!q) return;

    const ctx = this.ctx;
    const r = Math.max(2.6, 0.37 * q.s);
    const spin = Math.cos(game.time * 5.2 + coin.phase);
    const rx = Math.max(r * 0.24, Math.abs(spin) * r);

    ctx.save();
    // Luminous glow (extra bright at Night & in Fever!)
    const glowStrength = clamp(pal.coinGlow + (game.fever > 0 ? 0.35 : 0), 0.25, 1.1);
    ctx.globalAlpha = 0.28 + glowStrength * 0.32;
    ctx.fillStyle = game.fever > 0 ? "#ff9f1c" : "#ffe066";
    ctx.beginPath();
    ctx.arc(q.x, q.y, r * (1.45 + glowStrength * 0.65), 0, Math.PI * 2);
    ctx.fill();

    // Coin body (golden 3D rim + bright face)
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e67700";
    ctx.beginPath();
    ctx.ellipse(q.x + (spin >= 0 ? 1.5 : -1.5), q.y, rx, r, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffd43b";
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, rx, r, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner bevel shine
    if (rx > r * 0.38) {
      ctx.strokeStyle = "#fff9db";
      ctx.lineWidth = Math.max(1, r * 0.14);
      ctx.beginPath();
      ctx.ellipse(q.x, q.y, rx * 0.65, r * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawBird(game, b) {
    const by = b.y + Math.sin(b.bobPhase) * 0.24;
    const q = this.proj(game, b.x, by, b.z);
    if (!q) return;

    const ctx = this.ctx;
    const s = q.s;
    const flap = Math.sin(b.wingPhase);
    const wingSpan = 1.18 * s;
    const wingTipY = (-0.54 * flap - 0.14) * s;

    ctx.save();
    ctx.translate(q.x, q.y);

    // Approaching warning ring
    if (!b.hit && !b.passed && b.z < game.p.z - 5 && b.z > game.p.z - 75) {
      const proximity = 1 - clamp((game.p.z - b.z) / 75, 0, 1);
      ctx.strokeStyle = "rgba(255, 77, 109, " + (0.28 + proximity * 0.5) + ")";
      ctx.lineWidth = Math.max(1.5, 0.08 * s);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(6, 0.94 * s), 0, Math.PI * 2);
      ctx.stroke();
    }

    // High-contrast wing outline + dark wings
    ctx.lineCap = "round";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(3, 0.22 * s);
    ctx.beginPath();
    ctx.moveTo(-wingSpan, wingTipY);
    ctx.quadraticCurveTo(-wingSpan * 0.45, -0.36 * s, 0, 0);
    ctx.quadraticCurveTo(wingSpan * 0.45, -0.36 * s, wingSpan, wingTipY);
    ctx.stroke();

    ctx.strokeStyle = "#1f2e42";
    ctx.lineWidth = Math.max(2, 0.14 * s);
    ctx.beginPath();
    ctx.moveTo(-wingSpan, wingTipY);
    ctx.quadraticCurveTo(-wingSpan * 0.45, -0.36 * s, 0, 0);
    ctx.quadraticCurveTo(wingSpan * 0.45, -0.36 * s, wingSpan, wingTipY);
    ctx.stroke();

    // Body, orange beak & sharp eyes
    ctx.fillStyle = "#2b3d54";
    ctx.beginPath();
    ctx.ellipse(0, 0.04 * s, Math.max(3, 0.35 * s), Math.max(2.6, 0.27 * s), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ff922b";
    ctx.beginPath();
    ctx.moveTo(-0.12 * s, 0.08 * s);
    ctx.lineTo(0.12 * s, 0.08 * s);
    ctx.lineTo(0, 0.35 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-0.11 * s, -0.02 * s, Math.max(1, 0.065 * s), 0, Math.PI * 2);
    ctx.arc(0.11 * s, -0.02 * s, Math.max(1, 0.065 * s), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* ==========================================================================
   * Humanoid Parkour Runner (Back View: Swinging Legs/Arms + Flowing Red Scarf)
   * ========================================================================== */
  _drawPlayer(game) {
    const p = game.p;
    const qFeet = this.proj(game, p.x, p.y, p.z);
    if (!qFeet) return;

    const ctx = this.ctx;
    const s = qFeet.s;
    const bob = p.onRoof ? Math.abs(Math.sin(p.runPhase)) * 0.14 * s : 0;
    const stride = p.onRoof ? Math.sin(p.runPhase) : clamp(p.vy * 0.06, -0.75, 0.75);
    const wobble = game.birdStagger > 0 ? Math.sin(game.time * 38) * 0.22 : 0;

    // 1. Subtle airborne double-jump availability indicator ring under feet
    if (!p.onRoof && !p.doubleJumped && game.state === "playing") {
      ctx.save();
      ctx.strokeStyle = "rgba(116, 224, 255, 0.55)";
      ctx.lineWidth = Math.max(1.5, 0.05 * s);
      ctx.beginPath();
      ctx.ellipse(qFeet.x, qFeet.y + 0.05 * s, 0.42 * s, 0.12 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(qFeet.x, qFeet.y - bob);

    // Squash & stretch on landing / jumping
    const scaleX = 1 + p.landSquash * 0.28;
    const scaleY = 1 - p.landSquash * 0.24;
    ctx.scale(scaleX, scaleY);

    // Tilt while steering + spin tuck during double jump + comic tumble after wall bonk
    let rot = p.tilt * 0.22 + wobble;
    if (p.doubleJumpSpin > 0) {
      // Quick athletic tuck tilt on double jump
      rot += Math.sin(p.doubleJumpSpin * Math.PI) * 0.42;
    }
    if (game.wallHit) {
      rot += Math.sin(game.wallHitTimer * 14) * 0.45 + game.wallHitTimer * 1.4;
    }
    ctx.rotate(rot);

    // --- Legs & Running Sneakers (Back View) ---
    const hipY = -0.78 * s;
    const leftLegLift = p.onRoof ? Math.max(0, stride) * 0.34 * s : 0.22 * s;
    const rightLegLift = p.onRoof ? Math.max(0, -stride) * 0.34 * s : 0.08 * s;
    const leftFootY = -0.04 * s - leftLegLift;
    const rightFootY = -0.04 * s - rightLegLift;
    const leftKneeX = -0.18 * s;
    const rightKneeX = 0.18 * s;

    // Pants / legs
    ctx.lineCap = "round";
    ctx.strokeStyle = "#222d40";
    ctx.lineWidth = Math.max(3, 0.18 * s);
    ctx.beginPath();
    ctx.moveTo(-0.15 * s, hipY);
    ctx.lineTo(leftKneeX, leftFootY);
    ctx.moveTo(0.15 * s, hipY);
    ctx.lineTo(rightKneeX, rightFootY);
    ctx.stroke();

    // Crisp red/white parkour sneakers (sole visible when kicked back!)
    this._drawSneaker(ctx, leftKneeX, leftFootY, s, p.onRoof && stride > 0.25);
    this._drawSneaker(ctx, rightKneeX, rightFootY, s, p.onRoof && stride < -0.25);

    // --- Swinging Arms (Counter-phase to legs, or flailing up when falling!) ---
    const shoulderY = -1.36 * s;
    const armSwingL = game.isFalling
      ? -0.78 * s + Math.sin(game.time * 24) * 0.14 * s
      : (p.onRoof ? -stride * 0.38 * s : -0.28 * s);
    const armSwingR = game.isFalling
      ? -0.78 * s - Math.sin(game.time * 24) * 0.14 * s
      : (p.onRoof ? stride * 0.38 * s : -0.28 * s);

    ctx.strokeStyle = "#2e4057";
    ctx.lineWidth = Math.max(2.6, 0.15 * s);
    ctx.beginPath();
    // Left arm
    ctx.moveTo(-0.3 * s, shoulderY);
    ctx.quadraticCurveTo(-0.46 * s, shoulderY + 0.26 * s + armSwingL * 0.4, -0.38 * s, shoulderY + 0.48 * s + armSwingL);
    // Right arm
    ctx.moveTo(0.3 * s, shoulderY);
    ctx.quadraticCurveTo(0.46 * s, shoulderY + 0.26 * s + armSwingR * 0.4, 0.38 * s, shoulderY + 0.48 * s + armSwingR);
    ctx.stroke();

    // --- Athletic Parkour Jacket / Torso (Back View) ---
    ctx.fillStyle = game.fever > 0
      ? RAINBOW_COLORS[Math.floor(game.time * 12) % RAINBOW_COLORS.length]
      : "#1f324a";
    ctx.beginPath();
    ctx.moveTo(-0.33 * s, shoulderY);
    ctx.lineTo(0.33 * s, shoulderY);
    ctx.lineTo(0.24 * s, hipY);
    ctx.lineTo(-0.24 * s, hipY);
    ctx.closePath();
    ctx.fill();

    // Sleek white back stripe on jacket for crisp silhouette readability
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillRect(-0.045 * s, shoulderY + 0.08 * s, 0.09 * s, (hipY - shoulderY) * 0.72);

    // --- Head & Dark Wind-swept Hair (Back View) ---
    const headY = -1.66 * s;
    const headR = 0.25 * s;
    ctx.fillStyle = "#1b2433";
    ctx.beginPath();
    ctx.arc(0, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle rim highlight on top of head
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = Math.max(1.2, 0.04 * s);
    ctx.beginPath();
    ctx.arc(0, headY, headR * 0.9, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Red scarf collar wrap around neck
    ctx.fillStyle = "#e63946";
    ctx.beginPath();
    ctx.ellipse(0, shoulderY - 0.02 * s, 0.26 * s, 0.1 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dizzy stars when staggered by a bird
    if (game.birdStagger > 0) {
      for (let i = 0; i < 3; i++) {
        const ang = game.time * 11 + (i * Math.PI * 2) / 3;
        const sx = Math.cos(ang) * 0.55 * s;
        const sy = headY - 0.32 * s + Math.sin(ang) * 0.14 * s;
        ctx.fillStyle = "#ffd43b";
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2, 0.08 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // 2. Fluttering 3D Red Scarf Ribbon trailing behind runner!
    this._drawScarfRibbon(game, s);
  }

  _drawSneaker(ctx, x, y, s, showSole) {
    ctx.fillStyle = showSole ? "#ffffff" : "#e63946";
    ctx.beginPath();
    ctx.ellipse(x, y, 0.12 * s, 0.085 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!showSole) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 0.1 * s, y + 0.02 * s, 0.2 * s, 0.04 * s);
    }
  }

  _drawScarfRibbon(game, playerScale) {
    const nodes = game.p.scarf;
    if (!nodes || nodes.length < 2) return;
    const pts = [];
    for (let i = 0; i < nodes.length; i++) {
      const q = this.proj(game, nodes[i].x, nodes[i].y, nodes[i].z);
      if (q) pts.push(q);
    }
    if (pts.length < 2) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Draw sleek tapered crimson scarf fluttering smoothly behind shoulders
    for (let i = 0; i < pts.length - 1; i++) {
      const t = i / (pts.length - 1);
      const q1 = pts[i];
      const q2 = pts[i + 1];
      ctx.strokeStyle = i % 2 === 0 ? "#e63946" : "#ff4d5a";
      ctx.lineWidth = Math.max(2, (0.145 - t * 0.075) * playerScale);
      ctx.beginPath();
      ctx.moveTo(q1.x, q1.y);
      ctx.lineTo(q2.x, q2.y);
      ctx.stroke();
    }

    // Crisp light-pink highlight stripe near scarf tail tip
    const tail = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    ctx.strokeStyle = "#ffd6de";
    ctx.lineWidth = Math.max(1.2, 0.045 * playerScale);
    ctx.beginPath();
    ctx.moveTo(lerp(prev.x, tail.x, 0.55), lerp(prev.y, tail.y, 0.55));
    ctx.lineTo(tail.x, tail.y);
    ctx.stroke();
    ctx.restore();
  }

  _drawCityWarpFX(game, W, H) {
    const ctx = this.ctx;
    const dur = CONFIG.cityWarpFxDuration || 2.8;
    const t = clamp(1 - game.cityWarpFx / dur, 0, 1); // 0 at impact -> 1 at end
    const fade = clamp(1 - t * 1.15, 0, 1);
    if (fade <= 0.01) return;

    const cx = W * 0.5;
    const cy = H * CONFIG.horizonRatio;
    const maxR = Math.hypot(W, H) * 0.68;

    ctx.save();
    // 1. Expanding luminous portal rings rushing past camera
    for (let i = 0; i < 4; i++) {
      const rt = clamp(t * 1.7 - i * 0.14, 0, 1);
      if (rt <= 0 || rt >= 1) continue;
      const radius = maxR * (0.08 + rt * 1.05);
      ctx.globalAlpha = (1 - rt) * fade * 0.72;
      ctx.strokeStyle = i % 2 === 0 ? "#ffffff" : (game.cityWarpAccent || "#ffd43b");
      ctx.lineWidth = Math.max(2, (1 - rt) * 14);
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * 0.64, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Peripheral radial speed-lines (leaving center runway crystal clear!)
    const rays = 24;
    ctx.lineCap = "round";
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + t * 0.45;
      const innerR = maxR * (0.34 + ((i * 19) % 10) * 0.02 + t * 0.2);
      const outerR = maxR * 1.08;
      ctx.globalAlpha = fade * (i % 2 === 0 ? 0.55 : 0.35);
      ctx.strokeStyle = i % 3 === 0 ? (game.cityWarpAccent || "#ffd43b") : "#ffffff";
      ctx.lineWidth = i % 2 === 0 ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR * 0.78);
      ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR * 0.78);
      ctx.stroke();
    }

    // 3. Radiant border vignette pulse in the new city's accent color
    ctx.globalAlpha = fade * 0.45;
    ctx.strokeStyle = game.cityWarpAccent || "#ffd43b";
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
    ctx.restore();
  }

  _drawFeverEdgeGlow(game, W, H) {
    const ctx = this.ctx;
    ctx.save();
    const pulse = 0.55 + 0.35 * Math.sin(game.time * 11);
    const pad = 4;
    for (let i = 0; i < RAINBOW_COLORS.length; i++) {
      const col = RAINBOW_COLORS[(i + Math.floor(game.time * 12)) % RAINBOW_COLORS.length];
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.38 * pulse;
      ctx.lineWidth = 5;
      ctx.strokeRect(pad + i * 2.5, pad + i * 2.5, W - (pad + i * 2.5) * 2, H - (pad + i * 2.5) * 2);
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ==========================================================================
   * HUD & Overlay Synchronization
   * ========================================================================== */
  refreshBestLabels(best) {
    this.dom.titleBestChip.textContent = t("bestChip", best.toLocaleString());
    this.dom.titleBestChip.classList.toggle("hidden", best <= 0);
  }

  refreshMuteButton(muted) {
    this.dom.muteBtn.textContent = muted ? "🔇" : "🔊";
    this.dom.muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
  }

  hideAllOverlays() {
    this.dom.titleOverlay.classList.add("hidden");
    this.dom.resultOverlay.classList.add("hidden");
  }

  showTitleOverlay() {
    this.dom.resultOverlay.classList.add("hidden");
    this.dom.titleOverlay.classList.remove("hidden");
  }

  showResult(game, finalScore) {
    this.dom.resultDist.textContent = t("resultDist", game.distMeters);
    this.dom.resultCoins.textContent = t("resultCoins", game.coinsCollected);
    this.dom.resultScore.textContent = t("resultScore", finalScore.toLocaleString());
    this.dom.resultBest.textContent = t("resultBest", game.best.toLocaleString());
    this.dom.newBestTag.classList.toggle("show", game.isNewBest && finalScore > 0);
    this.dom.statCombo.textContent = String(game.maxCombo);
    this.dom.statNear.textContent = String(game.nearMissCount);
    this.dom.statPerfect.textContent = String(game.perfectCount);
    this.dom.statCity.textContent = getCityText(game.currentCity.id).name;
    this.refreshBestLabels(game.best);
    this.dom.resultOverlay.classList.remove("hidden");
  }

  buildShareText(game, finalScore) {
    const score = finalScore !== undefined ? finalScore : game.score;
    return t("shareText", {
      distMeters: game.distMeters,
      scoreStr: score.toLocaleString(),
      coins: game.coinsCollected,
      cityName: getCityText(game.currentCity.id).name,
      url: CONFIG.shareUrl
    });
  }

  buildShareUrl(game, finalScore) {
    return CONFIG.shareIntentBaseUrl + encodeURIComponent(this.buildShareText(game, finalScore));
  }

  syncHUD(game) {
    const distM = game.distMeters;
    const score = game.score;

    this.dom.distVal.textContent = distM + "m";
    this.dom.scoreVal.textContent = score.toLocaleString();
    this.dom.locationVal.textContent = t(
      "locationValue",
      getCityText(game.currentCity.id).name,
      getDistrictText(game.currentDistrict.id).name
    );

    // Next District / City Warp Progress
    const warpStep = CONFIG.districtWarpStep;
    const cityStep = warpStep * CONFIG.districtsPerCity;
    const warpInSeg = distM % warpStep;
    const warpRemain = warpStep - warpInSeg;
    const nextWarpMeters = distM + warpRemain;
    const isNextCityWarp = nextWarpMeters % cityStep === 0;
    const warpPct = (warpInSeg / warpStep) * 100;

    this.dom.locationPill.classList.toggle("city-warp", isNextCityWarp);
    this.dom.warpNextLabel.textContent = t(isNextCityWarp ? "warpNextCity" : "warpNextDistrict");
    this.dom.warpRemainVal.textContent = t("warpRemain", warpRemain);
    this.dom.warpProgressFill.style.width = warpPct.toFixed(1) + "%";

    // Combo & Fever Display
    const showCombo = game.state === "playing" && (game.combo >= 1 || game.fever > 0);
    this.dom.comboBox.classList.toggle("visible", showCombo);
    this.dom.comboBox.classList.toggle("fever", game.fever > 0);

    if (showCombo) {
      const comboMult = 1 + Math.floor(game.combo / CONFIG.comboMultStep);
      const totalMult = comboMult * (game.fever > 0 ? 2 : 1);

      if (game.combo >= 1) {
        this.dom.comboText.textContent = t("comboCount", game.combo, totalMult);
      } else {
        this.dom.comboText.textContent = t("feverTime");
      }

      const comboPct = clamp(game.comboTimer / CONFIG.comboWindow, 0, 1) * 100;
      this.dom.comboBarFill.style.width = (game.combo >= 1 ? comboPct : 0).toFixed(1) + "%";

      if (game.fever > 0) {
        this.dom.feverText.textContent = t("feverRemaining", game.fever.toFixed(1));
        const feverPct = clamp(game.fever / CONFIG.feverDuration, 0, 1) * 100;
        this.dom.feverBarFill.style.width = feverPct.toFixed(1) + "%";
      }
    }

    // District / City Warp & 500m Milestone Banner
    const wb = game.warpBanner;
    const showWarp = game.state === "playing" && wb && wb.timer > 0;
    this.dom.warpBanner.classList.toggle("show", !!showWarp);
    this.dom.warpBanner.classList.toggle("city-warp", !!(showWarp && wb.isCityWarp));
    if (showWarp) {
      this.dom.warpMilestone.textContent = wb.milestoneText;
      this.dom.warpTitle.textContent = wb.title;
      this.dom.warpSub.textContent = wb.subtitle;
    }

    // Bird Stagger Banner
    this.dom.birdBanner.classList.toggle("show", game.state === "playing" && game.birdAlertTimer > 0);

    // On-Screen Touch Controls (touch devices only, playing state only)
    if (this.dom.touchControls) {
      const showTouch = isTouchUI() && game.state === "playing";
      this.dom.touchControls.classList.toggle("show", showTouch);
      this.dom.touchControls.setAttribute("aria-hidden", showTouch ? "false" : "true");
    }

    // Quick Controls Hint during first few seconds
    this.dom.playHint.classList.toggle("show", game.state === "playing" && game.playTime < 5.5);
  }
}
