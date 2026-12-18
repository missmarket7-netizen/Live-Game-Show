import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.createElement('canvas');
canvas.className = 'maroo-3d-canvas';
canvas.setAttribute('aria-hidden', 'true');
document.querySelector('.maroo-zone')?.prepend(canvas);
const fallback = document.querySelector('.maroo-character');
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(25, 1, .01, 100);
camera.position.set(0, 1.25, 3.4);
scene.add(new THREE.HemisphereLight(0xa8eaff, 0x13203e, 2.3));
const key = new THREE.DirectionalLight(0xfff1d0, 2.6); key.position.set(2, 3, 3); scene.add(key);
const fill = new THREE.PointLight(0x63eaff, 8, 6); fill.position.set(-2, 1.7, 2); scene.add(fill);
let root = null;
const bones = [];
function resize() { const rect = canvas.parentElement.getBoundingClientRect(); renderer.setSize(rect.width, rect.height, false); camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix(); }
function fit(object) { const box = new THREE.Box3().setFromObject(object); const size = box.getSize(new THREE.Vector3()); const center = box.getCenter(new THREE.Vector3()); object.position.sub(center); object.position.y -= Math.max(size.y * .04, .01); const scale = 1.65 / Math.max(size.y, .001); object.scale.setScalar(scale); }
new GLTFLoader().load('/studio/maroo-stage/assets/maroo-rigged-v1.glb', (gltf) => { root = gltf.scene; fit(root); root.rotation.y = Math.PI; root.traverse((node) => { if (node.isBone) bones.push(node); }); scene.add(root); fallback.hidden = true; canvas.classList.add('is-ready'); }, undefined, () => { canvas.remove(); });
function animate(time) { requestAnimationFrame(animate); if (root) { const t = time * .001; root.position.y = Math.sin(t * 1.4) * .025; root.rotation.z = Math.sin(t * .8) * .018; bones.forEach((bone, index) => { if (/head|neck/i.test(bone.name)) bone.rotation.y = Math.sin(t * 1.1) * .025; if (/arm|shoulder/i.test(bone.name)) bone.rotation.z += Math.sin(t * 1.3 + index) * .0015; }); } renderer.render(scene, camera); }
window.addEventListener('resize', resize); resize(); animate(0);
