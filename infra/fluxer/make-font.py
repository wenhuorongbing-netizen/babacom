# 界面用的粗黑体：从 Noto Sans SC（OFL）里只留网页上写死的字。用法：python make-font.py <easy目录>，要先 pip install fonttools brotli，并在 Windows 上装有 Noto Sans SC
import sys, pathlib, re
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
root = pathlib.Path(sys.argv[1])
code = ''.join(re.sub(r'//.*|/\*.*?\*/|<!--.*?-->', '', p.read_text('utf-8'), flags=0) for d in ('looks', 'tonight', 'sounds', '.') for p in (root / d).glob('*') if p.suffix in ('.js', '.html') and p.name not in ('fluxer.js',) and not (d == '.' and p.name != 'wide.js'))
chars = set(code) | set(map(chr, range(32, 127))) | set('×？！，。：')
f = instantiateVariableFont(TTFont('C:/Windows/Fonts/NotoSansSC-VF.ttf'), {'wght': 900})
o = subset.Options(); o.flavor = 'woff2'; o.name_IDs = [0, 1, 2, 13, 14]; o.layout_features = ['kern', 'palt']
s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f); f.flavor = 'woff2'
out = root / 't/night.woff2'; f.save(out); print(len(chars), out.stat().st_size)
