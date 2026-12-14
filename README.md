# MESHFORGE 3D

**A browser-based 3D modeling studio for creating and exporting assets for Roblox.**

[Open MESHFORGE 3D](https://nardjay.github.io/MForge/) · [View the source](https://github.com/nardjay/MForge)

Build and edit 3D models in your browser, preview them in a real-time viewport, and export them for Roblox Studio or other 3D tools. No account or installation is required.

## What you can do

- Create models from primitives, organize them into groups, and edit transforms, materials, and mesh vertices.
- Import existing `.GLB`, `.OBJ`, `.STL`, `.RBXM`, `.RBXL`, `.RBXMX`, and `.RBXLX` files.
- Generate models with JavaScript using the built-in `model` API and sandboxed code editor.
- Animate models with keyframes and preview them on the timeline.
- Save projects as JSON and undo or redo edits.
- Export as `.GLB`, `.GLTF`, `.OBJ`, `.STL`, `.PLY`, `.DAE`, `.FBX`, `.USDA`, Roblox model/place formats, or Luau.

## Get started

1. [Open the app](https://nardjay.github.io/MForge/).
2. Add a primitive from the Explorer, or import a model from the top bar.
3. Select an object to edit it in the Inspector. Use the viewport tools to select, move, rotate, scale, or edit vertices.
4. Choose **Export** to select a format and download your model.

To create a model with code, open the **Code** panel, click **AI Prompt** to copy the model-generation instructions, paste generated JavaScript into the editor, and click **Run Code**. Model scripts run in an isolated Web Worker and use the app's `model` API rather than direct browser or Three.js access.

## Roblox export tips

- Use **GLB** (or FBX, OBJ, or glTF) with Roblox Studio's **Import 3D** workflow for custom mesh shapes.
- Native Roblox formats (`.RBXM`, `.RBXL`, `.RBXMX`, and `.RBXLX`) use Roblox Parts, so custom geometry such as extrusions and boolean shapes is approximated.
- The Export dialog includes controls for model name, scale, hierarchy or combined output, and exporting selected objects only.

## Controls

| Action | Key |
| --- | --- |
| Select / Move / Rotate / Scale / Vertex tools | `1`–`5` |
| Select / Move / Rotate / Scale / Vertex tools | `Q` / `W` / `E` / `R` / `V` |
| Frame selected object | `F` |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Y` |

Use the viewport toolbar for camera controls, grid and axes, wireframe mode, and turntable rotation.

## Run locally

MESHFORGE 3D is a static web app with no build step. Clone the repository and serve its root directory:

```sh
git clone https://github.com/nardjay/MForge.git
cd MForge
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). A local web server is recommended so the code-execution Worker works correctly. The app loads Three.js and fonts from CDNs, so an internet connection is needed for the full experience.

## Project structure

- `index.html` — app layout and dialogs
- `css/` — application styles and responsive layout
- `js/` — viewport, modeling tools, imports, exports, animation, and UI

Scripts are classic JavaScript files loaded in dependency order from `index.html`; there is no package installation or compilation step.

## Known limitations

- Model scripts are limited to 1,000 operations and a 6-second execution timeout.
- Vertex editing is intended for single meshes and is capped at 600 handles.
- Animations export to GLB/glTF, not FBX, DAE, or native Roblox formats.
- The binary Roblox importer does not support Zstandard-compressed files; save those as `.RBXMX` in Roblox Studio before importing.
- Offline fallbacks are simplified; use an internet connection for the complete 3D toolset.
