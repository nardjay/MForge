/* ==============================================================
 * MESHFORGE 3D - Section 11a - Tool & Explorer UI wiring
 * ============================================================== */
'use strict';

/* =========================================================================
   11. UI EVENT WIRING & KEYBOARD SHORTCUTS
   ========================================================================= */
function setTool(tool) {
  state.activeTool = tool;
  ['select', 'translate', 'rotate', 'scale', 'vertex'].forEach(t => {
    document.getElementById(`tool-${t}`).classList.toggle('active', t === tool);
  });
  if (tool !== 'select') transformControls.setMode(tool);
  syncGizmoSelection();
  if (tool !== 'select' && tool !== 'vertex' && !getPrimarySelected()) {
    showToast(`Select an object in the viewport or Explorer before using ${tool}.`, 'info');
  }
  requestRender(10);
}

document.getElementById('tool-select').addEventListener('click', () => setTool('select'));
document.getElementById('tool-translate').addEventListener('click', () => setTool('translate'));
document.getElementById('tool-rotate').addEventListener('click', () => setTool('rotate'));
document.getElementById('tool-scale').addEventListener('click', () => setTool('scale'));
document.getElementById('tool-vertex').addEventListener('click', () => setTool('vertex'));

document.getElementById('btn-mode-solid').addEventListener('click', () => {
  state.wireframeMode = false;
  document.getElementById('btn-mode-solid').classList.add('active');
  document.getElementById('btn-mode-wire').classList.remove('active');
  modelRoot.traverse(o => { if (o.isMesh && o.material) o.material.wireframe = false; });
  requestRender(10);
});

document.getElementById('btn-mode-wire').addEventListener('click', () => {
  state.wireframeMode = true;
  document.getElementById('btn-mode-wire').classList.add('active');
  document.getElementById('btn-mode-solid').classList.remove('active');
  modelRoot.traverse(o => { if (o.isMesh && o.material) o.material.wireframe = true; });
  requestRender(10);
});

document.getElementById('btn-toggle-grid').addEventListener('click', (e) => {
  gridHelper.visible = !gridHelper.visible;
  e.currentTarget.classList.toggle('active', gridHelper.visible);
  requestRender(10);
});

document.getElementById('btn-toggle-axes').addEventListener('click', (e) => {
  axesHelper.visible = !axesHelper.visible;
  e.currentTarget.classList.toggle('active', axesHelper.visible);
  requestRender(10);
});

document.getElementById('btn-frame-selected').addEventListener('click', () => {
  frameObject(getPrimarySelected() || modelRoot);
});

document.getElementById('btn-reset-camera').addEventListener('click', () => {
  frameObject(modelRoot);
});

// Add Primitive Dropdown
const addMenu = document.getElementById('add-primitive-menu');
document.getElementById('btn-add-primitive').addEventListener('click', (e) => {
  e.stopPropagation();
  addMenu.classList.toggle('open');
});
document.addEventListener('click', () => addMenu.classList.remove('open'));

addMenu.querySelectorAll('.dropdown-item').forEach(btn => {
  btn.addEventListener('click', () => {
    const type = btn.dataset.prim;
    const geom = buildGeometryFromSpec(type, {});
    const mat = createMaterialFromSpec({ color: '#4F6D7A', metallic: 0.25, roughness: 0.45 });
    const mesh = new THREE.Mesh(geom, mat);
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    applyObjectMetadata(mesh, {
      name: label,
      kind: 'mesh',
      geomType: type,
      geomParams: {},
      position: [0, 0.5, 0]
    });
    const sel = getPrimarySelected();
    const targetParent = sel ? (sel.isGroup ? sel : (sel.parent || modelRoot)) : modelRoot;
    targetParent.add(mesh);
    selectById(mesh.userData.id, false);
    commitHistory(`Add ${label}`);
    refreshAllUI();
  });
});

// Explorer Group / Ungroup / Duplicate / Delete
document.getElementById('btn-create-group').addEventListener('click', () => {
  const grp = new THREE.Group();
  applyObjectMetadata(grp, { name: 'New_Folder', kind: 'group' });
  const sel = getPrimarySelected();
  const targetParent = sel ? (sel.isGroup ? sel : (sel.parent || modelRoot)) : modelRoot;
  targetParent.add(grp);
  selectById(grp.userData.id, false);
  commitHistory('Create Group');
  refreshAllUI();
});

document.getElementById('btn-group-selected').addEventListener('click', () => {
  if (state.selectedIds.length === 0) return;
  const objs = state.selectedIds.map(id => findObjectById(id)).filter(Boolean);
  const grp = new THREE.Group();
  applyObjectMetadata(grp, { name: 'Group', kind: 'group' });
  modelRoot.add(grp);
  objs.forEach(o => grp.attach(o));
  selectById(grp.userData.id, false);
  commitHistory('Group Selected');
  refreshAllUI();
});

document.getElementById('btn-ungroup-selected').addEventListener('click', () => {
  const obj = getPrimarySelected();
  if (!obj || !obj.isGroup) return;
  const parent = obj.parent || modelRoot;
  const children = [...obj.children];
  children.forEach(c => parent.attach(c));
  parent.remove(obj);
  state.selectedIds = children.map(c => c.userData.id);
  commitHistory('Ungroup');
  refreshAllUI();
});

document.getElementById('btn-duplicate').addEventListener('click', () => {
  const obj = getPrimarySelected();
  if (!obj) { showToast('Select an object first, then Duplicate (Ctrl+D)', 'warn'); return; }
  const data = serializeNode(obj);
  const reassignIds = (n) => {
    n.id = genId();
    if (n.children) n.children.forEach(reassignIds);
  };
  reassignIds(data);
  data.name = data.name + '_Copy';
  data.position[0] += 0.5;
  const clone = deserializeNode(data, obj.parent || modelRoot);
  selectById(clone.userData.id, false);
  commitHistory('Duplicate');
  refreshAllUI();
});

document.getElementById('btn-delete').addEventListener('click', () => {
  if (state.selectedIds.length === 0) return;
  transformControls.detach();
  state.selectedIds.forEach(id => {
    const o = findObjectById(id);
    if (o && o.parent) {
      o.parent.remove(o);
      disposeHierarchy(o);
    }
  });
  state.selectedIds = [];
  commitHistory('Delete');
  refreshAllUI();
});

document.getElementById('explorer-search').addEventListener('input', renderExplorer);

document.getElementById('btn-expand-all').addEventListener('click', () => {
  state.collapsedIds.clear();
  renderExplorer();
});

document.getElementById('btn-collapse-all').addEventListener('click', () => {
  modelRoot.traverse(o => { if (o !== modelRoot && o.isGroup) state.collapsedIds.add(o.userData.id); });
  renderExplorer();
});

document.getElementById('btn-show-all').addEventListener('click', () => {
  modelRoot.traverse(o => { if (o !== modelRoot) o.visible = true; });
  commitHistory('Show All');
  refreshAllUI();
  showToast('All objects visible', 'info');
});

// Topbar Project & History
document.getElementById('btn-undo').addEventListener('click', undo);
document.getElementById('btn-redo').addEventListener('click', redo);

document.getElementById('btn-new-project').addEventListener('click', () => {
  clearModelRoot();
  document.getElementById('code-editor').value = '// Write or paste model.* JavaScript code here\n';
  state.selectedIds = [];
  // BUGFIX: 'New Project' used to keep orphan keyframes from the old scene, which
  // then leaked into exports and autosave.
  state.animations = [];
  state.animPlaying = false;
  state.animTime = 0;
  if (typeof renderKeyframesList === 'function') renderKeyframesList();
  if (typeof updateAnimTimeUI === 'function') updateAnimTimeUI();
  commitHistory('New Project');
  refreshAllUI();
  showToast('Started new empty project');
});

document.getElementById('btn-save-project').addEventListener('click', () => {
  const data = exportProjectJSON();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const projName = getActiveModelName() + '.meshforge.json';
  downloadBlob(blob, projName);
  showToast('Project saved as JSON', 'success');
});

document.getElementById('btn-open-project').addEventListener('click', () => {
  document.getElementById('file-open-project').click();
});
