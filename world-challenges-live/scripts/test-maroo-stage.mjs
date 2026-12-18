import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/studio/maroo-stage/stage-state.js', import.meta.url), 'utf8');
const context = { window: {}, Date, Number, String, Boolean, Math };
vm.runInNewContext(source, context);
const state = context.window.MarooStageState;
assert.ok(state, 'stage state contract is exposed');

const base = { schemaVersion: 1, sentAt: Date.now(), ready: true, scores: { girls: 12, boys: 9 }, question: { text: 'من يفوز؟', category: 'معلومات عامة', revealed: false, answer: 'إجابة سرية', index: 2, total: 10 }, timer: { remainingSeconds: 8, durationSeconds: 20, running: true }, captains: { girls: ['سارة'], boys: ['أحمد'] }, roundNumber: 3 };
const hidden = state.normalizeSnapshot(base);
assert.equal(hidden.question.answer, '', 'answer remains hidden before reveal');
assert.equal(JSON.stringify(hidden.scores), JSON.stringify({ girls: 12, boys: 9 }));
assert.equal(JSON.stringify(hidden.captains.girls), JSON.stringify(['سارة']));
const revealed = state.normalizeSnapshot({ ...base, question: { ...base.question, revealed: true } });
assert.equal(revealed.question.answer, 'إجابة سرية', 'answer is available only after reveal');
assert.equal(state.celebration('girls', '  سارة  ').name, 'سارة');
assert.equal(state.celebration('invalid', 'x'), null);
assert.equal(state.connectionMode(Date.now(), 0, Date.now()), 'server');
assert.equal(state.connectionMode(Date.now(), 0, 0, 10), 'offline');
console.log('Maroo stage contract tests passed: normalization, privacy, celebration, connection');
