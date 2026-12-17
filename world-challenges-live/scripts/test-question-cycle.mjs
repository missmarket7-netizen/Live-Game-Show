import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const appSource = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
assert.match(appSource, /GAME_SESSION_VERSION = 2/, 'جلسة الأسئلة القديمة يجب ألا تُستعاد');
assert.match(appSource, /function resetQuestionCycle\(\)/, 'وظيفة تصفير دورة الأسئلة غير موجودة');
assert.match(indexSource, /id="resetQuestionCycleBtn"/, 'زر تصفير دورة الأسئلة غير موجود');
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'world-challenges-cycle-'));
const tempQuestions = path.join(tempRoot, 'questions');
fs.mkdirSync(tempQuestions, { recursive: true });
for (const file of fs.readdirSync(path.join(root, 'server', 'questions'))) {
  if (!file.endsWith('.json') || ['cycle_state_engine.json', 'live_state.json'].includes(file)) continue;
  fs.copyFileSync(path.join(root, 'server', 'questions', file), path.join(tempQuestions, file));
}

process.env.RAILWAY_VOLUME_MOUNT_PATH = tempRoot;
process.env.TURSO_URL = '';
process.env.TURSO_DATABASE_URL = '';
process.env.TURSO_AUTH_TOKEN = '';
process.env.TURSO_TOKEN = '';
Math.random = () => 0.5;

const [{ default: express }, { installNoRepeatEngine }] = await Promise.all([
  import('express'),
  import('../server/no-repeat-engine.js')
]);
const app = express();
installNoRepeatEngine(app);
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

async function postQuestions(count) {
  const response = await fetch(`${baseUrl}/api/questions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ count, category: 'اختيارات متنوعة', difficulty: 'متدرج' })
  });
  assert.equal(response.status, 200, `POST /api/questions returned ${response.status}`);
  return response.json();
}

try {
  const readResponse = await fetch(`${baseUrl}/api/questions-readonly?count=30&category=اختيارات%20متنوعة&difficulty=متدرج`);
  assert.equal(readResponse.status, 200, `GET /api/questions-readonly returned ${readResponse.status}`);
  const readData = await readResponse.json();
  assert.equal(readData.questions.length, 30, 'readonly API should return the requested count');
  assert.ok(readData.questions.some((q) => q.category === 'سينما مصرية' || q.category === 'سينما عربية'), 'mixed selection should include cinema categories');
  assert.equal(new Set(readData.questions.map((q) => q.difficulty)).size, 3, 'mixed selection should span all three difficulty levels');
  assert.ok(new Set(readData.questions.map((q) => q.category)).size >= 12, 'a 30-question mixed draw should cover a broad set of categories');
  for (const prefix of ['/flags/', '/guess/', '/name/']) {
    assert.ok(readData.questions.some((q) => [q.question, q.image, q.flag].some((value) => typeof value === 'string' && value.startsWith(prefix))), `mixed selection must include ${prefix} assets`);
  }

  const first = await postQuestions(30);
  const second = await postQuestions(30);
  assert.equal(first.questions.length, 30, 'first draw should return 30 questions');
  assert.equal(second.questions.length, 30, 'second draw should return 30 questions');
  assert.equal(new Set(first.questions.map((q) => q.question)).size, first.questions.length, 'one draw must not contain duplicate question prompts');
  const firstKeys = new Set(first.questions.map((q) => q.question));
  assert.ok(second.questions.every((q) => !firstKeys.has(q.question)), 'second draw must not repeat questions still within the lock window');
  assert.ok(first.questions.some((q) => q.category === 'سينما مصرية' || q.category === 'سينما عربية'), 'persistent mixed draw should include cinema categories');
  const cycle = [...first.questions, ...second.questions];
  for (const prefix of ['/flags/', '/guess/', '/name/']) {
    assert.ok(cycle.some((q) => [q.question, q.image, q.flag].some((value) => typeof value === 'string' && value.startsWith(prefix))), `persistent cycle must include ${prefix} assets`);
  }
  assert.equal(new Set(cycle.map((q) => q.question)).size, cycle.length, 'the 60-question cycle must be unique');
  console.log(`Question cycle quality: OK (${readData.meta.bankSize} unique loaded questions; flags/name/guess included; balanced categories/difficulties; 60 unique locked draws)`);
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
