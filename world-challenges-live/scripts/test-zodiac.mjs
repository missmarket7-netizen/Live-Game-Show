import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bank = JSON.parse(await readFile(new URL('../public/zodiac/predictions.json', import.meta.url), 'utf8'));
assert.equal(bank.title, 'هبد الفلك');
assert.equal(bank.signs.length, 12, 'يجب أن يحتوي البنك على 12 برجًا');
assert.equal(bank.signs.reduce((total, sign) => total + sign.cards.length, 0), 60, 'يجب أن يحتوي البنك على 60 بطاقة');

const signIds = new Set();
const cardIds = new Set();
for (const sign of bank.signs) {
  assert.ok(sign.id && sign.name && sign.symbol, 'بيانات البرج ناقصة');
  assert.equal(sign.cards.length, 5, `البرج ${sign.name} يجب أن يملك 5 بطاقات`);
  assert.ok(!signIds.has(sign.id), `معرف برج مكرر: ${sign.id}`);
  signIds.add(sign.id);
  for (const card of sign.cards) {
    assert.ok(card.id && card.text, `بطاقة ناقصة في برج ${sign.name}`);
    assert.ok(!cardIds.has(card.id), `معرف بطاقة مكرر: ${card.id}`);
    cardIds.add(card.id);
  }
}

console.log(`Zodiac quality: OK (${signIds.size} signs, ${cardIds.size} unique cards)`);
