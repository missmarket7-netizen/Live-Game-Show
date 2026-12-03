import assert from 'node:assert/strict';
import fs from 'node:fs';

const sources = {
  app: fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'),
  events: fs.readFileSync(new URL('../public/live-events-ui.js', import.meta.url), 'utf8'),
  dock: fs.readFileSync(new URL('../public/live-host-dock.js', import.meta.url), 'utf8')
};

assert.match(sources.app, /function safeImageUrl\(rawValue\)/);
assert.match(sources.app, /safeImageUrl\(followAvatar\)/);
assert.match(sources.events, /function safeImageUrl\(raw\)/);
assert.match(sources.events, /var avatarUrl = safeImageUrl\(p\.avatar\)/);
assert.match(sources.dock, /function safeImageUrl\(raw\)/);
assert.match(sources.dock, /safeImageUrl\(p\.avatar\)/);

for (const [name, source] of Object.entries(sources)) {
  assert.doesNotMatch(source, /av\.src\s*=\s*p\.avatar/);
  assert.doesNotMatch(source, /<img[^>]+src=\"'\s*\+\s*p\.avatar/);
  console.log(`LIVE media safety source check: ${name} OK`);
}
