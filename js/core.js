/* ==============================================================
 * MESHFORGE 3D - Section 4 - Application state, materials & geometry builders
 * ============================================================== */
'use strict';

/* =========================================================================
   4. APPLICATION STATE, SELECTION & UNDO/REDO
   ========================================================================= */
const state = {
  selectedIds: [],
  collapsedIds: new Set(),
  wireframeMode: false,
  activeTool: 'select', // select | translate | rotate | scale
  snapEnabled: false,
  history: [],
  historyIndex: -1,
  isRestoring: false,
  animations: [],
  animPlaying: false,
  animTime: 0
};

function isEffectivelyVisible(obj) {
  let cur = obj;
  while (cur && cur !== modelRoot) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function findObjectById(id, root = modelRoot) {
  if (root.userData && root.userData.id === id) return root;
  for (const child of root.children) {
    const found = findObjectById(id, child);
    if (found) return found;
  }
  return null;
}

function getPrimarySelected() {
  if (state.selectedIds.length === 0) return null;
  return findObjectById(state.selectedIds[state.selectedIds.length - 1]);
}

function createMaterialFromSpec(spec = {}) {
  const color = resolveColor(spec.color) || '#4F6D7A'; // Never default to pure white
  const metallic = spec.metallic ?? spec.metalness ?? 0.25;
  const roughness = spec.roughness ?? 0.45;
  const opacity = spec.opacity ?? 1.0;
  const transparent = spec.transparent ?? (opacity < 0.999);
  const emissive = spec.emissive || '#000000';
  const emissiveIntensity = spec.emissiveIntensity ?? 0;
  const texType = spec.texture || 'none';
  let map = null;
  if (texType === 'custom' && spec.customDataUrl) {
    const img = new Image();
    const tex = new THREE.Texture(img);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    img.onload = () => { tex.needsUpdate = true; requestRender(5); };
    img.src = spec.customDataUrl;
    map = tex;
  } else {
    map = getProceduralTexture(texType);
  }

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness: Math.max(0, Math.min(1, Number(metallic))),
    roughness: Math.max(0, Math.min(1, Number(roughness))),
    opacity: Math.max(0, Math.min(1, Number(opacity))),
    transparent: Boolean(transparent),
    emissive: new THREE.Color(emissive),
    emissiveIntensity: Math.max(0, Number(emissiveIntensity)),
    wireframe: state.wireframeMode,
    flatShading: Boolean(spec.flatShading),
    side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide
  });

  if (map) {
    mat.map = map;
  }

  mat.userData.textureType = texType;
  if (spec.customDataUrl) mat.userData.customDataUrl = spec.customDataUrl;
  return mat;
}

function buildGeometryFromSpec(type, params = {}) {
  switch (type) {
    case 'box': {
      const s = Array.isArray(params.size) ? params.size : [
        params.width ?? 1,
        params.height ?? 1,
        params.depth ?? 1
      ];
      return new THREE.BoxGeometry(
        Math.max(0.01, Number(s[0]) || 1),
        Math.max(0.01, Number(s[1]) || 1),
        Math.max(0.01, Number(s[2]) || 1)
      );
    }
    case 'sphere':
      return new THREE.SphereGeometry(
        Math.max(0.01, Number(params.radius) || 0.5),
        Math.min(64, Math.max(6, Math.round(params.widthSegments ?? 24))),
        Math.min(64, Math.max(4, Math.round(params.heightSegments ?? 18)))
      );
    case 'cylinder':
      return new THREE.CylinderGeometry(
        Math.max(0, Number(params.radiusTop ?? params.radius ?? 0.5)),
        Math.max(0, Number(params.radiusBottom ?? params.radius ?? 0.5)),
        Math.max(0.01, Number(params.height ?? 1)),
        Math.min(64, Math.max(3, Math.round(params.radialSegments ?? 20)))
      );
    case 'cone':
      return new THREE.ConeGeometry(
        Math.max(0.01, Number(params.radius ?? 0.5)),
        Math.max(0.01, Number(params.height ?? 1)),
        Math.min(64, Math.max(3, Math.round(params.radialSegments ?? 18)))
      );
    case 'torus':
      return new THREE.TorusGeometry(
        Math.max(0.02, Number(params.radius ?? 0.6)),
        Math.max(0.005, Number(params.tube ?? 0.15)),
        Math.min(48, Math.max(4, Math.round(params.radialSegments ?? 14))),
        Math.min(96, Math.max(6, Math.round(params.tubularSegments ?? 32)))
      );
    case 'plane':
      return new THREE.PlaneGeometry(
        Math.max(0.01, Number(params.width ?? (params.size ? params.size[0] : 1))),
        Math.max(0.01, Number(params.height ?? (params.size ? params.size[1] : 1)))
      );
    case 'wedge': {
      const s = Array.isArray(params.size) ? params.size : [
        params.width ?? 1, params.height ?? 1, params.depth ?? 1
      ];
      const w = Math.max(0.01, Number(s[0]) || 1);
      const h = Math.max(0.01, Number(s[1]) || 1);
      const d = Math.max(0.01, Number(s[2]) || 1);
      const shape = new THREE.Shape();
      shape.moveTo(-d / 2, -h / 2);
      shape.lineTo(d / 2, -h / 2);
      shape.lineTo(d / 2, h / 2);
      shape.closePath();
      const wg = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
      wg.translate(0, 0, -w / 2);
      wg.rotateY(Math.PI / 2);
      return wg;
    }
    case 'capsule': {
      const r = Math.max(0.01, Number(params.radius) || 0.35);
      const len = Math.max(0.01, Number(params.length ?? params.height) || 1);
      const half = len / 2;
      const capSegs = Math.min(16, Math.max(3, Math.round(params.capSubdivisions ?? 6)));
      const radSegs = Math.min(64, Math.max(6, Math.round(params.radialSegments ?? 20)));
      const pts = [];
      for (let i = 0; i <= capSegs; i++) {
        const a = -Math.PI / 2 + (i / capSegs) * (Math.PI / 2);
        pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * r), -half + Math.sin(a) * r));
      }
      for (let i = 0; i <= capSegs; i++) {
        const a = (i / capSegs) * (Math.PI / 2);
        pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * r), half + Math.sin(a) * r));
      }
      return new THREE.LatheGeometry(pts, radSegs);
    }
    case 'ring': {
      const rg = new THREE.RingGeometry(
        Math.max(0.01, Number(params.innerRadius) || 0.25),
        Math.max(0.02, Number(params.outerRadius) || 0.6),
        Math.min(64, Math.max(3, Math.round(params.thetaSegments ?? 24)))
      );
      rg.rotateX(-Math.PI / 2);
      return rg;
    }
    case 'icosahedron':
      return new THREE.IcosahedronGeometry(
        Math.max(0.01, Number(params.radius) || 0.5),
        Math.min(4, Math.max(0, Math.round(params.detail ?? 0)))
      );
    case 'octahedron':
      return new THREE.OctahedronGeometry(
        Math.max(0.01, Number(params.radius) || 0.5),
        Math.min(4, Math.max(0, Math.round(params.detail ?? 0)))
      );
    case 'extrude': {
      const pts = Array.isArray(params.points) && params.points.length >= 3
        ? params.points
        : [[0,0],[1,0],[1,1],[0,1]];
      const shape = new THREE.Shape();
      shape.moveTo(Number(pts[0][0]) || 0, Number(pts[0][1]) || 0);
      for (let i = 1; i < pts.length; i++) {
        shape.lineTo(Number(pts[i][0]) || 0, Number(pts[i][1]) || 0);
      }
      shape.closePath();
      const eg = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.005, Number(params.depth ?? 0.2)),
        bevelEnabled: Boolean(params.bevelEnabled),
        bevelThickness: Number(params.bevelThickness ?? 0.02),
        bevelSize: Number(params.bevelSize ?? 0.02),
        bevelSegments: Math.min(6, Math.max(1, Math.round(params.bevelSegments ?? 2)))
      });
      if (params.center) eg.center();
      return eg;
    }
    case 'lathe': {
      const pts = Array.isArray(params.points) && params.points.length >= 2
        ? params.points.map(p => new THREE.Vector2(Math.max(0, Number(p[0]) || 0), Number(p[1]) || 0))
        : [new THREE.Vector2(0.01, 0), new THREE.Vector2(0.5, 0.5), new THREE.Vector2(0.01, 1)];
      const lg = new THREE.LatheGeometry(
        pts,
        Math.min(64, Math.max(4, Math.round(params.segments ?? 24)))
      );
      if (params.center) lg.center();
      return lg;
    }
    case 'buffer': {
      const geom = new THREE.BufferGeometry();
      const verts = new Float32Array(params.vertices || [0,1,0, -1,0,0, 1,0,0]);
      geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      if (Array.isArray(params.indices) && params.indices.length > 0) {
        geom.setIndex(params.indices);
      }
      if (Array.isArray(params.uvs) && params.uvs.length > 0) {
        geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(params.uvs), 2));
      }
      geom.computeVertexNormals();
      return geom;
    }
    case 'tube': {
      const pts = Array.isArray(params.points) && params.points.length >= 2
        ? params.points.map(p => new THREE.Vector3(Number(p[0]) || 0, Number(p[1]) || 0, Number(p[2]) || 0))
        : [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.5, 1.5, 0)];
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(
        curve,
        Math.min(128, Math.max(4, Math.round(params.tubularSegments ?? 24))),
        Math.max(0.005, Number(params.radius ?? 0.08)),
        Math.min(32, Math.max(3, Math.round(params.radialSegments ?? 10))),
        Boolean(params.closed)
      );
    }
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function applyObjectMetadata(obj, spec) {
  if (spec.name !== undefined) obj.name = (spec.name && String(spec.name).trim()) || 'Object';
  else if (!obj.name) obj.name = 'Object';

  if (spec.id) obj.userData.id = spec.id;
  else if (!obj.userData.id) obj.userData.id = genId();

  if (spec.kind) obj.userData.kind = spec.kind;
  else if (!obj.userData.kind) obj.userData.kind = obj.isGroup ? 'group' : 'mesh';

  if (spec.geomType !== undefined) obj.userData.geomType = spec.geomType;
  if (spec.geomParams !== undefined) obj.userData.geomParams = spec.geomParams;

  if (Array.isArray(spec.position)) {
    obj.position.set(Number(spec.position[0]) || 0, Number(spec.position[1]) || 0, Number(spec.position[2]) || 0);
  }
  if (Array.isArray(spec.rotation)) {
    obj.rotation.set(degToRad(spec.rotation[0]), degToRad(spec.rotation[1]), degToRad(spec.rotation[2]));
  }
  if (Array.isArray(spec.scale)) {
    const sx = spec.scale[0] !== undefined ? Number(spec.scale[0]) : 1;
    const sy = spec.scale[1] !== undefined ? Number(spec.scale[1]) : 1;
    const sz = spec.scale[2] !== undefined ? Number(spec.scale[2]) : 1;
    obj.scale.set(
      Math.abs(sx) < 0.001 ? 0.001 : sx,
      Math.abs(sy) < 0.001 ? 0.001 : sy,
      Math.abs(sz) < 0.001 ? 0.001 : sz
    );
  }
  if (typeof spec.visible === 'boolean') {
    obj.visible = spec.visible;
  }
  if (obj.isMesh) {
    obj.castShadow = true;
    obj.receiveShadow = true;
  }
}
