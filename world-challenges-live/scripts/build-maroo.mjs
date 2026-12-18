import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const marooDir = path.join(root, 'public/studio/maroo');
const modelsDir = path.join(marooDir, 'models');
const wasmDir = path.join(marooDir, 'wasm');
const outDir = path.join(marooDir, 'assets');
const stageDir = path.join(root, 'public/studio/maroo-stage');
const models = [
  { name: 'face_landmarker.task', url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', sha256: '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff' },
  { name: 'pose_landmarker_lite.task', url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a' },
  { name: 'hand_landmarker.task', url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task', sha256: 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1' }
];
const wasmFiles = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'];

async function normalizeGeneratedJavaScript(file) {
  const source = await readFile(file, 'utf8');
  const normalized = source.replace(/^ +\t/gm, '\t').replace(/[ \t]+(?=\r?$)/gm, '').replace(/(?:\r?\n)*$/, '\n');
  await writeFile(file, normalized);
}

async function verifiedModel(model) {
  const destination = path.join(modelsDir, model.name);
  let bytes;
  try { bytes = await readFile(destination); }
  catch {
    const response = await fetch(model.url);
    if (!response.ok) throw new Error(`MediaPipe model download failed: ${model.name} (${response.status})`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  const actual = createHash('sha256').update(bytes).digest('hex');
  assert.equal(actual, model.sha256, `SHA-256 mismatch for ${model.name}: expected ${model.sha256}; got ${actual}`);
  await writeFile(destination, bytes);
  console.log(`Verified ${model.name} (${bytes.length} bytes, sha256 ${actual})`);
}

await Promise.all([mkdir(modelsDir, { recursive: true }), mkdir(path.join(stageDir, 'assets'), { recursive: true }), mkdir(wasmDir, { recursive: true }), mkdir(outDir, { recursive: true }), mkdir(path.join(marooDir, 'licenses'), { recursive: true })]);
for (const model of models) await verifiedModel(model);
const mediaPipeWasm = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
for (const file of wasmFiles) {
  const destination = path.join(wasmDir, file);
  await copyFile(path.join(mediaPipeWasm, file), destination);
  if (file.endsWith('.js')) await normalizeGeneratedJavaScript(destination);
}
await copyFile(path.join(root, 'node_modules/@pixiv/three-vrm/LICENSE'), path.join(marooDir, 'licenses/THREE-VRM-MIT.txt'));
await copyFile(path.join(root, 'node_modules/three/LICENSE'), path.join(marooDir, 'licenses/THREE-MIT.txt'));
const apacheLicensePath = path.join(marooDir, 'licenses/APACHE-2.0.txt');
try { await readFile(apacheLicensePath); }
catch {
  const response = await fetch('https://www.apache.org/licenses/LICENSE-2.0.txt');
  if (!response.ok) throw new Error(`Apache License text download failed (${response.status})`);
  await writeFile(apacheLicensePath, await response.text());
}
await build({
  entryPoints: [path.join(marooDir, 'app.js')],
  outfile: path.join(outDir, 'maroo-app.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  legalComments: 'eof',
  sourcemap: false,
  logLevel: 'info'
});
await normalizeGeneratedJavaScript(path.join(outDir, 'maroo-app.js'));
await copyFile(path.join(root, 'artifacts/maroo/maroo-rigged-v1.glb'), path.join(stageDir, 'assets/maroo-rigged-v1.glb'));
await build({
  entryPoints: [path.join(stageDir, 'stage-3d.js')],
  outfile: path.join(stageDir, 'assets/maroo-stage-3d.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  legalComments: 'eof',
  sourcemap: false,
  logLevel: 'info'
});
await normalizeGeneratedJavaScript(path.join(stageDir, 'assets/maroo-stage-3d.js'));
console.log('Maroo runtime, optional transition-stage GLB, pinned model files, licenses, and self-hosted MediaPipe WASM are ready.');
