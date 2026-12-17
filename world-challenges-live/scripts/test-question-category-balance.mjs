import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = process.cwd();
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'question-category-balance-'));
const questionsDir = path.join(tempRoot, 'questions');
fs.mkdirSync(questionsDir, { recursive: true });
for (const file of fs.readdirSync(path.join(root, 'server', 'questions'))) {
  if (file.endsWith('.json') && file !== 'cycle_state_engine.json') {
    fs.copyFileSync(path.join(root, 'server', 'questions', file), path.join(questionsDir, file));
  }
}

const port = 19100 + Math.floor(Math.random() * 500);
const child = spawn(process.execPath, ['server/server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), NO_REPEAT_DATA_DIR: questionsDir, TURSO_URL: '', TURSO_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe']
});
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server start timeout')), 10000);
    const onOutput = (chunk) => {
      if (String(chunk).includes('عالم التحديات يعمل') || String(chunk).includes('listening')) { clearTimeout(timer); resolve(); }
    };
    child.stdout.on('data', onOutput);
    child.stderr.on('data', onOutput);
    child.on('error', reject);
  });

  const counts = new Map();
  for (let i = 0; i < 3; i += 1) {
    const response = await fetch(`http://127.0.0.1:${port}/api/questions-readonly?count=10&category=${encodeURIComponent('اختيارات متنوعة')}&difficulty=متوسط`, { cache: 'no-store' });
    assert.equal(response.status, 200);
    const body = await response.json();
    for (const question of body.questions) {
      const category = String(question.category || 'غير مصنف');
      counts.set(category, (counts.get(category) || 0) + 1);
    }
  }

  const flagCount = counts.get('خمن الدولة') || 0;
  assert.ok(flagCount <= 2, `فئة الأعلام ظهرت ${flagCount} مرات في أول 30 سؤالًا`);
  assert.ok(counts.size >= 15, `الخلط غطى ${counts.size} فئة فقط في أول 30 سؤالًا`);
  console.log(`Question category balance: OK (${counts.size} categories, flags=${flagCount}/30)`);
} finally {
  child.kill('SIGTERM');
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
