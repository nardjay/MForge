/* ==============================================================
 * MESHFORGE 3D - Section 8 - Inspector (transform, parent, material editor)
 * ============================================================== */
'use strict';

/* =========================================================================
   8. INSPECTOR (TRANSFORM, PARENT, MATERIAL & COLOR EDITOR)
   ========================================================================= */
function renderInspector() {
  const container = document.getElementById('inspector-content');
  const badge = document.getElementById('sel-badge');
  const obj = getPrimarySelected();

  if (!obj) {
    badge.textContent = 'No Selection';
    container.innerHTML = `
      <div class="inspector-empty">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
        <div>Select an object or group in the viewport or Explorer to edit its transform and material.</div>
      </div>`;
    return;
  }

  badge.textContent = state.selectedIds.length > 1
    ? `${state.selectedIds.length} Selected`
    : (obj.isGroup ? 'Group' : 'Mesh');

  const selMeshesList = state.selectedIds.map(id => findObjectById(id)).filter(o => o && o.isMesh);

  // Build group list for reparenting
  const groups = [{ id: 'ROOT', name: 'Scene Root' }];
  modelRoot.traverse(o => {
    if (o !== modelRoot && o.isGroup && o !== obj && !isDescendant(obj, o)) {
      groups.push({ id: o.userData.id, name: o.name });
    }
  });
  const currentParentId = obj.parent === modelRoot ? 'ROOT' : (obj.parent.userData.id || 'ROOT');

  let html = `
    ${selMeshesList.length >= 2 ? `
    <div class="prop-section">
      <div class="prop-section-title">CSG Boolean (A: ${escapeHtml(selMeshesList[0].name)}, B: ${escapeHtml(selMeshesList[1].name)})</div>
      <div style="display:flex;gap:5px;">
        <button class="btn-sm" id="btn-csg-union" style="flex:1;justify-content:center;">Union</button>
        <button class="btn-sm" id="btn-csg-sub" style="flex:1;justify-content:center;">Subtract</button>
        <button class="btn-sm" id="btn-csg-int" style="flex:1;justify-content:center;">Intersect</button>
      </div>
    </div>` : ''}

    ${state.activeTool === 'vertex' && obj.isMesh ? `
    <div class="prop-section">
      <div class="prop-section-title">Vertex &amp; Mesh Tools</div>
      <div style="display:flex;gap:5px;">
        <button class="btn-sm" id="btn-mesh-subdivide" style="flex:1;justify-content:center;">Subdivide</button>
        <button class="btn-sm" id="btn-mesh-boxuv" style="flex:1;justify-content:center;">Box UV</button>
      </div>
    </div>` : ''}

    <div class="prop-section">
      <div class="prop-section-title">Object</div>
      <div class="prop-row">
        <span class="prop-label">Name</span>
        <input type="text" class="prop-input" id="inp-name" value="${escapeHtml(obj.name)}" />
      </div>
      <div class="prop-row">
        <span class="prop-label">Parent</span>
        <select class="prop-select" id="inp-parent">
          ${groups.map(g => `<option value="${g.id}" ${g.id === currentParentId ? 'selected' : ''}>${escapeHtml(g.name)}</option>`).join('')}
        </select>
      </div>
      <div class="prop-row">
        <span class="prop-label">Visible</span>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="inp-visible" ${obj.visible ? 'checked' : ''} /> Show in viewport &amp; export
        </label>
      </div>
    </div>

    <div class="prop-section">
      <div class="prop-section-title">
        <span>Transform</span>
        <div style="display:flex;gap:4px;">
          <button class="preset-chip" id="btn-snap-ground" title="Place bottom of object at Y = 0">Ground</button>
          <button class="preset-chip" id="btn-reset-transform" title="Reset Position, Rotation & Scale">Reset</button>
        </div>
      </div>
      <div>
        <div class="prop-label" style="margin-bottom:4px;">Position</div>
        <div class="vec3-grid">
          <div class="vec3-cell"><span class="vec3-axis x">X</span><input type="number" step="0.1" class="vec3-input" id="pos-x" value="${roundNum(obj.position.x)}" /></div>
          <div class="vec3-cell"><span class="vec3-axis y">Y</span><input type="number" step="0.1" class="vec3-input" id="pos-y" value="${roundNum(obj.position.y)}" /></div>
          <div class="vec3-cell"><span class="vec3-axis z">Z</span><input type="number" step="0.1" class="vec3-input" id="pos-z" value="${roundNum(obj.position.z)}" /></div>
        </div>
      </div>
      <div>
        <div class="prop-label" style="margin-bottom:4px;">Rotation (deg)</div>
        <div class="vec3-grid">
          <div class="vec3-cell"><span class="vec3-axis x">X</span><input type="number" step="5" class="vec3-input" id="rot-x" value="${radToDeg(obj.rotation.x)}" /></div>
          <div class="vec3-cell"><span class="vec3-axis y">Y</span><input type="number" step="5" class="vec3-input" id="rot-y" value="${radToDeg(obj.rotation.y)}" /></div>
          <div class="vec3-cell"><span class="vec3-axis z">Z</span><input type="number" step="5" class="vec3-input" id="rot-z" value="${radToDeg(obj.rotation.z)}" /></div>
        </div>
      </div>
      <div>
        <div class="prop-label" style="margin-bottom:4px;">Scale</div>
        <div class="vec3-grid">
          <div class="vec3-cell"><span class="vec3-axis x">X</span><input type="number" step="0.1" class="vec3-input" id="scl-x" value="${roundNum(obj.scale.x)}" /></div>
          <div class="vec3-cell"><span class="vec3-axis y">Y</span><input type="number" step="0.1" class="vec3-input" id="scl-y" value="${roundNum(obj.scale.y)}" /></div>
          <div class="vec3-cell"><span class="vec3-axis z">Z</span><input type="number" step="0.1" class="vec3-input" id="scl-z" value="${roundNum(obj.scale.z)}" /></div>
        </div>
      </div>
      <div id="insp-dims" style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono);padding-top:2px;"></div>
    </div>
  `;

  if (obj.isMesh && obj.material) {
    const m = obj.material;
    const hex = '#' + m.color.getHexString();
    const rgb = hexToRgb(hex);
    const emHex = '#' + m.emissive.getHexString();
    const texType = m.userData.textureType || 'none';

    html += `
      <div class="prop-section">
        <div class="prop-section-title">Material &amp; Color</div>
        <div class="preset-chips">
          ${Object.entries(MATERIAL_PRESETS).map(([k, p]) => `<button class="preset-chip" data-preset="${k}">${p.label}</button>`).join('')}
        </div>

        <div class="prop-row">
          <span class="prop-label">Color / HEX</span>
          <div class="color-row">
            <input type="color" class="color-picker-native" id="mat-color" value="${hex}" />
            <input type="text" class="prop-input" id="mat-hex" value="${hex.toUpperCase()}" style="font-family:var(--font-mono);" />
          </div>
        </div>

        <div class="prop-row">
          <span class="prop-label">RGB</span>
          <div class="rgb-grid">
            <div class="vec3-cell"><span class="vec3-axis x">R</span><input type="number" min="0" max="255" class="vec3-input" id="rgb-r" value="${rgb.r}" /></div>
            <div class="vec3-cell"><span class="vec3-axis y">G</span><input type="number" min="0" max="255" class="vec3-input" id="rgb-g" value="${rgb.g}" /></div>
            <div class="vec3-cell"><span class="vec3-axis z">B</span><input type="number" min="0" max="255" class="vec3-input" id="rgb-b" value="${rgb.b}" /></div>
          </div>
        </div>

        <div class="prop-row">
          <span class="prop-label">Metallic</span>
          <div class="slider-row">
            <input type="range" id="mat-metal" min="0" max="1" step="0.01" value="${m.metalness}" />
            <span class="slider-val" id="val-metal">${roundNum(m.metalness, 2)}</span>
          </div>
        </div>

        <div class="prop-row">
          <span class="prop-label">Roughness</span>
          <div class="slider-row">
            <input type="range" id="mat-rough" min="0" max="1" step="0.01" value="${m.roughness}" />
            <span class="slider-val" id="val-rough">${roundNum(m.roughness, 2)}</span>
          </div>
        </div>

        <div class="prop-row">
          <span class="prop-label">Opacity</span>
          <div class="slider-row">
            <input type="range" id="mat-opacity" min="0.05" max="1" step="0.01" value="${m.opacity}" />
            <span class="slider-val" id="val-opacity">${roundNum(m.opacity, 2)}</span>
          </div>
        </div>

        <div class="prop-row">
          <span class="prop-label">Emission</span>
          <div class="color-row">
            <input type="color" class="color-picker-native" id="mat-emissive" value="${emHex}" />
            <input type="range" id="mat-emissive-int" min="0" max="3" step="0.05" value="${m.emissiveIntensity}" style="flex:1;accent-color:var(--accent);" />
            <span class="slider-val" id="val-emissive-int">${roundNum(m.emissiveIntensity, 2)}</span>
          </div>
        </div>

        <div class="prop-row">
          <span class="prop-label">Texture</span>
          <select class="prop-select" id="mat-texture">
            <option value="none" ${texType === 'none' ? 'selected' : ''}>None (Solid PBR)</option>
            <option value="brushed" ${texType === 'brushed' ? 'selected' : ''}>Brushed Metal</option>
            <option value="metal" ${texType === 'metal' ? 'selected' : ''}>Panel Metal</option>
            <option value="diamondplate" ${texType === 'diamondplate' ? 'selected' : ''}>Diamond Plate</option>
            <option value="carbon" ${texType === 'carbon' ? 'selected' : ''}>Carbon Fiber</option>
            <option value="rust" ${texType === 'rust' ? 'selected' : ''}>Rust</option>
            <option value="leather" ${texType === 'leather' ? 'selected' : ''}>Aged Leather</option>
            <option value="wood" ${texType === 'wood' ? 'selected' : ''}>Wood Grain</option>
            <option value="stone" ${texType === 'stone' ? 'selected' : ''}>Cut Stone</option>
            <option value="marble" ${texType === 'marble' ? 'selected' : ''}>Marble</option>
            <option value="brick" ${texType === 'brick' ? 'selected' : ''}>Brick Wall</option>
            <option value="circuit" ${texType === 'circuit' ? 'selected' : ''}>Circuit Board</option>
            <option value="fabric" ${texType === 'fabric' ? 'selected' : ''}>Fabric Weave</option>
            <option value="scales" ${texType === 'scales' ? 'selected' : ''}>Dragon Scales</option>
            <option value="sand" ${texType === 'sand' ? 'selected' : ''}>Sand</option>
            <option value="dirt" ${texType === 'dirt' ? 'selected' : ''}>Dirt</option>
            <option value="snow" ${texType === 'snow' ? 'selected' : ''}>Snow</option>
            <option value="ice" ${texType === 'ice' ? 'selected' : ''}>Ice</option>
            <option value="chainlink" ${texType === 'chainlink' ? 'selected' : ''}>Chain Link</option>
            <option value="tile" ${texType === 'tile' ? 'selected' : ''}>Ceramic Tile</option>
            <option value="honeycomb" ${texType === 'honeycomb' ? 'selected' : ''}>Honeycomb</option>
            <option value="rubber" ${texType === 'rubber' ? 'selected' : ''}>Rubber Tire</option>
            <option value="paper" ${texType === 'paper' ? 'selected' : ''}>Parchment</option>
            <option value="checker" ${texType === 'checker' ? 'selected' : ''}>UV Checker</option>
            <option value="custom" ${texType === 'custom' ? 'selected' : ''}>Custom Image...</option>
          </select>
        </div>
        <div class="prop-row">
          <span class="prop-label">Image Map</span>
          <div style="display:flex;gap:4px;">
            <button class="btn-sm" id="btn-upload-tex" style="flex:1;justify-content:center;">Upload PNG/JPG</button>
            <input type="file" id="file-upload-tex" accept="image/*" hidden />
          </div>
        </div>
        <div class="prop-row">
          <span class="prop-label">Shading</span>
          <div style="display:flex;gap:12px;align-items:center;">
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="mat-flat" ${m.flatShading ? 'checked' : ''} /> Flat</label>
            <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" id="mat-double" ${m.side === THREE.DoubleSide ? 'checked' : ''} /> 2-Sided</label>
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = html;
  wireInspectorEvents(obj);
}

function wireInspectorEvents(obj) {
  const bindCommit = (el, handler) => {
    el.addEventListener('change', () => { handler(); commitHistory('Inspector Edit'); refreshAllUI(); });
  };

  const inpName = document.getElementById('inp-name');
  bindCommit(inpName, () => {
    const v = inpName.value.trim();
    if (v) obj.name = v;
  });

  const inpParent = document.getElementById('inp-parent');
  bindCommit(inpParent, () => {
    const target = inpParent.value === 'ROOT' ? modelRoot : findObjectById(inpParent.value);
    if (target && target !== obj.parent) target.attach(obj);
  });

  const selectedMeshes = () => state.selectedIds
    .map(id => findObjectById(id))
    .filter(o => o && o.isMesh && o.material);

  ['union', 'sub', 'int'].forEach(k => {
    const btn = document.getElementById('btn-csg-' + k);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const selM = state.selectedIds.map(id => findObjectById(id)).filter(o => o && o.isMesh);
      if (selM.length < 2) return;
      const op = k === 'sub' ? 'subtract' : (k === 'int' ? 'intersect' : 'union');
      const res = performCSGOnMeshes(selM[0], selM[1], op, selM[0].name + '_' + op, true);
      state.selectedIds = [res.userData.id];
      syncGizmoSelection();
      commitHistory('CSG ' + op);
      refreshAllUI();
      showToast(`CSG ${op} complete`, 'success');
    });
  });

  const subBtn = document.getElementById('btn-mesh-subdivide');
  if (subBtn) subBtn.addEventListener('click', () => {
    if (!obj.isMesh || !obj.geometry) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry;
    const pos = g.getAttribute('position');
    const newPos = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const ab = new THREE.Vector3(), bc = new THREE.Vector3(), ca = new THREE.Vector3();
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      ab.addVectors(a, b).multiplyScalar(0.5);
      bc.addVectors(b, c).multiplyScalar(0.5);
      ca.addVectors(c, a).multiplyScalar(0.5);
      [a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca].forEach(v => newPos.push(v.x, v.y, v.z));
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
    ng.computeVertexNormals();
    applyBoxUVs(ng);
    obj.geometry.dispose();
    obj.geometry = ng;
    obj.userData.geomType = 'buffer';
    obj.userData.geomParams = null;
    rebuildVertexHandles();
    commitHistory('Subdivide');
    refreshAllUI();
    showToast('Subdivided mesh', 'success');
  });

  const uvBtn = document.getElementById('btn-mesh-boxuv');
  if (uvBtn) uvBtn.addEventListener('click', () => {
    if (!obj.isMesh || !obj.geometry) return;
    applyBoxUVs(obj.geometry);
    commitHistory('Box UV');
    showToast('Applied Box UV projection', 'success');
  });

  const updateDimsReadout = () => {
    const el = document.getElementById('insp-dims');
    if (!el) return;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) { el.textContent = 'Size: 0 × 0 × 0 studs'; return; }
    const sz = box.getSize(new THREE.Vector3());
    el.textContent = `Bounds: ${roundNum(sz.x, 2)} × ${roundNum(sz.y, 2)} × ${roundNum(sz.z, 2)} studs`;
  };
  updateDimsReadout();

  document.getElementById('btn-snap-ground').addEventListener('click', () => {
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    if (!box.isEmpty()) {
      obj.position.y -= box.min.y;
      commitHistory('Snap to Ground');
      refreshAllUI();
    }
  });

  document.getElementById('btn-reset-transform').addEventListener('click', () => {
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
    obj.scale.set(1, 1, 1);
    commitHistory('Reset Transform');
    refreshAllUI();
  });

  const inpVis = document.getElementById('inp-visible');
  bindCommit(inpVis, () => {
    state.selectedIds.forEach(id => {
      const o = findObjectById(id);
      if (o) o.visible = inpVis.checked;
    });
  });

  // Transforms
  ['x', 'y', 'z'].forEach(ax => {
    const pEl = document.getElementById(`pos-${ax}`);
    const rEl = document.getElementById(`rot-${ax}`);
    const sEl = document.getElementById(`scl-${ax}`);
    pEl.addEventListener('input', () => { obj.position[ax] = Number(pEl.value) || 0; requestRender(10); });
    pEl.addEventListener('change', () => { commitHistory('Position'); requestRender(10); });
    rEl.addEventListener('input', () => { obj.rotation[ax] = degToRad(rEl.value); requestRender(10); });
    rEl.addEventListener('change', () => { commitHistory('Rotation'); requestRender(10); });
    sEl.addEventListener('input', () => {
      const v = Number(sEl.value);
      obj.scale[ax] = (isNaN(v) || Math.abs(v) < 0.001) ? 0.001 : v;
      requestRender(10);
    });
    sEl.addEventListener('change', () => { commitHistory('Scale'); requestRender(10); });
  });

  if (!obj.isMesh || !obj.material) return;
  const m = obj.material;

  const applyColor = (hex) => {
    selectedMeshes().forEach(sm => sm.material.color.set(hex));
    document.getElementById('mat-color').value = '#' + m.color.getHexString();
    document.getElementById('mat-hex').value = '#' + m.color.getHexString().toUpperCase();
    const rgb = hexToRgb('#' + m.color.getHexString());
    document.getElementById('rgb-r').value = rgb.r;
    document.getElementById('rgb-g').value = rgb.g;
    document.getElementById('rgb-b').value = rgb.b;
    renderExplorer();
    requestRender(10);
  };

  const colPicker = document.getElementById('mat-color');
  colPicker.addEventListener('input', () => applyColor(colPicker.value));
  colPicker.addEventListener('change', () => commitHistory('Color'));

  const hexInput = document.getElementById('mat-hex');
  hexInput.addEventListener('change', () => {
    if (/^#?[0-9a-fA-F]{6}$/.test(hexInput.value.trim())) {
      const h = hexInput.value.trim().startsWith('#') ? hexInput.value.trim() : '#' + hexInput.value.trim();
      applyColor(h);
      commitHistory('Color');
    } else {
      hexInput.value = '#' + m.color.getHexString().toUpperCase();
    }
  });

  ['rgb-r', 'rgb-g', 'rgb-b'].forEach(id => {
    document.getElementById(id).addEventListener('change', () => {
      const h = rgbToHex(
        document.getElementById('rgb-r').value,
        document.getElementById('rgb-g').value,
        document.getElementById('rgb-b').value
      );
      applyColor(h);
      commitHistory('Color RGB');
    });
  });

  const metalEl = document.getElementById('mat-metal');
  metalEl.addEventListener('input', () => {
    const val = Number(metalEl.value);
    selectedMeshes().forEach(sm => { sm.material.metalness = val; });
    document.getElementById('val-metal').textContent = roundNum(val, 2);
    requestRender(10);
  });
  metalEl.addEventListener('change', () => commitHistory('Metallic'));

  const roughEl = document.getElementById('mat-rough');
  roughEl.addEventListener('input', () => {
    const val = Number(roughEl.value);
    selectedMeshes().forEach(sm => { sm.material.roughness = val; });
    document.getElementById('val-rough').textContent = roundNum(val, 2);
    requestRender(10);
  });
  roughEl.addEventListener('change', () => commitHistory('Roughness'));

  const opEl = document.getElementById('mat-opacity');
  opEl.addEventListener('input', () => {
    const val = Number(opEl.value);
    selectedMeshes().forEach(sm => {
      sm.material.opacity = val;
      sm.material.transparent = val < 0.999;
      sm.material.needsUpdate = true;
    });
    document.getElementById('val-opacity').textContent = roundNum(val, 2);
    requestRender(10);
  });
  opEl.addEventListener('change', () => commitHistory('Opacity'));

  const emCol = document.getElementById('mat-emissive');
  emCol.addEventListener('input', () => {
    selectedMeshes().forEach(sm => { sm.material.emissive.set(emCol.value); });
    requestRender(10);
  });
  emCol.addEventListener('change', () => commitHistory('Emissive'));

  const emInt = document.getElementById('mat-emissive-int');
  emInt.addEventListener('input', () => {
    const val = Number(emInt.value);
    selectedMeshes().forEach(sm => { sm.material.emissiveIntensity = val; });
    document.getElementById('val-emissive-int').textContent = roundNum(val, 2);
    requestRender(10);
  });
  emInt.addEventListener('change', () => commitHistory('Emissive Intensity'));

  const texEl = document.getElementById('mat-texture');
  texEl.addEventListener('change', () => {
    const t = texEl.value;
    if (t === 'custom') {
      document.getElementById('file-upload-tex').click();
      return;
    }
    const tex = getProceduralTexture(t);
    selectedMeshes().forEach(sm => {
      sm.material.map = tex;
      sm.material.userData.textureType = t;
      delete sm.material.userData.customDataUrl;
      sm.material.needsUpdate = true;
    });
    commitHistory('Texture');
    requestRender(10);
  });

  document.getElementById('btn-upload-tex').addEventListener('click', () => {
    document.getElementById('file-upload-tex').click();
  });
  document.getElementById('file-upload-tex').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const resetInput = () => { e.target.value = ''; }; // BUGFIX: allow re-selecting the same file
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const tex = new THREE.Texture(img);
        tex.encoding = THREE.sRGBEncoding;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.needsUpdate = true;
        selectedMeshes().forEach(sm => {
          sm.material.map = tex;
          sm.material.userData.textureType = 'custom';
          sm.material.userData.customDataUrl = dataUrl;
          sm.material.needsUpdate = true;
        });
        commitHistory('Custom Texture');
        refreshAllUI();
        showToast('Applied texture: ' + file.name, 'success');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.addEventListener('loadend', resetInput, { once: true });
  });

  document.querySelectorAll('.preset-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = MATERIAL_PRESETS[btn.dataset.preset];
      if (!p) return;
      selectedMeshes().forEach(sm => {
        const mat = sm.material;
        mat.color.set(p.color);
        mat.metalness = p.metallic;
        mat.roughness = p.roughness;
        mat.opacity = p.opacity;
        mat.transparent = p.opacity < 0.999;
        mat.emissive.set(p.emissive);
        mat.emissiveIntensity = p.emissiveIntensity;
        mat.map = getProceduralTexture(p.texture);
        mat.userData.textureType = p.texture;
        delete mat.userData.customDataUrl;
        mat.needsUpdate = true;
      });
      commitHistory('Material Preset');
      refreshAllUI();
    });
  });

  const flatEl = document.getElementById('mat-flat');
  if (flatEl) flatEl.addEventListener('change', () => {
    selectedMeshes().forEach(sm => {
      sm.material.flatShading = flatEl.checked;
      sm.material.needsUpdate = true;
    });
    commitHistory('Flat Shading');
    requestRender(10);
  });

  const dblEl = document.getElementById('mat-double');
  if (dblEl) dblEl.addEventListener('change', () => {
    selectedMeshes().forEach(sm => {
      sm.material.side = dblEl.checked ? THREE.DoubleSide : THREE.FrontSide;
      sm.material.needsUpdate = true;
    });
    commitHistory('Double Sided');
    requestRender(10);
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, s => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[s]));
}
