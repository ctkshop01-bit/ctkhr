import re

with open('src/i18n/translations.ts', 'r', encoding='utf-8') as f:
    content = f.read()

def extract_dict(dict_name):
    # Match export const dict_name: Dict = { ... };
    pattern = r'export const ' + dict_name + r': Dict = \{(.*?)\};'
    match = re.search(pattern, content, re.DOTALL)
    if not match:
        print(f"Could not find {dict_name}")
        return {}
    dict_body = match.group(1)
    # Extract keys and values
    kv_pattern = r'\"([^\"]+)\"\s*:\s*\"((?:\\\"|[^\"])*)\"'
    items = re.findall(kv_pattern, dict_body)
    return dict(items)

zh_dict = extract_dict('zh')
th_dict = extract_dict('th')
en_dict = extract_dict('en')

print(f"ZH count: {len(zh_dict)}")
print(f"TH count: {len(th_dict)}")
print(f"EN count: {len(en_dict)}")

zh_keys = set(zh_dict.keys())
th_keys = set(th_dict.keys())
en_keys = set(en_dict.keys())

missing_in_th = zh_keys - th_keys
missing_in_en = zh_keys - en_keys
missing_in_zh = (th_keys | en_keys) - zh_keys

print(f"Missing in TH: {len(missing_in_th)}")
print(f"Missing in EN: {len(missing_in_en)}")
print(f"Missing in ZH: {len(missing_in_zh)}")
