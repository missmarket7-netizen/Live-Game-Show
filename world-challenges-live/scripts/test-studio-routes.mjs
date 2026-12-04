import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const projectDir = process.cwd();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function reservePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  return port;
}

async function startServer() {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), "wcq-studio-routes-"));
  await mkdir(path.join(dataRoot, "questions"), { recursive: true });
  const port = await reservePort();
  const child = spawn(process.execPath, ["server/server.js"], {
    cwd: projectDir,
    env: {
      PATH: process.env.PATH || "/usr/bin:/bin",
      HOME: process.env.HOME || "/tmp",
      NODE_ENV: "test",
      DOTENV_CONFIG_PATH: "/dev/null",
      PORT: String(port),
      RAILWAY_VOLUME_MOUNT_PATH: dataRoot,
      OPERATOR_WRITE_KEY: "studio-route-test-key",
      GEMINI_API_KEY: "",
      OPENROUTER_API_KEY: "",
      GROQ_API_KEY: "",
      TURSO_URL: "",
      TURSO_DATABASE_URL: "",
      TURSO_AUTH_TOKEN: "",
      TURSO_TOKEN: ""
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let logs = "";
  const collect = (chunk) => { logs = (logs + chunk.toString()).slice(-8000); };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  const baseUrl = `http://127.0.0.1:${port}`;

  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(4000) });
      if (response.ok) return { child, dataRoot, baseUrl };
    } catch {}
    await sleep(125);
  }

  await stopServer({ child, dataRoot });
  throw new Error(`Studio route test server did not become ready. Captured output:\n${logs}`);
}

async function stopServer(instance) {
  if (instance.child.exitCode === null) {
    const exited = once(instance.child, "exit");
    instance.child.kill("SIGTERM");
    await Promise.race([exited, sleep(2000)]);
    if (instance.child.exitCode === null) instance.child.kill("SIGKILL");
  }
  await rm(instance.dataRoot, { recursive: true, force: true });
}

let server;
try {
  server = await startServer();
  const get = (route, redirect = "manual") => fetch(`${server.baseUrl}${route}`, { redirect });

  const studioRoute = await get("/studio?preview=1");
  assert.equal(studioRoute.status, 301, "/studio should resolve through the static directory slash redirect");
  assert.equal(studioRoute.headers.get("location"), "/studio/?preview=1", "the /studio redirect must retain the query string");
  const studioPageResponse = await get("/studio/?preview=1", "follow");
  assert.equal(studioPageResponse.status, 200);
  const studioPage = await studioPageResponse.text();
  assert.match(studioPage, /studioQuestionStage/, "the broadcast output must retain its live question and game indicators");
  assert.match(studioPage, /loggerToggleBtn|loggerToggle/, "the output must retain its Visual Logger controls");
  assert.match(studioPage, /assets\/studio\.css\?v=/);
  assert.match(studioPage, /assets\/studio\.js\?v=/);
  assert.match(studioPage, /\/output-snapshot\.js/);
  assert.match(studioPage, /\/studio-director-state\.js/);

  const studioControlRoute = await get("/studio/control/?from=test");
  assert.equal(studioControlRoute.status, 200);
  const controlPage = await studioControlRoute.text();
  assert.match(controlPage, /directorKeyForm/);
  assert.match(controlPage, /data-score-team=/, "score controls remain present");
  assert.match(controlPage, /loggerToggleBtn|loggerToggle/, "the controller must retain its Visual Logger controls");
  assert.match(controlPage, /\/studio\/assets\/studio-control\.css\?v=/);
  assert.match(controlPage, /\/studio\/assets\/studio-control\.js\?v=/);
  assert.match(controlPage, /\/output-snapshot\.js/);
  assert.match(controlPage, /\/studio-director-state\.js/);

  for (const [route, destination] of [
    ["/studio.html?preview=1&source=legacy", "/studio/"],
    ["/studio-control?preview=1&source=legacy", "/studio/control/"],
    ["/studio-control.html?preview=1&source=legacy", "/studio/control/"]
  ]) {
    const response = await get(route);
    assert.equal(response.status, 200, `${route} remains a readable compatibility page`);
    const compatibilityPage = await response.text();
    assert.ok(compatibilityPage.includes(`location.replace('${destination}' + window.location.search + window.location.hash)`), `${route} must forward pathname query and hash to its new destination`);
  }

  const resources = [
    "/studio/assets/studio.css?v=test",
    "/studio/assets/studio.js?v=test",
    "/studio/assets/studio-control.css?v=test",
    "/studio/assets/studio-control.js?v=test",
    "/output-snapshot.js?v=test",
    "/studio-director-state.js?v=test",
    "/images/qaddaha-studio-bg.webp",
    "/images/studio-presenter-cutout.png",
    "/images/studio-world-challenges.webp",
    "/logger/logger-client.js"
  ];
  for (const resource of resources) {
    const response = await get(resource, "follow");
    assert.equal(response.status, 200, `required resource ${resource} must be served`);
  }

  console.log("Studio route/resource integration: PASS (/studio redirect keeps its query; new output/control pages, legacy compatibility pages, moved assets, shared contracts/images, and Visual Logger resource are served).");
} finally {
  if (server) await stopServer(server);
}
