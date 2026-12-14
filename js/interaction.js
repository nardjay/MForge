/* ==============================================================
 * MESHFORGE 3D - Section 9 - Stats, camera framing & viewport interaction
 * ============================================================== */
'use strict';

/* =========================================================================
   9. STATS, CAMERA FRAMING & VIEWPORT INTERACTION
   ========================================================================= */
function updateStats() {
  let meshCount = 0;
  let triCount = 0;
  modelRoot.traverse(o => {
    if (o.isMesh && o.geometry && isEffectivelyVisible(o)) {
      meshCount++;
      const idx = o.geometry.getIndex();
      const pos = o.geometry.getAttribute('position');
      if (idx) triCount += Math.floor(idx.count / 3);
      else if (pos) triCount += Math.floor(pos.count / 3);
    }
  });
  document.getElementById('vp-stats').textContent = `Meshes: ${meshCount} • Tris: ${triCount.toLocaleString()}`;
}

function refreshAllUI() {
  renderExplorer();
  renderInspector();
  updateStats();
}

function frameObject(target) {
  const box = new THREE.Box3().setFromObject(target || modelRoot);
  if (box.isEmpty()) {
    orbit.target.set(0, 0, 0);
    camera.near = 0.1;
    camera.far = 10000;
    camera.updateProjectionMatrix();
    camera.position.set(4.5, 3.5, 5.5);
    orbit.update();
    return;
  }
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const dist = maxDim * 1.65;
  camera.near = Math.max(0.1, dist * 0.001);
  camera.far = Math.max(10000, dist * 10);
  camera.updateProjectionMatrix();
  orbit.target.copy(center);
  camera.position.set(center.x + dist * 0.72, center.y + dist * 0.45, center.z + dist * 0.85);
  orbit.update();
  requestRender(30);
}

// Raycasting selection on viewport click
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let vertexDragCounter = 0;
let pointerDownPos = null;

/* IMPROVEMENT: right-click now opens a MeshForge context menu instead of the
   browser's native menu, and picks the object under the cursor. */
const ctxMenu = document.getElementById('ctx-menu');

function hideCtxMenu() { if (ctxMenu) ctxMenu.style.display = 'none'; }

function showCtxMenu(x, y, targetObj) {
  if (!ctxMenu) return;
  const wrap = document.getElementById('viewport-wrap');
  const rect = wrap.getBoundingClientRect();
  const items = [];
  if (targetObj) {
    items.push({ t: 'Frame Object', k: 'F', fn: () => frameObject(targetObj) });
    items.push({ t: 'Duplicate', k: 'Ctrl+D', fn: () => { selectById(targetObj.userData.id, false); document.getElementById('btn-duplicate').click(); } });
    items.push({ t: 'Copy', k: 'Ctrl+C', fn: () => { selectById(targetObj.userData.id, false); copySelection(); } });
    if (targetObj.isGroup) items.push({ t: 'Ungroup', fn: () => { selectById(targetObj.userData.id, false); document.getElementById('btn-ungroup-selected').click(); } });
    else items.push({ t: 'Group Selected', k: 'Ctrl+G', fn: () => { selectById(targetObj.userData.id, false); document.getElementById('btn-group-selected').click(); } });
    items.push({ t: targetObj.visible ? 'Hide' : 'Show', fn: () => { targetObj.visible = !targetObj.visible; commitHistory('Toggle Visibility'); refreshAllUI(); } });
    items.push({ sep: true });
    items.push({ t: 'Delete', k: 'Del', danger: true, fn: () => { selectById(targetObj.userData.id, false); document.getElementById('btn-delete').click(); } });
  } else {
    items.push({ t: 'Frame All', k: 'F', fn: () => frameObject(modelRoot) });
    if (mfClipboard.data) items.push({ t: 'Paste', k: 'Ctrl+V', fn: () => pasteClipboard() });
    items.push({ t: 'Deselect All', fn: () => selectById(null) });
    items.push({ sep: true });
    items.push({ t: 'Reset Camera', fn: () => { camera.position.set(4.5, 3.5, 5.5); orbit.target.set(0, 0, 0); orbit.update(); requestRender(30); } });
  }
  ctxMenu.innerHTML = '';
  items.forEach(it => {
    if (it.sep) { const s = document.createElement('div'); s.className = 'ctx-sep'; ctxMenu.appendChild(s); return; }
    const b = document.createElement('button');
    b.className = it.danger ? 'danger' : '';
    b.innerHTML = escapeHtml(it.t) + (it.k ? `<span class="ctx-kbd">${escapeHtml(it.k)}</span>` : '');
    b.addEventListener('click', () => { hideCtxMenu(); it.fn(); });
    ctxMenu.appendChild(b);
  });
  ctxMenu.style.display = 'block';
  const mw = ctxMenu.offsetWidth || 190, mh = ctxMenu.offsetHeight || 200;
  ctxMenu.style.left = Math.min(x, rect.width - mw - 8) + 'px';
  ctxMenu.style.top = Math.min(y, rect.height - mh - 8) + 'px';
  requestRender(3);
}

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const meshes = [];
  modelRoot.traverse(o => { if (o.isMesh && isEffectivelyVisible(o) && !o.userData.mfOutline) meshes.push(o); });
  const hits = raycaster.intersectObjects(meshes, false);
  let target = hits.length > 0 ? hits[0].object : null;
  // selecting the right-clicked object matches every DCC tool
  if (target) {
    let top = target;
    selectById(target.userData.id, e.shiftKey || e.ctrlKey || e.metaKey);
  }
  const wrap = document.getElementById('viewport-wrap').getBoundingClientRect();
  showCtxMenu(e.clientX - wrap.left, e.clientY - wrap.top, target);
});

window.addEventListener('pointerdown', (e) => {
  if (ctxMenu && ctxMenu.style.display !== 'none' && !ctxMenu.contains(e.target)) hideCtxMenu();
});
window.addEventListener('blur', hideCtxMenu);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideCtxMenu(); });
window.addEventListener('wheel', hideCtxMenu, { passive: true });

canvas.addEventListener('pointerdown', (e) => {
  pointerDownPos = { x: e.clientX, y: e.clientY };
});

canvas.addEventListener('pointerup', (e) => {
  if (!pointerDownPos) return;
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  pointerDownPos = null;
  if (dist > 5 || e.button !== 0 || transformControls.dragging) return;

  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  if (state.activeTool === 'vertex' && vertexGroup.children.length > 0) {
    // scale the pick radius with camera distance so points stay grabbable
    raycaster.params.Points.threshold = Math.max(0.03, camera.position.distanceTo(orbit.target) * 0.015);
    const vHits = raycaster.intersectObjects(vertexGroup.children, false);
    if (vHits.length > 0) {
      const pts = vHits[0].object;
      const info = vHits[0];
      const kd = pts.userData.vertexKeys[info.index];
      activeVertexKey = kd.key;
      activeVertexObj = pts.userData.targetMesh;
      vertexPointIndex = info.index;
      vertexProxy.position.copy(info.point);
      transformControls.setMode('translate');
      transformControls.attach(vertexProxy);
      requestRender(10);
      return;
    }
  }

  const meshes = [];
  modelRoot.traverse(o => { if (o.isMesh && isEffectivelyVisible(o)) meshes.push(o); });
  const hits = raycaster.intersectObjects(meshes, false);
  if (hits.length > 0) {
    selectById(hits[0].object.userData.id, e.shiftKey || e.ctrlKey || e.metaKey);
  } else if (!e.shiftKey) {
    selectById(null, false);
  }
});

transformControls.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (!e.value) {
    if (transformControls.object === vertexProxy && activeVertexObj) {
      activeVertexObj.userData.geomType = 'buffer';
      activeVertexObj.userData.geomParams = null;
      // BUGFIX: rebuildVertexHandles() internally clears activeVertexKey/activeVertexObj,
      // which made the second consecutive drag of the same vertex silently do nothing.
      // Preserve the active vertex references across the rebuild.
      const keepObj = activeVertexObj;
      const keepKey = activeVertexKey;
      const keepIdx = vertexPointIndex;
      rebuildVertexHandles();
      if (keepObj.parent) {
        activeVertexObj = keepObj;
        activeVertexKey = keepKey;
        // re-attach to the same point in the rebuilt cloud so chained drags work
        const pts = vertexGroup.children[0];
        if (pts && pts.userData.vertexKeys.some((k, i) => i === keepIdx && k.key === keepKey)) {
          vertexPointIndex = keepIdx;
        } else {
          const found = pts ? pts.userData.vertexKeys.findIndex(k => k.key === keepKey) : -1;
          vertexPointIndex = found;
        }
      }
      updateSelectionOutline(); // geometry moved — refresh edges
      renderExplorer();         // swatch/geom data may have changed
    }
    commitHistory('Gizmo Transform');
    renderInspector();
  } else if (transformControls.object === vertexProxy && activeVertexObj) {
    // start of a vertex drag: keep gizmo but hide orbit interference
  }
});

transformControls.addEventListener('objectChange', () => {
  const obj = transformControls.object;
  if (!obj) return;
  if (obj === vertexProxy && activeVertexObj && activeVertexKey) {
    activeVertexObj.updateMatrixWorld(true);
    const inv = activeVertexObj.matrixWorld.clone().invert();
    const newLocal = vertexProxy.position.clone().applyMatrix4(inv);
    const pos = activeVertexObj.geometry.getAttribute('position');
    const oldParts = activeVertexKey.split('_').map(Number);
    for (let i = 0; i < pos.count; i++) {
      if (
        Math.abs(pos.getX(i) - oldParts[0]) < 1e-3 &&
        Math.abs(pos.getY(i) - oldParts[1]) < 1e-3 &&
        Math.abs(pos.getZ(i) - oldParts[2]) < 1e-3
      ) {
        pos.setXYZ(i, newLocal.x, newLocal.y, newLocal.z);
      }
    }
    pos.needsUpdate = true;
    // IMPROVEMENT: normals + handle cloud update are the expensive parts of a
    // vertex drag; recompute normals only every few changes, full rebuild on release.
    vertexDragCounter = (vertexDragCounter + 1) % 4;
    if (vertexDragCounter === 0) activeVertexObj.geometry.computeVertexNormals();
    if (vertexPointIndex >= 0) {
      const pts = vertexGroup.children[0];
      if (pts) {
        const pa = pts.geometry.getAttribute('position');
        pa.setXYZ(vertexPointIndex, vertexProxy.position.x, vertexProxy.position.y, vertexProxy.position.z);
        pa.needsUpdate = true;
      }
    }
    activeVertexKey = `${newLocal.x.toFixed(4)}_${newLocal.y.toFixed(4)}_${newLocal.z.toFixed(4)}`;
    return;
  }
  const px = document.getElementById('pos-x');
  if (px) {
    document.getElementById('pos-x').value = roundNum(obj.position.x);
    document.getElementById('pos-y').value = roundNum(obj.position.y);
    document.getElementById('pos-z').value = roundNum(obj.position.z);
    document.getElementById('rot-x').value = radToDeg(obj.rotation.x);
    document.getElementById('rot-y').value = radToDeg(obj.rotation.y);
    document.getElementById('rot-z').value = radToDeg(obj.rotation.z);
    document.getElementById('scl-x').value = roundNum(obj.scale.x);
    document.getElementById('scl-y').value = roundNum(obj.scale.y);
    document.getElementById('scl-z').value = roundNum(obj.scale.z);
  }
});
