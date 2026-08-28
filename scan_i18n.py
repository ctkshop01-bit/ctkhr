import os
import re

cjk_or_thai = re.compile(r'[\u4e00-\u9fa5\u0e00-\u0e7f]')

files_with_hardcoded = []

for root, dirs, files in os.walk('src'):
    for file in files:
        if file.endswith('.tsx') or (file.endswith('.ts') and 'i18n' not in root and 'stores' not in root and 'utils' not in root and 'data' not in root and 'pwa' not in root):
            path = os.path.join(root, file)
            with open(path, 'r', encoding='utf-8', errors='ignore') as f:
                lines = f.readlines()
            
            matches = []
            for idx, line in enumerate(lines, 1):
                line_str = line.strip()
                if line_str.startswith('//') or line_str.startswith('/*') or line_str.startswith('*'):
                    continue
                if cjk_or_thai.search(line_str):
                    if not any(k in line_str for k in ['t("', "t('", "t(`", "translate(", "lang ===", "isZh", "isTh", "isEn", "lang =="]):
                        matches.append((idx, line_str))
            
            if matches:
                files_with_hardcoded.append((path, len(matches), matches))

out = []
out.append(f"Found {len(files_with_hardcoded)} files with possible hardcoded strings:")
for path, count, sample in files_with_hardcoded:
    out.append(f"\n=== {path} ({count} lines) ===")
    for line_no, text in sample:
        out.append(f"  L{line_no}: {text}")

with open('i18n_scan_results.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(out))

print(f"Wrote scan results to i18n_scan_results.txt with {len(files_with_hardcoded)} files.")
