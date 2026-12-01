// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 logical
// view is scaled to the window and centred; the camera follows the keeper and the night is a
// darkness layer with the campfires, the torch and the moon punched out of it as light. The HUD
// is drawn in the same hand-painted palette as the world, and every button it draws is recorded
// in `layout` so a click can land on it.
import { DAY, FONT, LIGHT, PALETTE, VIEW, VITALS, WORLD } from './config.js';
import { isNight, lightLevel, phaseName } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(ca[2] + (cb[2] - ca[2]) * t)})`;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW.width;
  dark.height = VIEW.height;
  const dctx = dark.getContext('2d');
  const layout = { craft: [], eat: [], buttons: [] };
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    offsetX = (canvas.width - VIEW.width * scale) / 2;
    offsetY = (canvas.height - VIEW.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  function toScreen(cam, x, y) {
    return { x: x - cam.x, y: y - cam.y };
  }

  function drawGround(state, cam, light, time) {
    const night = 1 - light;
    ctx.fillStyle = mix(PALETTE.groundDay, PALETTE.groundNight, night);
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Soft darker patches, fixed to the world.
    for (let i = 0; i < 26; i += 1) {
      const px = ((i * 613) % WORLD.width) - cam.x;
      const py = ((i * 397) % WORLD.height) - cam.y;
      if (px < -160 || px > VIEW.width + 160 || py < -160 || py > VIEW.height + 160) continue;
      ctx.fillStyle = night > 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(60,90,40,0.12)';
      ctx.beginPath();
      ctx.ellipse(px, py, 120 + (i % 5) * 22, 80 + (i % 3) * 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The pond, with a slow ripple.
    const pond = state.pond;
    const pp = toScreen(cam, pond.x, pond.y);
    if (pp.x > -260 && pp.x < VIEW.width + 260 && pp.y > -160 && pp.y < VIEW.height + 160) {
      ctx.fillStyle = mix(PALETTE.waterDay, PALETTE.waterNight, night);
      ctx.beginPath();
      ctx.ellipse(pp.x, pp.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r += 1) {
        ctx.beginPath();
        ctx.ellipse(pp.x, pp.y, pond.rx * (0.4 + 0.2 * r) + Math.sin(time * 0.7 + r) * 6, pond.ry * (0.4 + 0.2 * r), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Grass tufts, flowers and pebbles.
    for (const d of state.decor) {
      const p = toScreen(cam, d.x, d.y);
      if (p.x < -20 || p.x > VIEW.width + 20 || p.y < -20 || p.y > VIEW.height + 20) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = night > 0.5 ? 'rgba(120,160,110,0.5)' : 'rgba(46,94,38,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let b = -1; b <= 1; b += 1) {
          ctx.moveTo(p.x + b * 4, p.y);
          ctx.lineTo(p.x + b * 5 + Math.sin(time + d.phase) * 1.5, p.y - 9 - Math.abs(b) * -2);
        }
        ctx.stroke();
      } else if (d.kind === 'flower') {
        ctx.fillStyle = (Math.floor(d.phase * 10) % 3 === 0) ? '#e8a0b4' : (Math.floor(d.phase * 10) % 3 === 1 ? '#f2d06b' : '#c9a0e8');
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = night > 0.5 ? 'rgba(120,120,130,0.5)' : 'rgba(120,110,100,0.7)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawNode(state, cam, node, light, time) {
    const p = toScreen(cam, node.x, node.y);
    if (p.x < -90 || p.x > VIEW.width + 90 || p.y < -110 || p.y > VIEW.height + 90) return;
    const night = 1 - light;
    const shake = node.shake > 0 ? Math.sin(time * 40) * node.shake * 14 : 0;
    const s = node.size;
    if (node.kind === 'tree') {
      ctx.fillStyle = mix(PALETTE.trunk, PALETTE.trunkNight, night);
      ctx.fillRect(p.x - 6 * s + shake, p.y - 8, 12 * s, 26);
      ctx.fillStyle = mix(PALETTE.leafDay, PALETTE.leafNight, night);
      ctx.beginPath();
      ctx.arc(p.x + shake, p.y - 34 * s, 30 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mix(PALETTE.leafDay2, PALETTE.leafNight, night);
      ctx.beginPath();
      ctx.arc(p.x - 12 * s + shake, p.y - 18 * s, 20 * s, 0, Math.PI * 2);
      ctx.arc(p.x + 14 * s + shake, p.y - 20 * s, 18 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,180,0.18)';
      ctx.beginPath();
      ctx.arc(p.x - 8 * s + shake, p.y - 42 * s, 10 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = mix(PALETTE.rock, PALETTE.rockNight, night);
      ctx.beginPath();
      ctx.moveTo(p.x - 24 * s + shake, p.y + 8);
      ctx.lineTo(p.x - 14 * s + shake, p.y - 18 * s);
      ctx.lineTo(p.x + 10 * s + shake, p.y - 22 * s);
      ctx.lineTo(p.x + 24 * s + shake, p.y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(p.x - 14 * s + shake, p.y - 18 * s);
      ctx.lineTo(p.x + 10 * s + shake, p.y - 22 * s);
      ctx.lineTo(p.x + 2 * s + shake, p.y - 6 * s);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = mix('#2f6b2a', '#12251c', night);
      ctx.beginPath();
      ctx.arc(p.x + shake, p.y - 6, 22 * s, 0, Math.PI * 2);
      ctx.arc(p.x - 14 * s + shake, p.y + 2, 14 * s, 0, Math.PI * 2);
      ctx.arc(p.x + 14 * s + shake, p.y + 2, 14 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mix(PALETTE.berry, '#7a2a33', night);
      const berries = Math.max(1, node.hp);
      for (let i = 0; i < berries + 1; i += 1) {
        ctx.beginPath();
        ctx.arc(p.x - 14 * s + i * 12 * s + shake, p.y - 12 * s + (i % 2) * 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Glowcap mushroom.
      ctx.fillStyle = mix('#e8ddc0', '#6b6252', night);
      ctx.fillRect(p.x - 3 * s + shake, p.y - 12 * s, 6 * s, 14 * s);
      ctx.fillStyle = mix(PALETTE.shroomCap, PALETTE.shroomNight, night);
      ctx.beginPath();
      ctx.arc(p.x + shake, p.y - 12 * s, 13 * s, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(p.x - 5 * s + shake, p.y - 18 * s, 2.5, 0, Math.PI * 2);
      ctx.arc(p.x + 5 * s + shake, p.y - 15 * s, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (node.hp < node.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(p.x - 18, p.y + 14, 36, 5);
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(p.x - 18, p.y + 14, 36 * (node.hp / node.maxHp), 5);
    }
  }

  function drawFire(state, cam, fire, light, time) {
    const p = toScreen(cam, fire.x, fire.y);
    if (p.x < -280 || p.x > VIEW.width + 280 || p.y < -280 || p.y > VIEW.height + 280) return;
    const flick = Math.sin(time * 9 + fire.phase) * 0.5 + Math.sin(time * 23 + fire.phase * 2) * 0.5;
    const glow = ctx.createRadialGradient(p.x, p.y - 10, 8, p.x, p.y - 10, 130);
    glow.addColorStop(0, 'rgba(255,170,70,0.35)');
    glow.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - 130, p.y - 140, 260, 260);
    ctx.fillStyle = '#6b6b72';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 20, p.y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x - 14, p.y + 4);
    ctx.lineTo(p.x + 14, p.y - 2);
    ctx.moveTo(p.x + 14, p.y + 4);
    ctx.lineTo(p.x - 14, p.y - 2);
    ctx.stroke();
    const h = 30 + flick * 5;
    ctx.fillStyle = PALETTE.flame;
    ctx.beginPath();
    ctx.moveTo(p.x - 11, p.y);
    ctx.quadraticCurveTo(p.x - 12 + flick * 3, p.y - h * 0.7, p.x + flick * 2, p.y - h);
    ctx.quadraticCurveTo(p.x + 12 + flick * 3, p.y - h * 0.7, p.x + 11, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.flameCore;
    ctx.beginPath();
    ctx.moveTo(p.x - 5, p.y);
    ctx.quadraticCurveTo(p.x - 5, p.y - h * 0.45, p.x, p.y - h * 0.6);
    ctx.quadraticCurveTo(p.x + 5, p.y - h * 0.45, p.x + 5, p.y);
    ctx.closePath();
    ctx.fill();
  }

  function drawTrap(state, cam, trap) {
    const p = toScreen(cam, trap.x, trap.y);
    if (p.x < -40 || p.x > VIEW.width + 40 || p.y < -40 || p.y > VIEW.height + 40) return;
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8c9a3';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(p.x + i * 12 - 6, p.y + 4);
      ctx.lineTo(p.x + i * 12, p.y - 20);
      ctx.lineTo(p.x + i * 12 + 6, p.y + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWisp(state, cam, wisp, time) {
    const p = toScreen(cam, wisp.x, wisp.y);
    if (p.x < -80 || p.x > VIEW.width + 80 || p.y < -80 || p.y > VIEW.height + 80) return;
    const bob = Math.sin(time * 3 + wisp.wobble) * 6;
    const s = wisp.size;
    const glow = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, 44 * s);
    glow.addColorStop(0, 'rgba(183,140,255,0.55)');
    glow.addColorStop(1, 'rgba(183,140,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - 44 * s, p.y + bob - 44 * s, 88 * s, 88 * s);
    ctx.strokeStyle = 'rgba(183,140,255,0.7)';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob + 8 * s);
    ctx.quadraticCurveTo(p.x + Math.sin(time * 4 + wisp.wobble) * 10, p.y + bob + 26 * s, p.x + Math.sin(time * 3 + wisp.wobble) * 16, p.y + bob + 40 * s);
    ctx.stroke();
    ctx.fillStyle = PALETTE.wisp;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, 15 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wispCore;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob - 2 * s, 8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241534';
    ctx.beginPath();
    ctx.arc(p.x - 5 * s, p.y + bob - 3 * s, 2.6, 0, Math.PI * 2);
    ctx.arc(p.x + 5 * s, p.y + bob - 3 * s, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(state, cam, time) {
    const p = state.player;
    const s = toScreen(cam, p.x, p.y);
    const night = 1 - lightLevel(state.clock);
    const blink = p.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 16, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const facing = p.faceX >= 0 ? 1 : -1;
    // Cloak.
    ctx.fillStyle = mix(PALETTE.playerCloak, PALETTE.playerCloakNight, night);
    ctx.beginPath();
    ctx.moveTo(s.x - 13, s.y + 16);
    ctx.quadraticCurveTo(s.x - 15, s.y - 6, s.x - 6, s.y - 12);
    ctx.lineTo(s.x + 6, s.y - 12);
    ctx.quadraticCurveTo(s.x + 15, s.y - 6, s.x + 13, s.y + 16);
    ctx.quadraticCurveTo(s.x, s.y + 20, s.x - 13, s.y + 16);
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = mix(PALETTE.playerHood, '#33244a', night);
    ctx.beginPath();
    ctx.arc(s.x, s.y - 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241a2e';
    ctx.beginPath();
    ctx.arc(s.x + facing * 2, s.y - 15, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(s.x + facing * 2 - 2.5, s.y - 16, 1.4, 0, Math.PI * 2);
    ctx.arc(s.x + facing * 2 + 2.5, s.y - 16, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // The lantern, swinging at the keeper's side.
    const swing = Math.sin(time * 2.2) * 4;
    const lx = s.x + facing * 16;
    const ly = s.y + 2 + swing;
    ctx.strokeStyle = '#3a2c1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x + facing * 8, s.y - 2);
    ctx.lineTo(lx, ly - 6);
    ctx.stroke();
    const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, p.torchLit ? 60 : 26);
    lg.addColorStop(0, p.torchLit ? 'rgba(255,216,138,0.95)' : 'rgba(255,216,138,0.4)');
    lg.addColorStop(1, 'rgba(255,216,138,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - 60, ly - 60, 120, 120);
    ctx.fillStyle = '#2e2118';
    ctx.fillRect(lx - 4, ly - 7, 8, 12);
    ctx.fillStyle = PALETTE.lanternGlow;
    ctx.fillRect(lx - 2, ly - 4, 4, 7);
    // The axe, mid-swing.
    if (p.swingTimer > 0) {
      const prog = 1 - p.swingTimer / 0.34;
      const a = p.swingAngle - 1.1 + prog * 2.2;
      const hx = s.x + Math.cos(a) * 34;
      const hy = s.y - 4 + Math.sin(a) * 34;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 4, 34, p.swingAngle - 1.1, a);
      ctx.stroke();
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 4);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#c9c9cf';
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(state, cam) {
    for (const part of state.particles) {
      const p = toScreen(cam, part.x, part.y);
      ctx.globalAlpha = clamp(part.life / part.maxLife, 0, 1);
      ctx.fillStyle = part.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, part.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of state.floaters) {
      const p = toScreen(cam, f.x, f.y);
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.font = 'bold 17px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(f.text, p.x + 1, p.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  /** The night itself: darkness over the world, with light cut out around fires and the torch. */
  function drawDarkness(state, cam, light, time) {
    const night = 1 - light;
    if (night < 0.03) return;
    dctx.clearRect(0, 0, VIEW.width, VIEW.height);
    dctx.fillStyle = `rgba(6,10,28,${0.78 * night})`;
    dctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // The moon's pale wash, top right.
    const moon = dctx.createRadialGradient(1080, 90, 10, 1080, 90, 260);
    moon.addColorStop(0, 'rgba(220,230,255,0.20)');
    moon.addColorStop(1, 'rgba(220,230,255,0)');
    dctx.fillStyle = moon;
    dctx.fillRect(820, -170, 520, 520);
    dctx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r, strength) {
      const g = dctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.7})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath();
      dctx.arc(x, y, r, 0, Math.PI * 2);
      dctx.fill();
    }
    const p = toScreen(cam, state.player.x, state.player.y);
    hole(p.x, p.y - 6, state.player.torchLit ? LIGHT.torchRadius + 40 : 95, 0.95);
    for (const fire of state.fires) {
      const fp = toScreen(cam, fire.x, fire.y);
      hole(fp.x, fp.y - 8, LIGHT.campfireRadius + 30, 0.97);
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
    // Stars prick through where the dark is thickest.
    if (night > 0.6) {
      ctx.fillStyle = `rgba(255,255,255,${0.55 * night})`;
      for (let i = 0; i < 40; i += 1) {
        const sx = (i * 197 + 61) % VIEW.width;
        const sy = ((i * 131 + 37) % 300);
        const tw = 0.5 + 0.5 * Math.sin(time * 1.7 + i);
        ctx.globalAlpha = 0.35 * night * tw;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawFireflies(state, cam, light, time) {
    const night = 1 - light;
    if (night < 0.4) return;
    for (let i = 0; i < 26; i += 1) {
      const wx = state.player.x + Math.sin(i * 12.9898 + time * 0.22) * 420 + Math.cos(i * 3.1) * 180;
      const wy = state.player.y + Math.cos(i * 7.233 + time * 0.17) * 300 + Math.sin(i * 5.7) * 140;
      const p = toScreen(cam, wx, wy);
      if (p.x < 0 || p.x > VIEW.width || p.y < 0 || p.y > VIEW.height) continue;
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.4 + i * 2.3));
      ctx.fillStyle = `rgba(190,255,140,${0.75 * glow * night})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRain(cam, time) {
    ctx.strokeStyle = 'rgba(180,200,230,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 173 + time * 520) % (VIEW.width + 40) - 20;
      const y = (i * 271 + time * 900) % (VIEW.height + 40) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
    }
    ctx.stroke();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 8, y + h - 5);
  }

  function drawHud(state, ui, time) {
    const inv = state.inventory;
    // Top-left vitals.
    panel(16, 14, 268, 92);
    bar(28, 26, 244, 20, state.health / VITALS.healthMax, PALETTE.health, `HEALTH ${Math.ceil(state.health)}`);
    bar(28, 52, 244, 20, state.hunger / VITALS.hungerMax, PALETTE.hunger, `HUNGER ${Math.ceil(state.hunger)}`);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '13px ' + FONT;
    ctx.textAlign = 'left';
    const torchLine = state.player.torchLit
      ? `Torch lit — burns ${Math.ceil(state.player.torchFuel)}s of wood [T to snuff]`
      : 'Torch unlit — press T (costs 1 wood)';
    ctx.fillText(torchLine, 28, 96);
    if (state.cold) {
      ctx.fillStyle = Math.floor(time * 3) % 2 === 0 ? '#8ec8e8' : '#e05252';
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('FREEZING — find fire or light your torch', VIEW.width / 2, 128);
    }

    // Top-centre day dial.
    panel(VIEW.width / 2 - 130, 14, 260, 66);
    const dialX = VIEW.width / 2 - 104;
    const dialY = 47;
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 20, Math.PI, 0);
    ctx.stroke();
    const dayFrac = state.clock / DAY.length;
    const sunA = Math.PI + dayFrac * Math.PI;
    const sx = dialX + Math.cos(sunA) * 20;
    const sy = dialY + Math.sin(sunA) * 20;
    ctx.fillStyle = isNight(state.clock) ? '#dfe6ff' : '#ffd94a';
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 16px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${state.day} · ${phaseName(state.clock)}`, dialX + 34, 42);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '13px ' + FONT;
    const moons = '●'.repeat(state.nightsSurvived) + '○'.repeat(Math.max(0, DAY.nightsToWin - state.nightsSurvived));
    ctx.fillText(`Nights survived ${moons}`, dialX + 34, 62);
    if (state.raining) {
      ctx.fillStyle = '#8ec8e8';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText('☂ rain', VIEW.width / 2 + 118, 62);
    }

    // Minimap, top-right: the keeper, the fires and the wisps, so danger shows early.
    const mapW = 168;
    const mapH = 116;
    const mapX = VIEW.width - mapW - 16;
    const mapY = 14;
    panel(mapX, mapY, mapW, mapH);
    ctx.fillStyle = 'rgba(93,138,74,0.5)';
    ctx.fillRect(mapX + 4, mapY + 4, mapW - 8, mapH - 8);
    ctx.fillStyle = mix(PALETTE.waterDay, PALETTE.waterNight, 1 - lightLevel(state.clock));
    ctx.beginPath();
    ctx.ellipse(mapX + 4 + (state.pond.x / WORLD.width) * (mapW - 8), mapY + 4 + (state.pond.y / WORLD.height) * (mapH - 8), 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const fire of state.fires) {
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(mapX + 4 + (fire.x / WORLD.width) * (mapW - 8), mapY + 4 + (fire.y / WORLD.height) * (mapH - 8), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const wisp of state.wisps) {
      ctx.fillStyle = '#b78cff';
      ctx.beginPath();
      ctx.arc(mapX + 4 + (wisp.x / WORLD.width) * (mapW - 8), mapY + 4 + (wisp.y / WORLD.height) * (mapH - 8), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd98a';
    ctx.strokeStyle = '#241a2e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mapX + 4 + (state.player.x / WORLD.width) * (mapW - 8), mapY + 4 + (state.player.y / WORLD.height) * (mapH - 8), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Objective line.
    ctx.font = '15px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    const objective = isNight(state.clock)
      ? `Night ${state.day} — stay in the light, the wisps are out`
      : `Survive ${DAY.nightsToWin} nights — gather wood and stone before dark`;
    ctx.fillText(objective, VIEW.width / 2 + 1, 101);
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(objective, VIEW.width / 2, 100);

    // Bottom inventory: click a food to eat it.
    layout.eat = [];
    const slots = [
      { key: 'wood', label: 'Wood', count: inv.wood, hotkey: '', eat: null },
      { key: 'stone', label: 'Stone', count: inv.stone, hotkey: '', eat: null },
      { key: 'berry', label: 'Berry', count: inv.berry, hotkey: '4', eat: 'berry' },
      { key: 'mushroom', label: 'Shroom', count: inv.mushroom, hotkey: '5', eat: 'mushroom' },
      { key: 'stew', label: 'Stew', count: inv.stew, hotkey: '6', eat: 'stew' },
    ];
    const slotW = 100;
    const slotH = 56;
    const invX = 16;
    const invY = VIEW.height - slotH - 16;
    panel(invX - 6, invY - 8, slots.length * (slotW + 8) + 2, slotH + 16);
    slots.forEach((slot, i) => {
      const x = invX + i * (slotW + 8);
      const y = invY;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.roundRect(x, y, slotW, slotH, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201,168,106,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawItemIcon(slot.key, x + 16, y + 28);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(String(slot.count), x + 34, y + 26);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = '12px ' + FONT;
      ctx.fillText(slot.label + (slot.hotkey ? ` [${slot.hotkey}]` : ''), x + 34, y + 44);
      if (slot.eat) layout.eat.push({ id: slot.eat, x, y, w: slotW, h: slotH });
    });

    // Craft buttons, right side.
    layout.craft = [];
    const crafts = [
      { id: 'campfire', key: '1', name: 'Campfire', cost: '5 wood · 3 stone', can: ui.canCraft('campfire') },
      { id: 'trap', key: '2', name: 'Spike trap', cost: '3 wood · 1 stone', can: ui.canCraft('trap') },
      { id: 'stew', key: '3', name: 'Cook stew', cost: '1 berry · 1 mushroom', can: ui.canCraft('stew') },
    ];
    const btnW = 190;
    const btnH = 52;
    const btnX = VIEW.width - btnW - 16;
    let btnY = VIEW.height - crafts.length * (btnH + 8) - 16;
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText('CRAFT  [C] for the field guide', btnX + btnW, btnY - 8);
    for (const c of crafts) {
      panel(btnX, btnY, btnW, btnH);
      if (!c.can) ctx.globalAlpha = 0.45;
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(`${c.name}  [${c.key}]`, btnX + 12, btnY + 22);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = '12px ' + FONT;
      ctx.fillText(c.cost, btnX + 12, btnY + 40);
      ctx.globalAlpha = 1;
      layout.craft.push({ id: c.id, x: btnX, y: btnY, w: btnW, h: btnH });
      btnY += btnH + 8;
    }

    // The field guide, when open: what each craft is for. It sits to the left so the keeper
    // and the fire stay in view at the centre of the screen.
    if (ui.craftOpen) {
      panel(24, 150, 520, 250);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = 'bold 19px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('Field guide — Wren\'s notes', 284, 182);
      ctx.font = '15px ' + FONT;
      ctx.textAlign = 'left';
      const lines = [
        'Torch [T] — light you carry. Burns 1 wood every 25s; wisps keep their distance.',
        'Campfire [1] — warm light the wisps will not enter. Stand close to stop freezing.',
        'Spike trap [2] — a wisp that blunders in is banished. Two visits, then it breaks.',
        'Stew [3] — needs a fire or a lit torch. A berry and a mushroom, cooked safe.',
        'Raw mushroom — fills the belly but bites back: +15 food, −6 health.',
        'Sprint [Shift] — faster feet, hungrier belly. Berries are a quick snack [4].',
      ];
      lines.forEach((line, i) => {
        ctx.fillStyle = PALETTE.hudText;
        ctx.fillText('•  ' + line, 40, 214 + i * 28);
      });
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.textAlign = 'center';
      ctx.fillText('Press C to close', 284, 382);
    }

    // Toasts.
    ctx.textAlign = 'center';
    ui.toasts.forEach((toast, i) => {
      const alpha = clamp(toast.life / 0.6, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(toast.text, VIEW.width / 2 + 1, 156 + i * 26 + 1);
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(toast.text, VIEW.width / 2, 156 + i * 26);
    });
    ctx.globalAlpha = 1;

    // Low-health heartbeat at the edges.
    if (state.health < 30 && !state.over) {
      const pulse = 0.12 + 0.1 * Math.sin(time * 5);
      const g = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.72);
      g.addColorStop(0, 'rgba(224,82,82,0)');
      g.addColorStop(1, `rgba(224,82,82,${pulse})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function drawItemIcon(kind, x, y) {
    if (kind === 'wood') {
      ctx.strokeStyle = '#8a6b4a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 6);
      ctx.lineTo(x + 8, y - 6);
      ctx.stroke();
      ctx.fillStyle = '#c9a86a';
      ctx.beginPath();
      ctx.arc(x + 8, y - 6, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#9d9da4';
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 7);
      ctx.lineTo(x - 5, y - 7);
      ctx.lineTo(x + 7, y - 8);
      ctx.lineTo(x + 9, y + 7);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'berry') {
      ctx.fillStyle = '#d84a5a';
      ctx.beginPath();
      ctx.arc(x - 4, y + 2, 5, 0, Math.PI * 2);
      ctx.arc(x + 5, y - 1, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'mushroom') {
      ctx.fillStyle = '#e8ddc0';
      ctx.fillRect(x - 2, y - 2, 4, 9);
      ctx.fillStyle = '#c94f43';
      ctx.beginPath();
      ctx.arc(x, y - 2, 8, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#e0a13c';
      ctx.beginPath();
      ctx.ellipse(x, y, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6b4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 2, 5, Math.PI, 0);
      ctx.stroke();
    }
  }

  function drawTitle(state, best, time) {
    const cam = camera(state);
    const light = lightLevel(state.clock);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    drawGround(state, cam, light, time);
    for (const node of state.nodes) drawNode(state, cam, node, light, time);
    drawPlayer(state, cam, time);
    drawDarkness(state, cam, light, time);
    ctx.fillStyle = 'rgba(8,10,20,0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 330, 120, 660, 400);
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 54px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('GLIMMERHOLLOW', VIEW.width / 2, 188);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '19px ' + FONT;
    ctx.fillText('A lantern-keeper\'s survival', VIEW.width / 2, 220);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.hudMuted;
    const story = [
      'Wren came to the hollow to relight its old lanterns —',
      'and the hollow kept her. Gather by day. By night the',
      'wisps wake, and only fire keeps them back. Survive',
      'three nights, and the dawn will let you go home.',
    ];
    story.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 258 + i * 24));
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '15px ' + FONT;
    const controls = [
      'WASD / arrows — walk      Shift — sprint      Mouse — aim, click — swing the axe',
      'T — light the torch      1 — campfire      2 — spike trap      3 — cook stew      4/5/6 — eat',
      'C — field guide      P — pause      M — mute',
    ];
    controls.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 372 + i * 24));
    ctx.fillStyle = Math.floor(time * 2) % 2 === 0 ? '#ffd98a' : PALETTE.hudText;
    ctx.font = 'bold 19px ' + FONT;
    ctx.fillText('Click or press Enter to begin', VIEW.width / 2, 466);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = '14px ' + FONT;
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 498);
    }
  }

  function drawEnd(state, won, best, time) {
    ctx.fillStyle = 'rgba(8,10,20,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 300, 170, 600, 300);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd98a' : '#e05252';
    ctx.font = 'bold 40px ' + FONT;
    ctx.fillText(won ? 'DAWN BREAKS — YOU SURVIVED' : 'THE HOLLOW KEEPS YOU', VIEW.width / 2, 232);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = '17px ' + FONT;
    const lines = won
      ? ['Three nights behind you, and the lanterns burn again.', `The hollow lets Wren go home at last.`]
      : [`The wisps close in as the lantern gutters out.`, `Wren lasted ${state.day === 1 ? 'less than a day' : `${state.day - 1} night${state.day - 1 === 1 ? '' : 's'}`} in the hollow.`];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 276 + i * 26));
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '16px ' + FONT;
    ctx.fillText(`Score ${state.score}  ·  Best ${Math.max(best, state.score)}`, VIEW.width / 2, 348);
    ctx.fillText(`Gathered ${state.stats.gathered}  ·  Wisps banished ${state.stats.wispsBanished}  ·  Crafted ${state.stats.crafted}`, VIEW.width / 2, 376);
    ctx.fillStyle = Math.floor(time * 2) % 2 === 0 ? '#ffd98a' : PALETTE.hudText;
    ctx.font = 'bold 18px ' + FONT;
    ctx.fillText('Press R to play again', VIEW.width / 2, 428);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,10,20,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(VIEW.width / 2 - 200, 260, 400, 130);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 30px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Paused', VIEW.width / 2, 310);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = '15px ' + FONT;
    ctx.fillText('P or Esc to carry on', VIEW.width / 2, 348);
  }

  /** Paint one frame. `ui` carries the screen, toasts, the field-guide flag and a canCraft check. */
  function draw(state, ui, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11141b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    if (ui.screen === SCREEN_TITLE) {
      drawTitle(state, ui.best, time);
      return;
    }
    const cam = camera(state);
    const light = lightLevel(state.clock);
    drawGround(state, cam, light, time);
    for (const trap of state.traps) drawTrap(state, cam, trap);
    for (const fire of state.fires) drawFire(state, cam, fire, light, time);
    const sorted = [...state.nodes].sort((a, b) => a.y - b.y);
    for (const node of sorted) drawNode(state, cam, node, light, time);
    for (const wisp of state.wisps) drawWisp(state, cam, wisp, time);
    drawPlayer(state, cam, time);
    drawParticles(state, cam);
    drawDarkness(state, cam, light, time);
    drawFireflies(state, cam, light, time);
    if (state.raining) drawRain(cam, time);
    if (ui.flash > 0) {
      ctx.fillStyle = `rgba(224,82,82,${clamp(ui.flash * 0.5, 0, 0.3)})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    drawHud(state, ui, time);
    if (ui.screen === SCREEN_PAUSED) drawPaused();
    if (ui.screen === SCREEN_OVER) drawEnd(state, false, ui.best, time);
    if (ui.screen === SCREEN_WON) drawEnd(state, true, ui.best, time);
  }

  /** Convert a logical view point to world coordinates, through the camera. */
  function screenToWorld(state, sx, sy) {
    const cam = camera(state);
    return { x: sx + cam.x, y: sy + cam.y };
  }

  return { draw, layout, resize, screenToWorld };
}
