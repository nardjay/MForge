/* ==============================================================
 * MESHFORGE 3D - Section 11e - Settings, lighting, Luau export
 * ============================================================== */
'use strict';

document.getElementById('btn-settings').addEventListener('click', () => openModal('modal-settings'));
document.getElementById('btn-api-docs').addEventListener('click', () => openModal('modal-api'));
document.getElementById('btn-copy-docs-prompt').addEventListener('click', () => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(AI_PROMPT_TEXT).then(() => showToast('Full AI Prompt & API Spec copied!', 'success')).catch(() => fallbackCopy(AI_PROMPT_TEXT));
  } else {
    fallbackCopy(AI_PROMPT_TEXT);
  }
});

function applyBgTheme(theme) {
  const map = {
    studio: 'radial-gradient(circle at 50% 35%, #1d2330 0%, #101319 75%, #0b0d12 100%)',
    midnight: 'radial-gradient(circle at 50% 35%, #1e293b 0%, #0f172a 75%, #020617 100%)',
    slate: 'radial-gradient(circle at 50% 35%, #334155 0%, #1e293b 80%, #0f172a 100%)',
    sky: 'linear-gradient(180deg, #60a5fa 0%, #bfdbfe 60%, #e2e8f0 100%)'
  };
  viewportWrap.style.background = map[theme] || map.studio;
}

function applyGridSize(sz) {
  const size = Number(sz) || 24;
  const wasVis = gridHelper.visible;
  scene.remove(gridHelper);
  gridHelper.geometry.dispose();
  gridHelper.material.dispose();
  const divs = size >= 500 ? 50 : (size >= 100 ? 40 : 24);
  gridHelper = new THREE.GridHelper(size, divs, 0x3b4559, 0x222834);
  gridHelper.visible = wasVis;
  scene.add(gridHelper);
  requestRender(10);
}

function saveSettings() {
  try {
    localStorage.setItem('meshforge_settings_v1', JSON.stringify({
      keyIntensity: keyLight.intensity,
      ambIntensity: hemiLight.intensity,
      exposure: renderer.toneMappingExposure,
      shadows: renderer.shadowMap.enabled,
      preset: document.getElementById('set-lighting-preset').value,
      snap: state.snapEnabled,
      resolution: document.getElementById('set-resolution').value,
      shadowRes: document.getElementById('set-shadow-res').value,
      bgTheme: document.getElementById('set-bg-theme').value,
      fov: camera.fov,
      gridSize: document.getElementById('set-grid-size').value
    }));
  } catch (e) {}
}

// Settings Controls
document.getElementById('set-key-intensity').addEventListener('input', (e) => {
  keyLight.intensity = Number(e.target.value);
  document.getElementById('val-key-intensity').textContent = keyLight.intensity.toFixed(1);
  requestRender(10);
  saveSettings();
});
document.getElementById('set-amb-intensity').addEventListener('input', (e) => {
  hemiLight.intensity = Number(e.target.value);
  document.getElementById('val-amb-intensity').textContent = hemiLight.intensity.toFixed(1);
  requestRender(10);
  saveSettings();
});
document.getElementById('set-exposure').addEventListener('input', (e) => {
  renderer.toneMappingExposure = Number(e.target.value);
  document.getElementById('val-exposure').textContent = renderer.toneMappingExposure.toFixed(2);
  requestRender(10);
  saveSettings();
});
document.getElementById('set-shadows').addEventListener('change', (e) => {
  renderer.shadowMap.enabled = e.target.checked;
  keyLight.castShadow = e.target.checked;
  if (!e.target.checked) document.getElementById('set-shadow-res').value = '0';
  else if (document.getElementById('set-shadow-res').value === '0') document.getElementById('set-shadow-res').value = '1024';
  requestRender(10);
  saveSettings();
});
document.getElementById('btn-do-export-luau').addEventListener('click', () => {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'MeshForgeModel';
  let lines = [
    `-- MESHFORGE 3D -> Roblox Studio Builder Script`,
    `-- Paste into Roblox Studio Command Bar & press Enter`,
    `local root = Instance.new("Model")`,
    `root.Name = ${JSON.stringify(baseName)}`,
    `root.Parent = workspace`,
    `local parts = {}`
  ];
  let idx = 0;
  function emitNode(obj, parentVar) {
    if (!obj.visible) return;
    if (obj.isGroup) {
      const v = 'g' + (++idx);
      lines.push(`local ${v} = Instance.new("Model")`);
      lines.push(`${v}.Name = ${JSON.stringify(obj.name)}`);
      lines.push(`${v}.Parent = ${parentVar}`);
      obj.children.forEach(c => emitNode(c, v));
    } else if (obj.isMesh) {
      obj.updateWorldMatrix(true, false);
      const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
      obj.matrixWorld.decompose(pos, quat, scl);
      obj.geometry.computeBoundingBox();
      const lc = new THREE.Vector3();
      obj.geometry.boundingBox.getCenter(lc);
      const wc = lc.clone().applyMatrix4(obj.matrixWorld).multiplyScalar(scaleVal);
      const sz = new THREE.Vector3();
      obj.geometry.boundingBox.getSize(sz).multiply(scl).multiplyScalar(scaleVal);
      if (obj.userData.geomType === 'cylinder') {
        quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
        const tmp = sz.x; sz.x = sz.y; sz.y = tmp;
      }
      const eul = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
      pos.copy(wc);
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const c = m ? m.color : new THREE.Color(0x64748b);
      const r8 = Math.round(c.r * 255), g8 = Math.round(c.g * 255), b8 = Math.round(c.b * 255);
      let rbxMat = 'SmoothPlastic';
      const texT = m && m.userData && m.userData.textureType;
      if (isMaterialNeon(m)) rbxMat = 'Neon';
      else if (m && m.transparent && m.opacity < 0.95) rbxMat = 'Glass';
      else if (texT === 'wood') rbxMat = 'Wood';
      else if (texT === 'marble') rbxMat = 'Marble';
      else if (texT === 'stone') rbxMat = 'Slate';
      else if (texT === 'brick') rbxMat = 'Brick';
      else if (texT === 'rust') rbxMat = 'CorrodedMetal';
      else if (texT === 'diamondplate' || texT === 'chainlink') rbxMat = 'DiamondPlate';
      else if (texT === 'sand') rbxMat = 'Sand';
      else if (texT === 'snow') rbxMat = 'Snow';
      else if (texT === 'ice') rbxMat = 'Ice';
      else if (texT === 'fabric' || texT === 'leather' || texT === 'scales') rbxMat = 'Fabric';
      else if (texT === 'metal' || texT === 'brushed' || texT === 'carbon' || texT === 'honeycomb') rbxMat = 'Metal';
      else if (m && m.metalness > 0.6) rbxMat = 'Metal';
      else if (m && m.roughness > 0.85 && m.metalness < 0.2) rbxMat = 'Fabric';
      const shape = obj.userData.geomType === 'sphere' ? 'Ball' : (obj.userData.geomType === 'cylinder' ? 'Cylinder' : 'Block');
      const isWedge = obj.userData.geomType === 'wedge';
      const v = 'p' + (++idx);
      lines.push(`local ${v} = Instance.new("${isWedge ? 'WedgePart' : 'Part'}")`);
      lines.push(`${v}.Name = ${JSON.stringify(obj.name)}`);
      if (!isWedge) lines.push(`${v}.Shape = Enum.PartType.${shape}`);
      lines.push(`${v}.Anchored = true`);
      lines.push(`${v}.Material = Enum.Material.${rbxMat}`);
      lines.push(`${v}.Color = Color3.fromRGB(${r8}, ${g8}, ${b8})`);
      lines.push(`${v}.Transparency = ${(m ? (1 - (m.opacity ?? 1)) : 0).toFixed(3)}`);
      lines.push(`${v}.Size = Vector3.new(${Math.max(0.05, sz.x).toFixed(3)}, ${Math.max(0.05, sz.y).toFixed(3)}, ${Math.max(0.05, sz.z).toFixed(3)})`);
      lines.push(`${v}.CFrame = CFrame.new(${pos.x.toFixed(3)}, ${pos.y.toFixed(3)}, ${pos.z.toFixed(3)}) * CFrame.Angles(${eul.x.toFixed(4)}, ${eul.y.toFixed(4)}, ${eul.z.toFixed(4)})`);
      lines.push(`${v}.Parent = ${parentVar}`);
      lines.push(`table.insert(parts, ${v})`);
    }
  }
  withNeutralRoot(() => {
    getExportRoots().forEach(c => emitNode(c, 'root'));
  });
  lines.push(`for i = 2, #parts do local w = Instance.new("WeldConstraint") w.Part0 = parts[1] w.Part1 = parts[i] w.Parent = parts[1] end`);
  downloadBlob(new Blob([lines.join('\n')], { type: 'text/plain' }), baseName + '.luau');
  showToast(`Exported ${baseName}.luau`, 'success');
  logConsole(`Exported Roblox Luau Script: ${baseName}.luau`, 'success');
});

document.getElementById('set-lighting-preset').addEventListener('change', (e) => {
  const p = e.target.value;
  if (p === 'studio') {
    hemiLight.color.set(0xdbeafe); hemiLight.groundColor.set(0x1e2430); hemiLight.intensity = 0.9;
    keyLight.color.set(0xffffff); keyLight.intensity = 2.2;
    rimLight.color.set(0x93c5fd); rimLight.intensity = 0.85;
  } else if (p === 'daylight') {
    hemiLight.color.set(0xe0f2fe); hemiLight.groundColor.set(0x475569); hemiLight.intensity = 1.3;
    keyLight.color.set(0xfffbeb); keyLight.intensity = 2.6;
    rimLight.color.set(0xbae6fd); rimLight.intensity = 0.7;
  } else if (p === 'cyberpunk') {
    hemiLight.color.set(0x38bdf8); hemiLight.groundColor.set(0x3b0764); hemiLight.intensity = 1.0;
    keyLight.color.set(0xf472b6); keyLight.intensity = 2.1;
    rimLight.color.set(0x22d3ee); rimLight.intensity = 1.6;
  } else if (p === 'sunset') {
    hemiLight.color.set(0xfdba74); hemiLight.groundColor.set(0x1e1b4b); hemiLight.intensity = 0.95;
    keyLight.color.set(0xfb923c); keyLight.intensity = 2.4;
    rimLight.color.set(0x818cf8); rimLight.intensity = 1.1;
  }
  document.getElementById('set-key-intensity').value = keyLight.intensity;
  document.getElementById('val-key-intensity').textContent = keyLight.intensity.toFixed(1);
  document.getElementById('set-amb-intensity').value = hemiLight.intensity;
  document.getElementById('val-amb-intensity').textContent = hemiLight.intensity.toFixed(1);
  requestRender(10);
  saveSettings();
});

document.getElementById('set-resolution').addEventListener('change', (e) => {
  const ratio = Number(e.target.value) || 1;
  renderer.setPixelRatio(ratio);
  onResize();
  requestRender(10);
  showToast(`Resolution set to ${ratio}x`, 'info');
});

document.getElementById('set-shadow-res').addEventListener('change', (e) => {
  const res = Number(e.target.value) || 0;
  if (res === 0) {
    renderer.shadowMap.enabled = false;
    keyLight.castShadow = false;
    document.getElementById('set-shadows').checked = false;
  } else {
    renderer.shadowMap.enabled = true;
    keyLight.castShadow = true;
    document.getElementById('set-shadows').checked = true;
    if (keyLight.shadow.map) { keyLight.shadow.map.dispose(); keyLight.shadow.map = null; }
    keyLight.shadow.mapSize.set(res, res);
  }
  requestRender(10);
  saveSettings();
});

let turntableActive = false;
document.getElementById('btn-turntable').addEventListener('click', (e) => {
  turntableActive = !turntableActive;
  e.currentTarget.classList.toggle('active', turntableActive);
  if (turntableActive) requestRender(10);
});

document.getElementById('set-bg-theme').addEventListener('change', (e) => {
  applyBgTheme(e.target.value);
  saveSettings();
  requestRender(10);
});

document.getElementById('set-fov').addEventListener('input', (e) => {
  camera.fov = Number(e.target.value) || 45;
  camera.updateProjectionMatrix();
  document.getElementById('val-fov').textContent = camera.fov + '°';
  requestRender(10);
  saveSettings();
});

document.getElementById('set-grid-size').addEventListener('change', (e) => {
  applyGridSize(e.target.value);
  saveSettings();
});

document.getElementById('btn-reset-settings').addEventListener('click', () => {
  localStorage.removeItem('meshforge_settings_v1');
  document.getElementById('set-lighting-preset').value = 'studio';
  document.getElementById('set-lighting-preset').dispatchEvent(new Event('change'));
  document.getElementById('set-exposure').value = 1.15;
  document.getElementById('set-exposure').dispatchEvent(new Event('input'));
  document.getElementById('set-bg-theme').value = 'studio';
  applyBgTheme('studio');
  document.getElementById('set-fov').value = 45;
  document.getElementById('set-fov').dispatchEvent(new Event('input'));
  document.getElementById('set-grid-size').value = '24';
  applyGridSize(24);
  document.getElementById('set-resolution').value = '1';
  document.getElementById('set-resolution').dispatchEvent(new Event('change'));
  document.getElementById('set-shadow-res').value = '1024';
  document.getElementById('set-shadow-res').dispatchEvent(new Event('change'));
  document.getElementById('set-snap').checked = false;
  document.getElementById('set-snap').dispatchEvent(new Event('change'));
  showToast('Settings reset to defaults', 'info');
});

document.getElementById('set-snap').addEventListener('change', (e) => {
  state.snapEnabled = e.target.checked;
  transformControls.setTranslationSnap(state.snapEnabled ? 0.25 : null);
  transformControls.setRotationSnap(state.snapEnabled ? THREE.MathUtils.degToRad(15) : null);
  transformControls.setScaleSnap(state.snapEnabled ? 0.1 : null);
});

