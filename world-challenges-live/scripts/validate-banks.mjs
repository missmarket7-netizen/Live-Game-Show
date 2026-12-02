import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const questionsDir = path.join(root, 'server', 'questions');
const publicDir = path.join(root, 'public');
const files = fs.readdirSync(questionsDir).filter((file) => file.endsWith('.json')).sort();
const errors = [];
const globalQuestions = new Map();
let total = 0;
let duplicateGroups = 0;
let duplicateRows = 0;

function normalize(value) {
  return String(value || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function checkPublicAsset(relativePath, context) {
  const clean = String(relativePath || '').trim().replace(/^\/+/, '');
  if (!clean || /^https?:\/\//i.test(clean)) return;
  const resolved = path.resolve(publicDir, clean);
  if (!resolved.startsWith(`${publicDir}${path.sep}`) && resolved !== publicDir) {
    errors.push(`${context}: asset path escapes public directory: ${relativePath}`);
    return;
  }
  if (!fs.existsSync(resolved)) errors.push(`${context}: missing asset /${clean}`);
}

for (const file of files) {
  const full = path.join(questionsDir, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    errors.push(`${file}: invalid JSON`);
    continue;
  }
  if (!Array.isArray(data)) continue;

  data.forEach((question, index) => {
    const context = `${file}:${index + 1}`;
    total += 1;
    if (!question || typeof question !== 'object' || !String(question.question || '').trim()) {
      errors.push(`${context}: missing question`);
      return;
    }

    const key = normalize(question.question);
    if (key) {
      const existing = globalQuestions.get(key) || [];
      existing.push(context);
      globalQuestions.set(key, existing);
    }

    let options = question.options || [];
    if (!Array.isArray(options) && typeof options === 'object') options = Object.values(options);
    if (!Array.isArray(options)) {
      errors.push(`${context}: options must be an array`);
      options = [];
    }
    const normalizedOptions = options.map(normalize).filter(Boolean);
    if (new Set(normalizedOptions).size !== normalizedOptions.length) {
      errors.push(`${context}: duplicate answer options`);
    }
    if (options.length > 1) {
      if (!Number.isInteger(question.correctIndex) || question.correctIndex < 0 || question.correctIndex >= options.length) {
        errors.push(`${context}: correctIndex is missing or out of range`);
      } else if (question.answer && normalize(question.answer) !== normalize(options[question.correctIndex])) {
        errors.push(`${context}: answer does not match options[correctIndex]`);
      }
    }

    const prompt = String(question.question || '').trim();
    const mediaValues = [prompt, question.image, question.flag].filter(Boolean);
    const isFlag = /^(?:خمن\s*الدولة|أعلام)$/i.test(String(question.category || '').trim()) || mediaValues.some((v) => /(?:^|\/)flags\/[a-z]{2}\.(?:svg|png|jpe?g|webp)(?:$|\?)/i.test(String(v)));
    if (isFlag) {
      const value = mediaValues.map(String).find((v) => /(?:^|\/)flags\/[a-z]{2}\.(?:svg|png|jpe?g|webp)(?:$|\?)/i.test(v));
      const match = value && value.match(/(?:^|\/)flags\/([a-z]{2})\.(?:svg|png|jpe?g|webp)(?:$|\?)/i);
      if (!match) errors.push(`${context}: flag question has no valid flag asset path`);
      else checkPublicAsset(`flags/${match[1].toLowerCase()}.svg`, context);
      if (!String(question.answer || '').trim()) errors.push(`${context}: flag question has no answer`);
    }

    for (const value of mediaValues) {
      const match = String(value).match(/^\/(guess|name)\/[^?#]+/i);
      if (match) checkPublicAsset(match[0], context);
    }
  });
}

for (const contexts of globalQuestions.values()) {
  if (contexts.length > 1) {
    duplicateGroups += 1;
    duplicateRows += contexts.length - 1;
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
if (duplicateRows) {
  console.warn(`Runtime duplicate handling: ${duplicateGroups} normalized question groups (${duplicateRows} extra source rows); the no-repeat engine deduplicates these before selection.`);
}
console.log(`Question-bank quality: OK (${total} records, ${files.length} JSON files; answer keys, duplicate options, and referenced assets checked)`);
