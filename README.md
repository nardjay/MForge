# MForge

MForge is a browser-based 3D modeling and Roblox asset studio. It provides a self-contained interface for building, editing, animating, importing, and exporting 3D scenes directly in the browser.

## Live demo

[Open MForge](https://nardjay.github.io/MForge/MeshForgev2%20(1).html)

## Features

- Add and edit 3D primitives
- Transform, group, hide, and organize scene objects
- Edit transforms and materials in the properties panel
- Configure viewport and studio lighting
- Create and edit keyframe animations
- Import project and mesh formats
- Export models for Roblox Studio and common 3D tools

## Supported formats

### Import

- `.json` MForge project files
- `.glb`
- `.obj`
- `.stl`
- `.rbxmx`
- `.rbxlx`
- `.js`

### Export

- Roblox: `.glb`, `.rbxm`, `.rbxl`, `.rbxmx`, `.rbxlx`, and `.luau`
- 3D tools: `.gltf`, `.obj` with `.mtl`, `.stl`, `.dae`, `.ply`, `.usda`, `.fbx`
- MForge project: `.json`

## Run locally

MForge requires no build step. Open `MeshForgev2 (1).html` directly in a modern browser.

For consistent browser behavior, serve the repository with a local static server:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000/MeshForgev2%20(1).html`.

The app loads Three.js and supporting libraries from CDNs, so an internet connection is required for those dependencies.

## License

This project is licensed under the Apache License 2.0. See [LICENSE](LICENSE) for details.
