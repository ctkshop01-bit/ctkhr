import fs from 'fs';
import path from 'path';

const translationsFile = fs.readFileSync('src/i18n/translations.ts', 'utf8');

// Parse zh and th keys
const zhMatch = translationsFile.match(/export const zh: Dict = {([\s\S]*?)};/);
const thMatch = translationsFile.match(/export const th: Dict = {([\s\S]*?)};/);

function extractKeys(block) {
  const keys = new Set();
  const regex = /"([^"]+)":/g;
  let m;
  while ((m = regex.exec(block)) !== null) {
    keys.add(m[1]);
  }
  return keys;
}

const zhKeys = extractKeys(zhMatch ? zhMatch[1] : '');
const thKeys = extractKeys(thMatch ? thMatch[1] : '');

console.log(`ZH Keys count: ${zhKeys.size}`);
console.log(`TH Keys count: ${thKeys.size}`);

const missingInTh = [...zhKeys].filter(k => !thKeys.has(k));
const missingInZh = [...thKeys].filter(k => !zhKeys.has(k));

console.log(`Missing in TH: ${missingInTh.length}`);
if (missingInTh.length > 0) {
  console.log('Sample missing in TH:', missingInTh.slice(0, 20));
}

console.log(`Missing in ZH: ${missingInZh.length}`);
if (missingInZh.length > 0) {
  console.log('Sample missing in ZH:', missingInZh.slice(0, 20));
}
