"""Reads SpearTek's customer catalog (a PDF) and its saved shop pages into the facts that speartek.ts builds from.

  python tools/read-speartek.py <SpearTek-Catalog.pdf> <folder with the saved /shop/ pages> <day it was read, YYYY-MM-DD>

Run in app/, with a Python that has pymupdf (pip install pymupdf). It writes server/readers/known/speartek.json: rows of the tables word for word, no prices, no pictures; of each
round or square sample of a color only one average color. Then: node tools/build-speartek.ts.
Many letters of the PDF come without a letter table. Its fonts are plain Arial, whose glyph number is the letter's code less 29, so they are read exactly, not guessed from a picture.
"""
import collections, html, json, pathlib, re, sys
import pymupdf

pdf, shop, day = sys.argv[1], pathlib.Path(sys.argv[2]), sys.argv[3]
GLYPHS = {180: '"', 179: '"', 135: '•', 191: 'fi', 192: 'fl', 242: '1/2', 244: '3/4', 490: '3/8', 491: '5/8', 182: "'", 177: '-', 4231: 'ff'}
PLAIN = {'”': '"', '“': '"', '’': "'", 'ﬁ': 'fi', 'ﬂ': 'fl', '½': '1/2', '¾': '3/4', '⅜': '3/8', '⅝': '5/8', '–': '-'}
doc = pymupdf.open(pdf)


def chars(page):
    out = []
    for t in page.get_texttrace():
        if abs(t['dir'][0] - 1) > 0.01: continue
        for u, g, o, b in t['chars']:
            s = PLAIN.get(chr(u), chr(u)) if u != 0xFFFD else GLYPHS.get(g) or (chr(g + 29) if 3 <= g <= 97 else '?')
            # Bold type is sometimes made by printing a letter twice, a hair apart.
            if any(x[2] == s and abs(x[0] - b[0]) < 1 and abs(x[1] - o[1]) < 1 for x in out[-400:]): continue
            out.append((b[0], o[1], s, b[2]))
    return out


def cells(page):
    rows = []
    for c in sorted(chars(page), key=lambda c: c[1]):
        if rows and c[1] - rows[-1][0] < 3.2: rows[-1][1].append(c)
        else: rows.append([c[1], [c]])
    out = []
    for y, line in rows:
        now = None
        for x0, _, s, x1 in sorted(line):
            if now and x0 - now['x1'] <= 5.5: now['s'] += (' ' if x0 - now['x1'] > 1.6 and s != ' ' and not now['s'].endswith(' ') else '') + s; now['x1'] = max(now['x1'], x1) if s != ' ' else now['x1']
            elif s.strip(): now = {'x0': x0, 'x1': x1, 'y': y, 's': s}; out.append(now)
    for c in out: c['s'] = ' '.join(c['s'].split())
    return out


HEAD = re.compile(r'^(Colors|Glossy Colors|Matte Colors|Ceramic Colors|Porcelain Colors|Reclaimed Brick|Artisan Brick|.*Field Tiles.*|.*Trim Pieces|Pattern Sets|.*Mosaics)$')
COLUMNS = ['Size', 'Finish', 'Edge', 'Dot/Verticals', 'UoM', 'Sq Ft/Box', 'Sq Ft/Sheet', 'SKU']
LABEL = re.compile(r"([A-Z][A-Za-z' -]*?)\s*\(?\b([A-Z]{2,7})\)")


def average(page, boxes, part=(0, 1)):
    """One color for these parts of a page, averaged as light, and how far apart (L*) its light and dark lie. `part`: only from this share to that one, dark to light, to leave out the joints of brick that is shown laid."""
    lin = lambda v: (v / 255 / 12.92 if v <= 10 else ((v / 255 + .055) / 1.055) ** 2.4)
    tab = [lin(v) for v in range(256)]; dots = []
    for box in boxes:
        px = page.get_pixmap(dpi=200, clip=pymupdf.Rect(*box)); s = px.samples
        for i in range(0, px.width * px.height * 3, 3):
            r, g, b = tab[s[i]], tab[s[i + 1]], tab[s[i + 2]]; dots.append((.2126 * r + .7152 * g + .0722 * b, r, g, b))
    dots.sort(); dots = dots[int(part[0] * len(dots)):int(part[1] * len(dots))]; n = len(dots); light = [d[0] for d in dots]; sums = [sum(d[k] for d in dots) for k in (1, 2, 3)]; back = lambda v: round(255 * (v * 12.92 if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055)); L = lambda y: 116 * y ** (1 / 3) - 16 if y > .008856 else 903.3 * y
    return '#%02x%02x%02x' % tuple(back(v / n) for v in sums), round(L(light[int(n * .9)]) - L(light[int(n * .1)]))


def halved(s):
    """Bold type on a few pages has each letter twice: "PPoommppeeiiii"."""
    words = s.split(); return ' '.join(w[::2] for w in words) if all(len(w) % 2 == 0 and w[::2] == w[1::2] for w in words) else s


def labels(inside):
    """Names of colors with their codes, where a code can also stand on the next line or a little apart."""
    out, names = [], []
    for c in inside:
        found = list(LABEL.finditer(c['s'])); span = c['x1'] - c['x0']
        for m in found: out.append((m[1].strip(), m[2], c['x0'] + span * (m.start() + m.end()) / 2 / len(c['s']), c['y']))
        if not found: names.append(c)
    codes = [c for c in names if re.fullmatch(r'\([A-Z]+\)', c['s'])]
    for c in codes:
        near = min((n for n in names if n not in codes), key=lambda n: abs((n['x0'] + n['x1'] - c['x0'] - c['x1']) / 2) + 3 * abs(n['y'] - c['y'])); out.append((near['s'], c['s'][1:-1], (near['x0'] + near['x1']) / 2, near['y'])); names.remove(near)
    return out, [n['s'] for n in names if n not in codes]


pages = []
for n in range(4, 97):
    page = doc[n]; all_ = [c for c in cells(page) if c['y'] < 750]
    twice = any(halved(c['s']) != c['s'] for c in all_ if c['y'] < 100)
    for c in all_: c['s'] = halved(c['s']) if twice or len(c['s']) > 7 else c['s']
    title = ' '.join(c['s'] for c in all_ if c['y'] < 100 and c['s'] != 'NEW'); body = [c for c in all_ if c['y'] >= 100]
    side = re.sub(r'[^A-Z/ ]', '', ''.join(chr(u) if u != 0xFFFD else GLYPHS.get(g) or chr(g + 29) for t in page.get_texttrace() if abs(t['dir'][0] - 1) > .01 for u, g, *_ in t['chars']))
    heads = [c for c in body if HEAD.match(c['s'])]; heads = [h for h in heads if h['s'] != 'Mosaics' or 'Size' in ' '.join(c['s'] for c in body if 0 < c['y'] - h['y'] < 26)]
    out = {'page': n + 1, 'title': title.replace(' Continued', ''), 'side': side.strip(), 'colors': [], 'tables': []}
    if 'Continued' in title and not heads: continue
    for k, h in enumerate(heads):
        end = min([x['y'] for x in heads if x['y'] > h['y'] + 3] + [750]) - 2; inside = [c for c in body if h['y'] + 2 < c['y'] < end]
        top = next((c for c in inside if re.match(r'^S?ize', c['s'].replace('SS', 'S')) and c['x0'] < 130), None)
        if not top:
            found, loose = labels(inside)
            for name, code, x, y in found:
                # The sample stands over its label. Brick is shown laid: Heirloom in pale mortar, Hera in dark.
                avg = average(page, [(x - 26, y - 62, x + 26, y - 26)], (0, .6) if title == 'Heirloom' else (.3, 1)) if title in ('Heirloom', 'Hera') else average(page, [(x - 14, y - 52, x + 14, y - 28)])
                out['colors'].append({'group': '' if h['s'] == 'Colors' else h['s'], 'name': name, 'code': code, 'color': avg[0], 'spread': avg[1]})
            if loose: out['loose'] = loose
            continue
        cols = {}
        for c in inside:
            if abs(c['y'] - top['y']) < 5:
                name = next((k for k in COLUMNS if c['s'].lower().replace(' ', '').startswith(k.lower().replace(' ', ''))), 'Size' if c is top else 'Price')
                cols.setdefault(name, (c['x0'] + c['x1']) / 2)
        if 'SKU' not in cols: cols['SKU'] = 445
        under = [c for c in inside if c['y'] > top['y'] + 5]; first = [c for c in under if c['x0'] < top['x1'] + 12 and c['x0'] < 100 and re.search(r'\d|Pattern|Lantern|Octagon|Design', c['s'])]; rows = [{'_y': c['y'], 'Size': c['s'], '_c': c} for c in first]
        for c in sorted(under, key=lambda c: (c['y'], c['x0'])):
            if any(r['_c'] is c for r in rows) or not rows: continue
            r = min(rows, key=lambda r: abs(r['_y'] - c['y'])); mid = (c['x0'] + c['x1']) / 2; name = min(cols, key=lambda k: abs(cols[k] - mid)) if c['x0'] < cols['SKU'] - 55 else 'SKU'
            if name == 'SKU' or abs(r['_y'] - c['y']) < 12: r[name] = f"{r[name]} {c['s']}" if name in r else c['s']
        out['tables'].append({'title': h['s'], 'rows': [{k: v for k, v in r.items() if k[0] != '_' and k != 'Price'} for r in rows]})
    # A collection in one color has no sample: the band behind its title shows the tile.
    if not out['colors']: a = average(page, [(115, 38, 490, 52), (115, 97, 490, 106)]); out['band'] = {'color': a[0], 'spread': a[1]}
    pages.append(out)

gone = sorted({w for n in (97,) for c in cells(doc[n]) for w in re.findall(r'\b[A-Z][A-Z0-9./()]{6,}\b', c['s'])})
site = {}
for f in sorted(shop.glob('*.html')):
    t = re.sub(r'<(script|style)[\s\S]*?</\1>', '', f.read_text(encoding='utf8')); t = ' '.join(re.sub(r'[\u200b\ufeff]', '', html.unescape(re.sub(r'<[^>]+>', ' ', t))).split())
    m = re.search(r'Contact Us Contact Us (.*?)Your Dynamic Snippet', t); v = m and re.search(r'(V\d) Variation(.*)', re.sub(r'View (Our|T).*', '', m[1]))
    site[f.stem] = {'body': (re.search(r'Product Type : (Natural Stone|\w+)', m[1] if m else '') or ['', ''])[1], 'variation': re.findall(r'V\d', m[1]) if v else [], 'rated': re.sub(r'\bSizes?\b', '', v[2]).strip() if v else ''}
path = pathlib.Path('server/readers/known/speartek.json')
path.write_text(json.dumps({'read': day, 'edition': 'November 6, 2026', 'pages': pages, 'discontinued': gone, 'site': site}, ensure_ascii=False, indent=1) + '\n', encoding='utf8', newline='\n')
print(len(pages), 'pages', sum(len(t['rows']) for p in pages for t in p['tables']), 'rows', sum(len(p['colors']) for p in pages), 'colors')
