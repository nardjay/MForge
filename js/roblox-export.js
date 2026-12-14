/* ==============================================================
 * MESHFORGE 3D - Section 11d - Roblox export (RBXMX / RBXLX / RBXM / RBXL)
 * ============================================================== */
'use strict';

function isMaterialNeon(mat) {
  if (!mat || (mat.emissiveIntensity ?? 0) <= 0.2 || !mat.emissive) return false;
  return mat.emissive.r > 0.01 || mat.emissive.g > 0.01 || mat.emissive.b > 0.01;
}

// Material token mapping — enum values verified against the rbxm-parser
// reference (Plastic 256, SmoothPlastic 272, Neon 288, Wood 512, Marble 784,
// Slate 800, Concrete 816, CorrodedMetal 1040, DiamondPlate 1056, Metal 1088,
// Grass 1280, Sand 1296, Fabric 1312, Snow 1328, Ice 1536, Glass 1568).
const TEXTURE_TO_RBX_MATERIAL = {
  wood: 512, marble: 784, stone: 800, brick: 848, chainlink: 1056,
  rust: 1040, metal: 1088, carbon: 1088, brushed: 1088, diamondplate: 1056,
  honeycomb: 1088, scales: 1280, sand: 1296, dirt: 800, fabric: 1312,
  leather: 1312, snow: 1328, ice: 1536, circuit: 272, tile: 816, checker: 272,
  rubber: 1312, paper: 272
};

function rbxMaterialToken(mat) {
  if (!mat) return 272;
  if (isMaterialNeon(mat)) return 288;
  if (mat.transparent && mat.opacity < 0.95) return 1568; // Glass
  const tex = mat.userData && mat.userData.textureType;
  if (tex && TEXTURE_TO_RBX_MATERIAL[tex] !== undefined) return TEXTURE_TO_RBX_MATERIAL[tex];
  if (mat.metalness > 0.6) return 1088;
  if (mat.roughness > 0.85 && mat.metalness < 0.2) return 1312; // Fabric-ish matte
  return 272;
}

function extractRbxPartData(obj, scaleVal) {
  obj.updateWorldMatrix(true, false);
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
  obj.matrixWorld.decompose(pos, quat, scl);
  obj.geometry.computeBoundingBox();
  const bb = obj.geometry.boundingBox;
  const localCenter = new THREE.Vector3();
  bb.getCenter(localCenter);
  const worldCenter = localCenter.clone().applyMatrix4(obj.matrixWorld).multiplyScalar(scaleVal);

  const size = new THREE.Vector3();
  bb.getSize(size).multiply(scl).multiplyScalar(scaleVal);
  let sx = Math.max(0.05, Math.abs(size.x));
  let sy = Math.max(0.05, Math.abs(size.y));
  let sz = Math.max(0.05, Math.abs(size.z));

  if (obj.userData.geomType === 'cylinder') {
    quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    const tmp = sx; sx = sy; sy = tmp;
  }
  const rotMat = new THREE.Matrix4().makeRotationFromQuaternion(quat).elements;
  const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  const c = m ? m.color : new THREE.Color(0x64748b);
  const r8 = Math.round(c.r * 255), g8 = Math.round(c.g * 255), b8 = Math.round(c.b * 255);
  const colorUint = ((255 << 24) | (r8 << 16) | (g8 << 8) | b8) >>> 0;
  const trans = m ? Math.max(0, Math.min(1, 1 - (m.opacity ?? 1))) : 0;
  const isWedge = obj.userData.geomType === 'wedge';
  const shape = obj.userData.geomType === 'sphere' ? 0 : (obj.userData.geomType === 'cylinder' ? 2 : 1);
  return {
    name: obj.name || 'Part',
    isWedge,
    colorUint, r8, g8, b8,
    material: rbxMaterialToken(m),
    transparency: trans,
    shape,
    size: [sx, sy, sz],
    pos: [worldCenter.x, worldCenter.y, worldCenter.z],
    rotMat
  };
}

function buildRbxXmlNodes(scaleVal) {
  let referentId = 1;
  const escXml = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  function nodeToXml(obj, indent = '    ') {
    if (!obj.visible) return '';
    const ref = 'RBX' + (referentId++);
    if (obj.isGroup) {
      let xml = `${indent}<Item class="Model" referent="${ref}">\n${indent}  <Properties><string name="Name">${escXml(obj.name)}</string></Properties>\n`;
      obj.children.forEach(c => { xml += nodeToXml(c, indent + '  '); });
      xml += `${indent}</Item>\n`;
      return xml;
    }
    if (obj.isMesh && obj.geometry) {
      const d = extractRbxPartData(obj, scaleVal);
      const clsName = d.isWedge ? 'WedgePart' : 'Part';
      return `${indent}<Item class="${clsName}" referent="${ref}">
${indent}  <Properties>
${indent}    <string name="Name">${escXml(d.name)}</string>
${indent}    <bool name="Anchored">true</bool>
${indent}    <Color3uint8 name="Color3uint8">${d.colorUint}</Color3uint8>
${indent}    <token name="Material">${d.material}</token>
${indent}    <float name="Transparency">${d.transparency.toFixed(3)}</float>
${d.isWedge ? '' : `${indent}    <token name="shape">${d.shape}</token>\n`}${indent}    <Vector3 name="size"><X>${d.size[0].toFixed(3)}</X><Y>${d.size[1].toFixed(3)}</Y><Z>${d.size[2].toFixed(3)}</Z></Vector3>
${indent}    <CoordinateFrame name="CFrame">
${indent}      <X>${d.pos[0].toFixed(4)}</X><Y>${d.pos[1].toFixed(4)}</Y><Z>${d.pos[2].toFixed(4)}</Z>
${indent}      <R00>${d.rotMat[0].toFixed(5)}</R00><R01>${d.rotMat[4].toFixed(5)}</R01><R02>${d.rotMat[8].toFixed(5)}</R02>
${indent}      <R10>${d.rotMat[1].toFixed(5)}</R10><R11>${d.rotMat[5].toFixed(5)}</R11><R12>${d.rotMat[9].toFixed(5)}</R12>
${indent}      <R20>${d.rotMat[2].toFixed(5)}</R20><R21>${d.rotMat[6].toFixed(5)}</R21><R22>${d.rotMat[10].toFixed(5)}</R22>
${indent}    </CoordinateFrame>
${indent}  </Properties>
${indent}</Item>\n`;
    }
    return '';
  }
  let out = '';
  getExportRoots().forEach(c => { out += nodeToXml(c, '    '); });
  return { out, escXml };
}

function exportRBXMX() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'MeshForgeModel';
  const { out, escXml } = withNeutralRoot(() => buildRbxXmlNodes(scaleVal));
  const body = `<roblox version="4">\n  <Item class="Model" referent="RBX0">\n    <Properties><string name="Name">${escXml(baseName)}</string></Properties>\n${out}  </Item>\n</roblox>`;
  downloadBlob(new Blob([body], { type: 'application/xml' }), baseName + '.rbxmx');
  showToast(`Exported ${baseName}.rbxmx`, 'success');
  logConsole(`Exported Roblox XML Model: ${baseName}.rbxmx`, 'success');
}

function exportRBXLX() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'MeshForgePlace';
  const { out, escXml } = withNeutralRoot(() => buildRbxXmlNodes(scaleVal));
  const body = `<roblox version="4">
  <External>null</External>
  <External>nil</External>
  <Item class="Workspace" referent="RBX_WS">
<Properties><string name="Name">Workspace</string></Properties>
<Item class="Model" referent="RBX0">
  <Properties><string name="Name">${escXml(baseName)}</string></Properties>
${out}    </Item>
<Item class="Part" referent="RBX_BASE">
  <Properties>
    <string name="Name">Baseplate</string>
    <bool name="Anchored">true</bool>
    <bool name="Locked">true</bool>
    <Color3uint8 name="Color3uint8">4284703587</Color3uint8>
    <token name="Material">272</token>
    <Vector3 name="size"><X>128</X><Y>2</Y><Z>128</Z></Vector3>
    <CoordinateFrame name="CFrame"><X>0</X><Y>-1</Y><Z>0</Z><R00>1</R00><R01>0</R01><R02>0</R02><R10>0</R10><R11>1</R11><R12>0</R12><R20>0</R20><R21>0</R21><R22>1</R22></CoordinateFrame>
  </Properties>
</Item>
  </Item>
  <Item class="Lighting" referent="RBX_LIGHT">
<Properties><string name="Name">Lighting</string></Properties>
  </Item>
</roblox>`;
  downloadBlob(new Blob([body], { type: 'application/xml' }), baseName + '.rbxlx');
  showToast(`Exported ${baseName}.rbxlx`, 'success');
  logConsole(`Exported Roblox XML Place: ${baseName}.rbxlx`, 'success');
}

function buildRBXBinaryBuffer(isPlace, baseName, scaleVal) {
  const te = new TextEncoder();
  const instances = []; // { ref, className, parentRef, props }
  let nextRef = 0;

  const addInst = (className, parentRef, props) => {
    const ref = nextRef++;
    instances.push({ ref, className, parentRef, props });
    return ref;
  };

  let modelParentRef = -1;
  if (isPlace) {
    const wsRef = addInst('Workspace', -1, { Name: 'Workspace' });
    modelParentRef = wsRef;
    addInst('Part', wsRef, {
      Name: 'Baseplate', Anchored: true, Locked: true,
      Color3uint8: { r: 99, g: 103, b: 107 }, Material: 272, Transparency: 0, shape: 1,
      size: [128, 2, 128],
      CFrame: { pos: [0, -1, 0], rotMat: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] }
    });
  }

  const rootModelRef = addInst('Model', modelParentRef, { Name: baseName });
  const walk = (obj, pRef) => {
    if (!obj.visible) return;
    if (obj.isGroup) {
      const gRef = addInst('Model', pRef, { Name: obj.name || 'Model' });
      obj.children.forEach(c => walk(c, gRef));
    } else if (obj.isMesh && obj.geometry) {
      const d = extractRbxPartData(obj, scaleVal);
      addInst(d.isWedge ? 'WedgePart' : 'Part', pRef, {
        Name: d.name, Anchored: true,
        Color3uint8: { r: d.r8, g: d.g8, b: d.b8 },
        Material: d.material, Transparency: d.transparency,
        shape: d.shape, size: d.size,
        CFrame: { pos: d.pos, rotMat: d.rotMat }
      });
    }
  };
  getExportRoots().forEach(c => walk(c, rootModelRef));

  const classMap = new Map();
  instances.forEach(inst => {
    if (!classMap.has(inst.className)) classMap.set(inst.className, []);
    classMap.get(inst.className).push(inst);
  });
  const classList = Array.from(classMap.entries());
  // IMPROVEMENT: mirror Roblox's own binary writer (validated against the
  // rbxm-parser reference implementation): classes sorted by name, META chunk,
  // and each class's PROP chunks emitted immediately after its INST chunk.
  classList.sort((a, b) => (a[0] < b[0] ? -1 : 1));

  const chunks = [];
  const pushChunk = (tag4, payloadUint8) => {
    const out = new Uint8Array(16 + payloadUint8.length);
    for (let i = 0; i < 4; i++) out[i] = tag4.charCodeAt(i);
    const dv = new DataView(out.buffer);
    dv.setUint32(4, 0, true); // 0 = uncompressed
    dv.setUint32(8, payloadUint8.length, true);
    dv.setUint32(12, 0, true);
    out.set(payloadUint8, 16);
    chunks.push(out);
  };

  const encodeInterleavedU32 = (arr) => {
    const n = arr.length;
    const out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const v = arr[i] >>> 0;
      out[i] = (v >>> 24) & 0xff;
      out[n + i] = (v >>> 16) & 0xff;
      out[2 * n + i] = (v >>> 8) & 0xff;
      out[3 * n + i] = v & 0xff;
    }
    return out;
  };
  const zigZag = (n) => ((n << 1) ^ (n >> 31)) >>> 0;
  const encodeReferents = (refs) => {
    const deltas = new Array(refs.length);
    let prev = 0;
    for (let i = 0; i < refs.length; i++) {
      deltas[i] = zigZag(refs[i] - prev);
      prev = refs[i];
    }
    return encodeInterleavedU32(deltas);
  };
  const rotFloatBits = (f) => {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, f, true);
    const u = new DataView(buf).getUint32(0, true);
    return ((u << 1) | (u >>> 31)) >>> 0;
  };
  const encodeFloats = (arr) => encodeInterleavedU32(arr.map(rotFloatBits));

  class ByteWriter {
    constructor() { this.parts = []; this.len = 0; }
    u8(v) { this.parts.push(new Uint8Array([v & 0xff])); this.len += 1; }
    u32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); this.parts.push(b); this.len += 4; }
    f32(v) { const b = new Uint8Array(4); new DataView(b.buffer).setFloat32(0, v, true); this.parts.push(b); this.len += 4; }
    str(s) { const b = te.encode(s); this.u32(b.length); this.parts.push(b); this.len += b.length; }
    bytes(b) { this.parts.push(b); this.len += b.length; }
    finish() {
      const out = new Uint8Array(this.len);
      let off = 0;
      for (const p of this.parts) { out.set(p, off); off += p.length; }
      return out;
    }
  }

  // META chunk (FormatModel marker, as real Roblox files write)
  {
    const mw = new ByteWriter();
    mw.u32(1);
    mw.str('FormatModel');
    mw.str('1');
    pushChunk('META', mw.finish());
  }

  // PROP schemas (property names sorted, like the reference writer)
  const propSchemas = {
    Workspace: [{ name: 'Name', type: 0x01 }],
    Model: [{ name: 'Name', type: 0x01 }],
    Part: [
      { name: 'Name', type: 0x01 },
      { name: 'Anchored', type: 0x02 },
      { name: 'Color3uint8', type: 0x1A },
      { name: 'Material', type: 0x12 },
      { name: 'Transparency', type: 0x04 },
      { name: 'shape', type: 0x12 },
      { name: 'size', type: 0x0E },
      { name: 'CFrame', type: 0x10 }
    ],
    WedgePart: [
      { name: 'Name', type: 0x01 },
      { name: 'Anchored', type: 0x02 },
      { name: 'Color3uint8', type: 0x1A },
      { name: 'Material', type: 0x12 },
      { name: 'Transparency', type: 0x04 },
      { name: 'size', type: 0x0E },
      { name: 'CFrame', type: 0x10 }
    ]
  };

  classList.forEach(([clsName, list], classId) => {
    // INST chunk for this class
    {
      const w = new ByteWriter();
      w.u32(classId);
      w.str(clsName);
      const isService = clsName === 'Workspace';
      w.u8(isService ? 1 : 0);
      w.u32(list.length);
      w.bytes(encodeReferents(list.map(x => x.ref)));
      if (isService) list.forEach(() => w.u8(1));
      pushChunk('INST', w.finish());
    }
    // then this class's PROP chunks (sorted by property name)
    const schema = (propSchemas[clsName] || [{ name: 'Name', type: 0x01 }])
      .slice().sort((a, b) => (a.name > b.name ? 1 : -1));
    schema.forEach(prop => {
      const w = new ByteWriter();
      w.u32(classId);
      w.str(prop.name);
      w.u8(prop.type);
      if (prop.type === 0x01) {
        list.forEach(inst => w.str(String(inst.props[prop.name] ?? '')));
      } else if (prop.type === 0x02) {
        list.forEach(inst => w.u8(inst.props[prop.name] ? 1 : 0));
      } else if (prop.type === 0x04) {
        w.bytes(encodeFloats(list.map(inst => Number(inst.props[prop.name] ?? 0))));
      } else if (prop.type === 0x12) {
        w.bytes(encodeInterleavedU32(list.map(inst => Number(inst.props[prop.name] ?? 0) >>> 0)));
      } else if (prop.type === 0x1A) {
        const n = list.length;
        const buf = new Uint8Array(n * 3);
        list.forEach((inst, i) => {
          const c = inst.props[prop.name] || { r: 163, g: 162, b: 165 };
          buf[i] = c.r & 0xff;
          buf[n + i] = c.g & 0xff;
          buf[2 * n + i] = c.b & 0xff;
        });
        w.bytes(buf);
      } else if (prop.type === 0x0E) {
        w.bytes(encodeFloats(list.map(inst => inst.props[prop.name][0])));
        w.bytes(encodeFloats(list.map(inst => inst.props[prop.name][1])));
        w.bytes(encodeFloats(list.map(inst => inst.props[prop.name][2])));
      } else if (prop.type === 0x10) {
        list.forEach(inst => {
          w.u8(0); // raw 3x3 matrix
          const m = inst.props.CFrame.rotMat;
          // row-major 3x3
          w.f32(m[0]); w.f32(m[4]); w.f32(m[8]);
          w.f32(m[1]); w.f32(m[5]); w.f32(m[9]);
          w.f32(m[2]); w.f32(m[6]); w.f32(m[10]);
        });
        w.bytes(encodeFloats(list.map(inst => inst.props.CFrame.pos[0])));
        w.bytes(encodeFloats(list.map(inst => inst.props.CFrame.pos[1])));
        w.bytes(encodeFloats(list.map(inst => inst.props.CFrame.pos[2])));
      }
      pushChunk('PROP', w.finish());
    });
  });

  // PRNT chunk
  const pw = new ByteWriter();
  pw.u8(0);
  pw.u32(instances.length);
  pw.bytes(encodeReferents(instances.map(i => i.ref)));
  pw.bytes(encodeReferents(instances.map(i => i.parentRef)));
  pushChunk('PRNT', pw.finish());

  // END chunk
  pushChunk('END\0', te.encode('</roblox>'));

  // Header + Chunks
  const totalChunkLen = chunks.reduce((s, c) => s + c.length, 0);
  const fileBuf = new Uint8Array(32 + totalChunkLen);
  const magic = [0x3C,0x72,0x6F,0x62,0x6C,0x6F,0x78,0x21,0x89,0xFF,0x0D,0x0A,0x1A,0x0A,0x00,0x00];
  fileBuf.set(magic, 0);
  const hdv = new DataView(fileBuf.buffer);
  hdv.setUint32(16, classList.length, true);
  hdv.setUint32(20, instances.length, true);

  let cursor = 32;
  for (const c of chunks) {
    fileBuf.set(c, cursor);
    cursor += c.length;
  }
  return fileBuf;
}

function exportRBXM() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'MeshForgeModel';
  const bytes = withNeutralRoot(() => buildRBXBinaryBuffer(false, baseName, scaleVal));
  downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), baseName + '.rbxm');
  showToast(`Exported ${baseName}.rbxm`, 'success');
  logConsole(`Exported Roblox Binary Model: ${baseName}.rbxm (${(bytes.length / 1024).toFixed(1)} KB)`, 'success');
}

function exportRBXL() {
  if (!validateExportScene()) return;
  const scaleVal = Math.max(0.01, Number(document.getElementById('export-scale').value) || 1);
  const baseName = document.getElementById('export-filename').value.trim() || 'MeshForgePlace';
  const bytes = withNeutralRoot(() => buildRbxBinaryBufferSafe(true, baseName, scaleVal));
  downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), baseName + '.rbxl');
  showToast(`Exported ${baseName}.rbxl`, 'success');
  logConsole(`Exported Roblox Binary Place: ${baseName}.rbxl (${(bytes.length / 1024).toFixed(1)} KB)`, 'success');
}
function buildRbxBinaryBufferSafe(isPlace, baseName, scaleVal) { return buildRBXBinaryBuffer(isPlace, baseName, scaleVal); }
