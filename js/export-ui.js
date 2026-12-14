/* ==============================================================
 * MESHFORGE 3D - Section 11c - Modals, export wiring & AI prompt
 * ============================================================== */
'use strict';

// Modals
const openModal = (id) => document.getElementById(id).classList.add('open');
const closeModal = (id) => document.getElementById(id).classList.remove('open');

document.querySelectorAll('[data-close-modal]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
});
document.querySelectorAll('.modal-backdrop').forEach(bd => {
  bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); });
});

function getActiveModelName() {
  if (modelRoot.children.length > 0 && modelRoot.children[0].name) {
    return modelRoot.children[0].name.replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  return 'MeshForge_Model';
}

document.getElementById('btn-export').addEventListener('click', () => {
  document.getElementById('export-filename').value = getActiveModelName();
  updateExportScopeHint();
  validateExportScene();
  openModal('modal-export');
});

function updateExportScopeHint() {
  const hint = document.getElementById('export-scope-hint');
  const cb = document.getElementById('export-selection-only');
  if (!hint || !cb) return;
  if (cb.checked && state.selectedIds.length === 0) {
    cb.checked = false;
    hint.textContent = '— nothing selected, exporting whole scene';
    hint.style.color = 'var(--warn, #fbbf24)';
  } else {
    hint.textContent = cb.checked ? `(${state.selectedIds.length} selected)` : `(whole scene: ${modelRoot.children.length} top-level object(s))`;
    hint.style.color = 'var(--text-muted)';
  }
}
const scopeCb = document.getElementById('export-selection-only');
if (scopeCb) scopeCb.addEventListener('change', () => {
  updateExportScopeHint();
  validateExportScene();
});
document.getElementById('btn-do-export-glb').addEventListener('click', exportGLB);
document.getElementById('btn-do-export-gltf').addEventListener('click', exportGLTF);
document.getElementById('btn-do-export-obj').addEventListener('click', exportOBJAndMTL);
document.getElementById('btn-do-export-stl').addEventListener('click', exportSTL);
document.getElementById('btn-do-export-dae').addEventListener('click', exportDAE);
document.getElementById('btn-do-export-ply').addEventListener('click', exportPLY);
document.getElementById('btn-do-export-usda').addEventListener('click', exportUSDA);
document.getElementById('btn-do-export-fbx').addEventListener('click', exportFBX);
document.getElementById('btn-do-export-rbxmx').addEventListener('click', exportRBXMX);
document.getElementById('btn-do-export-rbxlx').addEventListener('click', exportRBXLX);
document.getElementById('btn-do-export-rbxm').addEventListener('click', exportRBXM);
document.getElementById('btn-do-export-rbxl').addEventListener('click', exportRBXL);
/* ONE-CLICK ROBLOX PACK: downloads the 4 Studio-ready files for the current
   model (honoring the scope/scale/filename settings):
   .glb / .fbx / .obj  -> drag onto the viewport, Studio "Import 3D" rebuilds
                          the EXACT meshes, colors, textures & animations
   .rbxm               -> native model file, direct drag into Workspace
                          (primitive Parts with matching colors/materials) */
function exportRobloxPack() {
  if (!validateExportScene()) return;
  closeModal('modal-export');
  const steps = [
    { name: 'GLB (exact mesh)', fn: () => exportGLB() },
    { name: 'FBX (exact mesh)', fn: () => exportFBX() },
    { name: 'OBJ (exact mesh + MTL)', fn: () => exportOBJAndMTL() },
    { name: 'RBXM (native parts)', fn: () => exportRBXM() }
  ];
  showToast('Building your 4 Roblox files… allow multiple downloads if asked', 'info');
  logConsole('— Roblox Pack: exporting GLB, FBX, OBJ, RBXM —', 'info');
  let i = 0;
  const next = () => {
    if (i >= steps.length) {
      logConsole('Roblox Pack complete: .glb .fbx .obj (+.mtl) .rbxm — drag any into Studio.', 'success');
      showToast('4 files downloaded ✓ (glb/fbx/obj = exact mesh via Import 3D)', 'success');
      return;
    }
    const s = steps[i++];
    try { s.fn(); } catch (e) { logConsole('Pack step failed (' + s.name + '): ' + e.message, 'error'); }
    setTimeout(next, 700);
  };
  next();
}
/* Registration is via inline onclick="exportRobloxPack()" in index.html,
   which is deterministic even if this script is served from a stale HTTP cache. */

document.getElementById('btn-do-export-json').addEventListener('click', () => {
  const data = exportProjectJSON();
  const baseName = document.getElementById('export-filename').value.trim() || 'meshforge-project';
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), baseName + '.json');
  showToast('Exported ' + baseName + '.json', 'success');
});

const AI_PROMPT_TEXT = `You are a Principal 3D Technical Artist & Hard-Surface/Roblox Asset Engineer. Generate an accurate, richly detailed, cohesive 3D model in JavaScript using ONLY the MESHFORGE 3D \`model\` API.

=== SHORT-PROMPT EXPANSION RULE (CRITICAL) ===
For a short subject ("Car", "Sword", "Dragon", "Tree"), DO NOT build a lazy box-only placeholder!
1. Define master proportions at the top (const W = 4, H = 2.5, L = 8;) and compute EVERY part position from those constants (y = baseTop + h / 2) so parts never float or clip randomly.
2. Break the model into 5-8 createGroup sub-assemblies.
3. Use real silhouettes: createExtrude (bevel + center:true) for blades/wings/fenders/shields, createLathe for barrels/towers/domes, createTube for cables/horns/pipes, createWedge for windshields/roofs/ramps, and model.boolean to cut REAL doorways, windows, keyholes and vents.
4. Surface breakup: trim strips (+0.02 offset vs Z-fighting), rivets/bolts via model.radialArray, dark joints/tires, 3-5 distinct PBR materials.
5. ANIMATE it: finish every asset with 1-3 model.animate calls (spin/bob/pulse/swing/orbit) so it ships with motion baked into the .GLB export.

=== COORDINATE SYSTEM & SANDBOX ===
- Isolated Web Worker: plain JS only, NO window/document/THREE/fetch.
- +Y is UP, Y = 0 is the ground (lowest part touches Y = 0). 1 unit = 1 Roblox stud.
- Rotations ALWAYS in DEGREES [rx, ry, rz]. Budget: 60-500 ops (hard cap 1000).
- Objects are referenced BY NAME string. An object must be created BEFORE clone/mirror/boolean/animate can use it. Errors report the exact method and line.

=== COMPLETE MESHFORGE 3D model API ===
Common options on ALL create* methods:
- name: string (unique), parent: string (group name), position: [x,y,z], rotation: [rx,ry,rz] (deg), scale: [sx,sy,sz]
- color: "#RRGGBB" OR named color: gold, silver, platinum, crimson, ruby, emerald, jade, sapphire, royal, ocean, sky, teal, mint, lime, forest, olive, moss, peridot, lavender, violet, magenta, rose, coral, salmon, amber, mustard, orange, rust, brick, wine, tan, sand, khaki, beige, ivory, cream, snow, white, gray, slate, stone, steel, charcoal, coal, obsidian, onyx, black, graphite, pewter, copper, bronze, brass, denim, navy, indigo, cyan, glass (avoid pure #FFFFFF)
- material: { metallic: 0..1, roughness: 0..1, opacity: 0..1, transparent: bool, emissive: "#RRGGBB", emissiveIntensity: 0..3, flatShading: bool, doubleSide: bool, texture: one of: none, brushed, metal, diamondplate, carbon, rust, leather, wood, stone, marble, brick, circuit, fabric, scales, sand, snow, dirt, ice, chainlink, tile, honeycomb, rubber, paper, checker }

Methods:
- model.createGroup({ name, parent?, position?, rotation?, scale? })
- model.createBox({ name, size: [w,h,d], ... })
- model.createWedge({ name, size: [w,h,d], ... })            // right-angled ramp / Roblox WedgePart
- model.createSphere({ name, radius, widthSegments?, heightSegments?, ... })
- model.createCapsule({ name, radius, length, ... })
- model.createCylinder({ name, radius | radiusTop+radiusBottom, height, radialSegments?, ... })
- model.createCone({ name, radius, height, radialSegments?, ... })
- model.createTorus({ name, radius, tube, radialSegments?, tubularSegments?, ... })
- model.createRing({ name, innerRadius, outerRadius, ... })
- model.createIcosahedron / model.createOctahedron({ name, radius, detail?, ... })
- model.createPlane({ name, width, height, ... })
- model.createExtrude({ name, points: [[x,y],...], depth, bevelEnabled?, bevelThickness?, bevelSize?, bevelSegments?, center?: true, ... })
- model.createLathe({ name, points: [[radius,y],...], segments?, center?, ... })
- model.createTube({ name, points: [[x,y,z],...], radius, tubularSegments?, radialSegments?, closed?, ... })
- model.boolean({ op: "subtract"|"union"|"intersect", target: "NameA", tool: "NameB", name?: "Out", removeTool?: true })
- model.clone(sourceName, { name?, position?, rotation?, scale?, parent?, color?, material? })
- model.mirror(sourceName, { axis: "x"|"y"|"z", name?, parent? })   // mirrors position AND rotation
- model.setTransform(name, { position?, rotation?, scale? })
- model.setMaterial(name, { ...material fields })
- model.radialArray({ count, radius, center?: [x,y,z], axis?: "x"|"y"|"z" }, (i, angleDeg, pos) => { ... })
- model.animate(name, { mode, duration, ... }):
    spin:  { mode: "spin",  axis: "y", turns: 1, duration: 4 }
    bob:   { mode: "bob",   amplitude: 0.5, duration: 2 }
    pulse: { mode: "pulse", amount: 0.15, duration: 1.5 }
    swing: { mode: "swing", axis: "y", angle: 45, duration: 3 }
    orbit: { mode: "orbit", center: [0,2,0], radius: 2, duration: 6 }
    custom keyframes: model.animate(name, { keyframes: [{ time: 0, position: [x,y,z], rotation: [rx,ry,rz], scale: [sx,sy,sz] }, ...] })

=== QUALITY BAR ===
- 60+ distinct parts for vehicles/buildings/characters, 30+ for props.
- Texture variety matters: brushed metal armor, leather straps, wood planks, stone walls, carbon bodies, glowing circuit tech, rubber tires.
- Emissive for lights/screens/lava; transparent+opacity for glass canopies.
- Named colors keep code readable - use them freely.

Output ONLY raw executable JavaScript (no markdown fences, no commentary).
Build: [DESCRIBE YOUR 3D MODEL HERE]`;

document.getElementById('btn-copy-ai-prompt').addEventListener('click', () => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(AI_PROMPT_TEXT).then(() => {
      showToast('AI Prompt copied to clipboard!', 'success');
    }).catch(() => fallbackCopy(AI_PROMPT_TEXT));
  } else {
    fallbackCopy(AI_PROMPT_TEXT);
  }
});

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showToast('AI Prompt copied!', 'success'); }
  catch (e) { showToast('Copy failed', 'error'); }
  ta.remove();
}

document.getElementById('btn-paste-code').addEventListener('click', async () => {
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        codeEditor.value = txt;
        autosaveLocal();
        showToast('Code pasted — click Run Code!', 'success');
        return;
      }
    }
  } catch (e) {}
  codeEditor.focus();
  showToast('Tap inside the code box and paste', 'info');
});
