"""Build slide-backed formulas and scoped corrections without changing the ASR source."""
import html, json, re
from pathlib import Path

ASSETS = Path(__file__).resolve().parents[1] / 'assets'


def choose_model(requested, device):
    if requested and requested != 'auto':
        return requested
    return 'large-v3-turbo' if device == 'cuda' else 'small'


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def corrected_rows(root, data):
    source = root / 'transcript-reviewed.json'
    if not source.exists():
        source = root / 'transcript.json'
    rows = read_json(source)
    rules = data.get('caption_terms', [])
    slides = {s['id'] for s in data.get('slides', [])}
    for rule in rules:
        if (not rule['from'].strip() or not rule['to'].strip()
                or not 0 <= rule['start'] < rule['end']
                or (rule.get('slide') not in slides and not rule.get('audio_note','').strip())):
            raise ValueError('字幕校正需要有效时段及课件编号或回听依据')
    for row in rows:
        terms = {}
        for r in rules:
            if r['start'] <= row['start'] < r['end'] and r['from'] in row['text']:
                if terms.setdefault(r['from'], r['to']) != r['to']:
                    raise ValueError('同一时段的术语校正冲突')
        if terms:
            pattern = '|'.join(map(re.escape, sorted(terms, key=len, reverse=True)))
            row['text'] = re.sub(pattern, lambda m: terms[m[0]], row['text'])
    return rows


def formula_notes(root, data, notes):
    slides = {s['id']: s for s in data.get('slides', [])}
    def replace(match):
        spec = data['formulas'][match[1]]
        if spec.get('slide') and spec['slide'] not in slides:
            raise ValueError('公式来源课件不存在')
        tex = spec.get('tex', '').strip()
        if not tex:
            raise ValueError('公式需要按课件录入 LaTeX')
        result = '<div class="lecture-math">'+html.escape(tex)+'</div>'
        for field, label in [('conditions','适用条件'),('symbols','符号说明')]:
            if spec.get(field):
                result += '<p><b>'+label+'</b>　'+html.escape(spec[field])+'</p>'
        steps = spec.get('derivation', [])
        if steps:
            if not isinstance(steps, list):
                raise ValueError('推导应按步骤填写')
            result += '<details class="math-proof"><summary><span>查看推导</span><span>收起推导</span></summary>'
            for step in steps:
                if step.get('text'):
                    result += '<p>'+html.escape(step['text'])+'</p>'
                if step.get('tex'):
                    result += '<div class="lecture-math">'+html.escape(step['tex'])+'</div>'
            result += '</details>'
        return result
    return re.sub(r'\{\{formula:([\w.-]+)\}\}', replace, notes)


def math_assets(page):
    if 'lecture-math' not in page and 'data-tex' not in page:
        return page
    bundle = (ASSETS / 'katex.min.js').read_text(encoding='utf8')
    return page.replace('</html>', '''<style>
.math-proof>summary{display:inline-flex;align-items:center;min-height:42px;cursor:pointer;padding:0 14px;border-radius:9px;border:1px solid var(--line,#657793);color:var(--blue,currentColor);font-size:15px}
.math-proof>summary::-webkit-details-marker{display:none}
.math-proof>summary span+span,.math-proof[open]>summary span:first-child{display:none}
.math-proof[open]>summary span+span{display:inline}
.math-proof[open]{padding-bottom:.6em}
.math-proof>summary:after{content:"⌄";margin-left:8px}
.math-proof[open]>summary:after{transform:rotate(180deg)}
@media print{.math-proof{display:none!important}}
.lecture-math,[data-tex]{display:block;max-width:100%;overflow-x:auto;padding:.65em 0;font-size:clamp(22px,2.2vw,30px);text-align:center}
.lecture-math math,[data-tex] math{font-family:"Cambria Math","STIX Two Math",math}
span[data-tex]{display:inline;font-size:1.1em;padding:0}@media print{.lecture-math,[data-tex]{font-size:17pt;overflow:visible;break-inside:avoid}}
</style><script id="offline-katex">''' + bundle + '''
</script><script id="lecture-equations">
for(const el of document.querySelectorAll('.lecture-math,[data-tex]')){
 const tex=el.dataset.tex||el.textContent;
 try{el.innerHTML=katex.renderToString(tex,{output:'mathml',displayMode:true,trust:false,throwOnError:true,maxExpand:500,maxSize:20})}
 catch{el.textContent=tex}
}
</script></html>''')

