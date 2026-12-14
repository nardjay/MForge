/* ==============================================================
 * MESHFORGE 3D - Section 3 - Three.js viewport & studio environment
 * ============================================================== */
'use strict';

/* =========================================================================
   3. THREE.JS VIEWPORT & STUDIO ENVIRONMENT
   ========================================================================= */
const viewportWrap = document.getElementById('viewport-wrap');
const canvas = document.getElementById('viewport-canvas');

const isMobileDevice = window.innerWidth <= 960 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
// BUGFIX: alpha:true so the CSS viewport background themes (Dark Studio / Midnight /
// Slate / Sky) actually show through; previously the opaque canvas hid them entirely.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobileDevice, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileDevice ? 1.25 : 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isMobileDevice ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();

// Procedural Studio Environment Map for realistic PBR metal reflections
const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
const envScene = new THREE.Scene();
envScene.background = new THREE.Color(0x1f2633);
const envLight1 = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
envLight1.position.set(0, 10, 0);
envLight1.rotation.x = Math.PI / 2;
envScene.add(envLight1);
const envLight2 = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshBasicMaterial({ color: 0x93c5fd, side: THREE.DoubleSide }));
envLight2.position.set(10, 4, 6);
envLight2.lookAt(0, 0, 0);
envScene.add(envLight2);
const envLight3 = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide }));
envLight3.position.set(-10, 3, -6);
envLight3.lookAt(0, 0, 0);
envScene.add(envLight3);
const studioEnvMap = pmremGenerator.fromScene(envScene, 0.04).texture;
scene.environment = studioEnvMap;
pmremGenerator.dispose();

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
camera.position.set(4.6, 3.6, 5.8);

const orbit = new THREE.OrbitControls(camera, canvas);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.target.set(0, 1.5, 0);

const transformControls = new THREE.TransformControls(camera, canvas);
transformControls.setSize((window.innerWidth <= 960) ? 1.25 : 0.85);
scene.add(transformControls);

// Lighting
const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e2430, 0.9);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(6, 10, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(isMobileDevice ? 512 : 1024, isMobileDevice ? 512 : 1024);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 40;
const d = 8;
keyLight.shadow.camera.left = -d;
keyLight.shadow.camera.right = d;
keyLight.shadow.camera.top = d;
keyLight.shadow.camera.bottom = -d;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
rimLight.position.set(-6, 5, -7);
scene.add(rimLight);

// Helpers & Ground Shadow Catcher
let gridHelper = new THREE.GridHelper(24, 24, 0x3b4559, 0x222834);
scene.add(gridHelper);

const axesHelper = new THREE.AxesHelper(2.5);
axesHelper.position.y = 0.002;
scene.add(axesHelper);

const shadowPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 40),
  new THREE.ShadowMaterial({ opacity: 0.38 })
);
shadowPlane.rotation.x = -Math.PI / 2;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

// User Model Root
const modelRoot = new THREE.Group();
modelRoot.name = 'SceneRoot';
scene.add(modelRoot);
