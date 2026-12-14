/* ======================================================================
 * MESHFORGE 3D — Built-in Three.js addon fallbacks (used if CDNs blocked)
 * ==================================================================== */
  // Built-in Three.js Addon Fallbacks (used if external addon CDNs are blocked/unavailable)
  (function() {
    if (typeof THREE === 'undefined') return;

    if (!THREE.OrbitControls) {
      THREE.OrbitControls = function(camera, domElement) {
        this.camera = camera;
        this.domElement = domElement;
        this.target = new THREE.Vector3();
        this.enableDamping = true;
        this.dampingFactor = 0.08;
        this.enabled = true;

        const spherical = new THREE.Spherical();
        const sphericalDelta = new THREE.Spherical();
        const panOffset = new THREE.Vector3();
        let scale = 1;
        let mode = 'none';
        let prev = { x: 0, y: 0 };

        const offset = new THREE.Vector3();
        const quat = new THREE.Quaternion().setFromUnitVectors(camera.up, new THREE.Vector3(0, 1, 0));
        const quatInv = quat.clone().invert();

        this.update = () => {
          offset.copy(this.camera.position).sub(this.target).applyQuaternion(quat);
          spherical.setFromVector3(offset);
          spherical.theta += sphericalDelta.theta;
          spherical.phi += sphericalDelta.phi;
          spherical.phi = Math.max(0.05, Math.min(Math.PI - 0.05, spherical.phi));
          spherical.radius = Math.max(0.5, Math.min(10000, spherical.radius * scale));
          this.target.add(panOffset);
          offset.setFromSpherical(spherical).applyQuaternion(quatInv);
          this.camera.position.copy(this.target).add(offset);
          this.camera.lookAt(this.target);
          if (this.enableDamping) {
            sphericalDelta.theta *= (1 - this.dampingFactor);
            sphericalDelta.phi *= (1 - this.dampingFactor);
            panOffset.multiplyScalar(1 - this.dampingFactor);
          } else {
            sphericalDelta.set(0, 0, 0);
            panOffset.set(0, 0, 0);
          }
          scale = 1;
        };

        domElement.addEventListener('contextmenu', e => e.preventDefault());
        domElement.addEventListener('pointerdown', e => {
          if (!this.enabled) return;
          prev = { x: e.clientX, y: e.clientY };
          if (e.button === 0) mode = 'orbit';
          else if (e.button === 2 || e.button === 1) mode = 'pan';
        });
        window.addEventListener('pointermove', e => {
          if (!this.enabled || mode === 'none') return;
          const dx = e.clientX - prev.x;
          const dy = e.clientY - prev.y;
          prev = { x: e.clientX, y: e.clientY };
          const h = domElement.clientHeight || 600;
          if (mode === 'orbit') {
            sphericalDelta.theta -= (2 * Math.PI * dx) / h * 0.7;
            sphericalDelta.phi -= (2 * Math.PI * dy) / h * 0.7;
          } else if (mode === 'pan') {
            const dist = this.camera.position.distanceTo(this.target);
            const factor = dist * Math.tan((this.camera.fov / 2) * Math.PI / 180) * 2 / h;
            const v = new THREE.Vector3();
            v.setFromMatrixColumn(this.camera.matrix, 0).multiplyScalar(-dx * factor);
            panOffset.add(v);
            v.setFromMatrixColumn(this.camera.matrix, 1).multiplyScalar(dy * factor);
            panOffset.add(v);
          }
        });
        window.addEventListener('pointerup', () => { mode = 'none'; });
        domElement.addEventListener('wheel', e => {
          if (!this.enabled) return;
          e.preventDefault();
          scale *= (e.deltaY > 0) ? 1.09 : 0.91;
        }, { passive: false });

        // 2-finger touch pinch-to-zoom & pan
        let pinchDist = 0;
        let pinchMid = null;
        domElement.addEventListener('touchstart', e => {
          if (!this.enabled) return;
          if (e.touches.length === 2) {
            mode = 'pinch';
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchDist = Math.hypot(dx, dy);
            pinchMid = {
              x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
              y: (e.touches[0].clientY + e.touches[1].clientY) / 2
            };
          }
        }, { passive: true });
        domElement.addEventListener('touchmove', e => {
          if (!this.enabled || e.touches.length !== 2) return;
          e.preventDefault();
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          if (pinchDist > 0) scale *= (pinchDist / dist);
          pinchDist = dist;

          const mid = {
            x: (e.touches[0].clientX + e.touches[1].clientX) / 2,
            y: (e.touches[0].clientY + e.touches[1].clientY) / 2
          };
          if (pinchMid) {
            const mdx = mid.x - pinchMid.x;
            const mdy = mid.y - pinchMid.y;
            const h = domElement.clientHeight || 600;
            const camDist = this.camera.position.distanceTo(this.target);
            const factor = camDist * Math.tan((this.camera.fov / 2) * Math.PI / 180) * 2 / h;
            const v = new THREE.Vector3();
            v.setFromMatrixColumn(this.camera.matrix, 0).multiplyScalar(-mdx * factor);
            panOffset.add(v);
            v.setFromMatrixColumn(this.camera.matrix, 1).multiplyScalar(mdy * factor);
            panOffset.add(v);
          }
          pinchMid = mid;
        }, { passive: false });
        domElement.addEventListener('touchend', e => {
          if (e.touches.length < 2) { pinchDist = 0; pinchMid = null; mode = 'none'; }
        }, { passive: true });
      };
    }

    if (!THREE.TransformControls) {
      THREE.TransformControls = class extends THREE.Group {
        constructor(camera, domElement) {
          super();
          this.camera = camera;
          this.domElement = domElement;
          this.object = null;
          this.mode = 'translate';
          this.dragging = false;
          this.translationSnap = null;
          this.rotationSnap = null;
          this.scaleSnap = null;
          this._listeners = {};
          this.visible = false;

          const makeAxis = (dir, color, name) => {
            const grp = new THREE.Group();
            const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 });
            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 8), mat);
            shaft.position.y = 0.5;
            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 10), mat);
            tip.position.y = 1.1;
            grp.add(shaft, tip);
            grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            grp.userData.axis = name;
            shaft.userData.axis = name;
            tip.userData.axis = name;
            shaft.renderOrder = 999;
            tip.renderOrder = 999;
            return grp;
          };
          this.add(
            makeAxis(new THREE.Vector3(1, 0, 0), 0xf87171, 'x'),
            makeAxis(new THREE.Vector3(0, 1, 0), 0x4ade80, 'y'),
            makeAxis(new THREE.Vector3(0, 0, 1), 0x60a5fa, 'z')
          );

          const ray = new THREE.Raycaster();
          const ptr = new THREE.Vector2();
          let activeAxis = null;
          let startClient = { x: 0, y: 0 };
          let startVal = new THREE.Vector3();

          domElement.addEventListener('pointerdown', (e) => {
            if (!this.object || !this.visible || e.button !== 0) return;
            const rect = domElement.getBoundingClientRect();
            ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            ray.setFromCamera(ptr, this.camera);
            const hits = ray.intersectObjects(this.children, true);
            if (hits.length > 0 && hits[0].object.userData.axis) {
              activeAxis = hits[0].object.userData.axis;
              this.dragging = true;
              startClient = { x: e.clientX, y: e.clientY };
              if (this.mode === 'translate') startVal.copy(this.object.position);
              else if (this.mode === 'rotate') startVal.set(this.object.rotation.x, this.object.rotation.y, this.object.rotation.z);
              else startVal.copy(this.object.scale);
              this._emit('dragging-changed', { value: true });
              e.stopImmediatePropagation();
            }
          }, true);

          window.addEventListener('pointermove', (e) => {
            if (!this.dragging || !this.object || !activeAxis) return;
            const delta = ((e.clientX - startClient.x) - (e.clientY - startClient.y)) * 0.012;
            if (this.mode === 'translate') {
              let v = startVal[activeAxis] + delta;
              if (this.translationSnap) v = Math.round(v / this.translationSnap) * this.translationSnap;
              this.object.position[activeAxis] = v;
            } else if (this.mode === 'rotate') {
              let v = startVal[activeAxis] + delta * 1.5;
              if (this.rotationSnap) v = Math.round(v / this.rotationSnap) * this.rotationSnap;
              this.object.rotation[activeAxis] = v;
            } else if (this.mode === 'scale') {
              let v = Math.max(0.05, startVal[activeAxis] + delta);
              if (this.scaleSnap) v = Math.max(0.05, Math.round(v / this.scaleSnap) * this.scaleSnap);
              this.object.scale[activeAxis] = v;
            }
            this.position.copy(this.object.getWorldPosition(new THREE.Vector3()));
            this._emit('objectChange', {});
          });

          window.addEventListener('pointerup', () => {
            if (this.dragging) {
              this.dragging = false;
              activeAxis = null;
              this._emit('dragging-changed', { value: false });
            }
          });
        }
        addEventListener(type, fn) {
          (this._listeners[type] = this._listeners[type] || []).push(fn);
        }
        _emit(type, ev) {
          (this._listeners[type] || []).forEach(fn => fn(ev));
        }
        attach(obj) {
          this.object = obj;
          this.visible = true;
          this.position.copy(obj.getWorldPosition(new THREE.Vector3()));
        }
        detach() {
          this.object = null;
          this.visible = false;
        }
        setMode(m) { this.mode = m; }
        setSize(s) { this.scale.setScalar(s); }
        setTranslationSnap(v) { this.translationSnap = v; }
        setRotationSnap(v) { this.rotationSnap = v; }
        setScaleSnap(v) { this.scaleSnap = v; }
        updateMatrixWorld(force) {
          if (this.object && this.visible) {
            this.position.copy(this.object.getWorldPosition(new THREE.Vector3()));
          }
          super.updateMatrixWorld(force);
        }
      };
    }

    if (!THREE.GLTFExporter) {
      THREE.GLTFExporter = class {
        // BUGFIX: match the two real-world call shapes: parse(input, onDone, options)
        // (three r128 style) and parse(input, onDone, onError, options) (newer),
        // and honor options.binary instead of always emitting GLB.
        parse(input, onDone, onError, options) {
          if (onError !== undefined && (typeof onError === 'object' || typeof onError === 'function')) {
            if (typeof onError === 'object') { options = onError; onError = undefined; }
          }
          const opts = options || {};
          try {
            const gltf = {
              asset: { version: '2.0', generator: 'MESHFORGE 3D Exporter' },
              scene: 0,
              scenes: [{ nodes: [] }],
              nodes: [],
              meshes: [],
              materials: [],
              accessors: [],
              bufferViews: [],
              buffers: []
            };
            const binParts = [];
            let byteOffset = 0;

            const pad4 = (len) => (4 - (len % 4)) % 4;
            const pushBuf = (typedArr, target) => {
              const bytes = new Uint8Array(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
              const pad = pad4(bytes.byteLength);
              const bvIdx = gltf.bufferViews.length;
              gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.byteLength, target });
              binParts.push(bytes);
              if (pad > 0) binParts.push(new Uint8Array(pad));
              byteOffset += bytes.byteLength + pad;
              return bvIdx;
            };

            const addMaterial = (mat) => {
              const m = Array.isArray(mat) ? mat[0] : mat;
              const c = m.color || new THREE.Color(0x888888);
              const e = m.emissive || new THREE.Color(0x000000);
              const ei = m.emissiveIntensity ?? 0;
              const def = {
                name: m.name || 'Material_' + gltf.materials.length,
                pbrMetallicRoughness: {
                  baseColorFactor: [c.r, c.g, c.b, m.opacity ?? 1],
                  metallicFactor: m.metalness ?? 0.2,
                  roughnessFactor: m.roughness ?? 0.5
                }
              };
              if (ei > 0 && (e.r > 0 || e.g > 0 || e.b > 0)) {
                def.emissiveFactor = [Math.min(1, e.r * ei), Math.min(1, e.g * ei), Math.min(1, e.b * ei)];
              }
              if (m.transparent && (m.opacity ?? 1) < 1) def.alphaMode = 'BLEND';
              const idx = gltf.materials.length;
              gltf.materials.push(def);
              return idx;
            };

            const addNode = (obj) => {
              const nodeIdx = gltf.nodes.length;
              const node = { name: obj.name || 'Node' };
              if (obj.position.lengthSq() > 0) node.translation = [obj.position.x, obj.position.y, obj.position.z];
              if (obj.quaternion.x !== 0 || obj.quaternion.y !== 0 || obj.quaternion.z !== 0 || obj.quaternion.w !== 1) {
                node.rotation = [obj.quaternion.x, obj.quaternion.y, obj.quaternion.z, obj.quaternion.w];
              }
              if (obj.scale.x !== 1 || obj.scale.y !== 1 || obj.scale.z !== 1) node.scale = [obj.scale.x, obj.scale.y, obj.scale.z];
              gltf.nodes.push(node);

              if (obj.isMesh && obj.geometry) {
                const g = obj.geometry;
                const pos = g.getAttribute('position');
                if (pos) {
                  const posArr = new Float32Array(pos.array);
                  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
                  for (let i = 0; i < posArr.length; i += 3) {
                    for (let k = 0; k < 3; k++) {
                      min[k] = Math.min(min[k], posArr[i + k]);
                      max[k] = Math.max(max[k], posArr[i + k]);
                    }
                  }
                  const posBv = pushBuf(posArr, 34962);
                  const posAcc = gltf.accessors.length;
                  gltf.accessors.push({ bufferView: posBv, componentType: 5126, count: pos.count, type: 'VEC3', min, max });

                  const attrs = { POSITION: posAcc };
                  const norm = g.getAttribute('normal');
                  if (norm) {
                    const nBv = pushBuf(new Float32Array(norm.array), 34962);
                    const nAcc = gltf.accessors.length;
                    gltf.accessors.push({ bufferView: nBv, componentType: 5126, count: norm.count, type: 'VEC3' });
                    attrs.NORMAL = nAcc;
                  }
                  const uv = g.getAttribute('uv');
                  if (uv) {
                    const uBv = pushBuf(new Float32Array(uv.array), 34962);
                    const uAcc = gltf.accessors.length;
                    gltf.accessors.push({ bufferView: uBv, componentType: 5126, count: uv.count, type: 'VEC2' });
                    attrs.TEXCOORD_0 = uAcc;
                  }

                  const primitives = [];
                  const matsArr = Array.isArray(obj.material) ? obj.material : [obj.material];
                  const matIndices = matsArr.map(m => addMaterial(m));
                  const index = g.getIndex();

                  if (Array.isArray(obj.material) && g.groups && g.groups.length > 0 && !index) {
                    g.groups.forEach(grp => {
                      const use32 = (grp.start + grp.count) > 65535;
                      const idxArr = use32 ? new Uint32Array(grp.count) : new Uint16Array(grp.count);
                      for (let k = 0; k < grp.count; k++) idxArr[k] = grp.start + k;
                      const idxBv = pushBuf(idxArr, 34963);
                      const idxAcc = gltf.accessors.length;
                      gltf.accessors.push({ bufferView: idxBv, componentType: use32 ? 5125 : 5123, count: grp.count, type: 'SCALAR' });
                      primitives.push({ attributes: attrs, indices: idxAcc, material: matIndices[grp.materialIndex] ?? matIndices[0] });
                    });
                  } else {
                    const prim = { attributes: attrs, material: matIndices[0] };
                    if (index) {
                      const use32 = pos.count > 65535;
                      const idxArr = use32 ? new Uint32Array(index.array) : new Uint16Array(index.array);
                      const idxBv = pushBuf(idxArr, 34963);
                      const idxAcc = gltf.accessors.length;
                      gltf.accessors.push({ bufferView: idxBv, componentType: use32 ? 5125 : 5123, count: index.count, type: 'SCALAR' });
                      prim.indices = idxAcc;
                    }
                    primitives.push(prim);
                  }

                  const meshIdx = gltf.meshes.length;
                  gltf.meshes.push({ name: obj.name || 'Mesh', primitives });
                  node.mesh = meshIdx;
                }
              }

              if (obj.children && obj.children.length > 0) {
                node.children = obj.children.map(c => addNode(c));
              }
              return nodeIdx;
            };

            const rootIdx = addNode(input);
            gltf.scenes[0].nodes.push(rootIdx);
            gltf.buffers.push({ byteLength: byteOffset });

            const jsonBytesRawAll = new TextEncoder();
            let binBase64 = '';
            if (opts.binary === false) {
              // Emit standalone .gltf JSON with the binary chunk embedded as a data URI.
              const binAll = new Uint8Array(byteOffset);
              let bo = 0;
              for (const part of binParts) { binAll.set(part, bo); bo += part.byteLength; }
              let binStr = '';
              const CHUNK = 0x8000;
              for (let i = 0; i < binAll.length; i += CHUNK) {
                binStr += String.fromCharCode.apply(null, binAll.subarray(i, i + CHUNK));
              }
              binBase64 = btoa(binStr);
              gltf.buffers = [{ byteLength: byteOffset, uri: 'data:application/octet-stream;base64,' + binBase64 }];
              const jsonText = JSON.stringify(gltf, null, opts.prettyPrint ? 2 : 0);
              onDone(jsonText);
              return;
            }

            const jsonStr2 = JSON.stringify(gltf);
            const jsonBytesRaw = jsonBytesRawAll.encode(jsonStr2);
            const jsonPad = pad4(jsonBytesRaw.length);
            const jsonLen = jsonBytesRaw.length + jsonPad;

            const totalLen = 12 + 8 + jsonLen + 8 + byteOffset;
            const out = new ArrayBuffer(totalLen);
            const dv = new DataView(out);
            const u8 = new Uint8Array(out);

            dv.setUint32(0, 0x46546C67, true);
            dv.setUint32(4, 2, true);
            dv.setUint32(8, totalLen, true);

            dv.setUint32(12, jsonLen, true);
            dv.setUint32(16, 0x4E4F534A, true);
            u8.set(jsonBytesRaw, 20);
            for (let i = 0; i < jsonPad; i++) u8[20 + jsonBytesRaw.length + i] = 0x20;

            const binHeaderOffset = 20 + jsonLen;
            dv.setUint32(binHeaderOffset, byteOffset, true);
            dv.setUint32(binHeaderOffset + 4, 0x004E4942, true);
            let cursor = binHeaderOffset + 8;
            for (const part of binParts) {
              u8.set(part, cursor);
              cursor += part.byteLength;
            }
            onDone(out);
          } catch (err) {
            if (onError) onError(err);
          }
        }
      };
    }

    if (!THREE.BufferGeometryUtils) {
      THREE.BufferGeometryUtils = {
        mergeBufferGeometries(geoms, useGroups = false) {
          const nonIndexed = geoms.map(g => g.index ? g.toNonIndexed() : g);
          let totalVerts = 0;
          nonIndexed.forEach(g => { totalVerts += g.getAttribute('position').count; });
          const pos = new Float32Array(totalVerts * 3);
          const norm = new Float32Array(totalVerts * 3);
          const uv = new Float32Array(totalVerts * 2);
          const merged = new THREE.BufferGeometry();
          let offset = 0;
          nonIndexed.forEach((g, idx) => {
            const p = g.getAttribute('position');
            const n = g.getAttribute('normal');
            const u = g.getAttribute('uv');
            pos.set(p.array, offset * 3);
            if (n) norm.set(n.array, offset * 3);
            if (u) uv.set(u.array, offset * 2);
            if (useGroups) merged.addGroup(offset, p.count, idx);
            offset += p.count;
          });
          merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
          merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          return merged;
        }
      };
    }
  })();
