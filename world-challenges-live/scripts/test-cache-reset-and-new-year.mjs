import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const app = fs.readFileSync(`${root}/public/app.js`, 'utf8');
const sw = fs.readFileSync(`${root}/public/sw.js`, 'utf8');
const css = fs.readFileSync(`${root}/public/style.css`, 'utf8');

assert.match(app, /async function clearApplicationCache\(\)/, 'clearApplicationCache must exist');
assert.match(app, /caches\.keys\(\)/, 'page reset must enumerate Cache Storage');
assert.match(app, /type: ['"]CLEAR_CACHES['"]/, 'page reset must notify the service worker');
assert.match(app, /reloadUrl\.searchParams\.set\(['"]cache['"]/, 'reset must reload with a cache-busting query');
assert.match(app, /safeOn\(['"]newRoundBtn['"], ['"]click['"], async/, 'reset button must use an async reset handler');
assert.match(app, /clearGameSession\(\);[\s\S]{0,300}clearApplicationCache\(\)/, 'reset must preserve session reset and clear application cache');
assert.match(app, /new-year-card-home/, 'home New Year card must be created');
assert.match(app, /new-year-card-question/, 'question New Year card must be created');
assert.match(sw, /event\.data\.type !== ['"]CLEAR_CACHES['"]/, 'service worker must handle clear-cache messages');
assert.match(sw, /caches\.keys\(\)\.then\(\(keys\) => Promise\.all\(keys\.map\(\(key\) => caches\.delete\(key\)\)\)\)/, 'service worker must delete all cache names');
assert.match(css, /\.new-year-card-home/, 'home card must be styled');
assert.match(css, /\.new-year-card-question/, 'question card must be styled');
assert.match(css, /prefers-reduced-motion: reduce/, 'reduced-motion support must remain present');
console.log('cache reset and New Year 2027 card checks passed');
