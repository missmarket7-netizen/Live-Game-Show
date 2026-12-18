import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../public/arena-extras.js', import.meta.url), 'utf8');
const match = source.match(/function clampRounds\(value\) \{[^}]+\}/);
assert.ok(match, 'clampRounds must remain defined in arena-extras.js');

const context = {};
vm.runInNewContext(`${match[0]}; globalThis.clampRounds = clampRounds;`, context);
const clampRounds = context.clampRounds;

assert.equal(clampRounds(7 - 1), 6, 'girls 7 -> 6');
assert.equal(clampRounds(12), 12, 'the other team remains unchanged');
assert.equal(clampRounds(0 - 1), 0, 'rounds cannot become negative');
assert.equal(clampRounds(30 - 1), 29, '30 rounds -> 29, never a fixed 30');
assert.equal(clampRounds(4 - 1), 3, 'boys 4 -> 3');
assert.notEqual(clampRounds(7 - 1), 30, 'deletion must not reset to 30');

const minusBranch = source.match(/if \(result\.teamPick === 'minus'\) \{([\s\S]*?)\n\s*updateScoresSafe\(\);/);
assert.ok(minusBranch, 'minus-round branch must exist');
assert.match(minusBranch[1], /st\.girlsRounds = clampRounds/);
assert.match(minusBranch[1], /st\.boysRounds = clampRounds/);
assert.doesNotMatch(minusBranch[1], /clampScore/);

console.log('Wheel round-removal regression tests passed.');
