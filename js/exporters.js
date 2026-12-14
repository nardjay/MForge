/* ==============================================================
 * MESHFORGE 3D - Section 10 - Universal export system (GLB/GLTF/OBJ/STL/PLY/DAE/FBX/USDA)
 * ============================================================== */
'use strict';

/* =========================================================================
   10. EXPORT SYSTEM (GLB + OBJ/MTL + ROBLOX VALIDATION)
   ========================================================================= */
/* IMPROVEMENT: export scope — honor the "Selected objects only" checkbox.
   Returns the top-level object list the exporters should include. */
function getExportRoots() {
  const selOnly = document.getElementById('export-selection-only');
  if (selOnly && selOnly.checked && state.selectedIds.length > 0) {
    const objs = state.selectedIds.map(id => findObjectById(id)).filter(Boolean);
    // drop objects whose ancestor is also selected (keep top-most nodes only)
    return objs.filter(o => !objs.some(other => other !== o && isDescendant(other, o)));
  }
  return modelRoot.children;
}

/* IMPROVEMENT: bake material color into a COLOR_0 vertex attribute.
   Roblox Import 3D and several engines ignore glTF baseColorFactor without a
   texture, which made models arrive "white". Vertex colors survive everywhere. */
function bakeVertexColors(geom, mat) {
  const pos = geom.getAttribute('position');
  if (!pos) return geom;
  if (geom.getAttribute('color')) geom.deleteAttribute('color');
  const arr = new Float32Array(pos.count * 4);
  const c = mat && mat.color ? mat.color : { r: 0.6, g: 0.6, b: 0.6 };
  const e = mat && mat.emissive && (mat.emissiveIntensity || 0) > 0
    ? mat.emissive.clone().multiplyScalar(Math.min(1, mat.emissiveIntensity))
    : null;
  for (let i = 0; i < pos.count; i++) {
    arr[i * 4] = Math.min(1, c.r + (e ? e.r : 0));
    arr[i * 4 + 1] = Math.min(1, c.g + (e ? e.g : 0));
    arr[i * 4 + 2] = Math.min(1, c.b + (e ? e.b : 0));
    arr[i * 4 + 3] = mat && mat.transparent ? Math.max(0.05, mat.opacity) : 1;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(arr, 4));
  return geom;
}

function buildExportScene(mode, scaleVal) {
  const exportGroup = new THREE.Group();
  exportGroup.name = (document.getElementById('export-filename').value.trim() || 'MeshForgeAsset').replace(/[^a-zA-Z0-9_-]/g, '_');
  const usedNames = new Set();
  const uniqueName = (raw) => {
    const base = (raw || 'Mesh').replace(/[^a-zA-Z0-9_-]/g, '_');
    let n = base, idx = 2;
    while (usedNames.has(n)) n = base + '_' + (idx++);
    usedNames.add(n);
    return n;
  };

  const ensureValidGeom = (geom) => {
    if (!geom.getAttribute('normal')) geom.computeVertexNormals();
    if (!geom.getAttribute('uv')) {
      const count = geom.getAttribute('position').count;
      geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return geom;
  };

  if (mode === 'combined') {
    const geoms = [];
    const mats = [];
    modelRoot.updateMatrixWorld(true);
    const visit = (o) => {
      if (o.isMesh && isEffectivelyVisible(o) && o.geometry) {
        const g = o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        if (scaleVal !== 1) g.scale(scaleVal, scaleVal, scaleVal);
        ensureValidGeom(g);
        bakeVertexColors(g, o.material);
        geoms.push(g);
        mats.push(o.material.clone());
      }
      o.children.forEach(visit);
    };
    getExportRoots().forEach(visit);
    if (geoms.length > 0 && THREE.BufferGeometryUtils && THREE.BufferGeometryUtils.mergeBufferGeometries) {
      const normalized = geoms.map(g => g.index ? g.toNonIndexed() : g);
      const merged = THREE.BufferGeometryUtils.mergeBufferGeometries(normalized, true);
      const mesh = new THREE.Mesh(merged, mats);
      mesh.name = exportGroup.name + '_Combined';
      exportGroup.add(mesh);
    }
  } else {
    function cloneBranch(src, destParent) {
      if (!src.visible) return;
      const topLevel = src.parent === modelRoot;
      if (src.isGroup) {
        const g = new THREE.Group();
        g.name = uniqueName(src.name);
        g.userData.mfSourceId = src.userData.id;
        if (topLevel) {
          g.position.copy(src.position).multiplyScalar(scaleVal);
          g.rotation.copy(src.rotation);
          g.scale.copy(src.scale);
        } else {
          // selected object nested in a group: preserve world placement
          src.updateMatrixWorld(true);
          const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
          src.matrixWorld.decompose(p, q, s);
          g.position.copy(p).multiplyScalar(scaleVal);
          g.quaternion.copy(q);
          g.scale.copy(s);
        }
        destParent.add(g);
        src.children.forEach(c => cloneBranch(c, g));
      } else if (src.isMesh && src.geometry) {
        const geom = ensureValidGeom(src.geometry.clone());
        if (scaleVal !== 1) geom.scale(scaleVal, scaleVal, scaleVal);
        const mat = src.material.clone();
        bakeVertexColors(geom, src.material);
        const m = new THREE.Mesh(geom, mat);
        m.name = uniqueName(src.name);
        m.userData.mfSourceId = src.userData.id;
        if (topLevel) {
          m.position.copy(src.position).multiplyScalar(scaleVal);
          m.rotation.copy(src.rotation);
          m.scale.copy(src.scale);
        } else {
          src.updateMatrixWorld(true);
          const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
          src.matrixWorld.decompose(p, q, s);
          m.position.copy(p).multiplyScalar(scaleVal);
          m.quaternion.copy(q);
          m.scale.copy(s);
        }
        destParent.add(m);
      }
    }
    getExportRoots().forEach(c => cloneBranch(c, exportGroup));
  }
  return exportGroup;
}

function validateExportScene() {
  let meshCount = 0;
  let totalTris = 0;
  let highTriMeshes = [];
  let proceduralTexCount = 0;

  const roots = getExportRoots();
  const visit = (o) => {
    if (o.isMesh && !o.userData.mfOutline && isEffectivelyVisible(o)) {
      meshCount++;
      const idx = o.geometry.getIndex();
      const pos = o.geometry.getAttribute('position');
      const tris = idx ? Math.floor(idx.count / 3) : (pos ? Math.floor(pos.count / 3) : 0);
      totalTris += tris;
      if (tris > 10000) highTriMeshes.push(`${escapeHtml(o.name)} (${tris} tris)`);
      if (o.material && o.material.map) proceduralTexCount++;
    }
    o.children.forEach(visit);
  };
  roots.forEach(visit);

  const box = document.getElementById('export-validation-box');
  if (meshCount === 0) {
    box.className = 'alert-box warn';
    box.textContent = roots !== modelRoot.children && state.selectedIds.length === 0
      ? 'Nothing selected — untick "Selected objects only" or select something first.'
      : 'Scene has no visible meshes to export.';
    return false;
  }

  const warnings = [];
  if (highTriMeshes.length > 0) {
    warnings.push(`High triangle count (>10k Roblox MeshPart limit): ${highTriMeshes.join(', ')}.`);
  }
  if (proceduralTexCount > 0) {
    warnings.push(`${proceduralTexCount} mesh(es) use procedural surface textures; base PBR colors, metallic, and roughness export cleanly to GLB.`);
  }

  if (warnings.length > 0) {
    box.className = 'alert-box warn';
    box.innerHTML = `<strong>Validation Notes (${meshCount} meshes, ${totalTris.toLocaleString()} tris):</strong><br/>` + warnings.join('<br/>');
  } else {
    box.className = 'alert-box info';
    box.textContent = `Ready for Roblox Studio: ${meshCount} named mesh(es), ${totalTris.toLocaleString()} triangles total. All checks passed.`;
  }
  return true;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* BUGFIX (critical): three.js r128 GLTFExporter.parse is (input, onDone, options) —
   the 4-arg (input, onDone, onError, options) form only exists in newer releases.
   The old code passed onError as `options`, so { binary: true, animations } was
   silently ignored and .glb files came out as the 15-byte text "[object Object]".
   This helper works with BOTH signatures by inspecting parse.length. */
function parseGLTF(exporter, exportScene, onSuccess, onFail, options) {
  try {
    if (exporter.parse.length >= 4) {
      exporter.parse(exportScene, onSuccess, onFail, options);
    } else {
      exporter.parse(exportScene, onSuccess, options);
    }
  } catch (err) {
    onFail(err);
  }
}

function buildExportAnimationClips(exportScene, scaleVal) {
  if (!state.animations || state.animations.length === 0) return [];
  // BUGFIX: resolve final exported node names (buildExportScene renames nodes
  // for uniqueness) so animation tracks actually bind to the exported hierarchy.
  const exportNames = new Map();
  exportScene.traverse(n => {
    if (n.userData && n.userData.mfSourceId && !exportNames.has(n.userData.mfSourceId)) {
      exportNames.set(n.userData.mfSourceId, n.name);
    }
  });
  const byTarget = new Map();
  state.animations.forEach(kf => {
    if (!byTarget.has(kf.targetId)) byTarget.set(kf.targetId, []);
    byTarget.get(kf.targetId).push(kf);
  });
  const tracks = [];
  byTarget.forEach((kfs, tid) => {
    const finalName = exportNames.get(tid);
    if (!finalName) return;
    const safeName = (finalName || 'Node').replace(/[^a-zA-Z0-9_-]/g, '_');
    kfs.sort((a, b) => a.time - b.time);
    const times = kfs.map(k => k.time);
    const posVals = [], quatVals = [], sclVals = [];
    kfs.forEach(k => {
      posVals.push(k.pos[0] * scaleVal, k.pos[1] * scaleVal, k.pos[2] * scaleVal);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(degToRad(k.rot[0]), degToRad(k.rot[1]), degToRad(k.rot[2])));
      quatVals.push(q.x, q.y, q.z, q.w);
      sclVals.push(k.scl[0], k.scl[1], k.scl[2]);
    });
    tracks.push(new THREE.VectorKeyframeTrack(`${safeName}.position`, times, posVals));
    tracks.push(new THREE.QuaternionKeyframeTrack(`${safeName}.quaternion`, times, quatVals));
    tracks.push(new THREE.VectorKeyframeTrack(`${safeName}.scale`, times, sclVals));
  });
  if (tracks.length === 0) return [];
  const dur = Math.max(0.5, Number(document.getElementById('anim-duration').value) || 4);
  return [new THREE.AnimationClip('MeshForgeAnim', dur, tracks)];
}

function exportGLB() {
  if (!validateExportScene()) return;
  const mode = document.getElementById('export-mode').value;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const fname = (document.getElementById('export-filename').value.trim() || 'Model') + '.glb';
  const exportScene = withNeutralRoot(() => buildExportScene(mode, scaleVal));
  const animations = mode === 'hierarchy' ? buildExportAnimationClips(exportScene, scaleVal) : [];

  const exporter = new THREE.GLTFExporter();
  parseGLTF(
    exporter,
    exportScene,
    (result) => {
      // BUGFIX: binary:true must yield an ArrayBuffer (now that options reach r128).
      const data = (result instanceof ArrayBuffer)
        ? result
        : new TextEncoder().encode(typeof result === 'string' ? result : JSON.stringify(result));
      const blob = new Blob([data], { type: 'model/gltf-binary' });
      downloadBlob(blob, fname);
      disposeHierarchy(exportScene);
      showToast(`Exported ${fname}`, 'success');
      logConsole(`Exported GLB: ${fname} (${(blob.size / 1024).toFixed(1)} KB)${animations.length ? ' + animation tracks' : ''}`, 'success');
    },
    (err) => {
      disposeHierarchy(exportScene);
      showToast('GLB export failed', 'error');
      logConsole('GLB Export Error: ' + err, 'error');
    },
    { binary: true, animations }
  );
}

function exportGLTF() {
  if (!validateExportScene()) return;
  const mode = document.getElementById('export-mode').value;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const fname = (document.getElementById('export-filename').value.trim() || 'Model') + '.gltf';
  const exportScene = withNeutralRoot(() => buildExportScene(mode, scaleVal));
  const exporter = new THREE.GLTFExporter();
  parseGLTF(
    exporter,
    exportScene,
    (result) => {
      let jsonText;
      if (result instanceof ArrayBuffer) {
        // Fallback shim returned GLB: extract its JSON chunk so .gltf stays valid.
        const dv = new DataView(result);
        const jsonLen = dv.getUint32(12, true);
        jsonText = new TextDecoder().decode(new Uint8Array(result, 20, jsonLen));
      } else {
        jsonText = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
      }
      const blob = new Blob([jsonText], { type: 'model/gltf+json' });
      downloadBlob(blob, fname);
      disposeHierarchy(exportScene);
      showToast(`Exported ${fname}`, 'success');
      logConsole(`Exported glTF JSON: ${fname} (${(blob.size / 1024).toFixed(1)} KB)`, 'success');
    },
    (err) => {
      disposeHierarchy(exportScene);
      showToast('glTF export failed', 'error');
      logConsole('glTF Export Error: ' + err, 'error');
    },
    { binary: false, animations: mode === 'hierarchy' ? buildExportAnimationClips(exportScene, scaleVal) : [] }
  );
}

function exportOBJAndMTL() {
  if (!validateExportScene()) return;
  const mode = document.getElementById('export-mode').value;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'Model';
  const exportScene = withNeutralRoot(() => buildExportScene(mode, scaleVal));
  exportScene.updateMatrixWorld(true);

  let objOut = `# MESHFORGE 3D OBJ Export\nmtllib ${baseName}.mtl\n`;
  let mtlOut = `# MESHFORGE 3D MTL Export\n`;
  let vOffset = 1;
  let vtOffset = 1;
  let vnOffset = 1;
  let matIndex = 0;

  const texDownloads = [];
  const emitMtl = (mat, matName) => {
    const c = mat.color || new THREE.Color(0x64748b);
    const e = mat.emissive || new THREE.Color(0x000000);
    const ns = Math.round((1 - (mat.roughness ?? 0.5)) * 128);
    mtlOut += `\nnewmtl ${matName}\n`;
    mtlOut += `Kd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}\n`;
    mtlOut += `Ke ${(e.r * (mat.emissiveIntensity ?? 0)).toFixed(4)} ${(e.g * (mat.emissiveIntensity ?? 0)).toFixed(4)} ${(e.b * (mat.emissiveIntensity ?? 0)).toFixed(4)}\n`;
    mtlOut += `Ns ${ns}\nd ${(mat.opacity ?? 1).toFixed(4)}\nillum 2\n`;
    if (mat.map && mat.map.image) {
      const texFile = `${matName}.png`;
      mtlOut += `map_Kd ${texFile}\n`;
      texDownloads.push({ img: mat.map.image, filename: texFile });
    }
  };

  exportScene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const safeName = (o.name || 'Mesh').replace(/\s+/g, '_');
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const matNames = mats.map(m => {
      const mn = `${safeName}_Mat_${matIndex++}`;
      emitMtl(m, mn);
      return mn;
    });

    objOut += `\no ${safeName}\n`;
    const geom = o.geometry;
    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    const uv = geom.getAttribute('uv');
    const idx = geom.getIndex();
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      objOut += `v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)}\n`;
    }
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        objOut += `vt ${uv.getX(i).toFixed(5)} ${uv.getY(i).toFixed(5)}\n`;
      }
    }
    if (norm) {
      for (let i = 0; i < norm.count; i++) {
        v.fromBufferAttribute(norm, i).applyMatrix3(normalMatrix).normalize();
        objOut += `vn ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)}\n`;
      }
    }

    const faceVert = (vi) => {
      const p = vOffset + vi;
      const t = uv ? (vtOffset + vi) : '';
      const n = norm ? (vnOffset + vi) : '';
      if (uv && norm) return `${p}/${t}/${n}`;
      if (norm) return `${p}//${n}`;
      if (uv) return `${p}/${t}`;
      return `${p}`;
    };

    if (Array.isArray(o.material) && geom.groups && geom.groups.length > 0 && !idx) {
      geom.groups.forEach(grp => {
        objOut += `usemtl ${matNames[grp.materialIndex] || matNames[0]}\n`;
        for (let i = grp.start; i < grp.start + grp.count; i += 3) {
          objOut += `f ${faceVert(i)} ${faceVert(i + 1)} ${faceVert(i + 2)}\n`;
        }
      });
    } else {
      objOut += `usemtl ${matNames[0]}\n`;
      if (idx) {
        for (let i = 0; i < idx.count; i += 3) {
          objOut += `f ${faceVert(idx.getX(i))} ${faceVert(idx.getX(i + 1))} ${faceVert(idx.getX(i + 2))}\n`;
        }
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          objOut += `f ${faceVert(i)} ${faceVert(i + 1)} ${faceVert(i + 2)}\n`;
        }
      }
    }

    vOffset += pos.count;
    if (uv) vtOffset += uv.count;
    if (norm) vnOffset += norm.count;
  });

  downloadBlob(new Blob([objOut], { type: 'text/plain' }), `${baseName}.obj`);
  setTimeout(() => {
    downloadBlob(new Blob([mtlOut], { type: 'text/plain' }), `${baseName}.mtl`);
    texDownloads.forEach((td, ti) => {
      setTimeout(() => {
        const c = document.createElement('canvas');
        c.width = td.img.width || 256; c.height = td.img.height || 256;
        c.getContext('2d').drawImage(td.img, 0, 0);
        c.toBlob(b => { if (b) downloadBlob(b, td.filename); }, 'image/png');
      }, 200 * (ti + 1));
    });
  }, 250);
  disposeHierarchy(exportScene);
  showToast(`Exported ${baseName}.obj & .mtl`, 'success');
  logConsole(`Exported OBJ + MTL: ${baseName}.obj, ${baseName}.mtl`, 'success');
}

function exportSTL() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'Model';
  const exportScene = withNeutralRoot(() => buildExportScene('combined', scaleVal));
  exportScene.updateMatrixWorld(true);

  let triCount = 0;
  const meshes = [];
  exportScene.traverse(o => {
    if (o.isMesh && o.geometry) {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      const pos = g.getAttribute('position');
      if (pos) {
        triCount += Math.floor(pos.count / 3);
        meshes.push({ obj: o, g, pos });
      }
    }
  });

  const buf = new ArrayBuffer(84 + triCount * 50);
  const dv = new DataView(buf);
  const header = 'MESHFORGE 3D Binary STL';
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i));
  dv.setUint32(80, triCount, true);

  let offset = 84;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const cb = new THREE.Vector3(), ab = new THREE.Vector3();
  meshes.forEach(({ obj, pos }) => {
    for (let i = 0; i + 2 < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(obj.matrixWorld);
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(obj.matrixWorld);
      cb.subVectors(c, b);
      ab.subVectors(a, b);
      cb.cross(ab).normalize();
      dv.setFloat32(offset, cb.x, true); dv.setFloat32(offset + 4, cb.y, true); dv.setFloat32(offset + 8, cb.z, true); offset += 12;
      [a, b, c].forEach(pt => {
        dv.setFloat32(offset, pt.x, true); dv.setFloat32(offset + 4, pt.y, true); dv.setFloat32(offset + 8, pt.z, true); offset += 12;
      });
      dv.setUint16(offset, 0, true); offset += 2;
    }
  });

  downloadBlob(new Blob([buf], { type: 'application/octet-stream' }), `${baseName}.stl`);
  disposeHierarchy(exportScene);
  showToast(`Exported ${baseName}.stl`, 'success');
  logConsole(`Exported Binary STL: ${baseName}.stl (${triCount} tris)`, 'success');
}

function exportPLY() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'Model';
  const exportScene = withNeutralRoot(() => buildExportScene('hierarchy', scaleVal));
  exportScene.updateMatrixWorld(true);

  const verts = [];
  const faces = [];
  const v = new THREE.Vector3();
  exportScene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const pos = g.getAttribute('position');
    const idx = g.getIndex();
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const col = m ? m.color : new THREE.Color(0x64748b);
    const r = Math.round(col.r * 255), gr = Math.round(col.g * 255), b = Math.round(col.b * 255);
    const baseIdx = verts.length;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      verts.push(`${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)} ${r} ${gr} ${b}`);
    }
    if (idx) {
      for (let i = 0; i + 2 < idx.count; i += 3) {
        faces.push(`3 ${baseIdx + idx.getX(i)} ${baseIdx + idx.getX(i + 1)} ${baseIdx + idx.getX(i + 2)}`);
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        faces.push(`3 ${baseIdx + i} ${baseIdx + i + 1} ${baseIdx + i + 2}`);
      }
    }
  });

  const ply = [
    'ply',
    'format ascii 1.0',
    'comment Exported from MESHFORGE 3D',
    `element vertex ${verts.length}`,
    'property float x', 'property float y', 'property float z',
    'property uchar red', 'property uchar green', 'property uchar blue',
    `element face ${faces.length}`,
    'property list uchar int vertex_indices',
    'end_header',
    ...verts,
    ...faces
  ].join('\n');

  downloadBlob(new Blob([ply], { type: 'text/plain' }), `${baseName}.ply`);
  disposeHierarchy(exportScene);
  showToast(`Exported ${baseName}.ply`, 'success');
  logConsole(`Exported PLY: ${baseName}.ply`, 'success');
}

function exportDAE() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'Model';
  const exportScene = withNeutralRoot(() => buildExportScene('hierarchy', scaleVal));
  exportScene.updateMatrixWorld(true);

  let effectsXml = '', materialsXml = '', geometriesXml = '', nodesXml = '';
  let meshIdx = 0;
  const v = new THREE.Vector3();

  exportScene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const id = 'mesh_' + (meshIdx++);
    const matId = id + '_mat';
    const effId = id + '_eff';
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const c = m ? m.color : new THREE.Color(0x64748b);

    effectsXml += `    <effect id="${effId}"><profile_COMMON><technique sid="common"><phong><diffuse><color>${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)} 1</color></diffuse></phong></technique></profile_COMMON></effect>\n`;
    materialsXml += `    <material id="${matId}" name="${matId}"><instance_effect url="#${effId}"/></material>\n`;

    const pos = o.geometry.getAttribute('position');
    const idx = o.geometry.getIndex();
    const posArr = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      posArr.push(v.x.toFixed(5), v.y.toFixed(5), v.z.toFixed(5));
    }
    const pArr = [];
    let triCount = 0;
    if (idx) {
      triCount = Math.floor(idx.count / 3);
      for (let i = 0; i < idx.count; i++) pArr.push(idx.getX(i));
    } else {
      triCount = Math.floor(pos.count / 3);
      for (let i = 0; i < pos.count; i++) pArr.push(i);
    }

    geometriesXml += `    <geometry id="${id}_geom" name="${escapeHtml(o.name)}">
  <mesh>
    <source id="${id}_pos"><float_array id="${id}_pos_arr" count="${posArr.length}">${posArr.join(' ')}</float_array><technique_common><accessor source="#${id}_pos_arr" count="${pos.count}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>
    <vertices id="${id}_verts"><input semantic="POSITION" source="#${id}_pos"/></vertices>
    <triangles count="${triCount}" material="${matId}"><input semantic="VERTEX" source="#${id}_verts" offset="0"/><p>${pArr.join(' ')}</p></triangles>
  </mesh>
</geometry>\n`;

    nodesXml += `      <node id="${id}_node" name="${escapeHtml(o.name)}" type="NODE"><instance_geometry url="#${id}_geom"><bind_material><technique_common><instance_material symbol="${matId}" target="#${matId}"/></technique_common></bind_material></instance_geometry></node>\n`;
  });

  const dae = `<?xml version="1.0" encoding="utf-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
  <asset><up_axis>Y_UP</up_axis></asset>
  <library_effects>\n${effectsXml}  </library_effects>
  <library_materials>\n${materialsXml}  </library_materials>
  <library_geometries>\n${geometriesXml}  </library_geometries>
  <library_visual_scenes><visual_scene id="Scene" name="Scene">\n${nodesXml}  </visual_scene></library_visual_scenes>
  <scene><instance_visual_scene url="#Scene"/></scene>
</COLLADA>`;

  downloadBlob(new Blob([dae], { type: 'application/xml' }), `${baseName}.dae`);
  disposeHierarchy(exportScene);
  showToast(`Exported ${baseName}.dae`, 'success');
  logConsole(`Exported Collada DAE: ${baseName}.dae`, 'success');
}

function exportFBX() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'Model';
  const exportScene = withNeutralRoot(() => buildExportScene('hierarchy', scaleVal));
  exportScene.updateMatrixWorld(true);

  /* IMPROVEMENT (Roblox Import 3D / Unity / Blender compatibility):
     previous ASCII FBX lacked Definitions, Documents, normals layer,
     material layer and full material properties, which strict FBX SDK
     readers reject. This is a complete FBX 7.4 ASCII writer. Geometry is
     baked to world space (identity node transforms) for maximum robustness. */
  let objDefs = '', connDefs = '';
  let geomCount = 0, modelCount = 0, matCount = 0;
  let nextId = 100000;
  const v = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  exportScene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const geomId = nextId++;
    const modelId = nextId++;
    const matId = nextId++;
    geomCount++; modelCount++; matCount++;
    const safe = (o.name || 'Mesh').replace(/"/g, '').replace(/\s+/g, '_');
    const matSafe = safe + '_Mat';

    // non-indexed, world-baked triangle soup
    const srcGeom = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    srcGeom.applyMatrix4(o.matrixWorld);
    if (!srcGeom.getAttribute('normal')) srcGeom.computeVertexNormals();
    const pos = srcGeom.getAttribute('position');
    const nrmAttr = srcGeom.getAttribute('normal');

    const verts = [];
    for (let i = 0; i < pos.count; i++) verts.push(pos.getX(i).toFixed(5), pos.getY(i).toFixed(5), pos.getZ(i).toFixed(5));
    const polyIdx = [];
    for (let i = 0; i + 2 < pos.count; i += 3) polyIdx.push(i, i + 1, -(i + 3));
    const normals = [];
    for (let i = 0; i < nrmAttr.count; i++) normals.push(nrmAttr.getX(i).toFixed(5), nrmAttr.getY(i).toFixed(5), nrmAttr.getZ(i).toFixed(5));
    const mappingMaterial = [];
    for (let i = 0; i < polyIdx.length / 3; i++) mappingMaterial.push(0);

    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const c = m ? m.color : new THREE.Color(0x64748b);
    const e = m ? m.emissive : new THREE.Color(0x000000);
    const ei = m ? (m.emissiveIntensity ?? 0) : 0;
    const er = Math.min(1, e.r * ei), eg = Math.min(1, e.g * ei), eb = Math.min(1, e.b * ei);
    const op = m ? (m.opacity ?? 1) : 1;
    const shin = m ? Math.round((1 - (m.roughness ?? 0.5)) * 128) : 64;
    const specF = m ? Math.min(1, m.metalness) * 0.6 : 0.25;

    srcGeom.dispose();

    objDefs += `
  Geometry: ${geomId}, "Geometry::${safe}", "Mesh" {
    Vertices: *${verts.length} {
      a: ${verts.join(',')}
    }
    PolygonVertexIndex: *${polyIdx.length} {
      a: ${polyIdx.join(',')}
    }
    GeometryVersion: 124
    LayerElementNormal: 0 {
      Version: 102
      Name: ""
      MappingInformationType: "ByPolygonVertex"
      ReferenceInformationType: "Direct"
      Normals: *${normals.length} {
        a: ${normals.join(',')}
      }
    }
    LayerElementMaterial: 0 {
      Version: 101
      Name: ""
      MappingInformationType: "ByPolygon"
      ReferenceInformationType: "IndexToDirect"
      Materials: *${mappingMaterial.length} {
        a: ${mappingMaterial.join(',')}
      }
    }
    Layers: *2 {
      Layer: 0, 0 {
        LayerElement:  {
          Type: "LayerElementNormal"
          TypedIndex: 0
        }
        NormalInfo: 0 {
          Version: 102
        }
      }
      Layer: 1, 1 {
        LayerElement:  {
          Type: "LayerElementMaterial"
          TypedIndex: 0
        }
        Material: 0 {
          Index: 0
          Name: "Material::${matSafe}"
          MappingInformationType: "ByPolygon"
          ReferenceInformationType: "IndexToDirect"
        }
      }
    }
  }
  Model: ${modelId}, "Model::${safe}", "Mesh" {
    Version: 232
    Name: "${safe}"
    Properties70: {
      P: "Lcl Translation", "Lcl Translation", "", "A",0,0,0
      P: "Lcl Rotation", "Lcl Rotation", "", "A",0,0,0
      P: "Lcl Scaling", "Lcl Scaling", "", "A",1,1,1
    }
    Shading: 1
    Culling: "CullingOff"
  }
  Material: ${matId}, "Material::${matSafe}", "" {
    Name: "${matSafe}"
    Description: ""
    Version: 102
    ShadingModel: "phong"
    MultiLayer: 0
    Properties70: {
      P: "ShadingModel", "KString", "", "", "phong"
      P: "MultiLayer", "bool", "", "A",0
      P: "EmissiveColor", "ColorRGB", "", "A",${er.toFixed(4)},${eg.toFixed(4)},${eb.toFixed(4)}
      P: "EmissiveFactor", "Number", "", "A",1
      P: "AmbientColor", "ColorRGB", "", "A",0,0,0
      P: "AmbientFactor", "Number", "", "A",1
      P: "DiffuseColor", "ColorRGB", "", "A",${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)}
      P: "DiffuseFactor", "Number", "", "A",1
      P: "SpecularColor", "ColorRGB", "", "A",${specF.toFixed(4)},${specF.toFixed(4)},${specF.toFixed(4)}
      P: "SpecularFactor", "Number", "", "A",1
      P: "ShininessExponent", "Number", "", "A",${shin}
      P: "ReflectionColor", "ColorRGB", "", "A",0,0,0
      P: "ReflectionFactor", "Number", "", "A",1
      P: "Emissive", "Vector3D", "Emissive", "A",${er.toFixed(4)},${eg.toFixed(4)},${eb.toFixed(4)}
      P: "Ambient", "Vector3D", "Ambient", "A",0,0,0
      P: "Diffuse", "Vector3D", "Diffuse", "A",${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)}
      P: "Specular", "Vector3D", "Specular", "A",${specF.toFixed(4)},${specF.toFixed(4)},${specF.toFixed(4)}
      P: "Shininess", "Number", "", "A",${shin}
      P: "Opacity", "Number", "", "A",${op.toFixed(4)}
      P: "Reflectivity", "Number", "", "A",0
    }
  }`;
    connDefs += `
  C: "OO",${geomId},${modelId}
  C: "OO",${matId},${modelId}
  C: "OO",${modelId},0`;
  });

  const fbx = `; FBX 7.4.0 project file
; Created by MESHFORGE 3D

FBXHeaderExtension:  {
  FBXHeaderVersion: 1003
  FBXVersion: 7400
  CreationTimeStamp:  {
    Version: 1000
    Year: ${new Date().getFullYear()}
    Month: ${new Date().getMonth() + 1}
    Day: ${new Date().getDate()}
    Hour: ${new Date().getHours()}
    Minute: ${new Date().getMinutes()}
    Second: ${new Date().getSeconds()}
    Millisecond: 0
  }
  Creator: "MESHFORGE 3D (https://meshforge)"
}
GlobalSettings:  {
  Version: 1000
  Properties70: {
    P: "UpAxis", "int", "Integer", "",1
    P: "UpAxisSign", "int", "Integer", "",1
    P: "FrontAxis", "int", "Integer", "",2
    P: "FrontAxisSign", "int", "Integer", "",1
    P: "CoordAxis", "int", "Integer", "",0
    P: "CoordAxisSign", "int", "Integer", "",1
    P: "UnitScaleFactor", "double", "Number", "",1
    P: "TimeMode", "KTime", "Time", "",0
    P: "TimeSnapshot", "KTime", "Time", "",0
  }
}
Documents:  {
  Count: 1
  Document: 100000000, "", "Scene" {
    Title: ""
    Subject: ""
    Author: ""
    Keywords: ""
    Comment: ""
    LastModified: ""
    Original: ""
  }
}
Definitions:  {
  Version: 100
  Count: ${geomCount + modelCount + matCount}
  ObjectType: "Geometry" {
    Count: ${geomCount}
    NameSpace: ""
    TypeName: "Geometry"
    Version: 102
    meta:  {
      Property: "null" {
        a: ""
      }
    }
  }
  ObjectType: "Model" {
    Count: ${modelCount}
    NameSpace: ""
    TypeName: "Model"
    Version: 232
    meta:  {
    }
  }
  ObjectType: "Material" {
    Count: ${matCount}
    NameSpace: ""
    TypeName: "Material"
    Version: 102
    meta:  {
    }
  }
}
Objects:  {${objDefs}
}
Connections:  {${connDefs}
}
`;
  downloadBlob(new Blob([fbx], { type: 'text/plain' }), `${baseName}.fbx`);
  disposeHierarchy(exportScene);
  showToast(`Exported ${baseName}.fbx`, 'success');
  logConsole(`Exported ASCII FBX 7.4: ${baseName}.fbx`, 'success');
}

function exportUSDA() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = (document.getElementById('export-filename').value.trim() || 'Model').replace(/[^a-zA-Z0-9_]/g, '_');
  const exportScene = withNeutralRoot(() => buildExportScene('hierarchy', scaleVal));
  exportScene.updateMatrixWorld(true);

  let out = `#usda 1.0\n(\n  defaultPrim = "${baseName}"\n  upAxis = "Y"\n  metersPerUnit = 1\n)\n\ndef Xform "${baseName}"\n{\n`;
  let meshIdx = 0;
  const v = new THREE.Vector3();

  exportScene.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    const safe = (o.name || 'Mesh').replace(/[^a-zA-Z0-9_]/g, '_') + '_' + (meshIdx++); // BUGFIX: unique prim names
    const pos = o.geometry.getAttribute('position');
    const idx = o.geometry.getIndex();
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const c = m ? m.color : new THREE.Color(0x64748b);

    const pts = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      pts.push(`(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`);
    }
    const counts = [];
    const indices = [];
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let i = 0; i < triCount; i++) counts.push(3);
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i));
    } else {
      for (let i = 0; i < pos.count; i++) indices.push(i);
    }

    out += `  def Mesh "${safe}"\n  {\n`;
    out += `    int[] faceVertexCounts = [${counts.join(', ')}]\n`;
    out += `    int[] faceVertexIndices = [${indices.join(', ')}]\n`;
    out += `    point3f[] points = [${pts.join(', ')}]\n`;
    out += `    color3f[] primvars:displayColor = [(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})]\n`;
    out += `  }\n`;
  });
  out += `}\n`;

  downloadBlob(new Blob([out], { type: 'text/plain' }), `${baseName}.usda`);
  disposeHierarchy(exportScene);
  showToast(`Exported ${baseName}.usda`, 'success');
  logConsole(`Exported OpenUSD ASCII: ${baseName}.usda`, 'success');
}
