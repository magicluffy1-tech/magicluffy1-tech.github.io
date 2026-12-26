#!/usr/bin/env python3
"""tools/guide/*.md 와 rules.json 을 record-writer.html 안의 내장본(오프라인용 예비)으로 복사한다.
지침을 고친 뒤 실행:  python3 tools/guide/build_embed.py
(앱은 평소 GitHub의 guide/ 파일을 직접 불러오므로, 이 스크립트는 인터넷이 안 될 때의 예비본을 맞추는 용도다.)"""
import json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
html = os.path.join(here, '..', 'record-writer.html')
keys = ['style', 'common', 'behavior', 'autonomy', 'career', 'subject']
guide = {k: open(os.path.join(here, k + '.md'), encoding='utf-8').read().strip() + '\n' for k in keys}
rules = json.load(open(os.path.join(here, 'rules.json'), encoding='utf-8'))
def js(o): return json.dumps(o, ensure_ascii=False).replace('</', '<\\/')
block = ('/*GUIDE_EMBED_START*/\nvar GUIDE_DEFAULT=' + js(guide) + ';\nvar RULES_DEFAULT=' + js(rules) + ';\n/*GUIDE_EMBED_END*/')
t = open(html, encoding='utf-8').read()
new, n = re.subn(r'/\*GUIDE_EMBED_START\*/.*?/\*GUIDE_EMBED_END\*/', lambda m: block, t, flags=re.S)
if n != 1: sys.exit('내장 구역 표시를 찾지 못했습니다')
open(html, 'w', encoding='utf-8').write(new)
print('내장본 갱신 완료:', {k: len(v) for k, v in guide.items()}, '규칙 버전', rules.get('version'))
