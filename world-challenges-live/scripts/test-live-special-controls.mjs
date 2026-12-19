import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const arena = fs.readFileSync(new URL('../public/arena-extras.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

assert.match(app, /document\.querySelector\('\.score-actions'\) \|\| document\.querySelector\('\.control-deck'\)/, 'X2 must be installed beside score controls');
assert.match(app, /actionBtn\.className = 'mini-control special-control x2-special-btn'/, 'X2 must use compact score-control styling');
assert.match(arena, /installScoreActionButton\('axSpeedBtn', '⚡ سرعة'/, 'speed round must be installed beside score controls');
assert.match(app, /randomButton\.id = 'randomRoundBtn'/, 'random control must represent a round');
assert.match(app, /randomButton\.addEventListener\('click', startRandomRound\)/, 'random control must start a round, not a free question');
assert.match(app, /state\.randomRoundActive = true/, 'random round must have explicit lifecycle state');
assert.match(app, /state\.randomRoundReturn = returnState/, 'random round must preserve the scheduled show state');
assert.match(app, /if \(state\.randomRoundActive && state\.randomRoundReturn\)/, 'random round must restore the scheduled show');
assert.match(app, /initNewYearEffects/, 'new-year effect initializer must be wired into startup');
assert.match(css, /\.new-year-layer/, 'new-year visual layer must be styled');
assert.match(css, /prefers-reduced-motion: reduce/, 'new-year effects must respect reduced motion');

console.log('Live special controls regression tests passed.');
