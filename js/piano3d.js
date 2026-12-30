// A small 3D view of the chosen piano. Drag to turn it. The sounding key dips.
import * as THREE from '../vendor/three.module.min.js';
import { FIRST, LAST, isBlack } from './tuning.js';
import { DEFAULT_MODEL, isModel } from './models.js';
import { cleanLook } from './findpiano.js';

const WHITE = 0.0236;
const KEYS = 52;

const STYLES = {
  concert: { kind: 'grand', length: 2.72, width: 1.56, finish: 'ebony', lid: 0.72 },
  salon: { kind: 'grand', length: 1.88, width: 1.50, finish: 'walnut', lid: 0.64 },
  baby: { kind: 'grand', length: 1.52, width: 1.46, finish: 'ivory', lid: 0.55 },
  studio: { kind: 'upright', height: 1.31, depth: 0.64, finish: 'ebony' },
  console: { kind: 'upright', height: 1.09, depth: 0.58, finish: 'mahogany' },
  spinet: { kind: 'upright', height: 0.96, depth: 0.46, finish: 'oak' },
};

const FINISH = {
  ebony: { color: 0x2c2622, roughness: 0.22, metalness: 0.18, clearcoat: 1 },
  walnut: { color: 0x6a4328, roughness: 0.28, metalness: 0.08, clearcoat: 0.7 },
  ivory: { color: 0xf3efe6, roughness: 0.18, metalness: 0.04, clearcoat: 0.85 },
  mahogany: { color: 0x6e2e22, roughness: 0.34, metalness: 0.06, clearcoat: 0.45 },
  oak: { color: 0xb08958, roughness: 0.48, metalness: 0.02, clearcoat: 0.15 },
};

const mat = (opts) => new THREE.MeshPhysicalMaterial({ clearcoatRoughness: 0.25, ...opts });

function caseMaterial(finish) {
  return mat(FINISH[finish]);
}

function whiteIndex(midi) {
  let n = 0;
  for (let m = FIRST; m < midi; m++) if (!isBlack(m)) n++;
  return n;
}

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(rTop, rBot, h, material, x, y, z, seg = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

// Outline of a grand, keyboard toward +Z, straight side on the left.
function grandShape(length, width) {
  const hw = width / 2;
  const front = 0.34;
  const tail = front - length;
  const pts = [
    [-hw, front],
    [hw - 0.04, front],
    [hw, front - 0.18],
    [hw - 0.01, front - length * 0.28],
    [hw - 0.10, front - length * 0.48],
    [hw * 0.55, tail + length * 0.16],
    [0.02, tail],
    [-hw * 0.42, tail + length * 0.10],
    [-hw + 0.02, front - length * 0.42],
    [-hw, front - 0.16],
  ];
  // Shape Y is negated so that, after the extrude is laid flat, the keyboard side faces +Z.
  const curve = new THREE.SplineCurve(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const shape = new THREE.Shape(curve.getPoints(48));
  return shape;
}

function extruded(shape, depth, material) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 8 });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addKeyboard(group, keys, y, z) {
  const ivory = mat({ color: 0xf7f1e4, roughness: 0.35, metalness: 0.02, clearcoat: 0.2 });
  const ebony = mat({ color: 0x1a1714, roughness: 0.28, metalness: 0.08, clearcoat: 0.4 });
  const start = -((KEYS - 1) * WHITE) / 2;
  for (let m = FIRST; m <= LAST; m++) {
    const black = isBlack(m);
    const w = black ? 0.0132 : WHITE - 0.0012;
    const d = black ? 0.092 : 0.148;
    const h = black ? 0.016 : 0.016;
    const mesh = box(w, h, d, black ? ebony : ivory, 0, y + h / 2, z + (black ? -0.026 : 0));
    const wi = whiteIndex(m);
    mesh.position.x = black ? start + wi * WHITE - WHITE / 2 : start + wi * WHITE;
    mesh.userData.baseY = mesh.position.y;
    mesh.userData.black = black;
    keys.set(m, mesh);
    group.add(mesh);
  }
  const felt = box(KEYS * WHITE + 0.01, 0.006, 0.012, mat({ color: 0x8d2430, roughness: 0.9 }), 0, y + 0.01, z - 0.078);
  group.add(felt);
}

function addPedals(group, brass, y, z) {
  group.add(box(0.16, 0.012, 0.07, brass, 0, y, z));
  for (const x of [-0.045, 0, 0.045]) group.add(box(0.028, 0.008, 0.055, brass, x, y - 0.01, z + 0.01));
}

function buildGrand(style, keys) {
  const root = new THREE.Group();
  const wood = caseMaterial(style.finish);
  const dark = mat({ color: 0x0c0b0a, roughness: 0.4, metalness: 0.1 });
  const spruce = mat({ color: 0xc4a06a, roughness: 0.7, metalness: 0 });
  const brass = mat({ color: 0xc6a15a, roughness: 0.3, metalness: 0.8, clearcoat: 0.4 });
  const rimH = 0.30;
  const floor = 0.62;

  const rim = extruded(grandShape(style.length, style.width), rimH, wood);
  rim.position.y = floor;
  root.add(rim);

  // Open the top so the soundboard and a few strings read as the inside of the piano.
  const board = extruded(grandShape(style.length - 0.16, style.width - 0.16), 0.012, spruce);
  board.position.y = floor + rimH - 0.01;
  root.add(board);

  const strings = new THREE.Group();
  const steel = mat({ color: 0xd5d0c6, roughness: 0.25, metalness: 0.7 });
  const copper = mat({ color: 0xb87333, roughness: 0.35, metalness: 0.65 });
  for (let i = 0; i < 28; i++) {
    const t = i / 27;
    const x = -0.52 + t * 1.05;
    const len = style.length * (0.72 - t * 0.38);
    const s = box(0.003, 0.003, len, i < 10 ? copper : steel, x, floor + rimH + 0.02, 0.05 - len / 2);
    strings.add(s);
  }
  root.add(strings);

  const hinge = new THREE.Group();
  hinge.position.set(-style.width / 2, floor + rimH - 0.01, 0);
  const lid = extruded(grandShape(style.length - 0.02, style.width - 0.02), 0.018, wood);
  lid.position.set(style.width / 2, 0, 0);
  hinge.add(lid);
  hinge.rotation.z = style.lid;
  root.add(hinge);

  const prop = cylinder(0.008, 0.008, style.width * 0.42, brass, style.width / 2 - 0.12, floor + rimH + 0.16, -style.length * 0.15, 8);
  prop.rotation.z = 0.5;
  root.add(prop);

  const cheekZ = 0.34;
  root.add(box(0.07, 0.08, 0.22, wood, -KEYS * WHITE / 2 - 0.05, floor + 0.02, cheekZ));
  root.add(box(0.07, 0.08, 0.22, wood, KEYS * WHITE / 2 + 0.05, floor + 0.02, cheekZ));
  root.add(box(KEYS * WHITE + 0.16, 0.05, 0.20, wood, 0, floor - 0.03, cheekZ));
  addKeyboard(root, keys, floor + 0.01, cheekZ + 0.02);

  const desk = box(0.55, 0.012, 0.28, wood, 0, floor + rimH + 0.02, 0.22);
  desk.rotation.x = -0.35;
  root.add(desk);

  const legH = floor;
  for (const [x, z] of [[-0.58, 0.22], [0.58, 0.22], [0, 0.28 - style.length]]) {
    root.add(cylinder(0.035, 0.028, legH - 0.04, wood, x, (legH - 0.04) / 2, z, 12));
    root.add(cylinder(0.03, 0.03, 0.03, brass, x, 0.02, z, 12));
  }
  root.add(box(0.04, legH * 0.55, 0.04, wood, 0, legH * 0.28, 0.30));
  addPedals(root, brass, 0.08, 0.34);
  root.add(box(style.width + 0.02, 0.04, 0.08, dark, 0, floor - 0.01, 0.36));
  return root;
}

function buildUpright(style, keys) {
  const root = new THREE.Group();
  const wood = caseMaterial(style.finish);
  const brass = mat({ color: 0xc6a15a, roughness: 0.32, metalness: 0.75, clearcoat: 0.3 });
  const width = 1.50;
  const depth = style.depth;
  const height = style.height;
  const keyY = style.kind === 'upright' && height < 1.02 ? 0.70 : 0.74;

  root.add(box(width, 0.08, depth, wood, 0, 0.10, 0));
  root.add(box(width, height - 0.08, 0.06, wood, 0, height / 2 + 0.04, -depth / 2 + 0.03));
  root.add(box(0.06, height - 0.16, depth - 0.04, wood, -width / 2 + 0.03, height / 2, 0));
  root.add(box(0.06, height - 0.16, depth - 0.04, wood, width / 2 - 0.03, height / 2, 0));

  // Raised panels so the front reads as a cabinet, even on a dark finish.
  const panel = mat({ ...FINISH[style.finish], color: new THREE.Color(FINISH[style.finish].color).offsetHSL(0, 0, 0.06).getHex() });
  root.add(box(width - 0.18, keyY - 0.28, 0.025, panel, 0, (keyY - 0.08) / 2 + 0.1, depth / 2 - 0.005));
  const upperH = height - keyY - 0.16;
  root.add(box(width - 0.18, upperH, 0.025, panel, 0, keyY + 0.10 + upperH / 2, depth / 2 - 0.005));
  const top = box(width + 0.02, 0.035, depth + 0.02, wood, 0, height + 0.02, -0.02);
  top.rotation.x = -0.18;
  root.add(top);

  const fall = box(KEYS * WHITE + 0.08, 0.025, 0.16, wood, 0, keyY + 0.10, depth / 2 - 0.02);
  fall.rotation.x = -1.15;
  root.add(fall);

  root.add(box(width - 0.08, 0.045, depth * 0.55, wood, 0, keyY - 0.03, depth / 2 - depth * 0.28));
  addKeyboard(root, keys, keyY, depth / 2 - 0.02);

  const rack = box(0.58, 0.12, 0.012, wood, 0, keyY + 0.16, depth / 2 - 0.03);
  rack.rotation.x = -0.15;
  root.add(rack);

  for (const x of [-width / 2 + 0.08, width / 2 - 0.08]) {
    root.add(box(0.05, 0.12, 0.05, wood, x, 0.06, depth / 2 - 0.08));
    root.add(cylinder(0.018, 0.018, 0.02, brass, x, 0.015, depth / 2 - 0.08, 10));
  }
  addPedals(root, brass, 0.08, depth / 2 + 0.03);

  // A moulding line so the taller studio reads differently from the spinet.
  if (height > 1.2) root.add(box(width - 0.1, 0.02, 0.02, wood, 0, height - 0.12, depth / 2));
  return root;
}

function styleFrom(choice) {
  const look = cleanLook(choice);
  if (look?.kind === 'grand') {
    return { ...look, lid: Math.min(0.78, 0.5 + (look.length - 1.5) * 0.18) };
  }
  if (look) return look;
  return STYLES[isModel(choice) ? choice : DEFAULT_MODEL];
}

function buildPiano(choice) {
  const style = styleFrom(choice);
  const keys = new Map();
  const root = style.kind === 'grand' ? buildGrand(style, keys) : buildUpright(style, keys);
  return { root, keys, style };
}

export function mountPianoView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40);
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3a3228, 1.15));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.8);
  key.position.set(2.2, 4.2, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 12;
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -3;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc9d7ff, 0.35);
  fill.position.set(-3, 1.5, 1);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffe0b0, 0.45);
  rim.position.set(0.5, 2, -3);
  scene.add(rim);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 48),
    new THREE.ShadowMaterial({ opacity: 0.28 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  let piano = null;
  let keys = new Map();
  let model = DEFAULT_MODEL;
  let pressed = null;
  let yaw = 0.72;
  let pitch = 0.38;
  let distance = 4;
  let center = new THREE.Vector3(0, 0.6, 0);
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let spun = true; // stays still until the user drags it
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let light = false;

  function frame() {
    if (!piano) return;
    const box3 = new THREE.Box3().setFromObject(piano);
    center = box3.getCenter(new THREE.Vector3());
    const sphere = box3.getBoundingSphere(new THREE.Sphere());
    distance = sphere.radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
    distance *= camera.aspect < 1.1 ? 0.98 : 0.86;
    ground.position.y = box3.min.y + 0.001;
  }

  function placeCamera() {
    const cp = Math.cos(pitch);
    camera.position.set(
      center.x + distance * Math.sin(yaw) * cp,
      center.y + distance * Math.sin(pitch),
      center.z + distance * Math.cos(yaw) * cp,
    );
    camera.lookAt(center);
  }

  function show(id) {
    if (piano) {
      scene.remove(piano);
      piano.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    model = typeof id === 'string' ? id : (id?.label ?? DEFAULT_MODEL);
    const built = buildPiano(id);
    piano = built.root;
    keys = built.keys;
    scene.add(piano);
    pressed = null;
    frame();
  }

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frame();
  }

  function press(midi) {
    if (pressed !== null) {
      const prev = keys.get(pressed);
      if (prev) prev.position.y = prev.userData.baseY;
    }
    pressed = midi;
    const mesh = keys.get(midi);
    if (mesh) mesh.position.y = mesh.userData.baseY - 0.005;
  }

  function setTheme(isLight) {
    light = isLight;
    scene.background = null;
    renderer.setClearColor(light ? 0xe7dfd0 : 0x18211d, 1);
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    spun = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    yaw -= (e.clientX - lastX) * 0.008;
    pitch = Math.min(1.15, Math.max(0.12, pitch + (e.clientY - lastY) * 0.006));
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const stop = () => { dragging = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  let running = true;
  function tick() {
    if (!running) return;
    if (!spun && !calm.matches) yaw += 0.0035;
    placeCamera();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  show(DEFAULT_MODEL);
  setTheme(false);
  resize();
  tick();

  return {
    show,
    press,
    setTheme,
    get model() { return model; },
    dispose() {
      running = false;
      observer.disconnect();
      renderer.dispose();
    },
  };
}
