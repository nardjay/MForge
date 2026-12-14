/* ==============================================================
 * MESHFORGE 3D - Section 12B - Keyframe animation timeline
 * ============================================================== */
'use strict';

/* =========================================================================
   11B. KEYFRAME ANIMATION TIMELINE
   ========================================================================= */
const tabCodeBtn = document.getElementById('tab-bottom-code');
const tabAnimBtn = document.getElementById('tab-bottom-anim');
const viewCode = document.getElementById('bottom-code-view');
const viewAnim = document.getElementById('bottom-anim-view');

tabCodeBtn.addEventListener('click', () => {
  tabCodeBtn.classList.add('active'); tabAnimBtn.classList.remove('active');
  viewCode.style.display = 'grid'; viewAnim.style.display = 'none';
});
tabAnimBtn.addEventListener('click', () => {
  tabAnimBtn.classList.add('active'); tabCodeBtn.classList.remove('active');
  viewCode.style.display = 'none'; viewAnim.style.display = 'flex';
  renderKeyframesList();
});

/* IMPROVEMENT: eased interpolation. The Easing dropdown applies a shaping
   function to the 0..1 segment progress; keyframes store no per-kf easing so
   changing it instantly affects playback. */
function easeAlpha(kind, a) {
  switch (kind) {
    case 'easeInOut': return a < 0.5 ? 2 * a * a : 1 - Math.pow(-2 * a + 2, 2) / 2;
    case 'bounce': {
      const n1 = 7.5625, d1 = 2.75;
      let x = a;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
      if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
      return n1 * (x -= 2.625 / d1) * x + 0.984375;
    }
    case 'elastic': return a === 0 ? 0 : a === 1 ? 1 : -Math.pow(2, 10 * a - 10) * Math.sin((a * 10 - 10.75) * (2 * Math.PI / 3));
    default: return a;
  }
}

function getAnimEasing() {
  const el = document.getElementById('anim-easing');
  return el ? el.value : 'linear';
}

function applyAnimationAtTime(t) {
  const easing = getAnimEasing();
  const byTarget = new Map();
  state.animations.forEach(kf => {
    if (!byTarget.has(kf.targetId)) byTarget.set(kf.targetId, []);
    byTarget.get(kf.targetId).push(kf);
  });
  byTarget.forEach((kfs, tid) => {
    const obj = findObjectById(tid);
    if (!obj || kfs.length === 0) return;
    kfs.sort((a, b) => a.time - b.time);
    if (t <= kfs[0].time) {
      obj.position.fromArray(kfs[0].pos);
      obj.rotation.set(degToRad(kfs[0].rot[0]), degToRad(kfs[0].rot[1]), degToRad(kfs[0].rot[2]));
      obj.scale.fromArray(kfs[0].scl);
      return;
    }
    if (t >= kfs[kfs.length - 1].time) {
      const last = kfs[kfs.length - 1];
      obj.position.fromArray(last.pos);
      obj.rotation.set(degToRad(last.rot[0]), degToRad(last.rot[1]), degToRad(last.rot[2]));
      obj.scale.fromArray(last.scl);
      return;
    }
    for (let i = 0; i < kfs.length - 1; i++) {
      if (t >= kfs[i].time && t <= kfs[i + 1].time) {
        const a = kfs[i], b = kfs[i + 1];
        const alpha = easeAlpha(easing, (t - a.time) / Math.max(1e-5, b.time - a.time));
        obj.position.lerpVectors(new THREE.Vector3(...a.pos), new THREE.Vector3(...b.pos), alpha);
        obj.scale.lerpVectors(new THREE.Vector3(...a.scl), new THREE.Vector3(...b.scl), alpha);
        const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(degToRad(a.rot[0]), degToRad(a.rot[1]), degToRad(a.rot[2])));
        const qb = new THREE.Quaternion().setFromEuler(new THREE.Euler(degToRad(b.rot[0]), degToRad(b.rot[1]), degToRad(b.rot[2])));
        qa.slerp(qb, alpha);
        obj.quaternion.copy(qa);
        break;
      }
    }
  });
}

function updateAnimTimeUI() {
  const dur = Math.max(0.5, Number(document.getElementById('anim-duration').value) || 4);
  document.getElementById('anim-scrubber').max = dur;
  document.getElementById('anim-scrubber').value = state.animTime;
  document.getElementById('anim-time-label').textContent = `${state.animTime.toFixed(2)}s / ${dur.toFixed(2)}s`;
}

function renderKeyframesList() {
  const list = document.getElementById('anim-kf-list');
  if (state.animations.length === 0) {
    list.innerHTML = '<span>No keyframes yet. Select an object, scrub time, and click "+ Keyframe Selected".</span>';
    return;
  }
  const sorted = [...state.animations].sort((a, b) => a.time - b.time);
  list.innerHTML = sorted.map(kf => {
    const obj = findObjectById(kf.targetId);
    const name = obj ? escapeHtml(obj.name) : 'Missing';
    return `<button class="preset-chip" data-kf-time="${kf.time}" data-kf-id="${kf.targetId}">${name} @ ${kf.time.toFixed(2)}s</button>`;
  }).join('');
  list.querySelectorAll('[data-kf-time]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.animTime = Number(btn.dataset.kfTime);
      selectById(btn.dataset.kfId, false);
      applyAnimationAtTime(state.animTime);
      updateAnimTimeUI();
      requestRender(10);
    });
  });
}

document.getElementById('anim-scrubber').addEventListener('input', (e) => {
  state.animTime = Number(e.target.value) || 0;
  applyAnimationAtTime(state.animTime);
  updateAnimTimeUI();
  requestRender(10);
});

document.getElementById('anim-duration').addEventListener('change', updateAnimTimeUI);

document.getElementById('anim-add-kf').addEventListener('click', () => {
  const obj = getPrimarySelected();
  if (!obj) { showToast('Select an object first', 'warn'); return; }
  const t = roundNum(state.animTime, 2);
  state.animations = state.animations.filter(k => !(k.targetId === obj.userData.id && Math.abs(k.time - t) < 0.01));
  state.animations.push({
    targetId: obj.userData.id,
    time: t,
    pos: [roundNum(obj.position.x), roundNum(obj.position.y), roundNum(obj.position.z)],
    rot: [radToDeg(obj.rotation.x), radToDeg(obj.rotation.y), radToDeg(obj.rotation.z)],
    scl: [roundNum(obj.scale.x), roundNum(obj.scale.y), roundNum(obj.scale.z)]
  });
  renderKeyframesList();
  autosaveLocal();
  showToast(`Added keyframe for ${obj.name} at ${t}s`, 'success');
});

document.getElementById('anim-del-kf').addEventListener('click', () => {
  const obj = getPrimarySelected();
  if (!obj) return;
  const t = roundNum(state.animTime, 2);
  state.animations = state.animations.filter(k => !(k.targetId === obj.userData.id && Math.abs(k.time - t) < 0.05));
  renderKeyframesList();
  autosaveLocal();
  showToast('Deleted keyframe', 'info');
});

document.getElementById('anim-play-btn').addEventListener('click', () => {
  const dur = Math.max(0.5, Number(document.getElementById('anim-duration').value) || 4);
  if (!state.animPlaying && !document.getElementById('anim-loop').checked && state.animTime >= dur) {
    state.animTime = 0;
    applyAnimationAtTime(0);
    updateAnimTimeUI();
  }
  state.animPlaying = !state.animPlaying;
  document.getElementById('anim-play-btn').textContent = state.animPlaying ? 'Pause' : 'Play';
  if (state.animPlaying) requestRender(10);
});

/* IMPROVEMENT: procedural animation presets — both for the timeline buttons
   and for model.animate() inside code scripts. Adds keyframes that describe
   a whole motion (spin/bob/pulse/swing/orbit) around the object's CURRENT
   transform. */
function addKf(obj, time, pos, rotDeg, scl) {
  state.animations = state.animations.filter(k => !(k.targetId === obj.userData.id && Math.abs(k.time - time) < 0.01));
  state.animations.push({
    targetId: obj.userData.id,
    time: roundNum(time, 2),
    pos: pos.map(v => roundNum(v)),
    rot: rotDeg.map(v => roundNum(v, 2)),
    scl: scl.map(v => roundNum(v, 3))
  });
}

function buildProceduralKeyframes(obj, opts = {}) {
  const dur = Math.max(0.2, Number(opts.duration) || 4);
  const baseP = obj.position.toArray();
  const baseR = [radToDeg(obj.rotation.x), radToDeg(obj.rotation.y), radToDeg(obj.rotation.z)];
  const baseS = obj.scale.toArray();

  if (Array.isArray(opts.keyframes)) {
    opts.keyframes.forEach(k => {
      const p = k.position ? k.position.map(Number) : baseP;
      const r = k.rotation ? k.rotation.map(Number) : baseR;
      const s = k.scale ? k.scale.map(Number) : baseS;
      addKf(obj, Number(k.time) || 0, p, r, s);
    });
    return;
  }

  switch (opts.mode) {
    case 'spin': {
      const axis = (opts.axis || 'y').toLowerCase();
      const turns = Number(opts.turns) || 1;
      const delta = turns * 360;
      const steps = Math.max(2, Math.min(12, turns * 4));
      for (let i = 0; i <= steps; i++) {
        const r = [...baseR];
        r[axis === 'x' ? 0 : axis === 'z' ? 2 : 1] += (delta * i) / steps;
        addKf(obj, (dur * i) / steps, baseP, r, baseS);
      }
      break;
    }
    case 'bob': {
      const amp = Number(opts.amplitude) || 0.5;
      addKf(obj, 0, baseP, baseR, baseS);
      addKf(obj, dur / 2, [baseP[0], baseP[1] + amp, baseP[2]], baseR, baseS);
      addKf(obj, dur, baseP, baseR, baseS);
      break;
    }
    case 'pulse': {
      const amt = Number(opts.amount) || 0.15;
      addKf(obj, 0, baseP, baseR, baseS);
      addKf(obj, dur / 2, baseP, baseR, baseS.map(v => v * (1 + amt)));
      addKf(obj, dur, baseP, baseR, baseS);
      break;
    }
    case 'swing': {
      const axis = (opts.axis || 'y').toLowerCase();
      const angle = Number(opts.angle) || 45;
      const r1 = [...baseR], r2 = [...baseR];
      const ai = axis === 'x' ? 0 : axis === 'z' ? 2 : 1;
      r1[ai] -= angle / 2; r2[ai] += angle / 2;
      addKf(obj, 0, baseP, r1, baseS);
      addKf(obj, dur / 2, baseP, r2, baseS);
      addKf(obj, dur, baseP, r1, baseS);
      break;
    }
    case 'orbit': {
      const center = Array.isArray(opts.center) ? opts.center.map(Number) : [0, baseP[1], 0];
      const radius = Number(opts.radius) || Math.max(1, Math.hypot(baseP[0] - center[0], baseP[2] - center[2]) || 1);
      const steps = 8;
      const startAng = Math.atan2(baseP[2] - center[2], baseP[0] - center[0]);
      for (let i = 0; i <= steps; i++) {
        const a = startAng + (i / steps) * Math.PI * 2 * (opts.reverse ? -1 : 1);
        addKf(obj, (dur * i) / steps, [center[0] + Math.cos(a) * radius, baseP[1], center[2] + Math.sin(a) * radius], baseR, baseS);
      }
      break;
    }
    default: return;
  }
  // keep the timeline duration in sync with the animation length
  const durEl = document.getElementById('anim-duration');
  if (durEl && dur > Number(durEl.value)) durEl.value = dur;
  updateAnimTimeUI();
}

document.querySelectorAll('.anim-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    const obj = getPrimarySelected();
    if (!obj) { showToast('Select an object first, then click a preset', 'warn'); return; }
    const dur = Math.max(0.5, Number(document.getElementById('anim-duration').value) || 4);
    buildProceduralKeyframes(obj, { mode: btn.dataset.preset, duration: dur, turns: btn.dataset.preset === 'spin' ? 1 : undefined });
    renderKeyframesList();
    autosaveLocal();
    showToast(btn.dataset.preset.toUpperCase() + ' animation added for ' + obj.name, 'success');
    state.animTime = 0;
    state.animPlaying = true;
    document.getElementById('anim-play-btn').textContent = 'Pause';
    requestRender(10);
  });
});

document.getElementById('anim-stop-btn').addEventListener('click', () => {
  state.animPlaying = false;
  state.animTime = 0;
  document.getElementById('anim-play-btn').textContent = 'Play';
  applyAnimationAtTime(0);
  updateAnimTimeUI();
  requestRender(10);
});

let lastAnimTs = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, ((now || performance.now()) - lastAnimTs) / 1000);
  lastAnimTs = now || performance.now();
  if (state.animPlaying) {
    const dur = Math.max(0.5, Number(document.getElementById('anim-duration').value) || 4);
    state.animTime += dt;
    if (state.animTime >= dur) {
      if (document.getElementById('anim-loop').checked) state.animTime %= dur;
      else { state.animTime = dur; state.animPlaying = false; document.getElementById('anim-play-btn').textContent = 'Play'; }
    }
    applyAnimationAtTime(state.animTime);
    updateAnimTimeUI();
    needsRender = true;
  }
  if (turntableActive) {
    modelRoot.rotation.y += 0.012;
    needsRender = true;
  }
  if (needsRender || renderHoldFrames > 0) {
    orbit.update();
    renderer.render(scene, camera);
    needsRender = false;
    if (renderHoldFrames > 0) renderHoldFrames--;
  }
}

