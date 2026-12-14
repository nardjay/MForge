/* ==============================================================
 * MESHFORGE 3D - Section 11g - Roblox binary (.rbxm / .rbxl) importer
 * Reads the classic version-0 binary format: 32-byte header +
 * INST / PROP / PRNT / META / SSTR / END chunks. Handles both
 * uncompressed and LZ4-compressed chunks. Property encoding details
 * (interleaved byte planes, rotated float32, zigzag referents) were
 * validated against a reference rbxm serialization implementation.
 * ============================================================== */
'use strict';

// --- minimal LZ4 block decoder (no frame format) ---
function lz4BlockDecode(src, dstLen) {
  const out = new Uint8Array(dstLen);
  let p = 0, o = 0;
  while (p < src.length) {
    const token = src[p++];
    let lit = token >> 4;
    if (lit === 15) { let s = 0; while (p < src.length && src[p] === 255) { s += 255; p++; } lit += s + src[p++]; }
    out.set(src.subarray(p, p + lit), o); p += lit; o += lit;
    if (p >= src.length) break; // last block ends with literals only
    const off = src[p] | (src[p + 1] << 8); p += 2;
    let m = token & 15;
    if (m === 0) { let s = 0; while (p < src.length && src[p] === 255) { s += 255; p++; } m += s + src[p++]; }
    m += 4;
    let from = o - off;
    for (let i = 0; i < m; i++) out[o++] = out[from++];
  }
  return out;
}

function importRBXMBinary(buffer, fileName) {
  const dv = new DataView(buffer);
  const u8 = new Uint8Array(buffer);

  // header
  const magic = String.fromCharCode(...u8.subarray(0, 8));
  if (magic !== '<roblox!') throw new Error('Not a valid Roblox binary file (bad magic)');
  const classCount = dv.getInt32(16, true);
  const instanceCount = dv.getInt32(20, true);

  let pos = 32;
  const classes = new Map();      // classId -> { name, referents: [] }
  const refToClassId = new Map();
  const props = new Map();        // referent -> { name: {type, value} }
  const parents = new Map();      // referent -> parentRef
  const meta = {};
  const sharedStrings = [];

  const ByteReaderProto = {
    p: 0,
    u8() { return u8[this.p++]; },
    u32le() { const v = dv.getUint32(this.p, true); this.p += 4; return v; },
    str() {
      const len = this.u32le();
      const s = new TextDecoder().decode(this.bytes(len));
      return s;
    },
    bytes(n) { const b = u8.subarray(this.p, this.p + n); this.p += n; return b; },
    // big-endian interleaved u32 planes -> numbers
    interleavedU32(n, zigzag) {
      const b = this.bytes(n * 4);
      const out = new Array(n);
      for (let i = 0; i < n; i++) {
        const v = ((b[i] << 24) | (b[n + i] << 16) | (b[2 * n + i] << 8) | b[3 * n + i]) >>> 0;
        out[i] = zigzag ? ((v >>> 1) ^ -(v & 1)) : v;
      }
      return out;
    },
    referents(n) {
      const vals = this.interleavedU32(n, true);
      let prev = 0;
      return vals.map((d, i) => { prev = (i === 0 ? d : prev + d); return prev; });
    },
    f32le() { const v = dv.getFloat32(this.p, true); this.p += 4; return v; },
    interleavedFloat32(n) {
      const b = this.bytes(n * 4);
      const out = new Array(n);
      const tmp = new ArrayBuffer(4);
      const t8 = new Uint8Array(tmp), t32 = new Uint32Array(tmp), tf = new Float32Array(tmp);
      for (let i = 0; i < n; i++) {
        // planes are MSB-first; on little-endian machines the BE byte order must be reversed into t8
        t8[3] = b[i]; t8[2] = b[n + i]; t8[1] = b[2 * n + i]; t8[0] = b[3 * n + i];
        const r = t32[0];
        t32[0] = ((r >>> 1) | (r << 31)) >>> 0; // un-rotate
        out[i] = tf[0];
      }
      return out;
    },
    interleavedFloat64(n) {
      const b = this.bytes(n * 8);
      const out = new Array(n);
      const tmp = new ArrayBuffer(8);
      const t8 = new Uint8Array(tmp), t32 = new Uint32Array(tmp), td = new Float64Array(tmp);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 8; j++) t8[7 - j] = b[j * n + i]; // BE planes
        const lo = t32[1], hi = t32[0];
        // rotate right by 1 (64-bit)
        const nlo = ((lo >>> 1) | (hi << 31)) >>> 0;
        const nhi = ((hi >>> 1) | (lo << 31)) >>> 0;
        t32[0] = nhi; t32[1] = nlo;
        out[i] = td[0];
      }
      return out;
    }
  };

  const orientTable = {
    2: [1,0,0, 0,1,0, 0,0,1], 3: [1,0,0, 0,0,-1, 0,1,0], 5: [1,0,0, 0,-1,0, 0,0,-1],
    6: [1,0,0, 0,0,1, 0,-1,0], 7: [0,1,0, 1,0,0, 0,0,-1], 9: [0,0,1, 1,0,0, 0,1,0],
    10: [0,-1,0, 1,0,0, 0,0,1], 12: [0,0,-1, 1,0,0, 0,-1,0], 13: [0,1,0, 0,0,1, 1,0,0],
    14: [0,0,-1, 0,1,0, 1,0,0], 16: [0,-1,0, 0,0,-1, 1,0,0], 17: [0,0,1, 0,-1,0, 1,0,0],
    20: [-1,0,0, 0,1,0, 0,0,-1], 21: [-1,0,0, 0,0,1, 0,1,0], 23: [-1,0,0, 0,-1,0, 0,0,1],
    24: [-1,0,0, 0,0,-1, 0,-1,0], 25: [0,1,0, -1,0,0, 0,0,1], 27: [0,0,-1, -1,0,0, 0,1,0],
    28: [0,-1,0, -1,0,0, 0,0,-1], 30: [0,0,1, -1,0,0, 0,-1,0], 31: [0,1,0, 0,0,-1, -1,0,0],
    32: [0,0,1, 0,1,0, -1,0,0], 34: [0,-1,0, 0,0,1, -1,0,0], 35: [0,0,-1, 0,-1,0, -1,0,0]
  };

  function readPropData(r, type, n, classReferents) {
    switch (type) {
      case 1: return Array.from({ length: n }, () => r.str());                       // String
      case 2: return Array.from({ length: n }, () => !!r.u8());                      // Bool
      case 3: return r.interleavedU32(n, true);                                      // Int32 (zigzag)
      case 4: return r.interleavedFloat32(n);                                        // Float32
      case 5: return r.interleavedFloat64(n);                                        // Float64
      case 6: { const s = r.interleavedU32(n, true); const o = r.interleavedFloat32(n); return s.map((v, i) => ({ scale: o[i], offset: v })); }
      case 11: return r.interleavedU32(n, false);                                    // BrickColor
      case 12: { const cr = r.interleavedFloat32(n), cg = r.interleavedFloat32(n), cb = r.interleavedFloat32(n); return cr.map((_, i) => ({ r: cr[i], g: cg[i], b: cb[i] })); } // Color3
      case 13: { const vx = r.interleavedFloat32(n), vy = r.interleavedFloat32(n); return vx.map((_, i) => [vx[i], vy[i]]); } // Vector2
      case 14: { const x = r.interleavedFloat32(n), y = r.interleavedFloat32(n), z = r.interleavedFloat32(n); return x.map((_, i) => [x[i], y[i], z[i]]); }
      case 16: { // CFrame
        const out = [];
        for (let i = 0; i < n; i++) {
          const oid = r.u8();
          let rot;
          if (oid === 0) { rot = []; for (let k = 0; k < 9; k++) rot.push(r.f32le()); }
          else rot = orientTable[oid] || [1,0,0, 0,1,0, 0,0,1];
          out.push({ orient: rot, _posIndex: i });
        }
        const px = r.interleavedFloat32(n), py = r.interleavedFloat32(n), pz = r.interleavedFloat32(n);
        out.forEach((c, i) => { c.pos = [px[i], py[i], pz[i]]; delete c._posIndex; });
        return out;
      }
      case 18: return r.interleavedU32(n, false);                                    // Enum/token
      case 19: return r.referents(n);                                                // Referent
      case 20: { const b1 = r.bytes(n * 2), b2 = r.bytes(n * 2), b3 = r.bytes(n * 2);
        return Array.from({ length: n }, (_, i) => [
          (b1[2*i] << 8 | b1[2*i+1]) | (b1[2*i] & 128 ? -65536 : 0),
          (b2[2*i] << 8 | b2[2*i+1]) | (b2[2*i] & 128 ? -65536 : 0),
          (b3[2*i] << 8 | b3[2*i+1]) | (b3[2*i] & 128 ? -65536 : 0)]); }
      case 23: { const m = r.interleavedFloat32(n), x = r.interleavedFloat32(n); return m.map((v, i) => [v, x[i]]); } // NumberRange
      case 26: { const b = r.bytes(n * 3); return Array.from({ length: n }, (_, i) => ({ r: b[i], g: b[n + i], b: b[2 * n + i] })); }
      case 27: { // Int64 planes
        const b = r.bytes(n * 8);
        return Array.from({ length: n }, (_, i) => {
          let v = 0; for (let j = 0; j < 8; j++) v = v * 256 + b[j * n + i];
          return v;
        }); }
      case 28: { const idx = r.interleavedU32(n, false); return idx.map(i => sharedStrings[i] ?? ''); } // SharedString
      case 32: { const s = r.interleavedU32(n, false); r.bytes(n * 4); r.bytes(n); return s; } // Font (family int + weight + baked flag)
      case 31: { r.bytes(n * 8); r.bytes(n * 8); return new Array(n).fill(null); } // UniqueId (skip)
      default:
        throw new Error('Unsupported property type 0x' + type.toString(16) + ' in this .rbxm. Open it in Roblox Studio and save as .rbxmx, then import that instead.');
    }
  }

  const r = Object.create(ByteReaderProto);
  r.p = 32; // skip the 32-byte file header
  let chunkCount = 0;
  while (r.p + 16 <= buffer.byteLength) {
    const tag = String.fromCharCode(...u8.subarray(r.p, r.p + 4)); r.p += 4;
    const compLen = dv.getUint32(r.p, true); r.p += 4;
    const uncompLen = dv.getUint32(r.p, true); r.p += 4;
    r.p += 4; // reserved
    let payload;
    if (compLen === 0) {
      payload = u8.slice(r.p, r.p + uncompLen); r.p += uncompLen;
    } else {
      const comp = u8.slice(r.p, r.p + compLen); r.p += compLen;
      if (comp[0] === 40 && comp[1] === 181 && comp[2] === 47 && comp[3] === 253) {
        throw new Error('This .rbxm uses zstd compression (newer Studio save). Re-save it as .rbxmx (File > Save As > Roblox XML) and import that.');
      }
      payload = lz4BlockDecode(comp, uncompLen);
    }
    if (tag === 'END\0') break;

    // per-chunk reader over the decompressed payload
    const sub = payload;
    const subDv = new DataView(sub.buffer, sub.byteOffset, sub.byteLength);
    const wrap = Object.create(ByteReaderProto);
    wrap.p = 0;
    wrap.u8 = function () { return sub[this.p++]; };
    wrap.u32le = function () { const v = subDv.getUint32(this.p, true); this.p += 4; return v; };
    wrap.bytes = function (n) { const b = sub.subarray(this.p, this.p + n); this.p += n; return b; };
    wrap.f32le = function () { const v = subDv.getFloat32(this.p, true); this.p += 4; return v; };

    if (tag === 'META') {
      const cnt = wrap.u32le();
      for (let i = 0; i < cnt; i++) { const k = wrap.str(); const v = wrap.str(); meta[k] = v; }
    } else if (tag === 'SSTR') {
      wrap.u32le(); const cnt = wrap.u32le();
      for (let i = 0; i < cnt; i++) { wrap.bytes(16); sharedStrings.push(wrap.str()); }
    } else if (tag === 'INST') {
      const classId = wrap.u32le();
      const name = wrap.str();
      const isService = wrap.u8() === 1;
      const cnt = wrap.u32le();
      const refs = wrap.referents(cnt);
      classes.set(classId, { name, referents: refs });
      refs.forEach(ref => { refToClassId.set(ref, classId); if (!props.has(ref)) props.set(ref, {}); });
    } else if (tag === 'PROP') {
      const classId = wrap.u32le();
      const name = wrap.str();
      const type = wrap.u8();
      const cls = classes.get(classId);
      if (!cls) throw new Error('PROP before INST for class ' + classId);
      const vals = readPropData(wrap, type, cls.referents.length, cls.referents);
      cls.referents.forEach((ref, i) => { props.get(ref)[name] = { type, value: vals[i] }; });
    } else if (tag === 'PRNT') {
      wrap.u8(); const cnt = wrap.u32le();
      const childRefs = wrap.referents(cnt);
      const parentRefs = wrap.referents(cnt);
      childRefs.forEach((c, i) => parents.set(c, parentRefs[i]));
    }
    if (++chunkCount > 5000) break; // safety
  }

  // ---- build three.js scene from instances ----
  const wrapper = new THREE.Group();
  applyObjectMetadata(wrapper, { name: (fileName.replace(/\.(rbxm|rbxl)$/i, '') || 'Imported_RBXM'), kind: 'group' });

  const refToObj = new Map();
  const sortedRefs = Array.from(props.keys()).sort((a, b) => a - b);

  const getP = (ref, name) => { const p = props.get(ref); return p && p[name] ? p[name].value : undefined; };

  for (const ref of sortedRefs) {
    const cls = classes.get(refToClassId.get(ref));
    if (!cls) continue;
    const cn = cls.name;
    const instName = getP(ref, 'Name') || cn;

    if (cn === 'Part' || cn === 'WedgePart' || cn === 'MeshPart' || cn === 'SpawnLocation' || cn === 'FlagStand') {
      if (instName === 'Baseplate' || instName === 'Terrain') continue;
      const size = getP(ref, 'size') || getP(ref, 'Size') || [2, 1, 2];
      const cf = getP(ref, 'CFrame');
      const shape = getP(ref, 'shape') ?? getP(ref, 'Shape') ?? 1;
      const color = getP(ref, 'Color3uint8') || { r: 163, g: 162, b: 165 };
      const transparency = Number(getP(ref, 'Transparency') ?? 0) || 0;
      const material = Number(getP(ref, 'Material') ?? 272) || 272;

      let geomType = 'box', geomParams = { size: [size[0], size[1], size[2]] };
      if (cn === 'WedgePart') geomType = 'wedge';
      else if (shape === 0) { geomType = 'sphere'; geomParams = { radius: Math.max(...size) / 2 }; }
      else if (shape === 2) { geomType = 'cylinder'; geomParams = { radiusTop: size[1] / 2, radiusBottom: size[1] / 2, height: size[0] }; }

      const matSpec = {
        color: rgbToHex(color.r, color.g, color.b),
        opacity: Math.max(0.05, 1 - transparency),
        metallic: material === 1088 ? 0.88 : 0.1,
        roughness: material === 1088 ? 0.25 : 0.55
      };
      if (material === 288) { matSpec.emissive = matSpec.color; matSpec.emissiveIntensity = 1.4; }
      if (material === 512) matSpec.texture = 'wood';
      if (material === 1312 || material === 2880) matSpec.texture = 'leather';

      const mesh = new THREE.Mesh(buildGeometryFromSpec(geomType, geomParams), createMaterialFromSpec(matSpec));
      let rotDeg = [0, 0, 0], posArr = [0, 0, 0];
      if (cf && cf.pos) {
        posArr = cf.pos;
        const o = cf.orient; // row-major 3x3
        const m4 = new THREE.Matrix4().set(
          o[0], o[1], o[2], 0,
          o[3], o[4], o[5], 0,
          o[6], o[7], o[8], 0,
          0, 0, 0, 1
        );
        const q = new THREE.Quaternion().setFromRotationMatrix(m4);
        if (geomType === 'cylinder') q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2));
        const e = new THREE.Euler().setFromQuaternion(q);
        rotDeg = [radToDeg(e.x), radToDeg(e.y), radToDeg(e.z)];
      }
      applyObjectMetadata(mesh, { name: instName, kind: 'mesh', geomType, geomParams, position: posArr, rotation: rotDeg });
      refToObj.set(ref, mesh);
    } else if (cn === 'Model' || cn === 'Folder' || cn === 'Configuration') {
      const grp = new THREE.Group();
      applyObjectMetadata(grp, { name: instName, kind: 'group' });
      refToObj.set(ref, grp);
    } else if (cn === 'Workspace') {
      refToObj.set(ref, wrapper); // map Workspace contents directly under wrapper
    }
  }

  // attach to parents (or wrapper for roots)
  for (const [ref, obj] of refToObj) {
    const pRef = parents.get(ref);
    const parentObj = (pRef !== undefined && pRef !== -1 && refToObj.has(pRef)) ? refToObj.get(pRef) : wrapper;
    if (parentObj !== obj) parentObj.add(obj);
  }

  if (wrapper.children.length === 0) throw new Error('No importable Parts/Models found in this Roblox binary file.');
  modelRoot.add(wrapper);
  commitHistory('Import Roblox Binary');
  refreshAllUI();
  frameObject(wrapper);
  return wrapper;
}
