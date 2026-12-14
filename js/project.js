/* ==============================================================
 * MESHFORGE 3D - Section 5 - Project serialization & undo/redo history
 * ============================================================== */
'use strict';

/* =========================================================================
   5. PROJECT SERIALIZATION & UNDO/REDO HISTORY
   ========================================================================= */
function serializeNode(obj) {
  const node = {
    id: obj.userData.id,
    name: obj.name,
    kind: obj.isGroup ? 'group' : 'mesh',
    visible: obj.visible,
    position: [roundNum(obj.position.x), roundNum(obj.position.y), roundNum(obj.position.z)],
    rotation: [radToDeg(obj.rotation.x), radToDeg(obj.rotation.y), radToDeg(obj.rotation.z)],
    scale: [roundNum(obj.scale.x), roundNum(obj.scale.y), roundNum(obj.scale.z)]
  };
  if (obj.isMesh) {
    node.geomType = obj.userData.geomType || 'buffer';
    node.geomParams = obj.userData.geomParams;
    if (!node.geomParams || node.geomType === 'buffer') {
      const posAttr = obj.geometry.getAttribute('position');
      const idxAttr = obj.geometry.getIndex();
      const uvAttr = obj.geometry.getAttribute('uv');
      node.geomType = 'buffer';
      node.geomParams = {
        vertices: posAttr ? Array.from(posAttr.array) : [],
        indices: idxAttr ? Array.from(idxAttr.array) : null,
        uvs: uvAttr ? Array.from(uvAttr.array) : null
      };
    }
    const m = obj.material;
    node.material = {
      color: '#' + m.color.getHexString(),
      metallic: roundNum(m.metalness, 2),
      roughness: roundNum(m.roughness, 2),
      opacity: roundNum(m.opacity, 2),
      transparent: m.transparent,
      emissive: '#' + m.emissive.getHexString(),
      emissiveIntensity: roundNum(m.emissiveIntensity, 2),
      texture: m.userData.textureType || 'none',
      customDataUrl: m.userData.customDataUrl || null,
      doubleSide: m.side === THREE.DoubleSide
    };
  } else {
    node.children = obj.children.filter(c => !c.userData || !c.userData.mfOutline).map(serializeNode);
  }
  return node;
}

function exportProjectJSON() {
  return {
    format: 'meshforge-3d-project',
    version: '1.1',
    exportedAt: new Date().toISOString(),
    code: document.getElementById('code-editor').value,
    animations: state.animations,
    objects: modelRoot.children.map(serializeNode)
  };
}

function deserializeNode(node, parent) {
  if (node.kind === 'group') {
    const grp = new THREE.Group();
    applyObjectMetadata(grp, node);
    parent.add(grp);
    if (Array.isArray(node.children)) {
      node.children.forEach(c => deserializeNode(c, grp));
    }
    return grp;
  } else {
    const geom = buildGeometryFromSpec(node.geomType, node.geomParams || {});
    const mat = createMaterialFromSpec(node.material || {});
    const mesh = new THREE.Mesh(geom, mat);
    applyObjectMetadata(mesh, node);
    parent.add(mesh);
    return mesh;
  }
}

function clearModelRoot() {
  transformControls.detach();
  while (modelRoot.children.length > 0) {
    const child = modelRoot.children[0];
    modelRoot.remove(child);
    disposeHierarchy(child);
  }
}

function disposeHierarchy(obj) {
  obj.traverse(n => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) {
      if (Array.isArray(n.material)) n.material.forEach(m => m.dispose());
      else n.material.dispose();
    }
  });
}

function loadProjectJSON(data, pushHistory = true) {
  clearModelRoot();
  const objects = Array.isArray(data.objects) ? data.objects : [];
  objects.forEach(node => deserializeNode(node, modelRoot));
  if (typeof data.code === 'string') {
    document.getElementById('code-editor').value = data.code;
  }
  state.animations = Array.isArray(data.animations) ? data.animations : [];
  state.selectedIds = [];
  // BUGFIX: also clear stale vertex-edit handles when a project replaces the scene.
  state.animPlaying = false;
  state.animTime = 0;
  if (typeof syncGizmoSelection === 'function') syncGizmoSelection();
  if (typeof updateAnimTimeUI === 'function') updateAnimTimeUI();
  if (typeof renderKeyframesList === 'function') renderKeyframesList();
  if (pushHistory) commitHistory('Load Project');
  refreshAllUI();
  frameObject(modelRoot);
}

function commitHistory(label = 'Edit') {
  if (state.isRestoring) return;
  const snapshot = JSON.stringify(modelRoot.children.map(serializeNode));
  if (state.historyIndex >= 0 && state.history[state.historyIndex] === snapshot) {
    autosaveLocal();
    return;
  }
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(snapshot);
  // IMPROVEMENT: size-aware undo depth. Buffer-type meshes (CSG results, imports)
  // serialize full vertex arrays per snapshot, so 40 fixed entries could eat hundreds
  // of MB on heavy scenes. Keep more history for small scenes, less for huge ones.
  const maxSize = snapshot.length > 1_500_000 ? 8 : (snapshot.length > 500_000 ? 15 : 40);
  while (state.history.length > maxSize) state.history.shift();
  state.historyIndex = state.history.length - 1;
  updateUndoRedoButtons();
  autosaveLocal();
}

function undo() {
  if (state.historyIndex <= 0) return;
  state.isRestoring = true;
  state.historyIndex--;
  restoreSnapshot(state.history[state.historyIndex]);
  state.isRestoring = false;
  updateUndoRedoButtons();
  showToast('Undo');
}

function redo() {
  if (state.historyIndex >= state.history.length - 1) return;
  state.isRestoring = true;
  state.historyIndex++;
  restoreSnapshot(state.history[state.historyIndex]);
  state.isRestoring = false;
  updateUndoRedoButtons();
  showToast('Redo');
}

function restoreSnapshot(jsonStr) {
  const nodes = JSON.parse(jsonStr);
  clearModelRoot();
  nodes.forEach(n => deserializeNode(n, modelRoot));
  state.selectedIds = state.selectedIds.filter(id => findObjectById(id));
  syncGizmoSelection();
  refreshAllUI();
  autosaveLocal();
}

function updateUndoRedoButtons() {
  document.getElementById('btn-undo').disabled = state.historyIndex <= 0;
  document.getElementById('btn-redo').disabled = state.historyIndex >= state.history.length - 1;
}

function persistAutosave() {
  try {
    localStorage.setItem('meshforge_autosave_v1', JSON.stringify(exportProjectJSON()));
    return true;
  } catch (e) {
    const reason = e && e.name === 'QuotaExceededError'
      ? 'storage quota exceeded (scene too large)'
      : (e && e.message) || String(e);
    if (typeof logConsole === 'function') logConsole('Autosave failed: ' + reason, 'warn');
    return false;
  }
}

function autosaveLocal() {
  // IMPROVEMENT: debounce so rapid slider drags / repeated edits do not
  // repeatedly JSON-stringify the whole scene onto the main thread.
  clearTimeout(autosaveLocal._timer);
  autosaveLocal._timer = setTimeout(persistAutosave, 400);
}
autosaveLocal.flush = () => {
  clearTimeout(autosaveLocal._timer);
  return persistAutosave();
};
