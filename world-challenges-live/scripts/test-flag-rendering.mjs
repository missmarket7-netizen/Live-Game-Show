import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const window = {
  setTimeout: () => 0,
  clearTimeout: () => {},
  console: { log: () => {}, warn: () => {} }
};
const document = { readyState: 'loading', addEventListener: () => {} };
const context = { window, document, console: window.console };

for (const file of ['public/flag-path-resolver.js', 'public/flag-view.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
}

const resolver = window.WCQFlagView;
assert.ok(resolver, 'flag renderer must expose its pure source classifier for regression tests');
assert.equal(resolver.resolveSource({
  question: 'علم عُمان', image: '/flags/om.svg', category: 'خمن الدولة', answer: 'سلطنة عُمان'
}), '/flags/om.svg', 'explicit local flag path must take precedence over descriptive question text');
assert.equal(resolver.resolveSource({
  question: 'علم عُمان', category: 'خمن الدولة', answer: 'سلطنة عُمان'
}), '/flags/om.svg', 'textual country-name questions must resolve to the local flag asset');
assert.equal(resolver.altText({ answer: 'سلطنة عُمان' }), 'علم الدولة', 'the image alt label must not reveal the answer before reveal');
assert.equal(resolver.isFlagQuestion({
  question: '/guess/016.jpg', category: 'خمن الدولة أو المدينة'
}), false, 'country-or-city image puzzles are not flag questions');
assert.equal(resolver.isFlagQuestion({
  question: '/name/001.jpg', category: 'خمن الاسم'
}), false, 'name image puzzles are not flag questions');
assert.equal(resolver.resolveSource({
  question: 'علم دولة غير معروفة', category: 'خمن الدولة'
}), null, 'unresolved country names must not be turned into broken or arbitrary URLs');

assert.ok(fs.existsSync(path.join(root, 'public/flags/om.svg')), 'Oman flag asset must exist in the public directory');
console.log('Flag rendering regression: OK (local path priority, Arabic country resolver, guess/name classification, safe unknown fallback)');
