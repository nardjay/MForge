# MESHFORGE 3D — Roblox Asset Studio (split edition)

Browser 3D modeling app, refactored from one 6,700-line HTML file into separate,
maintainable files. Open `index.html` (double-click works; a local web server is
recommended so the sandboxed code-executor Worker loads reliably, e.g.
`python -m http.server` → http://localhost:8000).

## File structure

```
index.html                 markup only (topbar, viewport, panels, modals)
css/
  base.css                 design tokens, reset, scrollbars
  layout.css               app shell, topbar, workspace grid, mobile/responsive
  panels.css               viewport toolbar, explorer, inspector, code editor
  components.css           modals, toasts
js/
  three-fallbacks.js       offline shims for OrbitControls / TransformControls /
                           GLTFExporter / BufferGeometryUtils (used only if CDNs fail)
  constants.js             material presets + sample model scripts
  utils.js                 textures, id/color helpers, toast/log, withNeutralRoot()
  viewport3d.js            renderer, camera, lights, env map, grid, modelRoot
  core.js                  app state, selection, material & geometry builders
  project.js               project JSON serialization, undo/redo, autosave
  csg.js                   BSP boolean engine + box-UV projection
  executor.js              sandboxed Web Worker `model` API runner
  explorer.js              object tree rendering, vertex handles, gizmo sync
  inspector.js             properties panel + material editor
  interaction.js           stats, camera framing, click-select, gizmo events
  exporters.js             GLB / glTF / OBJ+MTL / STL / PLY / DAE / FBX(7.4) / USDA
  ui.js                    tool buttons, explorer actions, project new/save/open
  importers.js             OBJ / GLB / STL / RBXMX importers + file pickers
  rbxm-import.js           Roblox BINARY (.rbxm/.rbxl) importer + LZ4 decoder
  export-ui.js             modals, export button wiring, AI prompt text
  roblox-export.js         RBXMX / RBXLX / RBXM / RBXL writers (binary verified)
  settings.js              lighting/grid/resolution/snap settings + Luau export
  code-ui.js               code editor controls, mobile tabs, keyboard shortcuts
  renderloop.js            resize handling + on-demand render loop
  timeline.js              keyframe animation system
  boot.js                  settings/autosave restore, demo model, startup
```

Load order matters (plain classic scripts sharing globals; no build step needed).

## Bugs found & fixed

1. **CRITICAL — .GLB export was broken.** three.js r128's `GLTFExporter.parse()`
   takes `(input, onDone, options)`, but the app called it as
   `(input, onDone, onError, options)`. The options object was silently dropped, so
   `binary:true` never applied and every .glb downloaded was the 15-byte text
   `[object Object]`. Fixed with a signature-detecting `parseGLTF()` wrapper
   (`js/exporters.js`). Verified: exports now produce valid `glTF` binary files
   (146 KB with correct chunk headers) that re-import cleanly.
2. **Keyframe animations never reached glTF.** Same root cause — `animations` was
   part of the ignored options. Fixed; also track names now resolve to the renamed
   export nodes (`mfSourceId` mapping), so animations bind correctly in
   Roblox/Blender. Verified: exported GLB contains translation/rotation/scale
   channels.
3. **Turntable "Spin" corrupted exports.** Spin rotates `modelRoot`, and
   combined-mode exports bake `matrixWorld` — so exported models were rotated by
   whatever spin angle you happened to be viewing. All exporters now build inside
   `withNeutralRoot()`. Verified: exports at different spin angles are byte-identical.
4. **GLB import: byte/short index buffers produced collapsed meshes.**
   `readAccessor` only handled FLOAT/USHORT/UINT; UBYTE/BYTE/SHORT accessors (very
   common in exported GLBs) were left all-zero. Fixed with full component-type
   support. Also fixed VEC4 component count.
5. **Vertex edit mode broke after one drag.** After releasing a vertex drag, the
   handle rebuild nulled the active-vertex references, so the second consecutive
   drag silently did nothing. Fixed in `js/interaction.js`.
6. **Background theme picker did nothing.** The WebGL canvas was opaque
   (`alpha:false`), hiding the CSS gradient behind it. Renderer now uses an alpha
   buffer; all four viewport themes are visible.
7. **XSS via mesh names in the Export dialog.** Object names were injected into
   `innerHTML` unescaped in validation warnings. Now escaped.
8. **Duplicate prim names in .usda exports** (two meshes named `X` produced the
   same prim path). Names are now uniquified.
9. **`New Project` left orphan keyframes** from the old scene in exports/autosave.
   Now cleared.
10. **Loading a project left stale vertex handles** from the previous scene;
    `loadProjectJSON` now resets gizmo/vertex/animation state.
11. **Keyboard shortcuts fired through modifier keys** (Ctrl+R / Cmd+R switched to
    Scale tool while refreshing). Single-key tools now require no modifiers.
12. **Same-file texture re-upload was impossible** (file input never reset).
13. **Fallback GLTFExporter ignored `binary:false`** — offline .gltf downloads
    contained GLB bytes. Now emits proper JSON + base64 data-URI buffer.
14. **Worker timeout too tight.** 2.5 s killed legitimate large models on slower
    machines (observed live). Raised to 6 s and overridable via
    `window.MESHFORGE_CFG.workerTimeoutMs`.
15. **Autosave ran synchronously on every edit** — now debounced 400 ms with a
    `beforeunload` flush; quota failures are reported instead of swallowed.
16. **Undo history could balloon to hundreds of MB** on imported meshes (40 full
    vertex-array snapshots). Depth is now size-aware (8–40 entries).
17. **OBJ import dropped UVs.** `vt` coordinates are now parsed and applied
    (with V-axis flip for three.js convention).

## Export pipeline rebuild (round 2 — “works in Roblox Import 3D” pass)

18. **ASCII FBX rewritten to a full FBX 7.4 writer** (`js/exporters.js`). The old
    one lacked `FBXHeaderExtension`, `GlobalSettings` (Y-up), `Definitions`, vertex
    normals, material `Properties70` and mapping links. Now exports geometry baked
    to world space with ByPolygonVertex normals, ByPolygon material assignment and
    complete model/node connections. Structure verified (brace balance, 192 array
    blocks count-consistent, 48 mesh geometries).
19. **RBXM / RBXL binary writer validated against a reference implementation.**
    Format details aligned with the Roblox binary spec used by `rbxm-parser`:
    alphabetically sorted classes with interleaved INST+PROP chunks, `META`
    `FormatModel`, rotated-float32 sign-bit encoding, interleaved byte planes,
    zigzag-delta referents, CFrame orientId=0. Exported .rbxm/.rbxl now parse
    cleanly with the third-party `rbxm-parser` library: hierarchy, part names,
    sizes, CFrame positions, Color3uint8, Material and shape tokens all exact.
20. **New .rbxm / .rbxl BINARY importer** (`js/rbxm-import.js`) — full round-trip
    support: parses INST/PROP/PRNT/SSTR/META chunks, decodes LZ4-compressed
    chunks (Studio default), un-rotates float planes, and rebuilds the Part tree
    (Block/Ball/Cylinder/Wedge) with colors, transparency and materials. Own
    exports re-import with exact values (verified byte-for-byte through the
    parser and back). Zstd (newer Studio save option) is rejected with guidance
    to re-save as .rbxmx.
21. **Export dialog copy now tells the truth:** .GLB/.FBX/.OBJ/.GLTF + Roblox
    *Import 3D* = exact viewport mesh; native .RBX* files = primitive Parts
    (blocky approximation). All four generic formats produce valid files for
    Import 3D, so there is no quality downgrade path any more.

Verification battery (all passed): reference-parser .rbxm/.rbxl parse, real
r128 GLTFLoader .glb re-import (48 meshes / 5,900 tris / 48 PBR materials /
embedded PNGs), self-contained .gltf JSON, OBJ index-range + UV + MTL checks,
FBX structural checks, .rbxmx/.rbxlx tag balance.

Stress test with the `MODELTEST.txt` VANGUARD MK-IV script (351 meshes /
68,696 tris / 21 nested groups): .rbxm grew to 372 instances and still parsed
clean through the reference library (0 bad sizes, 0 bad CFrames — zigzag referent
deltas hold past 255 instances); .glb 2.6 MB valid (351 meshes/materials, all
accessors in range); .fbx 11.9 MB brace-balanced with 351 geometries; .obj face
count matches the viewport stats exactly.

## Round 3 — usability, color fidelity & tool fixes

22. **Tool hotkeys 1-5**: 1=Select, 2=Move, 3=Rotate, 4=Scale, 5=Vertex (Q/W/E/R/V
    still work). The sample dropdown was removed; first launch starts empty.
23. **"Selected objects only" export scope** — a real checkbox in the Export
    dialog honored by every exporter (GLB/glTF/OBJ/FBX/STL/PLY/DAE/USDA/RBXM*/
    Luau). Nested selections keep their world placement; the validation box and
    hint text reflect the scope.
24. **Colors no longer arrive white in Roblox Import 3D**: every exported mesh
    now carries baked `COLOR_0` vertex colors (material color + emissive +
    opacity). Verified 20/20 primitives in the GLB. This survives importers
    that ignore glTF baseColorFactor.
25. **Roblox material mapping corrected** — verified against the reference
    enum: the old transparent token (1536) was actually Ice; Glass is 1568.
    16 texture types now map to real Roblox materials (DiamondPlate, Marble,
    Brick, CorrodedMetal, Fabric, Sand, Snow, Grass, ...).
26. **20 procedural textures** (was 4): metal, diamondplate, carbon, rust,
    circuit, stone, marble, brick, sand, snow, dirt, fabric, scales, ice,
    chainlink, tile, honeycomb, rubber, paper + the originals.
27. **Named colors in model code**: `color: "gold"`, "crimson", "obsidian", …
    60+ names accepted by the API (and validated with clear errors).
28. **Vertex mode rebuilt — no more freeze.** Handles are one THREE.Points
    cloud (30 rebuilds in ~3 ms, 4000-vertex cap) instead of 600 sphere
    meshes; live drag feedback; an on-screen explainer says what the tool is.
29. **Selection outline**: selected objects get a cyan edge overlay that
    follows transforms and never leaks into exports/saves/stats.
30. **Right-click = app context menu** (Frame/Duplicate/Copy/Group/Hide/Delete,
    or Paste/Frame-All/Deselect on empty space); the browser menu is suppressed.
31. **Copy/Paste**: Ctrl+C / Ctrl+V use an internal clipboard (immune to
    browser clipboard permission rejections); Duplicate now explains why it
    can't run instead of silently failing.
32. **Accurate console errors**: every model API call is argument-validated
    (`model.createBox("NoSize"): missing "size" — pass size: [w,h,d]`), errors
    show the user-code line number, ReferenceError/TypeError get plain-English
    hints, missing object names are listed after a run instead of skipped
    silently, and the op cap rose 450 → 1000.
33. **Animation upgrade**: `model.animate(name, {mode: spin|bob|pulse|swing|
    orbit|keyframes})` in code, preset buttons + easing dropdown (linear /
    ease-in-out / bounce / elastic) in the timeline, and the AI prompt now
    requires animations. Running code with Replace clears orphan keyframes.
34. **Samples rewritten** (kept in code; loadable via the Docs or by pasting):
    sword (boolean fuller), core (gyro spin + orbit shards), shield (cross-cut
    boolean), crate (keyhole boolean), plus new Watchtower and Sports Car —
    all verified error-free with animations.
35. **One-click Roblox Pack**: the green button at the top of the Export dialog
    downloads `.glb + .fbx + .obj (+.mtl + texture PNGs) + .rbxm` for the current
    name/scope/scale settings — verified in a real browser: 1 click → 7 files,
    0 errors. Bound via inline `onclick` so it survives stale script caches;
    all CSS/JS references are version-quantized (`?v=3`) in index.html.

## Known limitations (by design of the original app)

- Native Roblox exports approximate custom meshes (extrude/lathe/tube/CSG) with
  bounding-box Parts; use .GLB + Roblox "Import 3D" for exact silhouettes.
- .rbxm/.rbxl import rejects zstd-compressed files (newer Studio default — save
  as .rbxmx instead) and files using exotic property types such as
  NumberSequence/ColorSequence (typically Lighting/Terrain, not Parts).
- CSG booleans are O(n²)-ish BSP and can be slow on dense meshes; results convert
  meshes to raw buffer geometry (parametric re-editing is lost).
- DAE remains minimal (no skins/anim). FBX has no skins/animations (static mesh +
  materials only).
- Code executor caps: 1000 ops, 6 s timeout; no DOM/THREE access inside scripts.
- Vertex editing is single-mesh, capped at 600 handles; no extrude/merge tools.
- Animations export to GLB/glTF only (not FBX/DAE/RBX). Easing is preview-side;
  exported GLB tracks are linearly interpolated between generated keys.
- three.js r128 via CDN: app needs internet on first load (offline fallbacks exist
  but are simplified).
