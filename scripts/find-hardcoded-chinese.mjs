import fs from 'fs';
import path from 'path';

function findFiles(dir, exts = ['.ts', '.tsx']) {
  let results = [];
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(findFiles(filePath, exts));
    } else if (exts.some(ext => file.endsWith(ext))) {
      results.push(filePath);
    }
  }
  return results;
}

const files = findFiles('src');
console.log(`Found ${files.length} ts/tsx files in src/`);

// Regex for Chinese characters: [\u4e00-\u9fa5]
const chineseRegex = /[\u4e00-\u9fa5]+/g;

const hardcodedChinese = [];

for (const file of files) {
  if (file.includes('i18n/translations.ts') || file.includes('seedDb.ts') || file.includes('seedDb.js') || file.includes('mock') || file.includes('data/')) {
    continue;
  }
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    // skip comment lines
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
    const matches = line.match(chineseRegex);
    if (matches) {
      hardcodedChinese.push({
        file,
        line: idx + 1,
        text: trimmed,
        matches
      });
    }
  });
}

console.log(`Found ${hardcodedChinese.length} lines with Chinese text outside translations/seed data.`);
const filesWithChinese = [...new Set(hardcodedChinese.map(h => h.file))];
console.log(`In ${filesWithChinese.length} files:`);
filesWithChinese.forEach(f => {
  const count = hardcodedChinese.filter(h => h.file === f).length;
  console.log(` - ${f}: ${count} occurrences`);
});

// Show first 30 occurrences
console.log('\nSample occurrences:');
hardcodedChinese.slice(0, 30).forEach(h => {
  console.log(`${h.file}:${h.line} -> ${h.text}`);
});
