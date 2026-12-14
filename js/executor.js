/* ==============================================================
 * MESHFORGE 3D - Section 6 - Sandboxed model-code executor (Web Worker)
 * Errors are validated & reported with method name, argument and line.
 * ============================================================== */
'use strict';

const WORKER_SCRIPT = `
  'use strict';
  var forbidden = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB'];
  for (var fi = 0; fi < forbidden.length; fi++) {
    try { Object.defineProperty(self, forbidden[fi], { value: undefined, writable: false }); } catch (e) {}
  }

  self.onmessage = function (e) {
    var code = e.data.code || '';
    var ops = [];
    var MAX_OPS = 1000;

    function pushOp(op) {
      if (ops.length >= MAX_OPS) {
        throw new Error('OP_LIMIT: the script produced more than ' + MAX_OPS + ' objects/operations. Use model.clone/mirror/radialArray instead of repeating parts.');
      }
      ops.push(op);
    }

    // ---- argument validation helpers (errors are method-accurate) ----
    function label(o) { return o && o.name ? '("' + o.name + '")' : '()'; }
    function bad(msg) { throw new Error(msg); }
    function num(v) { return typeof v === 'number' && isFinite(v); }
    function reqNum(opts, key, method, lname, min, max) {
      var v = opts[key];
      if (v === undefined || v === null || v === '') bad(method + lname + ': missing required option "' + key + '" (a number).');
      var n = Number(v);
      if (!isFinite(n)) bad(method + lname + ': "' + key + '" must be a number, got ' + JSON.stringify(v) + '.');
      if (min !== undefined && n < min) bad(method + lname + ': "' + key + '" = ' + n + ' is too small (minimum ' + min + ').');
      if (max !== undefined && n > max) bad(method + lname + ': "' + key + '" = ' + n + ' is too large (maximum ' + max + ').');
      return n;
    }
    function reqVec3(opts, key, method, lname) {
      var v = opts[key];
      if (!Array.isArray(v) || v.length < 3 || !num(Number(v[0])) || !num(Number(v[1])) || !num(Number(v[2])))
        bad(method + lname + ': "' + key + '" must be an array of 3 numbers like [x, y, z], got ' + JSON.stringify(v) + '.');
      return v.map(Number);
    }
    function reqPoints(opts, key, method, lname, minLen, dims) {
      var v = opts[key];
      if (!Array.isArray(v) || v.length < minLen)
        bad(method + lname + ': "' + key + '" must be an array of at least ' + minLen + ' points like [[x,y],...], got ' + JSON.stringify(v) + '.');
      for (var i = 0; i < v.length; i++) {
        if (!Array.isArray(v[i]) || v[i].length < dims)
          bad(method + lname + ': "' + key + '" point #' + i + ' must have ' + dims + ' numbers, got ' + JSON.stringify(v[i]) + '.');
      }
      return v;
    }
    function optVec3(opts, key, method, lname) {
      if (opts[key] === undefined) return;
      var v = opts[key];
      if (!Array.isArray(v) || v.length < 3 || !num(Number(v[0])) || !num(Number(v[1])) || !num(Number(v[2])))
        bad(method + lname + ': "' + key + '" must be [x, y, z] numbers, got ' + JSON.stringify(v) + '.');
    }
    function optName(opts, method) {
      if (opts.name !== undefined && typeof opts.name !== 'string')
        bad(method + '(): "name" must be a string, got ' + JSON.stringify(opts.name) + '.');
    }

    var NAMED_COLORS = ['gold','silver','platinum','crimson','ruby','emerald','jade','sapphire','royal','ocean','sky','teal','mint','lime','forest','olive','moss','peridot','lavender','violet','magenta','rose','coral','salmon','amber','mustard','orange','rust','brick','wine','tan','sand','khaki','beige','ivory','cream','snow','white','gray','grey','slate','stone','steel','charcoal','coal','obsidian','onyx','black','graphite','pewter','copper','bronze','brass','denim','navy','indigo','neon','cyan','glass'];
    var TEX_NAMES = ['none','brushed','leather','wood','checker','metal','diamondplate','carbon','rust','circuit','stone','brick','sand','snow','fabric','scales','ice','marble','chainlink','tile','dirt','honeycomb','rubber','paper'];
    function checkMat(opts, method, lname) {
      var m = opts.material || opts;
      var c = opts.color !== undefined ? opts.color : m.color;
      if (typeof c === 'string' && c[0] !== '#' && !/^0x/i.test(c)) {
        if (NAMED_COLORS.indexOf(c.toLowerCase()) === -1)
          bad(method + lname + ': unknown color name "' + c + '". Use "#RRGGBB" or a named color (' + NAMED_COLORS.slice(0, 12).join(', ') + ', ...).');
      }
      var t = m.texture !== undefined ? m.texture : opts.texture;
      if (typeof t === 'string' && TEX_NAMES.indexOf(t.toLowerCase()) === -1)
        bad(method + lname + ': unknown texture "' + t + '". Available: ' + TEX_NAMES.join(', ') + '.');
      if (m.metallic !== undefined && (isNaN(Number(m.metallic)) || Number(m.metallic) < 0 || Number(m.metallic) > 1))
        bad(method + lname + ': "metallic" must be 0..1, got ' + JSON.stringify(m.metallic) + '.');
      if (m.roughness !== undefined && (isNaN(Number(m.roughness)) || Number(m.roughness) < 0 || Number(m.roughness) > 1))
        bad(method + lname + ': "roughness" must be 0..1, got ' + JSON.stringify(m.roughness) + '.');
      if (m.opacity !== undefined && (isNaN(Number(m.opacity)) || Number(m.opacity) <= 0 || Number(m.opacity) > 1))
        bad(method + lname + ': "opacity" must be 0..1, got ' + JSON.stringify(m.opacity) + '.');
    }

    function meshMethod(name, geomType, validator) {
      return function (opts) {
        if (opts === undefined || opts === null) opts = {};
        if (typeof opts !== 'object') bad('model.' + name + ': expected an options object like { name: "...", ... }, got ' + JSON.stringify(opts) + '.');
        optName(opts, name);
        optVec3(opts, 'position', name, '("' + (opts.name || geomType) + '")');
        optVec3(opts, 'rotation', name, '("' + (opts.name || geomType) + '")');
        optVec3(opts, 'scale', name, '("' + (opts.name || geomType) + '")');
        if (validator) validator(opts, 'model.' + name, '("' + (opts.name || geomType) + '")');
        checkMat(opts, name, '("' + (opts.name || geomType) + '")');
        pushOp({ cmd: 'mesh', geomType: geomType, opts: opts });
      };
    }

    var model = {
      clear: function () { pushOp({ cmd: 'clear' }); },
      createGroup: function (nameOrOpts, parent) {
        var opts = typeof nameOrOpts === 'string' ? { name: nameOrOpts, parent: parent } : (nameOrOpts || {});
        if (!opts.name || typeof opts.name !== 'string' || !opts.name.trim())
          bad('model.createGroup(): needs a name, e.g. model.createGroup("Hull").');
        pushOp({ cmd: 'group', opts: opts });
        return opts.name;
      },
      createBox: meshMethod('createBox', 'box', function (o, m, l) {
        if (Array.isArray(o.size)) reqVec3(o, 'size', m, l);
        else if (o.width === undefined || o.height === undefined || o.depth === undefined)
          bad(m + l + ': missing "size" — pass size: [width, height, depth] like [2, 1, 3].');
      }),
      createWedge: meshMethod('createWedge', 'wedge', function (o, m, l) {
        if (Array.isArray(o.size)) reqVec3(o, 'size', m, l);
        else bad(m + l + ': missing "size" — pass size: [width, height, depth].');
      }),
      createSphere: meshMethod('createSphere', 'sphere', function (o, m, l) { reqNum(o, 'radius', m, l, 0.001, 500); }),
      createCapsule: meshMethod('createCapsule', 'capsule', function (o, m, l) {
        reqNum(o, 'radius', m, l, 0.001, 500);
        if (o.length === undefined && o.height === undefined) bad(m + l + ': missing "length" (the straight middle section length).');
      }),
      createCylinder: meshMethod('createCylinder', 'cylinder', function (o, m, l) {
        if (o.radius === undefined && o.radiusTop === undefined) bad(m + l + ': missing "radius" (or radiusTop/radiusBottom).');
      }),
      createCone: meshMethod('createCone', 'cone', function (o, m, l) { reqNum(o, 'radius', m, l, 0.001, 500); }),
      createTorus: meshMethod('createTorus', 'torus', function (o, m, l) { reqNum(o, 'radius', m, l, 0.001, 500); }),
      createRing: meshMethod('createRing', 'ring', function (o, m, l) { reqNum(o, 'innerRadius', m, l); reqNum(o, 'outerRadius', m, l); }),
      createIcosahedron: meshMethod('createIcosahedron', 'icosahedron'),
      createOctahedron: meshMethod('createOctahedron', 'octahedron'),
      createPlane: meshMethod('createPlane', 'plane'),
      createTube: meshMethod('createTube', 'tube', function (o, m, l) { reqPoints(o, 'points', m, l, 2, 3); }),
      createExtrude: meshMethod('createExtrude', 'extrude', function (o, m, l) { reqPoints(o, 'points', m, l, 3, 2); }),
      createLathe: meshMethod('createLathe', 'lathe', function (o, m, l) { reqPoints(o, 'points', m, l, 2, 2); }),
      createBufferGeometry: meshMethod('createBufferGeometry', 'buffer', function (o, m, l) {
        if (!Array.isArray(o.vertices) || o.vertices.length < 9 || o.vertices.length % 3 !== 0)
          bad(m + l + ': "vertices" must be a flat array of xyz numbers (multiple of 3, at least 3 points).');
      }),
      clone: function (target, opts) {
        if (typeof target !== 'string' || !target) bad('model.clone(): first argument must be the NAME string of an existing object, got ' + JSON.stringify(target) + '.');
        pushOp({ cmd: 'clone', target: target, opts: opts || {} });
      },
      mirror: function (target, opts) {
        if (typeof target !== 'string' || !target) bad('model.mirror(): first argument must be the NAME string of an existing object, got ' + JSON.stringify(target) + '.');
        var ax = (opts && opts.axis || 'x').toLowerCase();
        if (['x', 'y', 'z'].indexOf(ax) === -1) bad('model.mirror("' + target + '"): axis must be "x", "y" or "z", got ' + JSON.stringify(opts.axis) + '.');
        pushOp({ cmd: 'mirror', target: target, opts: opts || {} });
      },
      boolean: function (opts) {
        opts = opts || {};
        if (['subtract', 'union', 'intersect'].indexOf(opts.op) === -1)
          bad('model.boolean(): "op" must be "subtract", "union" or "intersect", got ' + JSON.stringify(opts.op) + '.');
        if (!opts.target || !opts.tool) bad('model.boolean(): needs both target: "NameA" and tool: "NameB".');
        pushOp({ cmd: 'boolean', opts: opts });
      },
      setTransform: function (target, opts) {
        if (typeof target !== 'string' || !target) bad('model.setTransform(): first argument must be an object NAME string.');
        opts = opts || {};
        optVec3(opts, 'position', 'setTransform', '("' + target + '")');
        optVec3(opts, 'rotation', 'setTransform', '("' + target + '")');
        optVec3(opts, 'scale', 'setTransform', '("' + target + '")');
        pushOp({ cmd: 'transform', target: target, opts: opts });
      },
      setMaterial: function (target, opts) {
        if (typeof target !== 'string' || !target) bad('model.setMaterial(): first argument must be an object NAME string.');
        checkMat(opts || {}, 'setMaterial', '("' + target + '")');
        pushOp({ cmd: 'material', target: target, opts: opts || {} });
      },
      animate: function (target, opts) {
        if (typeof target !== 'string' || !target) bad('model.animate(): first argument must be an object NAME string, e.g. model.animate("Rotor", { mode: "spin" }).');
        opts = opts || {};
        var modes = ['spin', 'bob', 'pulse', 'swing', 'orbit'];
        if (!Array.isArray(opts.keyframes) && modes.indexOf(opts.mode) === -1)
          bad('model.animate("' + target + '"): "mode" must be ' + modes.join('|') + ' or pass keyframes: [{time, position?, rotation?, scale?}]. Got ' + JSON.stringify(opts.mode) + '.');
        if (Array.isArray(opts.keyframes)) {
          for (var i = 0; i < opts.keyframes.length; i++) {
            var k = opts.keyframes[i];
            if (!k || !num(Number(k.time))) bad('model.animate("' + target + '"): keyframe #' + i + ' needs a numeric "time".');
          }
          if (opts.keyframes.length < 2) bad('model.animate("' + target + '"): keyframes need at least 2 entries.');
        }
        pushOp({ cmd: 'animate', target: target, opts: opts });
      },
      radialArray: function (cfg, cb) {
        if (typeof cb !== 'function') bad('model.radialArray(cfg, callback): second argument must be a function.');
        var count = Math.max(1, Math.min(120, Math.round(Number(cfg && cfg.count) || 6)));
        var radius = Number((cfg && cfg.radius !== undefined) ? cfg.radius : 1);
        if (!isFinite(radius)) bad('model.radialArray(): "radius" must be a number.');
        var center = Array.isArray(cfg.center) ? cfg.center : [0, 0, 0];
        var axis = (cfg && cfg.axis) || 'y';
        for (var i = 0; i < count; i++) {
          var ang = (i / count) * Math.PI * 2;
          var deg = (i / count) * 360;
          var pos;
          if (axis === 'x') pos = [center[0], center[1] + Math.cos(ang) * radius, center[2] + Math.sin(ang) * radius];
          else if (axis === 'z') pos = [center[0] + Math.cos(ang) * radius, center[1] + Math.sin(ang) * radius, center[2]];
          else pos = [center[0] + Math.cos(ang) * radius, center[1], center[2] + Math.sin(ang) * radius];
          cb(i, deg, pos);
        }
      }
    };

    try {
      var fn = new Function('model', '"use strict";\\n' + code);
      fn(model);
      self.postMessage({ ok: true, ops: ops });
    } catch (err) {
      self.postMessage({
        ok: false,
        error: err && err.message ? err.message : String(err),
        name: err && err.name ? err.name : '',
        stack: err && err.stack ? String(err.stack) : ''
      });
    }
  };
`;

/* Turn raw worker errors into straightforward, actionable messages. */
function humanizeScriptError(data) {
  let msg = data.error || 'Unknown error';
  // extract user-code line number from the worker stack. new Function body =
  // '"use strict";\n' + code, so stack line N maps to code line N-1+1 = N-1+0? The
  // body's first line is the "use strict" directive, so code line = N - 1.
  // V8 reports the new Function body with a +3 line offset (wrapper + directive),
  // so user-code line = stack line - 3.
  let line = null;
  const stack = data.stack || '';
  const m = stack.match(/<anonymous>:(\d+):(\d+)/);
  if (m) line = Math.max(1, Number(m[1]) - 3);

  if (/^OP_LIMIT:/.test(msg)) return { text: msg.replace('OP_LIMIT: ', ''), hint: null, line: null };

  if (data.name === 'ReferenceError') {
    const v = (msg.match(/(\S+) is not defined/) || [])[1];
    return {
      text: `Unknown name ${v ? '"' + v + '"' : ''} — model scripts have no THREE/document/window. Did you mean a string object name like model.clone("MyPart", ...), or a variable you forgot to declare with const?`,
      hint: msg, line
    };
  }
  if (data.name === 'SyntaxError') {
    return { text: 'Syntax error in your script: ' + msg.replace(/invalid or unexpected token/i, 'invalid or unexpected token (check quotes, brackets, stray characters)').slice(0, 200), hint: null, line };
  }
  if (data.name === 'TypeError') {
    const hint = /is not a function/.test(msg)
      ? 'The model API methods are model.createBox, model.createSphere, ... (check spelling & capitalization).'
      : 'Check that every argument matches the API docs (press the Docs button).';
    return { text: msg, hint, line };
  }
  if (/RangeError|Maximum call stack/.test(msg)) return { text: 'Recursion/size limit hit — ' + msg, hint: null, line };
  return { text: msg, hint: null, line };
}

function executeModelCode(code, replaceScene = true) {
  if (!code.trim()) {
    logConsole('No code to execute — paste a model script first (see the Docs button).', 'warn');
    return;
  }

  const runWithOps = (ops) => {
    if (replaceScene) {
      clearModelRoot();
      state.animations = []; // keyframes of cleared objects must not linger
      state.animTime = 0;
      state.animPlaying = false;
    }
    const nameToObj = {};
    modelRoot.traverse(o => { if (o !== modelRoot && o.name) nameToObj[o.name] = o; });

    let createdCount = 0;
    const missingTargets = [];

    const requireObj = (target, method) => {
      const obj = nameToObj[target];
      if (!obj) missingTargets.push(`${method}("${target}"): no object named "${target}" exists yet — check the spelling or create it BEFORE this call.`);
      return obj;
    };

    for (const op of ops) {
      if (op.cmd === 'clear') {
        clearModelRoot();
        for (const k of Object.keys(nameToObj)) delete nameToObj[k];
      } else if (op.cmd === 'group') {
        const opts = op.opts || {};
        const grp = new THREE.Group();
        applyObjectMetadata(grp, {
          name: opts.name || 'Group',
          kind: 'group',
          position: opts.position,
          rotation: opts.rotation,
          scale: opts.scale,
          visible: opts.visible
        });
        const parentObj = (opts.parent && nameToObj[opts.parent]) ? nameToObj[opts.parent] : modelRoot;
        if (opts.parent && !nameToObj[opts.parent]) missingTargets.push(`createGroup("${opts.name}"): parent "${opts.parent}" does not exist — create the group first. Placed at scene root.`);
        parentObj.add(grp);
        nameToObj[grp.name] = grp;
        createdCount++;
      } else if (op.cmd === 'mesh') {
        const opts = op.opts || {};
        const geom = buildGeometryFromSpec(op.geomType, opts);
        const matSpec = Object.assign({}, opts.material || {});
        ['color','metallic','metalness','roughness','opacity','transparent','emissive','emissiveIntensity','flatShading','doubleSide','texture'].forEach(k => {
          if (opts[k] !== undefined && matSpec[k] === undefined) matSpec[k] = opts[k];
        });
        if (op.geomType === 'plane' || op.geomType === 'ring') matSpec.doubleSide = true;
        const mat = createMaterialFromSpec(matSpec);
        const mesh = new THREE.Mesh(geom, mat);
        applyObjectMetadata(mesh, {
          name: opts.name || (op.geomType.charAt(0).toUpperCase() + op.geomType.slice(1)),
          kind: 'mesh',
          geomType: op.geomType,
          geomParams: opts,
          position: opts.position,
          rotation: opts.rotation,
          scale: opts.scale,
          visible: opts.visible
        });
        const parentObj = (opts.parent && nameToObj[opts.parent]) ? nameToObj[opts.parent] : modelRoot;
        if (opts.parent && !nameToObj[opts.parent]) missingTargets.push(`${op.geomType}("${opts.name}"): parent "${opts.parent}" does not exist — create the group first. Placed at scene root.`);
        parentObj.add(mesh);
        nameToObj[mesh.name] = mesh;
        createdCount++;
      } else if (op.cmd === 'transform') {
        const t = requireObj(op.target, 'model.setTransform');
        if (t) applyObjectMetadata(t, op.opts || {});
      } else if (op.cmd === 'material') {
        const t = requireObj(op.target, 'model.setMaterial');
        if (t && t.isMesh) {
          const oldM = t.material;
          const mergedSpec = Object.assign({
            color: '#' + oldM.color.getHexString(),
            metallic: oldM.metalness,
            roughness: oldM.roughness,
            opacity: oldM.opacity,
            transparent: oldM.transparent,
            emissive: '#' + oldM.emissive.getHexString(),
            emissiveIntensity: oldM.emissiveIntensity,
            texture: oldM.userData.textureType || 'none',
            doubleSide: oldM.side === THREE.DoubleSide
          }, op.opts || {});
          oldM.dispose();
          t.material = createMaterialFromSpec(mergedSpec);
        }
      } else if (op.cmd === 'clone') {
        const src = requireObj(op.target, 'model.clone');
        if (src) {
          const opts = op.opts || {};
          const data = serializeNode(src);
          const reassign = (n) => { n.id = genId(); if (n.children) n.children.forEach(reassign); };
          reassign(data);
          if (opts.name) data.name = opts.name;
          else data.name = (src.name || 'Object') + '_Clone';
          if (opts.color && data.material) data.material.color = resolveColor(opts.color);
          if (opts.material && data.material) Object.assign(data.material, opts.material);
          const parentObj = (opts.parent && nameToObj[opts.parent]) ? nameToObj[opts.parent] : (src.parent || modelRoot);
          const cloned = deserializeNode(data, parentObj);
          applyObjectMetadata(cloned, { position: opts.position, rotation: opts.rotation, scale: opts.scale });
          nameToObj[cloned.name] = cloned;
          createdCount++;
        }
      } else if (op.cmd === 'mirror') {
        const src = requireObj(op.target, 'model.mirror');
        if (src) {
          const opts = op.opts || {};
          const axis = (opts.axis || 'x').toLowerCase();
          const data = serializeNode(src);
          const reassign = (n) => { n.id = genId(); if (n.children) n.children.forEach(reassign); };
          reassign(data);
          data.name = opts.name || ((src.name || 'Object') + '_Mirror');
          if (axis === 'x') { data.position[0] = -data.position[0]; data.rotation[1] = -data.rotation[1]; data.rotation[2] = -data.rotation[2]; }
          else if (axis === 'y') { data.position[1] = -data.position[1]; data.rotation[0] = -data.rotation[0]; data.rotation[2] = -data.rotation[2]; }
          else if (axis === 'z') { data.position[2] = -data.position[2]; data.rotation[0] = -data.rotation[0]; data.rotation[1] = -data.rotation[1]; }
          const parentObj = (opts.parent && nameToObj[opts.parent]) ? nameToObj[opts.parent] : (src.parent || modelRoot);
          const mirrored = deserializeNode(data, parentObj);
          nameToObj[mirrored.name] = mirrored;
          createdCount++;
        }
      } else if (op.cmd === 'boolean') {
        const opts = op.opts || {};
        const targetObj = requireObj(opts.target, 'model.boolean target');
        const toolObj = requireObj(opts.tool, 'model.boolean tool');
        if (targetObj && toolObj && targetObj.isMesh && toolObj.isMesh) {
          const res = performCSGOnMeshes(targetObj, toolObj, opts.op || 'subtract', opts.name || opts.target, opts.removeTool !== false);
          if (opts.removeTool !== false) delete nameToObj[opts.tool];
          nameToObj[res.name] = res;
          createdCount++;
        }
      } else if (op.cmd === 'animate') {
        const t = requireObj(op.target, 'model.animate');
        if (t) buildProceduralKeyframes(t, op.opts || {});
      }
    }

    state.selectedIds = [];
    syncGizmoSelection();
    commitHistory('Run Model Code');
    refreshAllUI();
    frameObject(modelRoot);
    if (missingTargets.length > 0) {
      missingTargets.slice(0, 6).forEach(mt => logConsole('⚠ ' + mt, 'warn'));
      if (missingTargets.length > 6) logConsole(`⚠ ...and ${missingTargets.length - 6} more name issues.`, 'warn');
    }
    const animCount = state.animations.length;
    logConsole(`Executed successfully: ${createdCount} object(s) generated` + (animCount ? `, ${animCount} keyframes` : '') + (missingTargets.length ? ` — ${missingTargets.length} name warning(s) above` : '.'), missingTargets.length ? 'warn' : 'success');
    showToast(`Generated ${createdCount} objects${missingTargets.length ? ' (with warnings)' : ''}`, missingTargets.length ? 'warn' : 'success');
  };

  // Sandboxed Web Worker with a hard timeout (guards infinite loops).
  const EXEC_TIMEOUT_MS = (window.MESHFORGE_CFG && Number(window.MESHFORGE_CFG.workerTimeoutMs)) || 6000;
  try {
    const blob = new Blob([WORKER_SCRIPT], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        worker.terminate();
        URL.revokeObjectURL(workerUrl);
        logConsole('Execution timed out after ' + (EXEC_TIMEOUT_MS / 1000).toFixed(1) + 's — this usually means an infinite loop (a while/for that never ends).', 'error');
        showToast('Code execution timed out', 'error');
      }
    }, EXEC_TIMEOUT_MS);

    worker.onmessage = (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
      if (e.data.ok) {
        runWithOps(e.data.ops);
      } else {
        const h = humanizeScriptError(e.data);
        const prefix = h.line ? 'Line ' + h.line + ' — ' : '';
        logConsole('✗ ' + prefix + h.text, 'error');
        if (h.hint) logConsole('  ↳ ' + h.hint, 'info');
        showToast(h.line ? 'Error on line ' + h.line : 'Script error — check console', 'error');
      }
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(workerUrl);
      logConsole('Worker Error: ' + (err.message || 'Execution failed before your script could run.'), 'error');
    };

    worker.postMessage({ code });
  } catch (workerErr) {
    logConsole('Sandbox Worker unavailable: ' + workerErr.message + ' — the file:// protocol blocks workers; run the app from a local web server.', 'error');
  }
}
