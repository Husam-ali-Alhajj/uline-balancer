"""A minimal SVG line chart for the experiment results, so the report charts need no plotting library."""

from __future__ import annotations

from html import escape

WIDTH, HEIGHT = 420, 280
LEFT, RIGHT, TOP, BOTTOM = 62, 16, 36, 48
INK, GRID, LINE = "#1f2937", "#e5e7eb", "#2563eb"


def _nice_max(value: float) -> float:
    if value <= 0:
        return 1.0
    step = 10 ** len(str(int(value))) / 10 if value >= 1 else 0.1
    while step * 10 < value:
        step *= 10
    for factor in (1, 2, 4, 8, 10):  # four grid intervals give round tick values
        if value <= step * factor:
            return step * factor
    return value


def panel(x_labels: list[str], values: list[float], title: str, x_title: str, y_title: str) -> str:
    """One chart. The x values are categories (equally spaced), so unevenly spaced settings stay readable."""
    plot_w = WIDTH - LEFT - RIGHT
    plot_h = HEIGHT - TOP - BOTTOM
    y_max = _nice_max(max(values) * 1.05)
    n = len(values)

    def px(i: int) -> float:
        return LEFT + (plot_w * i / (n - 1) if n > 1 else plot_w / 2)

    def py(v: float) -> float:
        return TOP + plot_h * (1 - v / y_max)

    parts = [f'<text x="{WIDTH / 2}" y="20" text-anchor="middle" font-size="14" '
             f'font-weight="600" fill="{INK}">{escape(title)}</text>']
    for k in range(5):
        v = y_max * k / 4
        y = py(v)
        parts.append(f'<line x1="{LEFT}" x2="{WIDTH - RIGHT}" y1="{y:.1f}" y2="{y:.1f}" '
                     f'stroke="{GRID}"/>')
        parts.append(f'<text x="{LEFT - 6}" y="{y + 4:.1f}" text-anchor="end" font-size="11" '
                     f'fill="{INK}">{v:.3g}</text>')
    for i, label in enumerate(x_labels):
        parts.append(f'<text x="{px(i):.1f}" y="{TOP + plot_h + 16}" text-anchor="middle" font-size="11" '
                     f'fill="{INK}">{escape(label)}</text>')
    points = " ".join(f"{px(i):.1f},{py(v):.1f}" for i, v in enumerate(values))
    parts.append(f'<polyline points="{points}" fill="none" stroke="{LINE}" stroke-width="2"/>')
    parts += [f'<circle cx="{px(i):.1f}" cy="{py(v):.1f}" r="3.5" fill="{LINE}"><title>{escape(x_labels[i])}: '
              f'{v:.4g}</title></circle>' for i, v in enumerate(values)]
    parts.append(f'<text x="{LEFT + plot_w / 2}" y="{HEIGHT - 10}" text-anchor="middle" '
                 f'font-size="12" fill="{INK}">{escape(x_title)}</text>')
    cy = TOP + plot_h / 2
    parts.append(f'<text x="{14}" y="{cy}" text-anchor="middle" font-size="12" fill="{INK}" '
                 f'transform="rotate(-90 {14} {cy})">{escape(y_title)}</text>')
    return "\n".join(parts)


def figure(panels: list[str]) -> str:
    width = WIDTH * len(panels)
    body = "\n".join(f'<g transform="translate({WIDTH * i},0)">\n{p}\n</g>' for i, p in enumerate(panels))
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{HEIGHT}" '
            f'viewBox="0 0 {width} {HEIGHT}" font-family="Arial, sans-serif">\n'
            f'<rect width="100%" height="100%" fill="white"/>\n{body}\n</svg>\n')
