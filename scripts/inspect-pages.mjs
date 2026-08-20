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

const files = findFiles('src/pages').concat(findFiles('src/components'));

console.log(`Checking ${files.length} page/component files for hardcoded text...`);

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  const fileHardcoded = [];
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
    // Check for chinese
    if (/[\u4e00-\u9fa5]/.test(line)) {
      fileHardcoded.push({ line: idx + 1, type: 'chinese', text: trimmed });
    }
  });
  if (fileHardcoded.length > 0) {
    console.log(`\n=== ${file} (${fileHardcoded.length} occurrences) ===`);
    fileHardcoded.slice(0, 10).forEach(h => console.log(`  L${h.line}: ${h.text}`));
    if (fileHardcoded.length > 10) console.log(`  ... and ${fileHardcoded.length - 10} more`);
  }
}
