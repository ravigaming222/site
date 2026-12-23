// Shared pieces for the two 3D scenes: light, materials, extruded shapes.
import {
  Color, DirectionalLight, AmbientLight, ExtrudeGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  NeutralToneMapping, PCFShadowMap, PlaneGeometry, PMREMGenerator, Scene, WebGLRenderer,
} from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const isSmall = () => matchMedia('(max-width: 700px)').matches;

export function makeRenderer(canvas, { shadows, maxDpr, alpha = false }) {
  const renderer = new WebGLRenderer({ canvas, alpha, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

// soft boxes for the glossy parts, one key light for shape
export function addLight(scene, renderer, { shadows, reach = 7 }) {
  const room = new Scene();
  room.background = new Color(0x20262b);
  const panel = (w, h, x, y, z, v, tint = 0xffffff) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(v), side: 2 }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  panel(9, 3, 0, 8, 3, 7);
  panel(3, 8, -9, 2, 4, 4);
  panel(2, 7, 9, 1, 3, 3);
  panel(10, 1, 0, -1, 10, 1.1);
  panel(8, 2, 0, -8, 1, 1.2, 0xff7a55);
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(room, 0.02).texture;
  pm.dispose();
  scene.add(new AmbientLight(0xdfe8ee, 0.25));
  const key = new DirectionalLight(0xffffff, 2.6);
  key.position.set(-4, 7, 8);
  key.castShadow = shadows;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach - 1, bottom: 1 - reach, near: 1, far: 24 });
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.06; key.shadow.radius = 5;
  scene.add(key);
}

export const makeMaterials = () => ({
  shell: new MeshStandardMaterial({ color: 0xf3f6f7, roughness: 0.55 }),
  dark: new MeshStandardMaterial({ color: 0x0c0f12, roughness: 0.75 }),
  gloss: new MeshPhysicalMaterial({ color: 0x2b343b, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 }),
  hot: new MeshPhysicalMaterial({ color: 0xff3d10, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
  pearl: new MeshPhysicalMaterial({ color: 0xf3f6f7, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
  chrome: new MeshStandardMaterial({ color: 0xcfd6db, roughness: 0.16, metalness: 1 }),
});

// front face at z = 0, grows backwards
export function extrude(shape, depth, bevel, small, curve = small ? 10 : 18) {
  const g = new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: small ? 3 : 5, curveSegments: curve });
  g.translate(0, 0, -depth + bevel);
  return toCreasedNormals(g, 0.7);
}
