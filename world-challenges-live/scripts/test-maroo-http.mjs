import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const projectDir = process.cwd();
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function reservePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
async function launch() {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'wcq-maroo-http-'));
  await mkdir(path.join(dataRoot, 'questions'), { recursive: true });
  const port = await reservePort();
  const child = spawn(process.execPath, ['server/server.js'], {
    cwd: projectDir,
    env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: process.env.HOME || '/tmp', NODE_ENV: 'test', DOTENV_CONFIG_PATH: '/dev/null', PORT: String(port), RAILWAY_VOLUME_MOUNT_PATH: dataRoot, OPERATOR_WRITE_KEY: 'maroo-http-test-key', GEMINI_API_KEY: '', OPENROUTER_API_KEY: '', GROQ_API_KEY: '', TURSO_URL: '', TURSO_DATABASE_URL: '', TURSO_AUTH_TOKEN: '', TURSO_TOKEN: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  const collect = (chunk) => { logs = (logs + chunk.toString()).slice(-6000); };
  child.stdout.on('data', collect); child.stderr.on('data', collect);
  const baseUrl = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i += 1) {
    if (child.exitCode !== null) break;
    try { if ((await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(3000) })).ok) return { child, dataRoot, baseUrl }; } catch {}
    await pause(125);
  }
  await stop({ child, dataRoot });
  throw new Error(`Maroo HTTP test server failed to start. ${logs}`);
}
async function stop(instance) {
  if (instance.child.exitCode === null) {
    const exited = once(instance.child, 'exit'); instance.child.kill('SIGTERM'); await Promise.race([exited, pause(2000)]);
    if (instance.child.exitCode === null) instance.child.kill('SIGKILL');
  }
  await rm(instance.dataRoot, { recursive: true, force: true });
}

let server;
try {
  server = await launch();
  const pageResponse = await fetch(`${server.baseUrl}/studio/maroo/`);
  assert.equal(pageResponse.status, 200, 'the Maroo studio route must load');
  const page = await pageResponse.text();
  const csp = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1];
  assert.ok(csp, 'Maroo document must define a Content Security Policy');
  assert.match(csp, /connect-src 'self'/, 'the browser must block telemetry/network connections outside this origin');
  assert.doesNotMatch(csp, /https?:\/\//, 'CSP must not allow external origins');
  for (const marker of ['lang="ar"', 'dir="rtl"', 'accept=".vrm', 'محاكاة لحركة الفم', 'لا رفع ولا إرسال إطارات أو صوت', 'THIRD_PARTY_NOTICES.md', 'id="cameraDevice"', 'id="refreshCameras"', 'id="cameraDevicesStatus"', 'id="outputBackground"', 'id="enterOutputMode"', 'id="exitOutputMode"', 'value="transparent"', 'value="green"', 'لا ينشئ اتصالًا بـTikTok']) assert.ok(page.includes(marker), `page must retain ${marker}`);
  assert.match(page, /\/studio\/maroo\/assets\/maroo-app\.js/);
  assert.match(page, /\/studio\/maroo\/studio\.css/);
  assert.match(page, /studio\.css\?v=maroo-v2/, 'Maroo stylesheet URL must change when its cache version changes');
  assert.match(page, /maroo-app\.js\?v=maroo-v2/, 'Maroo bundle URL must change when its cache version changes');
  assert.doesNotMatch(page, /\?v=maroo-v1/, 'the previous immutable asset cache key must not remain in HTML');
  assert.doesNotMatch(page, /https?:\/\//, 'the Maroo document should not require CDN or remote font/runtime loads');

  const resources = [
    '/studio/maroo/studio.css', '/studio/maroo/assets/maroo-app.js',
    '/studio/maroo/models/face_landmarker.task', '/studio/maroo/models/pose_landmarker_lite.task', '/studio/maroo/models/hand_landmarker.task',
    '/studio/maroo/wasm/vision_wasm_internal.js', '/studio/maroo/wasm/vision_wasm_internal.wasm',
    '/studio/maroo/wasm/vision_wasm_module_internal.js', '/studio/maroo/wasm/vision_wasm_module_internal.wasm',
    '/studio/maroo/licenses/APACHE-2.0.txt', '/studio/maroo/licenses/THREE-VRM-MIT.txt', '/studio/maroo/licenses/THREE-MIT.txt', '/studio/maroo/THIRD_PARTY_NOTICES.md'
  ];
  for (const resource of resources) {
    const response = await fetch(`${server.baseUrl}${resource}`, { method: 'HEAD' });
    assert.equal(response.status, 200, `self-hosted resource ${resource} must be served`);
    assert.ok(Number(response.headers.get('content-length')) > 0, `resource ${resource} must be non-empty`);
  }
  const [app, networkPolicy, css, notice, serviceWorker, routeManifest] = await Promise.all([
    readFile(path.join(projectDir, 'public/studio/maroo/app.js'), 'utf8'),
    readFile(path.join(projectDir, 'public/studio/maroo/network-policy.js'), 'utf8'),
    readFile(path.join(projectDir, 'public/studio/maroo/studio.css'), 'utf8'),
    readFile(path.join(projectDir, 'public/studio/maroo/THIRD_PARTY_NOTICES.md'), 'utf8'),
    readFile(path.join(projectDir, 'public/sw.js'), 'utf8'),
    readFile(path.join(projectDir, 'public/manus-routes.json'), 'utf8')
  ]);
  assert.doesNotMatch(app, /\b(?:fetch|WebSocket|XMLHttpRequest|sendBeacon|FormData)\s*\(/, 'camera/microphone/model paths must not send data over a network');
  assert.match(app, /installSameOriginFetch/, 'the tracker must install the local-only network fence');
  assert.match(app, /getUserMedia\(buildCameraConstraints\(ui\.cameraDevice\.value\)\)/, 'the selected camera must be used for capture');
  assert.match(app, /switchCameraSource\(selectedDeviceId/, 'camera changes must use the tested stop/select/start sequence');
  assert.match(app, /enumerateDevices\(\)/, 'the camera picker must enumerate devices exposed by the browser');
  assert.match(app, /document\.documentElement\.classList\.toggle\('maroo-output-mode'/, 'output mode must remain inside the current document');
  assert.match(app, /event\.key === 'Escape'.*setOutputMode\(false\)/, 'output mode must offer an Escape exit');
  assert.match(css, /maroo-output-mode\[data-output-background="green"\]/, 'green output mode must style the capture surface');
  assert.match(css, /background:transparent!important/, 'transparent output mode must clear both page and viewport backgrounds');
  assert.match(app, /catch \(error\) \{\s*if \(session === state\.micGeneration\) \{\s*stopMicrophone\(\);/, 'microphone streams must be released when setup fails after permission');
  assert.match(networkPolicy, /target\.origin === new URL\(baseUrl\)\.origin/);
  assert.match(serviceWorker, /MAROO_PREFIX\.test\(url\.pathname\)/, 'Maroo resources must bypass Service Worker caching');
  const appShell = serviceWorker.match(/const APP_SHELL = \[([\s\S]*?)\];/)?.[1] || '';
  assert.doesNotMatch(appShell, /\/studio\/maroo/, 'large Maroo models must not be precached as app shell');
  assert.ok(JSON.parse(routeManifest).routes.some(({ path: route }) => route === '/studio/maroo/'), 'Maroo must be listed in route manifest');
  assert.doesNotMatch(css, /https?:\/\//, 'the page stylesheet must not fetch external fonts or assets');
  assert.match(notice, /64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff/);
  assert.match(notice, /59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a/);
  assert.match(notice, /fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1/);
  assert.match(notice, /three@0\.187\.0/);
  assert.match(notice, /THREE-MIT\.txt/);
  console.log('Maroo HTTP route/resources/privacy contract: PASS.');
} finally { if (server) await stop(server); }
