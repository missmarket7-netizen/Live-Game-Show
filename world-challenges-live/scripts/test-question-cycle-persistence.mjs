import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'world-challenges-persistent-cycle-'));
const questionsDir = path.join(tempRoot, 'questions');
fs.mkdirSync(questionsDir, { recursive: true });
const bank = Array.from({ length: 5 }, (_, index) => ({
  question: `اختبار دورة دائم ${index + 1}`,
  options: ['أ', 'ب'],
  correctIndex: 0,
  answer: 'أ',
  category: 'معلومات عامة',
  difficulty: 'متوسط'
}));
fs.writeFileSync(path.join(questionsDir, 'bank.json'), JSON.stringify(bank), 'utf8');

process.env.NO_REPEAT_DATA_DIR = questionsDir;
process.env.RAILWAY_VOLUME_MOUNT_PATH = '';
process.env.TURSO_URL = '';
process.env.TURSO_DATABASE_URL = '';
process.env.TURSO_AUTH_TOKEN = '';
process.env.TURSO_TOKEN = '';
Math.random = () => 0.5;

const express = (await import('express')).default;
const { installNoRepeatEngine } = await import('../server/no-repeat-engine.js');

function startServer() {
  const app = express();
  installNoRepeatEngine(app);
  const server = app.listen(0, '127.0.0.1');
  return new Promise((resolve) => server.once('listening', () => resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` })));
}

async function draw(baseUrl, count = 2) {
  const response = await fetch(`${baseUrl}/api/questions-readonly?count=${count}&category=اختيارات%20متنوعة&difficulty=متدرج`, { cache: 'no-store' });
  assert.equal(response.status, 200);
  return response.json();
}

async function closeServer(server) {
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

let activeServer = null;
try {
  let running = await startServer();
  activeServer = running.server;
  const first = await draw(running.baseUrl);
  const second = await draw(running.baseUrl);
  assert.equal(first.questions.length, 2);
  assert.equal(second.questions.length, 2);
  assert.equal(new Set([...first.questions, ...second.questions].map((q) => q.question)).size, 4, 'first two draws must be unique');

  await closeServer(running.server);
  activeServer = null;
  running = await startServer();
  activeServer = running.server;
  const third = await draw(running.baseUrl);
  assert.equal(third.questions.length, 1, 'restart must preserve the final unused question instead of replaying early');
  const firstCycleQuestions = new Set([...first.questions, ...second.questions, ...third.questions].map((q) => q.question));
  assert.equal(firstCycleQuestions.size, 5, 'the complete bank must be consumed before reset');

  const fourth = await draw(running.baseUrl);
  assert.equal(fourth.meta.exhausted, true, 'only the draw after the final question may start a new cycle');
  assert.equal(fourth.meta.cycle, 2);
  assert.equal(fourth.questions.length, 2);

  const concurrent = await Promise.all([draw(running.baseUrl, 1), draw(running.baseUrl, 1)]);
  assert.equal(new Set(concurrent.flatMap((entry) => entry.questions.map((q) => q.question))).size, 2, 'concurrent draws must be serialized');
  console.log('Persistent question-cycle regression: OK (reload/restart persistence, full-bank exhaustion, and concurrent lock)');
} finally {
  if (activeServer) await closeServer(activeServer);
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
