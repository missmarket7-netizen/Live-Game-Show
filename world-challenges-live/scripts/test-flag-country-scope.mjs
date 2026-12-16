import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const rows = JSON.parse(await fs.readFile(new URL('../server/questions/db_flags.json', import.meta.url), 'utf8'));
const allowed = new Set('af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf td cl cn co km cg cd cr ci hr cu cy cz dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de gh gr gd gt gn gw gy ht hn hu is in id ir iq ie it jm jo jp kz ke ki kp kr kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm md mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw pa pg py pe ph pl pt qa ro ru rw kn lc vc ws sm st sa sn rs sc sk sl sg si sb so za ss es lk sd sr se ch sy tj tz th tl tg to tt tn tr tm tv ug ua ae gb us uy uz vu ve vn ye zm zw va ps'.split(' '));
const excluded = new Set(['il']);
const codes = rows.map((row) => String(row.question).match(/^\/flags\/([a-z]{2})\.svg$/)?.[1]).filter(Boolean);

assert.equal(rows.length, 194, 'يجب أن يحتوي بنك الأعلام على 194 دولة بعد استبعاد إسرائيل');
assert.equal(new Set(codes).size, 194, 'يجب ألا تتكرر دولة داخل بنك الأعلام');
assert.ok(codes.every((code) => allowed.has(code)), 'يوجد إقليم أو كيان خارج القائمة المسموح بها');
assert.ok(codes.every((code) => !excluded.has(code)), 'إسرائيل يجب ألا تظهر في بنك الأعلام');
assert.deepEqual([...allowed].filter((code) => !codes.includes(code)), [], 'توجد دولة من القائمة المرجعية مفقودة');

console.log('Flag country scope: OK (194 countries, no territories/islands, Israel excluded)');
