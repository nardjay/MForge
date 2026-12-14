/* ==============================================================
 * MESHFORGE 3D - Section 7 - Explorer tree & hierarchy actions
 * ============================================================== */
'use strict';

/* =========================================================================
   7. EXPLORER TREE & HIERARCHY ACTIONS
   ========================================================================= */
function renderExplorer() {
  const container = document.getElementById('explorer-tree');
  const filter = document.getElementById('explorer-search').value.trim().toLowerCase();
  container.innerHTML = '';

  function matchesFilter(obj) {
    if (!filter) return true;
    if (obj.name.toLowerCase().includes(filter)) return true;
    return obj.children.some(matchesFilter);
  }

  function renderNode(obj, depth) {
    if (!matchesFilter(obj)) return;
    const id = obj.userData.id;
    const isGroup = obj.isGroup;
    const isSelected = state.selectedIds.includes(id);
    const isCollapsed = state.collapsedIds.has(id);

    const row = document.createElement('div');
    row.className = 'tree-row' + (isSelected ? ' selected' : '') + (!obj.visible ? ' hidden-obj' : '');
    row.style.paddingLeft = (8 + depth * 14) + 'px';
    row.dataset.id = id;
    row.draggable = true;

    // Toggle arrow for groups
    const toggle = document.createElement('span');
    toggle.className = 'tree-toggle' + (isCollapsed ? ' collapsed' : '');
    if (isGroup && obj.children.length > 0) {
      toggle.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>`;
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.collapsedIds.has(id)) state.collapsedIds.delete(id);
        else state.collapsedIds.add(id);
        renderExplorer();
      });
    }
    row.appendChild(toggle);

    // Icon or color swatch
    if (isGroup) {
      const icon = document.createElement('span');
      icon.className = 'tree-icon group';
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
      row.appendChild(icon);
    } else {
      const sw = document.createElement('span');
      sw.className = 'tree-swatch';
      sw.style.background = '#' + obj.material.color.getHexString();
      row.appendChild(sw);
    }

    // Name
    const nameEl = document.createElement('span');
    nameEl.className = 'tree-name';
    nameEl.textContent = obj.name;
    row.appendChild(nameEl);

    if (isGroup && obj.children.length > 0) {
      const cnt = document.createElement('span');
      cnt.style.cssText = 'font-size:10px;color:var(--text-muted);margin-right:4px;font-family:var(--font-mono);';
      cnt.textContent = obj.children.length;
      row.appendChild(cnt);
    }

    // Double-click inline rename
    row.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tree-rename-input';
      input.value = obj.name;
      nameEl.replaceWith(input);
      input.focus();
      input.select();

      const finish = () => {
        const val = input.value.trim();
        if (val && val !== obj.name) {
          obj.name = val;
          commitHistory('Rename');
        }
        refreshAllUI();
      };
      input.addEventListener('blur', finish);
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') input.blur();
        if (ke.key === 'Escape') { input.value = obj.name; input.blur(); }
      });
    });

    // Visibility eye toggle
    const visBtn = document.createElement('button');
    visBtn.className = 'tree-vis-btn';
    visBtn.title = obj.visible ? 'Hide' : 'Show';
    visBtn.innerHTML = obj.visible
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    visBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      obj.visible = !obj.visible;
      commitHistory('Toggle Visibility');
      refreshAllUI();
    });
    row.appendChild(visBtn);

    // Selection click
    row.addEventListener('click', (e) => {
      selectById(id, e.shiftKey || e.ctrlKey || e.metaKey);
    });

    // Drag and Drop into groups
    row.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', id);
    });
    row.addEventListener('dragover', (e) => {
      if (isGroup) e.preventDefault();
    });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      const draggedId = e.dataTransfer.getData('text/plain');
      if (!draggedId || draggedId === id || !isGroup) return;
      const draggedObj = findObjectById(draggedId);
      if (draggedObj && !isDescendant(draggedObj, obj)) {
        obj.attach(draggedObj);
        commitHistory('Reparent');
        refreshAllUI();
      }
    });

    container.appendChild(row);

    if (isGroup && !isCollapsed) {
      obj.children.forEach(c => renderNode(c, depth + 1));
    }
  }

  modelRoot.children.forEach(c => renderNode(c, 0));
  let totalItems = 0;
  modelRoot.traverse(o => { if (o !== modelRoot && !o.userData.mfOutline) totalItems++; });
  const countEl = document.getElementById('explorer-count');
  if (countEl) countEl.textContent = `${totalItems} item${totalItems === 1 ? '' : 's'}`;
}

function isDescendant(parentCandidate, node) {
  let cur = node;
  while (cur) {
    if (cur === parentCandidate) return true;
    cur = cur.parent;
  }
  return false;
}

function selectById(id, additive = false) {
  if (!id) {
    state.selectedIds = [];
  } else if (additive) {
    const idx = state.selectedIds.indexOf(id);
    if (idx >= 0) state.selectedIds.splice(idx, 1);
    else state.selectedIds.push(id);
  } else {
    state.selectedIds = [id];
  }
  syncGizmoSelection();
  updateSelectionOutline();
  refreshAllUI();
}

/* IMPROVEMENT: visible selection outline. Each selected mesh (or every mesh
   inside a selected group) gets a cyan edge overlay attached as its child, so
   it follows move/rotate/scale for free. LineSegments are not isMesh, so they
   never leak into stats, raycasts, exports or serialization. */
const OUTLINE_COLOR = 0x6ab7ff;
function clearSelectionOutline() {
  const doomed = [];
  modelRoot.traverse(o => { if (o.userData && o.userData.mfOutline) doomed.push(o); });
  doomed.forEach(o => { o.parent && o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); });
}

function updateSelectionOutline() {
  clearSelectionOutline();
  const mat = new THREE.LineBasicMaterial({ color: OUTLINE_COLOR, depthTest: false, transparent: true, opacity: 0.95 });
  state.selectedIds.forEach(id => {
    const obj = findObjectById(id);
    if (!obj) return;
    const targets = obj.isMesh ? [obj] : [];
    if (obj.isGroup) obj.traverse(c => { if (c.isMesh && c.geometry) targets.push(c); });
    targets.forEach(m => {
      if (!m.geometry.getAttribute('position')) return;
      let eg;
      try { eg = new THREE.EdgesGeometry(m.geometry, 24); } catch (e) { return; }
      if (eg.getAttribute('position').count === 0) return;
      const ls = new THREE.LineSegments(eg, mat.clone());
      ls.userData.mfOutline = true;
      ls.renderOrder = 999;
      ls.raycast = () => {}; // never selectable
      m.add(ls);
    });
  });
  requestRender(5);
}

/* IMPROVEMENT: app-internal clipboard for copy/paste (Ctrl+C / Ctrl+V and the
   right-click menu). Works even when the browser clipboard API is blocked. */
const mfClipboard = { data: null };
function copySelection() {
  if (state.selectedIds.length === 0) { showToast('Nothing selected to copy', 'warn'); return; }
  const nodes = state.selectedIds
    .map(id => findObjectById(id)).filter(Boolean)
    .map(o => serializeNode(o));
  mfClipboard.data = nodes;
  logConsole(`Copied ${nodes.length} object(s) to clipboard (Ctrl+V or right-click > Paste).`, 'info');
  showToast(`Copied ${nodes.length} object(s)`, 'success');
}

function pasteClipboard() {
  if (!mfClipboard.data || mfClipboard.data.length === 0) { showToast('Clipboard is empty', 'warn'); return; }
  const pasted = [];
  mfClipboard.data.forEach(orig => {
    const data = JSON.parse(JSON.stringify(orig));
    const reassign = (n) => { n.id = genId(); if (n.children) n.children.forEach(reassign); };
    reassign(data);
    data.name = (data.name || 'Object') + '_Paste';
    if (Array.isArray(data.position)) data.position[0] = roundNum(data.position[0] + 0.6);
    const clone = deserializeNode(data, modelRoot);
    pasted.push(clone);
  });
  state.selectedIds = pasted.map(o => o.userData.id);
  syncGizmoSelection();
  updateSelectionOutline();
  commitHistory('Paste');
  refreshAllUI();
  showToast(`Pasted ${pasted.length} object(s)`, 'success');
}

const vertexGroup = new THREE.Group();
scene.add(vertexGroup);
const vertexProxy = new THREE.Object3D();
scene.add(vertexProxy);
let activeVertexKey = null;
let activeVertexObj = null;
let vertexPointIndex = -1;
let vertexPointPositions = null; // Float32Array of world positions currently displayed

function clearVertexHandles() {
  vertexGroup.children.forEach(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
  vertexGroup.clear();
  vertexPointIndex = -1;
  vertexPointPositions = null;
  activeVertexKey = null;
  activeVertexObj = null;
}

/* IMPROVEMENT: vertex handles are now a single THREE.Points object (one draw
   call, thousands of verts, zero freeze) instead of up to 600 individual
   sphere meshes with cloned materials. */
function rebuildVertexHandles() {
  clearVertexHandles();
  if (state.activeTool !== 'vertex') return;
  const obj = getPrimarySelected();
  if (!obj || !obj.isMesh || !obj.geometry) return;
  obj.updateMatrixWorld(true);
  const pos = obj.geometry.getAttribute('position');
  if (!pos) return;
  const seen = new Map();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(4)}_${v.y.toFixed(4)}_${v.z.toFixed(4)}`;
    if (!seen.has(key)) seen.set(key, v.clone());
  }
  const MAX_VERTS = 4000;
  if (seen.size > MAX_VERTS) {
    showToast(`Mesh has ${seen.size} vertices (limit ${MAX_VERTS}). Reduce segments or select a simpler mesh.`, 'warn');
    return;
  }
  const world = new Float32Array(seen.size * 3);
  const keys = [];
  let idx = 0;
  seen.forEach((localPos, key) => {
    const wp = localPos.clone().applyMatrix4(obj.matrixWorld);
    world[idx * 3] = wp.x; world[idx * 3 + 1] = wp.y; world[idx * 3 + 2] = wp.z;
    keys.push({ key, local: localPos });
    idx++;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(world, 3));
  const mat = new THREE.PointsMaterial({ color: 0xfbbf24, size: 8, sizeAttenuation: false, depthTest: false });
  const pts = new THREE.Points(g, mat);
  pts.renderOrder = 998;
  pts.userData.vertexKeys = keys;
  pts.userData.targetMesh = obj;
  vertexGroup.add(pts);
  const hint = document.getElementById('vertex-hint');
  if (hint) hint.style.display = 'block';
}

function syncGizmoSelection() {
  const obj = getPrimarySelected();
  if (state.activeTool === 'vertex') {
    transformControls.detach();
    rebuildVertexHandles();
    if (!obj || !obj.isMesh) {
      showToast('Vertex mode: select a MESH first, then drag the yellow points.', 'info');
    }
    return;
  }
  const hint = document.getElementById('vertex-hint');
  if (hint) hint.style.display = 'none';
  clearVertexHandles();
  if (obj && state.activeTool !== 'select') {
    transformControls.attach(obj);
  } else {
    transformControls.detach();
  }
}
