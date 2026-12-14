/* ==============================================================
 * MESHFORGE 3D - Section 13 - Boot sequence (settings restore, autosave, demo model)
 * ============================================================== */
'use strict';

// BUGFIX: persist the debounced autosave when the tab/page closes.
window.addEventListener('beforeunload', () => {
  if (typeof autosaveLocal === 'function' && autosaveLocal.flush) autosaveLocal.flush();
});

window.addEventListener('load', () => {
  try {
    const st = JSON.parse(localStorage.getItem('meshforge_settings_v1') || 'null');
    if (st) {
      if (st.preset) {
        document.getElementById('set-lighting-preset').value = st.preset;
        document.getElementById('set-lighting-preset').dispatchEvent(new Event('change'));
      }
      if (typeof st.keyIntensity === 'number') {
        keyLight.intensity = st.keyIntensity;
        document.getElementById('set-key-intensity').value = st.keyIntensity;
        document.getElementById('val-key-intensity').textContent = st.keyIntensity.toFixed(1);
      }
      if (typeof st.ambIntensity === 'number') {
        hemiLight.intensity = st.ambIntensity;
        document.getElementById('set-amb-intensity').value = st.ambIntensity;
        document.getElementById('val-amb-intensity').textContent = st.ambIntensity.toFixed(1);
      }
      if (typeof st.exposure === 'number') {
        renderer.toneMappingExposure = st.exposure;
        document.getElementById('set-exposure').value = st.exposure;
        document.getElementById('val-exposure').textContent = st.exposure.toFixed(2);
      }
      if (typeof st.shadows === 'boolean') {
        renderer.shadowMap.enabled = st.shadows;
        keyLight.castShadow = st.shadows;
        document.getElementById('set-shadows').checked = st.shadows;
      }
      if (st.resolution) {
        document.getElementById('set-resolution').value = st.resolution;
        renderer.setPixelRatio(Number(st.resolution) || 1);
      }
      if (st.shadowRes) {
        document.getElementById('set-shadow-res').value = st.shadowRes;
      }
      if (st.bgTheme) {
        document.getElementById('set-bg-theme').value = st.bgTheme;
        applyBgTheme(st.bgTheme);
      }
      if (typeof st.fov === 'number') {
        camera.fov = st.fov;
        camera.updateProjectionMatrix();
        document.getElementById('set-fov').value = st.fov;
        document.getElementById('val-fov').textContent = st.fov + '°';
      }
      if (st.gridSize) {
        document.getElementById('set-grid-size').value = st.gridSize;
        applyGridSize(st.gridSize);
      }
      if (typeof st.snap === 'boolean') {
        document.getElementById('set-snap').checked = st.snap;
        document.getElementById('set-snap').dispatchEvent(new Event('change'));
      }
    }
  } catch (e) {}
  onResize();
  let restored = false;
  try {
    const saved = localStorage.getItem('meshforge_autosave_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && Array.isArray(parsed.objects) &&
          (parsed.objects.length > 0 || typeof parsed.code === 'string' ||
           (Array.isArray(parsed.animations) && parsed.animations.length > 0))) {
        loadProjectJSON(parsed, true);
        logConsole('Restored previous session from autosave.', 'info');
        restored = true;
      }
    }
  } catch (e) {
    logConsole('Autosave restore failed: ' + ((e && e.message) || String(e)), 'warn');
  }
  if (!restored) {
    logConsole('MESHFORGE 3D ready. Paste a model script and press Run Code, or open the Docs for the full API. Tools: 1-5 hotkeys.', 'info');
    showToast('Write code & press Run — or press Docs for the API', 'info');
  }
  requestRender(30);
  animate();
});
