/* ==============================================================
 * MESHFORGE 3D - Section 5B - CSG boolean engine (BSP) & UV projection
 * ============================================================== */
'use strict';

/* =========================================================================
   5B. CSG BOOLEAN ENGINE (BSP) & UV PROJECTION
   ========================================================================= */
const CSG = (() => {
  const EPS = 1e-5;
  class Vector extends THREE.Vector3 {}
  class Vertex {
    constructor(pos, normal, uv) {
      this.pos = pos.clone();
      this.normal = normal ? normal.clone() : new THREE.Vector3(0, 1, 0);
      this.uv = uv ? uv.clone() : new THREE.Vector2(0, 0);
    }
    clone() { return new Vertex(this.pos, this.normal, this.uv); }
    flip() { this.normal.negate(); }
    interpolate(other, t) {
      return new Vertex(
        this.pos.clone().lerp(other.pos, t),
        this.normal.clone().lerp(other.normal, t).normalize(),
        this.uv.clone().lerp(other.uv, t)
      );
    }
  }
  class Plane {
    constructor(normal, w) { this.normal = normal; this.w = w; }
    static fromPoints(a, b, c) {
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      return new Plane(n, n.dot(a));
    }
    clone() { return new Plane(this.normal.clone(), this.w); }
    flip() { this.normal.negate(); this.w = -this.w; }
    splitPolygon(polygon, coplanarFront, coplanarBack, front, back) {
      const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;
      let polygonType = 0;
      const types = [];
      for (let i = 0; i < polygon.vertices.length; i++) {
        const t = this.normal.dot(polygon.vertices[i].pos) - this.w;
        const type = (t < -EPS) ? BACK : (t > EPS) ? FRONT : COPLANAR;
        polygonType |= type;
        types.push(type);
      }
      if (polygonType === COPLANAR) {
        (this.normal.dot(polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon);
      } else if (polygonType === FRONT) {
        front.push(polygon);
      } else if (polygonType === BACK) {
        back.push(polygon);
      } else {
        const f = [], b = [];
        for (let i = 0; i < polygon.vertices.length; i++) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i], tj = types[j];
          const vi = polygon.vertices[i], vj = polygon.vertices[j];
          if (ti !== BACK) f.push(vi);
          if (ti !== FRONT) b.push(ti !== BACK ? vi.clone() : vi);
          if ((ti | tj) === SPANNING) {
            const t = (this.w - this.normal.dot(vi.pos)) / this.normal.dot(vj.pos.clone().sub(vi.pos));
            const v = vi.interpolate(vj, t);
            f.push(v);
            b.push(v.clone());
          }
        }
        if (f.length >= 3) front.push(new Polygon(f));
        if (b.length >= 3) back.push(new Polygon(b));
      }
    }
  }
  class Polygon {
    constructor(vertices) {
      this.vertices = vertices;
      this.plane = Plane.fromPoints(vertices[0].pos, vertices[1].pos, vertices[2].pos);
    }
    clone() { return new Polygon(this.vertices.map(v => v.clone())); }
    flip() { this.vertices.reverse().forEach(v => v.flip()); this.plane.flip(); }
  }
  class Node {
    constructor(polygons) {
      this.plane = null; this.front = null; this.back = null; this.polygons = [];
      if (polygons) this.build(polygons);
    }
    clone() {
      const n = new Node();
      n.plane = this.plane && this.plane.clone();
      n.front = this.front && this.front.clone();
      n.back = this.back && this.back.clone();
      n.polygons = this.polygons.map(p => p.clone());
      return n;
    }
    invert() {
      this.polygons.forEach(p => p.flip());
      if (this.plane) this.plane.flip();
      if (this.front) this.front.invert();
      if (this.back) this.back.invert();
      const tmp = this.front; this.front = this.back; this.back = tmp;
    }
    clipPolygons(polygons) {
      if (!this.plane) return polygons.slice();
      let front = [], back = [];
      for (const p of polygons) this.plane.splitPolygon(p, front, back, front, back);
      if (this.front) front = this.front.clipPolygons(front);
      back = this.back ? this.back.clipPolygons(back) : [];
      return front.concat(back);
    }
    clipTo(bsp) {
      this.polygons = bsp.clipPolygons(this.polygons);
      if (this.front) this.front.clipTo(bsp);
      if (this.back) this.back.clipTo(bsp);
    }
    allPolygons() {
      let polys = this.polygons.slice();
      if (this.front) polys = polys.concat(this.front.allPolygons());
      if (this.back) polys = polys.concat(this.back.allPolygons());
      return polys;
    }
    build(polygons) {
      if (!polygons.length) return;
      if (!this.plane) this.plane = polygons[0].plane.clone();
      const front = [], back = [];
      for (const p of polygons) {
        this.plane.splitPolygon(p, this.polygons, this.polygons, front, back);
      }
      if (front.length) { if (!this.front) this.front = new Node(); this.front.build(front); }
      if (back.length) { if (!this.back) this.back = new Node(); this.back.build(back); }
    }
  }
  function fromMesh(mesh) {
    mesh.updateMatrixWorld(true);
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const normalMat = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const polys = [];
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const verts = [];
      for (let k = 0; k < 3; k++) {
        const p = new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(mesh.matrixWorld);
        const n = new THREE.Vector3().fromBufferAttribute(norm, i + k).applyMatrix3(normalMat).normalize();
        const u = uv ? new THREE.Vector2().fromBufferAttribute(uv, i + k) : new THREE.Vector2(0, 0);
        verts.push(new Vertex(p, n, u));
      }
      if (verts[1].pos.clone().sub(verts[0].pos).cross(verts[2].pos.clone().sub(verts[0].pos)).lengthSq() > 1e-10) {
        polys.push(new Polygon(verts));
      }
    }
    return polys;
  }
  function toGeometry(polys) {
    const pos = [], norm = [], uv = [];
    for (const p of polys) {
      for (let i = 2; i < p.vertices.length; i++) {
        [p.vertices[0], p.vertices[i - 1], p.vertices[i]].forEach(v => {
          pos.push(v.pos.x, v.pos.y, v.pos.z);
          norm.push(v.normal.x, v.normal.y, v.normal.z);
          uv.push(v.uv.x, v.uv.y);
        });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }
  function run(meshA, meshB, op) {
    const a = new Node(fromMesh(meshA));
    const b = new Node(fromMesh(meshB));
    if (op === 'union') {
      a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.allPolygons());
    } else if (op === 'subtract') {
      a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert(); a.build(b.allPolygons()); a.invert();
    } else if (op === 'intersect') {
      a.invert(); b.clipTo(a); b.invert(); a.clipTo(b); b.clipTo(a); a.build(b.allPolygons()); a.invert();
    }
    return toGeometry(a.allPolygons());
  }
  return { run };
})();

function applyBoxUVs(geom) {
  const pos = geom.getAttribute('position');
  if (!pos) return;
  if (!geom.getAttribute('normal')) geom.computeVertexNormals();
  const norm = geom.getAttribute('normal');
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i)), ny = Math.abs(norm.getY(i)), nz = Math.abs(norm.getZ(i));
    if (nx >= ny && nx >= nz) { uvs[i * 2] = z; uvs[i * 2 + 1] = y; }
    else if (ny >= nx && ny >= nz) { uvs[i * 2] = x; uvs[i * 2 + 1] = z; }
    else { uvs[i * 2] = x; uvs[i * 2 + 1] = y; }
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function performCSGOnMeshes(meshA, meshB, op, resultName, removeSources = true) {
  const geom = CSG.run(meshA, meshB, op);
  const mat = meshA.material.clone();
  const outMesh = new THREE.Mesh(geom, mat);
  applyObjectMetadata(outMesh, {
    name: resultName || `${meshA.name}_${op}`,
    kind: 'mesh',
    geomType: 'buffer'
  });
  const parent = meshA.parent || modelRoot;
  parent.add(outMesh);
  if (removeSources) {
    if (meshA.parent) { meshA.parent.remove(meshA); disposeHierarchy(meshA); }
    if (meshB.parent) { meshB.parent.remove(meshB); disposeHierarchy(meshB); }
  }
  return outMesh;
}
