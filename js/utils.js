/* ==============================================================
 * MESHFORGE 3D - Section 2 - Procedural textures & small utilities
 * ============================================================== */
'use strict';

/* =========================================================================
   2. PROCEDURAL TEXTURES & UTILITIES
   ========================================================================= */
const textureCache = {};

// Named color palette — model code can use color: "gold" instead of hex
const NAMED_COLORS = {
  gold: '#D4AF37', silver: '#C0C4CC', platinum: '#E5E4E2', crimson: '#DC143C',
  ruby: '#9B111E', emerald: '#2E8B57', jade: '#00A86B', sapphire: '#0F52BA',
  royal: '#4169E1', ocean: '#1D7FA8', sky: '#7EC8E3', teal: '#008080',
  mint: '#98FF98', lime: '#A3E635', forest: '#228B22', olive: '#808000',
  moss: '#8A9A5B', peridot: '#B4C94A', lavender: '#B794D6', violet: '#7F00FF',
  magenta: '#D6249F', rose: '#FF6699', coral: '#FF7F50', salmon: '#FA8072',
  amber: '#FFBF00', mustard: '#E1AD01', orange: '#FF8C00', rust: '#B7410E',
  brick: '#9E3C32', wine: '#722F37', tan: '#D2B48C', sand: '#E0C9A6',
  khaki: '#C3B091', beige: '#F5F5DC', ivory: '#FFFFF0', cream: '#FFFDD0',
  snow: '#F0F5F5', white: '#F2F2F2', gray: '#808080', grey: '#808080',
  slate: '#64748B', stone: '#8D929B', steel: '#7B8794', charcoal: '#36454F', coal: '#2A2A2E',
  obsidian: '#1B1B22', onyx: '#0F0F14', black: '#16161A', graphite: '#4A4E55',
  pewter: '#8E8E90', copper: '#B87333', bronze: '#CD7F32', brass: '#C9A227',
  denim: '#3B5B8C', navy: '#1B2A4A', indigo: '#3F51B5', neon: '#39FF14',
  cyan: '#22D3EE', magik: '#A855F7', glass: '#BFE3F5'
};

function resolveColor(c) {
  if (typeof c !== 'string') return c;
  const key = c.trim().toLowerCase();
  return NAMED_COLORS[key] || c;
}

// Small deterministic RNG so textures look the same every session
function texRand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function getProceduralTexture(type) {
  if (!type || type === 'none') return null;
  if (textureCache[type]) return textureCache[type];

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rnd = texRand(type.length * 7919 + 13);

  if (type === 'brushed') {
    ctx.fillStyle = '#e5e5e5';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const v = 200 + Math.floor(Math.random() * 50);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 1);
    }
  } else if (type === 'leather') {
    ctx.fillStyle = '#d4d4d4';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 1 + Math.random() * 3;
      const v = 160 + Math.floor(Math.random() * 75);
      ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'wood') {
    ctx.fillStyle = '#d8d8d8';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 4) {
      const v = 180 + Math.floor(Math.sin(x * 0.14) * 30 + Math.random() * 20);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, 0, 4, 256);
    }
  } else if (type === 'checker') {
    const s = 32;
    for (let y = 0; y < 256; y += s) {
      for (let x = 0; x < 256; x += s) {
        ctx.fillStyle = ((x / s + y / s) % 2 === 0) ? '#ffffff' : '#9ca3af';
        ctx.fillRect(x, y, s, s);
      }
    }
  } else if (type === 'metal' || type === 'diamondplate') {
    ctx.fillStyle = '#d7d7d7'; ctx.fillRect(0, 0, 256, 256);
    const cell = type === 'metal' ? 42 : 32;
    ctx.strokeStyle = 'rgba(90,90,90,0.55)'; ctx.lineWidth = 2;
    for (let y = 0; y <= 256; y += cell) for (let x = 0; x <= 256; x += cell) {
      ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 4, y + 4, cell - 8, 4);
      if (type === 'diamondplate') {
        ctx.fillStyle = 'rgba(120,120,120,0.7)';
        ctx.beginPath();
        ctx.moveTo(x + cell / 2, y + cell / 2 - 8); ctx.lineTo(x + cell / 2 + 8, y + cell / 2);
        ctx.lineTo(x + cell / 2, y + cell / 2 + 8); ctx.lineTo(x + cell / 2 - 8, y + cell / 2);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (type === 'carbon') {
    const s = 16;
    for (let y = 0; y < 256; y += s) for (let x = 0; x < 256; x += s) {
      const horiz = ((x + y) / s) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, horiz ? x : x + s, horiz ? y + s : y);
      g.addColorStop(0, '#3a3a3e'); g.addColorStop(.5, '#17171a'); g.addColorStop(1, '#3a3a3e');
      ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    }
  } else if (type === 'rust') {
    ctx.fillStyle = '#a0522d'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 1 + rnd() * 7;
      const tones = ['#8B3A1A', '#B7410E', '#6E2C14', '#C96A3B', '#7A4A2B'];
      ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
      ctx.globalAlpha = 0.25 + rnd() * 0.4;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (type === 'circuit') {
    ctx.fillStyle = '#0d3b33'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#35d0a5'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      let x = Math.floor(rnd() * 8) * 32, y = Math.floor(rnd() * 8) * 32;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        if (rnd() > .5) x += (rnd() > .5 ? 32 : -32); else y += (rnd() > .5 ? 32 : -32);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#8ff5d8';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (type === 'stone' || type === 'marble') {
    ctx.fillStyle = type === 'marble' ? '#e8e8ec' : '#9aa0a8'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) {
      const v = type === 'marble' ? 190 + rnd() * 60 : 130 + rnd() * 70;
      ctx.fillStyle = `rgba(${v},${v},${v + 4},0.5)`;
      ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    ctx.strokeStyle = type === 'marble' ? 'rgba(120,120,140,.5)' : 'rgba(70,74,82,.6)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      let x = rnd() * 256, y = 0;
      ctx.moveTo(x, y);
      while (y < 256) { x += (rnd() - .5) * 40; y += 24 + rnd() * 24; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  } else if (type === 'brick') {
    ctx.fillStyle = '#7d3b2e'; ctx.fillRect(0, 0, 256, 256);
    const bw = 42, bh = 20;
    for (let row = 0, y = 0; y < 256; row++, y += bh) {
      const off = (row % 2) * (bw / 2);
      for (let x = -bw; x < 256; x += bw) {
        const v = 140 + rnd() * 50;
        ctx.fillStyle = `rgb(${v},${v * .42 | 0},${v * .32 | 0})`;
        ctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      }
    }
  } else if (type === 'sand' || type === 'dirt') {
    ctx.fillStyle = type === 'sand' ? '#d9c39a' : '#5d4632'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const base = type === 'sand' ? 190 : 70;
      const v = base + rnd() * 60;
      ctx.fillStyle = `rgba(${v},${v * .85 | 0},${v * .62 | 0},0.55)`;
      ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  } else if (type === 'snow') {
    ctx.fillStyle = '#eef3f8'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
      ctx.beginPath(); ctx.arc(rnd() * 256, rnd() * 256, 0.6 + rnd() * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(160,190,220,.35)';
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(0, rnd() * 256); ctx.bezierCurveTo(80, rnd() * 256, 180, rnd() * 256, 256, rnd() * 256); ctx.stroke(); }
  } else if (type === 'fabric') {
    ctx.fillStyle = '#c8c8cc'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(90,90,100,.4)'; ctx.lineWidth = 1;
    for (let i = 0; i < 256; i += 4) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
  } else if (type === 'scales') {
    ctx.fillStyle = '#2f4f4f'; ctx.fillRect(0, 0, 256, 256);
    const r2 = 14;
    for (let row = 0, y = 0; y < 268; row++, y += r2) {
      const off = (row % 2) * r2;
      for (let x = -r2; x < 268; x += r2 * 2) {
        const g = ctx.createRadialGradient(x + off, y - 4, 2, x + off, y, r2);
        g.addColorStop(0, '#7fb8a2'); g.addColorStop(1, '#274a42');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x + off, y, r2, 0, Math.PI); ctx.fill();
      }
    }
  } else if (type === 'ice') {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#cfeeff'); g.addColorStop(.6, '#9fd8f5'); g.addColorStop(1, '#d7f2ff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      let x = rnd() * 256, y = rnd() * 256;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) { x += (rnd() - .5) * 90; y += (rnd() - .5) * 90; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  } else if (type === 'chainlink') {
    ctx.fillStyle = '#d5d8dc'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#7c838c'; ctx.lineWidth = 5;
    for (let i = -256; i < 512; i += 26) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke();
    }
  } else if (type === 'tile') {
    ctx.fillStyle = '#e7e7ea'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#b9bcc4'; ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) ctx.fillRect(x + 6, y + 6, 18, 8);
  } else if (type === 'honeycomb') {
    ctx.fillStyle = '#c9a227'; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#3a2f14';
    const R = 18;
    for (let row = 0; row < 10; row++) for (let col = 0; col < 8; col++) {
      const cx = col * R * 1.75 + (row % 2 ? R * .875 : 0), cy = row * R * 1.52;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 3 * k + Math.PI / 6;
        const px = cx + Math.cos(a) * (R - 3), py = cy + Math.sin(a) * (R - 3);
        k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
  } else if (type === 'rubber') {
    ctx.fillStyle = '#26272b'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const v = 28 + rnd() * 30;
      ctx.fillStyle = `rgba(${v},${v},${v + 3},0.6)`;
      ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    ctx.strokeStyle = 'rgba(10,10,12,.8)'; ctx.lineWidth = 5;
    for (let x = 24; x < 256; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 14, 256); ctx.stroke(); }
  } else if (type === 'paper') {
    ctx.fillStyle = '#efe6cf'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) {
      const v = 200 + rnd() * 45;
      ctx.fillStyle = `rgba(${v},${v - 10},${v - 30},0.4)`;
      ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    ctx.strokeStyle = 'rgba(120,100,60,.35)'; ctx.lineWidth = 1;
    for (let y = 20; y < 256; y += 26) { ctx.beginPath(); ctx.moveTo(12, y); ctx.lineTo(244, y); ctx.stroke(); }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.encoding = THREE.sRGBEncoding;
  textureCache[type] = tex;
  return tex;
}

let idCounter = 1;
function genId() {
  return 'mf_' + (idCounter++) + '_' + Math.random().toString(36).slice(2, 7);
}

function degToRad(d) { return (Number(d) || 0) * Math.PI / 180; }
function radToDeg(r) { return Math.round(((Number(r) || 0) * 180 / Math.PI) * 100) / 100; }
function roundNum(n, p = 3) {
  const f = Math.pow(10, p);
  return Math.round((Number(n) || 0) * f) / f;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex || '#4F6D7A');
  return {
    r: Math.round(c.r * 255),
    g: Math.round(c.g * 255),
    b: Math.round(c.b * 255)
  };
}

function rgbToHex(r, g, b) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => { el.remove(); }, 3200);
}

function logConsole(msg, type = 'info') {
  const log = document.getElementById('console-log');
  const el = document.createElement('div');
  el.className = `log-entry ${type}`;
  const time = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  el.textContent = `[${time}] ${msg}`;
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
}

/* BUGFIX helper: the Turntable "Spin" button rotates modelRoot itself, which used
   to leak into every export (combined GLB/OBJ/STL bake + RBX part CFrames used
   matrixWorld, so the exported model orientation depended on the spin angle).
   Wrap any matrixWorld-dependent export build in withNeutralRoot(...). */
function withNeutralRoot(buildFn) {
  const prevY = modelRoot.rotation.y;
  modelRoot.rotation.y = 0;
  modelRoot.updateMatrixWorld(true);
  try {
    return buildFn();
  } finally {
    modelRoot.rotation.y = prevY;
    modelRoot.updateMatrixWorld(true);
  }
}
