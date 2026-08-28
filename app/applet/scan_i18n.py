import os
import re

cjk_or_thai = re.compile(r'[\u4e00-\u9fa5\u0e00-\u0e7f]')

files_with_hardcoded = []

for root, dirs, files in os.walk('src'):
    for file in files:
        if file.endswith('.tsx') or (file.endswith('.ts') and 'i18n' not in root and 'stores' not in root and 'utils' not in root):
            path = os.path.join(root, file)
            with open(path, 'r', encoding='utf-8', errors='ignore') as f:
                lines = f.readlines()
            
            matches = []
            for idx, line in enumerate(lines, 1):
                line_str = line.strip()
                if line_str.startswith('//') or line_str.startswith('/*') or line_str.startswith('*'):
                    continue
                if cjk_or_thai.search(line_str):
                    # Check if line contains t(" or t(' or t(` or translate
                    if not any(k in line_str for k in ['t("', "t('", "t(`", "translate(", "lang ==="]):
                        matches.append((idx, line_str))
            
            if matches:
                files_with_hardcoded.append((path, len(matches), matches))

print(f"Found {len(files_with_hardcoded)} files with possible hardcoded CJK/Thai:")
for path, count, sample in files_with_hardcoded:
    print(f"\n{path} ({count} lines):")
    for line_no, text in sample:
        print(f"  L{line_no}: {text[:100]}")
