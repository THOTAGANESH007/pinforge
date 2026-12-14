#!/usr/bin/env python3
"""Reads every register description out of ST's reference manual RM0008 (text made with `pdftotext -layout RM0008.pdf rm.txt`):
section, register name, address offset, reset value (with its undefined bits) and, for every bit, its name and its access type as printed
in the register diagram (rw, r, w, rc_w0, rc_w1, rs, rt_w, t; no access mark = reserved).
The access types are read from the diagram by column: each mark belongs to the bit number printed above it.
usage: python3 rmparse.py rm.txt > rm.json"""
import sys, re, json

L = open(sys.argv[1], encoding='utf-8', errors='replace').read().split('\n')
ACC = {'rw', 'r', 'w', 'rc_w0', 'rc_w1', 'rs', 'rt_w', 't', 'rc_r', 'Res.', 'Res', 'w1', 'rc_w', 'r/w', 'rw/ro'}
SEC = re.compile(r'^\s*(\d+\.\d+(?:\.\d+)+)\s+(.*)$')
out = []

def numrow(line):
    """bit-number row of a diagram: [(bit, x-centre)] or None"""
    toks = [(m.group(), (m.start() + m.end() - 1) / 2) for m in re.finditer(r'\S+', line)]
    if len(toks) < 4 or not all(t.isdigit() for t, _ in toks): return None
    v = [int(t) for t, _ in toks]
    if any(v[i] != v[i + 1] + 1 for i in range(len(v) - 1)): return None
    return [(int(t), x) for t, x in toks]

def chapter_of(i):
    for j in range(i, max(0, i - 400000), -1):
        m = re.match(r'^(\d+)\s{2,}(\S.*)$', L[j])
        if m and int(m.group(1)) < 40 and not re.search(r'\.\s\.\s\.', L[j]) and re.search(r'[a-z]', m.group(2)) and len(m.group(2)) < 90:
            return int(m.group(1)), m.group(2).strip()
    return 0, ''

for i, line in enumerate(L):
    if not re.match(r'^\s*Address( offset)?\s*:', line): continue
    # the heading: the section-number line just above (it may continue on the next line)
    h = None
    for j in range(i - 1, max(0, i - 12), -1):
        if re.search(r'\.\s\.\s\.', L[j]): continue
        if SEC.match(L[j]) or re.search(r'\(([A-Z][A-Za-z0-9]*_[A-Za-z0-9_]*)\)\s*$', L[j]): h = j; break
    if h is None: continue
    title = ' '.join(L[k].strip() for k in range(h, min(i, h + 2)))
    sec = SEC.match(L[h]).group(1) if SEC.match(L[h]) else ''
    names = re.findall(r'\(([A-Z][A-Za-z0-9_]*[A-Za-z0-9])\)', title)
    names = [n for n in names if '_' in n]
    if not names: continue
    off = re.sub(r'^\s*Address( offset)?\s*:?\s*', '', line).strip()
    # reset value
    rv = None; rmask = 0xFFFFFFFF; rtext = ''
    for k in range(i, i + 25):
        if k > i and re.match(r'^\s*Address( offset)?\s*:', L[k]): break
        if re.search(r'Reset value\s*:?\s*undefined', L[k], re.I): rtext = L[k].strip(); rmask = 0; break
        m = re.search(r'Reset value\s*:?\s*(0x[0-9A-Fa-fXx ]+)', L[k])
        if m:
            rtext = L[k].strip()
            hx = re.sub(r'\s', '', m.group(1))[2:]
            hx = re.sub(r'[^0-9A-Fa-fXx].*$', '', hx)
            if hx:
                rv = int(re.sub(r'[Xx]', '0', hx), 16)
                rmask = 0
                for q, c in enumerate(reversed(hx)):
                    if c not in 'Xx': rmask |= 0xF << (4 * q)
            break
    # diagram: bit-number rows and the access marks under them
    acc = {}; cols = None; k = i + 1; end = min(len(L), i + 60); width = 0
    while k < end and not re.match(r'^\s*Bits?\s+\d', L[k]):
        nr = numrow(L[k])
        if nr: cols = nr; width = max(width, nr[0][0] + 1)
        elif cols:
            toks = [(m.group(), (m.start() + m.end() - 1) / 2) for m in re.finditer(r'\S+', L[k])]
            if toks and all(t in ACC for t, _ in toks):
                for t, x in toks:
                    b = min(cols, key=lambda c: abs(c[1] - x))[0]
                    acc[b] = 'res' if t.startswith('Res') else ('rw' if t in ('rw/ro', 'r/w') else t)
        k += 1
    # bit descriptions: "Bit n NAME: ..." / "Bits a:b NAME[..]: ..."
    bits = []; k2 = k
    while k2 < min(len(L), k + 600):
        if k2 > k and (re.match(r'^\s*Address( offset)?\s*:', L[k2]) or (SEC.match(L[k2]) and re.search(r'\([A-Z][A-Z0-9_x]+\)', L[k2]))): break
        if bits and re.search(r'bit definitions for connectivity line', L[k2], re.I): break   # AFIO_MAPR: a second layout for other parts follows
        m = re.match(r'^\s*Bits?\s+(\d+)(?:\s*:\s*(\d+))?\s+(.*)$', L[k2])
        if m:
            hi = int(m.group(1)); lo = int(m.group(2)) if m.group(2) else hi
            if lo > hi: hi, lo = lo, hi
            txt = m.group(3).strip()
            nm = re.match(r'^([A-Za-z][A-Za-z0-9_]*)(\[[^\]]*\])?\s*:', txt)
            name = nm.group(1) if nm else ('Reserved' if txt.lower().startswith('reserved') else txt.split(':')[0][:30])
            a = sorted({acc.get(b, '') for b in range(lo, hi + 1)})
            bits.append(dict(name=name, hi=hi, lo=lo, acc=[acc.get(b, '') for b in range(hi, lo - 1, -1)], text=txt[:160]))
        k2 += 1
    # the text below the diagram is authoritative: a bit it calls reserved is reserved even if the drawing puts a mark under it (USART_CR2 bit 4)
    for b in bits:
        if b['name'] == 'Reserved' or b['text'].lower().startswith('reserved'):
            for q in range(b['lo'], b['hi'] + 1): acc[q] = 'res'
    # a field drawn with fewer access marks than bits (WWDG_CFR): every bit of the field has the access of the marks it has
    for b in bits:
        if b['name'] == 'Reserved': continue
        marks = {acc.get(q) for q in range(b['lo'], b['hi'] + 1)} - {None, 'res'}
        if len(marks) == 1:
            m = marks.pop()
            for q in range(b['lo'], b['hi'] + 1):
                if acc.get(q) in (None, 'res'): acc[q] = m
    ch = chapter_of(h)
    out.append(dict(sec=sec, chapter=ch[0], chtitle=ch[1], names=names, title=title, off=off, reset=rv, rmask=rmask, rtext=rtext,
                    width=width or 32, acc={str(b): a for b, a in acc.items()}, bits=bits, line=i + 1))
json.dump(out, sys.stdout, indent=0)
