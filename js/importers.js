/* ==============================================================
 * MESHFORGE 3D - Section 11b - Importers (OBJ / GLB / STL / RBXMX)
 * ============================================================== */
'use strict';

function importOBJText(text, fileName) {
  const rootGrp = new THREE.Group();
  applyObjectMetadata(rootGrp, { name: fileName.replace(/\.obj$/i, '') || 'Imported_OBJ', kind: 'group' });
  const verts = [], norms = [], uvs = [];
  let currentName = 'OBJ_Mesh';
  let posArr = [], normArr = [], uvArr = [];

  const flushMesh = () => {
    if (posArr.length === 0) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    if (normArr.length === posArr.length) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
    } else {
      g.computeVertexNormals();
    }
    // IMPROVEMENT: keep UV coordinates when the OBJ provides them (was silently dropped).
    if (uvArr.length > 0 && uvArr.length === (posArr.length / 3) * 2) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    }
    const m = new THREE.Mesh(g, createMaterialFromSpec({ color: '#64748B', metallic: 0.25, roughness: 0.5 }));
    applyObjectMetadata(m, { name: currentName, kind: 'mesh', geomType: 'buffer' });
    rootGrp.add(m);
    posArr = [];
    normArr = [];
    uvArr = [];
  };

  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === 'v') {
      verts.push([parseFloat(parts[1])||0, parseFloat(parts[2])||0, parseFloat(parts[3])||0]);
    } else if (parts[0] === 'vn') {
      norms.push([parseFloat(parts[1])||0, parseFloat(parts[2])||0, parseFloat(parts[3])||0]);
    } else if (parts[0] === 'vt') {
      uvs.push([parseFloat(parts[1])||0, parseFloat(parts[2])||0]);
    } else if (parts[0] === 'o' || parts[0] === 'g') {
      flushMesh();
      currentName = parts.slice(1).join('_') || 'OBJ_Mesh';
    } else if (parts[0] === 'f') {
      const faceVerts = parts.slice(1).map(tok => {
        const [vi, ti, ni] = tok.split('/');
        const vIdx = parseInt(vi, 10);
        const tIdx = ti ? parseInt(ti, 10) : 0;
        const nIdx = ni ? parseInt(ni, 10) : 0;
        return {
          v: verts[vIdx > 0 ? vIdx - 1 : verts.length + vIdx] || [0,0,0],
          t: tIdx ? (uvs[tIdx > 0 ? tIdx - 1 : uvs.length + tIdx] || null) : null,
          n: nIdx ? (norms[nIdx > 0 ? nIdx - 1 : norms.length + nIdx] || null) : null
        };
      });
      for (let i = 1; i + 1 < faceVerts.length; i++) {
        [faceVerts[0], faceVerts[i], faceVerts[i + 1]].forEach(fv => {
          posArr.push(fv.v[0], fv.v[1], fv.v[2]);
          if (fv.t) uvArr.push(fv.t[0], 1 - fv.t[1]); // OBJ V axis is bottom-up; three.js is top-down
          if (fv.n) normArr.push(fv.n[0], fv.n[1], fv.n[2]);
        });
      }
    }
  }
  flushMesh();
  modelRoot.add(rootGrp);
  commitHistory('Import OBJ');
  refreshAllUI();
  frameObject(rootGrp);
}

function importGLBBuffer(buffer, fileName) {
  const dv = new DataView(buffer);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Not a valid GLB file');
  let offset = 12, json = null, bin = null;
  while (offset < buffer.byteLength) {
    const len = dv.getUint32(offset, true);
    const type = dv.getUint32(offset + 4, true);
    const slice = buffer.slice(offset + 8, offset + 8 + len);
    if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(slice));
    else if (type === 0x004E4942) bin = slice;
    offset += 8 + len;
  }
  if (!json) throw new Error('Missing GLTF JSON chunk');

  const readAccessor = (idx) => {
    const acc = json.accessors[idx];
    if (!acc || acc.bufferView === undefined || !bin) return null;
    const bv = json.bufferViews[acc.bufferView];
    const byteOff = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    // BUGFIX: correct component count for all accessor types (VEC2/VEC3/VEC4/SCALAR).
    const compCount = acc.type === 'VEC4' ? 4 : acc.type === 'VEC3' ? 3 : (acc.type === 'VEC2' ? 2 : 1);
    const ct = acc.componentType;
    const compSize = (ct === 5126 || ct === 5125 || ct === 5124) ? 4 : ((ct === 5123 || ct === 5122) ? 2 : 1);
    const stride = bv.byteStride || (compCount * compSize);
    const binDv = new DataView(bin);
    // BUGFIX: the old code only read 5126/5123/5125 and left every other component
    // type (5120 byte, 5121 ubyte, 5122 short — common for index buffers) UNWRITTEN,
    // producing an all-zero index buffer and collapsed meshes on import.
    let out;
    if (ct === 5126) out = new Float32Array(acc.count * compCount);
    else if (ct === 5121 || ct === 5120 || ct === 5122 || ct === 5123) out = new Uint16Array(acc.count * compCount);
    else out = new Uint32Array(acc.count * compCount);
    const readOne = (p) => {
      switch (ct) {
        case 5126: return binDv.getFloat32(p, true);
        case 5125: return binDv.getUint32(p, true);
        case 5124: return binDv.getInt32(p, true);
        case 5123: return binDv.getUint16(p, true);
        case 5122: return binDv.getInt16(p, true);
        case 5121: return binDv.getUint8(p);
        case 5120: return Math.max(0, binDv.getInt8(p));
        default: return 0;
      }
    };
    for (let i = 0; i < acc.count; i++) {
      const base = byteOff + i * stride;
      for (let c = 0; c < compCount; c++) {
        out[i * compCount + c] = readOne(base + c * compSize);
      }
    }
    return out;
  };

  const buildPrimMesh = (prim, meshName) => {
    const g = new THREE.BufferGeometry();
    const pos = readAccessor(prim.attributes.POSITION);
    if (pos) g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (prim.attributes.NORMAL !== undefined) {
      const norm = readAccessor(prim.attributes.NORMAL);
      if (norm) g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    } else {
      g.computeVertexNormals();
    }
    if (prim.attributes.TEXCOORD_0 !== undefined) {
      const uv = readAccessor(prim.attributes.TEXCOORD_0);
      if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (prim.indices !== undefined) {
      const ind = readAccessor(prim.indices);
      if (ind) g.setIndex(new THREE.BufferAttribute(ind, 1));
    }
    let matSpec = { color: '#64748B', metallic: 0.25, roughness: 0.5 };
    if (prim.material !== undefined && json.materials && json.materials[prim.material]) {
      const gm = json.materials[prim.material];
      const pbr = gm.pbrMetallicRoughness || {};
      if (pbr.baseColorFactor) {
        const c = pbr.baseColorFactor;
        matSpec.color = '#' + new THREE.Color(c[0], c[1], c[2]).getHexString();
        matSpec.opacity = c[3] ?? 1;
      }
      if (pbr.metallicFactor !== undefined) matSpec.metallic = pbr.metallicFactor;
      if (pbr.roughnessFactor !== undefined) matSpec.roughness = pbr.roughnessFactor;
      if (gm.emissiveFactor) {
        const e = gm.emissiveFactor;
        if (e[0] > 0 || e[1] > 0 || e[2] > 0) {
          matSpec.emissive = '#' + new THREE.Color(e[0], e[1], e[2]).getHexString();
          matSpec.emissiveIntensity = 1.0;
        }
      }
      if (gm.doubleSided) matSpec.doubleSide = true;
    }
    const m = new THREE.Mesh(g, createMaterialFromSpec(matSpec));
    applyObjectMetadata(m, { name: meshName, kind: 'mesh', geomType: 'buffer' });
    return m;
  };

  const buildNode = (nodeIdx, parent) => {
    const n = json.nodes[nodeIdx];
    let obj;
    if (n.mesh !== undefined && json.meshes[n.mesh]) {
      const prims = json.meshes[n.mesh].primitives || [];
      const baseName = n.name || json.meshes[n.mesh].name || 'Mesh';
      if (prims.length <= 1 && prims[0]) {
        obj = buildPrimMesh(prims[0], baseName);
      } else {
        obj = new THREE.Group();
        applyObjectMetadata(obj, { name: baseName, kind: 'group' });
        prims.forEach((p, pi) => obj.add(buildPrimMesh(p, `${baseName}_Part${pi + 1}`)));
      }
    } else {
      obj = new THREE.Group();
      applyObjectMetadata(obj, { name: n.name || 'Group', kind: 'group' });
    }
    if (n.matrix) {
      const mat4 = new THREE.Matrix4().fromArray(n.matrix);
      mat4.decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
    }
    parent.add(obj);
    if (n.children) n.children.forEach(c => buildNode(c, obj));
  };

  const wrapper = new THREE.Group();
  applyObjectMetadata(wrapper, { name: fileName.replace(/\.glb$/i, '') || 'Imported_GLB', kind: 'group' });
  const sceneDef = json.scenes[json.scene || 0];
  (sceneDef.nodes || []).forEach(ni => buildNode(ni, wrapper));
  modelRoot.add(wrapper);
  commitHistory('Import GLB');
  refreshAllUI();
  frameObject(wrapper);
}

function importSTLBuffer(buffer, fileName) {
  const textStart = new TextDecoder().decode(buffer.slice(0, 80)).trim();
  const dv = new DataView(buffer);
  const isBinary = buffer.byteLength >= 84 && (84 + dv.getUint32(80, true) * 50 === buffer.byteLength);
  const posArr = [];
  if (isBinary) {
    const triCount = dv.getUint32(80, true);
    let off = 84;
    for (let i = 0; i < triCount; i++) {
      off += 12; // skip normal
      for (let v = 0; v < 3; v++) {
        posArr.push(dv.getFloat32(off, true), dv.getFloat32(off + 4, true), dv.getFloat32(off + 8, true));
        off += 12;
      }
      off += 2;
    }
  } else {
    const txt = new TextDecoder().decode(buffer);
    const re = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
      posArr.push(parseFloat(m[1]) || 0, parseFloat(m[2]) || 0, parseFloat(m[3]) || 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, createMaterialFromSpec({ color: '#64748B', metallic: 0.25, roughness: 0.5 }));
  applyObjectMetadata(mesh, { name: fileName.replace(/\.stl$/i, '') || 'Imported_STL', kind: 'mesh', geomType: 'buffer' });
  modelRoot.add(mesh);
  commitHistory('Import STL');
  refreshAllUI();
  frameObject(mesh);
}

function importRBXModelXML(xmlText, fileName) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const rootEl = doc.querySelector('roblox');
  if (!rootEl) throw new Error('Invalid Roblox XML file');

  const wrapper = new THREE.Group();
  applyObjectMetadata(wrapper, { name: fileName.replace(/\.(rbxmx|rbxlx)$/i, '') || 'Imported_RBX', kind: 'group' });

  const parseItem = (itemEl, parent) => {
    const cls = itemEl.getAttribute('class');
    const propsEl = Array.from(itemEl.children).find(c => c.tagName === 'Properties');
    const getProp = (name) => {
      if (!propsEl) return null;
      return Array.from(propsEl.children).find(p => p.getAttribute('name') === name) || null;
    };
    const nameEl = getProp('Name');
    const itemName = nameEl ? nameEl.textContent : cls;

    if (cls === 'Part' || cls === 'WedgePart' || cls === 'MeshPart') {
      if (itemName === 'Baseplate') return;
      const sizeEl = getProp('size') || getProp('Size');
      const sx = sizeEl ? parseFloat(sizeEl.querySelector('X')?.textContent || 1) : 2;
      const sy = sizeEl ? parseFloat(sizeEl.querySelector('Y')?.textContent || 1) : 2;
      const sz = sizeEl ? parseFloat(sizeEl.querySelector('Z')?.textContent || 1) : 2;

      const shapeEl = getProp('shape') || getProp('Shape');
      const shapeVal = shapeEl ? parseInt(shapeEl.textContent, 10) : 1;
      let geomType = 'box';
      let geomParams = { size: [sx, sy, sz] };
      if (shapeVal === 0) {
        geomType = 'sphere';
        geomParams = { radius: Math.max(sx, sy, sz) / 2 };
      } else if (shapeVal === 2) {
        geomType = 'cylinder';
        geomParams = { radiusTop: sy / 2, radiusBottom: sy / 2, height: sx };
      }

      let colorHex = '#64748B';
      const c3 = getProp('Color3uint8');
      if (c3) {
        const u = parseInt(c3.textContent, 10) >>> 0;
        colorHex = rgbToHex((u >> 16) & 255, (u >> 8) & 255, u & 255);
      }
      const transEl = getProp('Transparency');
      const opacity = transEl ? Math.max(0.05, 1 - parseFloat(transEl.textContent || 0)) : 1;
      const matEl = getProp('Material');
      const matTok = matEl ? parseInt(matEl.textContent, 10) : 272;
      const matSpec = { color: colorHex, opacity, metallic: matTok === 1088 ? 0.88 : 0.1, roughness: matTok === 1088 ? 0.25 : 0.55 };
      if (matTok === 288) { matSpec.emissive = colorHex; matSpec.emissiveIntensity = 1.4; }

      const mesh = new THREE.Mesh(buildGeometryFromSpec(geomType, geomParams), createMaterialFromSpec(matSpec));
      const cfEl = getProp('CFrame');
      const pos = [0, 0, 0];
      const rotDeg = [0, 0, 0];
      if (cfEl) {
        pos[0] = parseFloat(cfEl.querySelector('X')?.textContent || 0);
        pos[1] = parseFloat(cfEl.querySelector('Y')?.textContent || 0);
        pos[2] = parseFloat(cfEl.querySelector('Z')?.textContent || 0);
        const m4 = new THREE.Matrix4().set(
          parseFloat(cfEl.querySelector('R00')?.textContent || 1), parseFloat(cfEl.querySelector('R01')?.textContent || 0), parseFloat(cfEl.querySelector('R02')?.textContent || 0), 0,
          parseFloat(cfEl.querySelector('R10')?.textContent || 0), parseFloat(cfEl.querySelector('R11')?.textContent || 1), parseFloat(cfEl.querySelector('R12')?.textContent || 0), 0,
          parseFloat(cfEl.querySelector('R20')?.textContent || 0), parseFloat(cfEl.querySelector('R21')?.textContent || 0), parseFloat(cfEl.querySelector('R22')?.textContent || 1), 0,
          0, 0, 0, 1
        );
        const q = new THREE.Quaternion().setFromRotationMatrix(m4);
        if (geomType === 'cylinder') q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2));
        const e = new THREE.Euler().setFromQuaternion(q);
        rotDeg[0] = radToDeg(e.x); rotDeg[1] = radToDeg(e.y); rotDeg[2] = radToDeg(e.z);
      }
      applyObjectMetadata(mesh, { name: itemName, kind: 'mesh', geomType, geomParams, position: pos, rotation: rotDeg });
      parent.add(mesh);
    } else if (cls === 'Model' || cls === 'Folder' || cls === 'Workspace') {
      const grp = new THREE.Group();
      applyObjectMetadata(grp, { name: itemName, kind: 'group' });
      parent.add(grp);
      Array.from(itemEl.children).filter(c => c.tagName === 'Item').forEach(ch => parseItem(ch, grp));
    }
  };

  Array.from(rootEl.children).filter(c => c.tagName === 'Item').forEach(ch => parseItem(ch, wrapper));
  modelRoot.add(wrapper);
  commitHistory('Import Roblox XML');
  refreshAllUI();
  frameObject(wrapper);
}

document.getElementById('file-open-project').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  const reader = new FileReader();
  if (ext === 'glb' || ext === 'stl' || ext === 'rbxm' || ext === 'rbxl') {
    reader.onload = () => {
      try {
        if (ext === 'glb') importGLBBuffer(reader.result, file.name);
        else if (ext === 'rbxm' || ext === 'rbxl') importRBXMBinary(reader.result, file.name);
        else importSTLBuffer(reader.result, file.name);
        showToast(`Imported ${file.name}`, 'success');
      } catch (err) { showToast(`${ext.toUpperCase()} import failed: ` + err.message, 'error'); }
    };
    reader.readAsArrayBuffer(file);
  } else {
    reader.onload = () => {
      try {
        if (ext === 'obj') {
          importOBJText(reader.result, file.name);
          showToast(`Imported ${file.name}`, 'success');
        } else if (ext === 'rbxmx' || ext === 'rbxlx') {
          importRBXModelXML(reader.result, file.name);
          showToast(`Imported ${file.name}`, 'success');
        } else if (ext === 'js') {
          codeEditor.value = reader.result;
          autosaveLocal();
          executeModelCode(reader.result, document.getElementById('chk-replace-scene').checked);
        } else {
          const parsed = JSON.parse(reader.result);
          loadProjectJSON(parsed, true);
          showToast(`Loaded ${file.name}`, 'success');
        }
      } catch (err) {
        showToast('Import failed: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
  }
  e.target.value = '';
});

document.getElementById('btn-load-js').addEventListener('click', () => document.getElementById('file-load-js').click());
document.getElementById('file-load-js').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    codeEditor.value = reader.result;
    autosaveLocal();
    executeModelCode(reader.result, document.getElementById('chk-replace-scene').checked);
  };
  reader.readAsText(file);
  e.target.value = '';
});
