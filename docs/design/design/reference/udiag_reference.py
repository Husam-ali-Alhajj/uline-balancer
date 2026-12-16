"""Reference layout for the U diagram (geometry and numbering rules).
Port this to a React SVG component with the same numbers. Not part of the app.
Input: list of operators, each {'n', 'front': [(task_id, seconds)], 'back': [...], 'work', 'pct'}.
Workstation boxes are numbered S1.. along the U: fronts of the arm operators top to bottom,
fronts of the bottom operators left to right, backs of the bottom operators right to left,
backs of the arm operators bottom to top. A side with no tasks gets no box.
"""
FONT="'IBM Plex Sans',system-ui,sans-serif"
MONO="'IBM Plex Mono',ui-monospace,Menlo,monospace"
NAVY='#142331'; NAVY2='#203647'; STEEL='#526574'; TEAL='#087E78'; TEAL2='#159A91'
BG='#F3F5F5'; TEXT='#19272F'; TEXT2='#5C6B74'; BORDER='#DCE3E5'; SEL='#E4F1F0'
HATCH='repeating-linear-gradient(45deg,#BCCBD1 0 3px,#E9EFF0 3px 6px)'
import math

CONV='#D5DBDF'; FLOW='#D9694A'; FLOWT='#B4472C'; RING='#5CD1C6'

def layout_k(N, W, BW, per=6, M=8, gb=30, g2=14):
    """How many stations sit on the bottom row: grows with the station count, limited by the width."""
    step = BW + g2
    wmin1 = 2*(M + BW/2 + 26 + gb + BW)
    kcap = 1 + max(0, int((W - wmin1) // (2*step)))
    return max(1, min(N, math.ceil(N/per), kcap))

def min_width(k, BW, M=8, gb=30, g2=14):
    return 2*(M + BW/2 + 26 + gb + BW + (k-1)*(BW+g2))

def udiag(stations, W=560, sel=None, mode='full', BW=140, hl=None, pop=None, uid='u', note=True, k=None):
    full = (mode == 'full')
    hl = hl or {}
    N = len(stations)
    M = 8; gb = 30; g2 = 14
    if k is None: k = layout_k(N, W, BW, M=M, gb=gb, g2=g2)
    k = max(1, min(N, k))
    W = max(W, min_width(k, BW, M, gb, g2))
    Lx = M + BW/2; Rx = W - M - BW/2; CX = W/2
    R = 19 if full else 12
    TR = 24; HH = 28
    G = 26 if full else 14
    cw = 32 if full else 31; ch = 18 if full else 16
    pos = {}
    band = []; conv = []; arrows = []; lines = []; boxes = []; hubs = []; labels = []; over = []

    def bh(tasks):
        if not tasks: return 0
        return (HH + len(tasks)*TR + 8) if full else 28

    def chip(x, y, tid, side):
        pos[tid] = (x+cw/2, y+ch/2)
        if side == 'Front':
            r = '<rect x="%.1f" y="%.1f" width="%d" height="%d" rx="3" fill="#fff"/>' % (x, y, cw, ch); tc = NAVY
        else:
            r = '<rect x="%.1f" y="%.1f" width="%d" height="%d" rx="3" fill="none" stroke="#fff" stroke-width="1.5"/>' % (x+.75, y+.75, cw-1.5, ch-1.5); tc = '#fff'
        r += '<text x="%.1f" y="%.1f" text-anchor="middle" font-family="%s" font-size="%s" font-weight="600" fill="%s">%s</text>' % (x+cw/2, y+ch/2+4, MONO, 11.5 if full else 10.5, tc, tid)
        kk = hl.get(tid)
        if kk:
            dash = '' if kk == 'sel' else ' stroke-dasharray="3 2"'
            r += '<rect x="%.1f" y="%.1f" width="%d" height="%d" rx="5" fill="none" stroke="%s" stroke-width="2"%s/>' % (x-3, y-3, cw+6, ch+6, RING, dash)
        return r

    def box(cx, cy, tasks, label, side, selected):
        h = bh(tasks); x = cx - BW/2; y = cy - h/2
        stroke = ' stroke="%s" stroke-width="2.5"' % RING if selected else ''
        s = '<rect x="%.1f" y="%.1f" width="%d" height="%.1f" rx="6" fill="%s"%s/>' % (x, y, BW, h, NAVY2, stroke)
        if full:
            s += '<text x="%.1f" y="%.1f" font-family="%s" font-size="13" font-weight="600" fill="#fff">%s</text>' % (x+10, y+19, MONO, label)
            for i, (tid, t) in enumerate(tasks):
                ty = y + HH + i*TR + (TR-ch)/2
                s += chip(x+10, ty, tid, side)
                s += '<text x="%.1f" y="%.1f" font-family="%s" font-size="12" fill="#C3D0DA">%s s</text>' % (x+10+cw+10, ty+ch-4.5, MONO, t)
        else:
            s += '<text x="%.1f" y="%.1f" font-family="%s" font-size="11.5" font-weight="600" fill="#fff">%s</text>' % (x+8, cy+4, MONO, label)
            for i, (tid, t) in enumerate(tasks):
                s += chip(x+36+i*(cw+4), cy-ch/2, tid, side)
        return s

    def hub(cx, cy, n, selected):
        st = ' stroke="%s" stroke-width="3"' % RING if selected else ''
        s = '<circle cx="%.1f" cy="%.1f" r="%d" fill="%s"%s/>' % (cx, cy, R, TEAL, st)
        s += '<text x="%.1f" y="%.1f" text-anchor="middle" font-family="%s" font-size="%s" font-weight="600" fill="#fff">W%d</text>' % (cx, cy+(4.3 if full else 3.6), MONO, 12.5 if full else 9.5, n)
        return s

    def caption(cx, cy, st, right=False, halo=False):
        hs = ' stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke"' if halo else ''
        if not full:
            return '<text x="%.1f" y="%.1f" font-family="%s" font-size="11" fill="%s"%s>%d%%</text>' % (cx+R+7, cy+4, MONO, TEXT2, hs, st['pct'])
        if right:
            return '<text x="%.1f" y="%.1f" font-family="%s" font-size="12" fill="%s"%s>%d s · %d%%</text>' % (cx+R+10, cy+4, MONO, TEXT2, hs, st['work'], st['pct'])
        s = '<text x="%.1f" y="%.1f" text-anchor="middle" font-family="%s" font-size="12" fill="%s">%d s · %d%%</text>' % (cx, cy+R+15, MONO, TEXT2, st['work'], st['pct'])
        bw = 76
        s += '<rect x="%.1f" y="%.1f" width="%d" height="5" rx="1" fill="url(#h%s)"/><rect x="%.1f" y="%.1f" width="%.1f" height="5" rx="1" fill="%s"/>' % (cx-bw/2, cy+R+21, bw, uid, cx-bw/2, cy+R+21, bw*st['pct']/100, TEAL)
        return s

    def tri(x, y, d):
        if d == 'down': return '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s"/>' % (x-5, y-5, x+5, y-5, x, y+5, FLOW)
        if d == 'up':   return '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s"/>' % (x-5, y+5, x+5, y+5, x, y-5, FLOW)
        return '<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s"/>' % (x-5, y-5, x-5, y+5, x+5, y, FLOW)

    def dash(x1, y1, x2, y2):
        return '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5" stroke-dasharray="5 4"/>' % (x1, y1, x2, y2, TEAL2)

    y0 = 66 if full else 58
    cur = y0
    arm = stations[:N-k]; bot = stations[N-k:]
    order = [(st['n'], 'Front') for st in arm if st['front']] + [(st['n'], 'Front') for st in bot if st['front']] \
          + [(st['n'], 'Back') for st in reversed(bot) if st['back']] + [(st['n'], 'Back') for st in reversed(arm) if st['back']]
    lab = {key: 'S%d' % (i+1) for i, key in enumerate(order)}
    for idx, st in enumerate(arm):
        h = max(bh(st['front']), bh(st['back']), 28)
        cy = cur + G/2 + h/2
        sel_ = (sel == st['n'])
        if sel_: band.append('<rect x="0" y="%.1f" width="%d" height="%.1f" rx="6" fill="%s"/>' % (cur+2, W, h+G-4, SEL))
        if st['front']: boxes.append(box(Lx, cy, st['front'], lab[(st['n'], 'Front')], 'Front', sel_)); lines.append(dash(Lx+BW/2, cy, CX-R, cy))
        if st['back']:  boxes.append(box(Rx, cy, st['back'], lab[(st['n'], 'Back')], 'Back', sel_));  lines.append(dash(CX+R+(36 if not full else 0), cy, Rx-BW/2, cy))
        hubs.append(hub(CX, cy, st['n'], sel_)); hubs.append(caption(CX, cy, st))
        cur += h + G
        if idx < len(arm)-1:
            arrows.append(tri(Lx, cur, 'down')); arrows.append(tri(Rx, cur, 'up'))
    # bottom row: k stations, nested pairs around the centre
    yB0 = cur
    pitch = 2*R + (22 if full else 8)
    c0 = yB0 + R + (24 if full else 8)
    hbot = max([bh(s['front']) for s in bot] + [bh(s['back']) for s in bot] + [28])
    boxTop = c0 + (k-1)*pitch + R + (50 if full else 30)
    yb = boxTop + hbot/2
    step = BW + g2
    for m, st in enumerate(bot):                      # m = 0 is the outermost pair
        inner = k-1-m
        cyc = c0 + m*pitch
        sel_ = (sel == st['n'])
        xF = CX - gb - BW/2 - inner*step; xB = CX + gb + BW/2 + inner*step
        if sel_ and k == 1:
            band.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="8" fill="%s"/>' % (Lx+16, cyc-R-8, Rx-Lx-32, yb+hbot/2+8-(cyc-R-8), SEL))
        if st['front']:
            boxes.append(box(xF, yb, st['front'], lab[(st['n'], 'Front')], 'Front', sel_))
            lines.append(dash(CX-9, cyc+R-2, xF, yb-bh(st['front'])/2-3))
        if st['back']:
            boxes.append(box(xB, yb, st['back'], lab[(st['n'], 'Back')], 'Back', sel_))
            lines.append(dash(CX+9, cyc+R-2, xB, yb-bh(st['back'])/2-3))
        hubs.append(hub(CX, cyc, st['n'], sel_)); hubs.append(caption(CX, cyc, st, right=True, halo=(k >= 2)))
    mid = (yB0 + (yb - 18))/2
    arrows.append(tri(Lx, mid, 'down')); arrows.append(tri(Rx, mid, 'up'))
    arrows.append(tri(CX, yb, 'right'))
    rr = 18
    conv.append('<path d="M%.1f %.1f V%.1f Q%.1f %.1f %.1f %.1f H%.1f Q%.1f %.1f %.1f %.1f V%.1f" fill="none" stroke="%s" stroke-width="16" stroke-linejoin="round"/>' % (Lx, y0-4, yb-rr, Lx, yb, Lx+rr, yb, Rx-rr, Rx, yb, Rx, yb-rr, y0-4, CONV))
    labels.append('<text x="%.1f" y="16" font-family="%s" font-size="14" font-weight="600" fill="%s">Parts in</text>' % (M, FONT, FLOWT))
    labels.append('<text x="%.1f" y="33" font-family="%s" font-size="12" fill="%s">Front side</text>' % (M, FONT, TEXT2))
    labels.append('<text x="%.1f" y="16" text-anchor="end" font-family="%s" font-size="14" font-weight="600" fill="%s">Parts out</text>' % (W-M, FONT, FLOWT))
    labels.append('<text x="%.1f" y="33" text-anchor="end" font-family="%s" font-size="12" fill="%s">Back side</text>' % (W-M, FONT, TEXT2))
    a0 = 40 if full else 38
    labels.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="3"/><polygon points="%.1f,%d %.1f,%d %.1f,%d" fill="%s"/>' % (Lx, a0, Lx, y0-12, FLOW, Lx-6, y0-12, Lx+6, y0-12, Lx, y0, FLOW))
    labels.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%d" stroke="%s" stroke-width="3"/><polygon points="%.1f,%d %.1f,%d %.1f,%d" fill="%s"/>' % (Rx, y0-12, Rx, a0+12, FLOW, Rx-6, a0+12, Rx+6, a0+12, Rx, a0, FLOW))
    labels.append('<text x="%.1f" y="22" text-anchor="middle" font-family="%s" font-size="12.5" font-weight="500" fill="%s">Open end</text>' % (CX, FONT, TEXT2))
    if full and note:
        labels.append('<text x="%.1f" y="40" text-anchor="middle" font-family="%s" font-size="12" font-style="italic" fill="%s">Operators move between opposite arms</text>' % (CX, FONT, TEAL))
    ylab = yb + hbot/2 + 20
    labels.append('<text x="%.1f" y="%.1f" text-anchor="middle" font-family="%s" font-size="12.5" font-weight="500" fill="%s">Closed end</text>' % (CX, ylab, FONT, TEXT2))
    H = ylab + 12
    if pop:
        tid, lns = pop
        px, py = pos[tid]
        pw = 168; ph = 14 + 18*len(lns)
        x0 = 6; y1 = yb + hbot/2 + 12
        over.append('<g filter="url(#sh%s)"><rect x="%.1f" y="%.1f" width="%d" height="%.1f" rx="6" fill="%s"/></g>' % (uid, x0, y1, pw, ph, NAVY))
        over.append('<polygon points="%.1f,%.1f %.1f,%.1f %.1f,%.1f" fill="%s"/>' % (px-6, y1+1, px+6, y1+1, px, y1-7, NAVY))
        for i, (t, strong) in enumerate(lns):
            over.append('<text x="%.1f" y="%.1f" font-family="%s" font-size="12.5" %s fill="%s">%s</text>' % (x0+12, y1+22+i*18, MONO if strong else FONT, 'font-weight="600"' if strong else '', '#fff' if strong else '#C3D0DA', t))
        H = max(H, y1 + ph + 10)
    defs = ('<defs><pattern id="h%s" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#E9EFF0"/><line x1="0" y1="0" x2="0" y2="6" stroke="#B3C4CB" stroke-width="2.5"/></pattern>'
            '<filter id="sh%s" x="-20%%" y="-20%%" width="140%%" height="160%%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#142331" flood-opacity="0.28"/></filter></defs>') % (uid, uid)
    svg = '<svg viewBox="0 0 %d %.0f" width="%d" height="%.0f" style="display:block;width:100%%;height:auto;max-width:%dpx" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="U-shaped line: %d operators, each serving two opposite workstations on a conveyor">%s%s%s%s%s%s%s%s%s</svg>' % (
        W, H, W, H, W, N, defs, ''.join(band), ''.join(conv), ''.join(lines), ''.join(arrows), ''.join(boxes), ''.join(hubs), ''.join(labels), ''.join(over))
    return svg

def legend_u():
    def item(icon, text): return '<span style="display:inline-flex;align-items:center;gap:7px">%s%s</span>' % (icon, text)
    box = '<svg width="34" height="16" viewBox="0 0 34 16" aria-hidden="true"><rect width="34" height="16" rx="3" fill="%s"/>%s</svg>'
    f = box % (NAVY2, '<rect x="5" y="3" width="24" height="10" rx="2" fill="#fff"/>')
    b = box % (NAVY2, '<rect x="5.75" y="3.75" width="22.5" height="8.5" rx="2" fill="none" stroke="#fff" stroke-width="1.5"/>')
    op = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="%s"/></svg>' % TEAL
    cv = '<svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true"><rect width="26" height="8" rx="2" fill="%s"/></svg>' % CONV
    fl = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><polygon points="2,2 12,2 7,12" fill="%s"/></svg>' % FLOW
    return '<div style="display:flex;flex-wrap:wrap;gap:8px 18px;font-size:12.5px;color:%s;margin-top:12px">%s%s%s%s%s</div>' % (
        TEXT2, item(f, 'Front task'), item(b, 'Back task'), item(op, 'Operator (W)'), item(cv, 'Conveyor'), item(fl, 'Part flow'))
