import { rCircleParams, xCircleParams } from '../math/smith.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const CHART_R = 205;

export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Create an SVG <text> element with an italic variable symbol and subscript <tspan>
 * so diagram labels match printed textbook figures without monospace text.
 */
export function svgSubLabel(x, y, base, sub, attrs = {}) {
  const t = svgEl('text', {
    x,
    y,
    'font-family': 'Newsreader, Georgia, serif',
    'font-size': 12.5,
    'font-style': attrs.italic === false ? 'normal' : 'italic',
    'font-weight': attrs.weight || 600,
    fill: attrs.fill || '#1c1b19',
    ...attrs,
  });
  t.textContent = base;
  if (sub) {
    const ts = svgEl('tspan', {
      dy: 3,
      'font-size': 9,
      'font-style': 'italic',
      'font-weight': 500,
    });
    ts.textContent = sub;
    t.appendChild(ts);
  }
  return t;
}

export function gToSvg(p, q) {
  return { x: p * CHART_R, y: -q * CHART_R };
}

export function svgToG(x, y) {
  return { re: x / CHART_R, im: -y / CHART_R };
}

export function buildSmithBackdrop(defsIdPrefix, options = {}) {
  const { showAdmittanceGrid = false } = options;
  const g = svgEl('g');

  const defs = svgEl('defs');
  const clip = svgEl('clipPath', { id: `${defsIdPrefix}-unit-clip` });
  clip.appendChild(svgEl('circle', { cx: 0, cy: 0, r: CHART_R }));
  defs.appendChild(clip);

  const mkMarker = (id, color) => {
    const m = svgEl('marker', {
      id,
      viewBox: '0 0 10 10',
      refX: 8,
      refY: 5,
      markerWidth: 6,
      markerHeight: 6,
      orient: 'auto-start-reverse',
    });
    m.appendChild(svgEl('path', { d: 'M 0 1.5 L 8.5 5 L 0 8.5 z', fill: color }));
    return m;
  };
  defs.appendChild(mkMarker(`${defsIdPrefix}-arrow-ink`, '#1c1b19'));
  defs.appendChild(mkMarker(`${defsIdPrefix}-arrow-ochre`, '#8c5e14'));
  defs.appendChild(mkMarker(`${defsIdPrefix}-arrow-sage`, '#2d6a4f'));
  defs.appendChild(mkMarker(`${defsIdPrefix}-arrow-terra`, '#b04626'));
  g.appendChild(defs);

  g.appendChild(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: CHART_R,
      fill: '#ffffff',
      stroke: '#1c1b19',
      'stroke-width': 1.4,
    })
  );

  const grid = svgEl('g', { 'clip-path': `url(#${defsIdPrefix}-unit-clip)` });

  const R_MINOR = [0.1, 0.3, 0.4, 0.6, 0.8, 1.2, 1.5, 3, 4, 10];
  const R_MAJOR = [0.2, 0.5, 1, 2, 5];
  const X_MINOR = [0.1, 0.3, 0.4, 0.6, 0.8, 1.2, 1.5, 3, 4, 10];
  const X_MAJOR = [0.2, 0.5, 1, 2, 5];

  if (showAdmittanceGrid) {
    for (const r of [0.2, 0.5, 1, 2, 5]) {
      const { pc, R } = rCircleParams(r);
      grid.appendChild(
        svgEl('circle', {
          cx: -pc * CHART_R,
          cy: 0,
          r: R * CHART_R,
          fill: 'none',
          stroke: r === 1 ? 'rgba(45, 106, 79, 0.72)' : 'rgba(45, 106, 79, 0.24)',
          'stroke-width': r === 1 ? 1.4 : 0.8,
          'stroke-dasharray': r === 1 ? '5 3' : '2 3',
        })
      );
    }
    for (const x of [0.2, 0.5, 1, 2, 5]) {
      for (const sgn of [1, -1]) {
        const { pc, qc, R } = xCircleParams(sgn * x);
        grid.appendChild(
          svgEl('circle', {
            cx: -pc * CHART_R,
            cy: -qc * CHART_R,
            r: R * CHART_R,
            fill: 'none',
            stroke: 'rgba(45, 106, 79, 0.2)',
            'stroke-width': 0.8,
            'stroke-dasharray': '2 3',
          })
        );
      }
    }
  }

  for (const r of R_MINOR) {
    const { pc, R } = rCircleParams(r);
    grid.appendChild(
      svgEl('circle', {
        cx: pc * CHART_R,
        cy: 0,
        r: R * CHART_R,
        fill: 'none',
        stroke: 'rgba(29, 78, 111, 0.14)',
        'stroke-width': 0.65,
      })
    );
  }

  for (const x of X_MINOR) {
    for (const sgn of [1, -1]) {
      const { pc, qc, R } = xCircleParams(sgn * x);
      grid.appendChild(
        svgEl('circle', {
          cx: pc * CHART_R,
          cy: -qc * CHART_R,
          r: R * CHART_R,
          fill: 'none',
          stroke: 'rgba(176, 70, 38, 0.14)',
          'stroke-width': 0.65,
        })
      );
    }
  }

  for (const r of R_MAJOR) {
    const { pc, R } = rCircleParams(r);
    grid.appendChild(
      svgEl('circle', {
        cx: pc * CHART_R,
        cy: 0,
        r: R * CHART_R,
        fill: 'none',
        stroke: r === 1 ? 'rgba(29, 78, 111, 0.65)' : 'rgba(29, 78, 111, 0.35)',
        'stroke-width': r === 1 ? 1.2 : 0.85,
      })
    );
  }

  for (const x of X_MAJOR) {
    for (const sgn of [1, -1]) {
      const { pc, qc, R } = xCircleParams(sgn * x);
      grid.appendChild(
        svgEl('circle', {
          cx: pc * CHART_R,
          cy: -qc * CHART_R,
          r: R * CHART_R,
          fill: 'none',
          stroke: 'rgba(176, 70, 38, 0.33)',
          'stroke-width': 0.85,
        })
      );
    }
  }

  grid.appendChild(
    svgEl('line', { x1: -CHART_R, y1: 0, x2: CHART_R, y2: 0, stroke: '#58544d', 'stroke-width': 1 })
  );
  grid.appendChild(
    svgEl('line', {
      x1: 0,
      y1: -CHART_R,
      x2: 0,
      y2: CHART_R,
      stroke: 'rgba(28, 27, 25, 0.14)',
      'stroke-width': 0.7,
      'stroke-dasharray': '3 3',
    })
  );

  for (const r of [0, 0.2, 0.5, 1, 2, 5]) {
    const pLeft = (r - 1) / (r + 1);
    const lbl = svgEl('text', {
      x: pLeft * CHART_R + (r === 0 ? 5 : 2.5),
      y: -4,
      fill: '#1d4e6f',
      'font-size': 9,
      'font-family': 'Newsreader, Georgia, serif',
      'font-weight': r === 1 ? 600 : 400,
    });
    lbl.textContent = String(r);
    grid.appendChild(lbl);
  }

  for (const x of X_MAJOR) {
    for (const sgn of [1, -1]) {
      const val = sgn * x;
      const den = 1 + val * val;
      const p = (val * val - 1) / den;
      const q = (2 * val) / den;
      const pos = gToSvg(p * 0.91, q * 0.91);
      const lbl = svgEl('text', {
        x: pos.x,
        y: pos.y + 3,
        'text-anchor': 'middle',
        fill: '#b04626',
        'font-size': 9,
        'font-style': 'italic',
        'font-family': 'Newsreader, Georgia, serif',
      });
      lbl.textContent = `${val > 0 ? '+' : '−'}${Math.abs(val)}j`;
      grid.appendChild(lbl);
    }
  }

  g.appendChild(grid);

  // Outer Scale 1: Angle of Gamma in degrees
  const rDegIn = CHART_R + 4;
  const rDegLabel = CHART_R + 20;
  g.appendChild(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: rDegIn,
      fill: 'none',
      stroke: '#e2ddd2',
      'stroke-width': 0.7,
    })
  );

  for (let deg = -180; deg < 180; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const len = isMajor ? 6 : 3;
    const x1 = Math.cos(rad) * rDegIn;
    const y1 = -Math.sin(rad) * rDegIn;
    const x2 = Math.cos(rad) * (rDegIn + len);
    const y2 = -Math.sin(rad) * (rDegIn + len);
    g.appendChild(
      svgEl('line', {
        x1,
        y1,
        x2,
        y2,
        stroke: isMajor ? '#58544d' : '#a8a298',
        'stroke-width': isMajor ? 0.9 : 0.6,
      })
    );
    if (isMajor && deg !== -180) {
      const tx = Math.cos(rad) * rDegLabel;
      const ty = -Math.sin(rad) * rDegLabel;
      const t = svgEl('text', {
        x: tx,
        y: ty,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        fill: '#58544d',
        'font-size': 7.5,
        'font-family': 'IBM Plex Sans, sans-serif',
      });
      t.textContent = `${deg}°`;
      g.appendChild(t);
    }
  }

  // Outer Scale 2: Wavelengths Toward Generator
  const rWtg = CHART_R + 31;
  g.appendChild(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: rWtg,
      fill: 'none',
      stroke: '#c8c1b4',
      'stroke-width': 0.9,
    })
  );

  for (let step = 0; step < 100; step++) {
    const wtg = step * 0.005;
    const rad = Math.PI - 4 * Math.PI * wtg;
    const isMajor = step % 10 === 0;
    const isMid = step % 2 === 0;
    const tickLen = isMajor ? 7 : isMid ? 4.5 : 2.5;
    const x1 = Math.cos(rad) * rWtg;
    const y1 = -Math.sin(rad) * rWtg;
    const x2 = Math.cos(rad) * (rWtg + tickLen);
    const y2 = -Math.sin(rad) * (rWtg + tickLen);
    g.appendChild(
      svgEl('line', {
        x1,
        y1,
        x2,
        y2,
        stroke: isMajor ? '#1d4e6f' : '#847e75',
        'stroke-width': isMajor ? 1.1 : 0.6,
      })
    );
    if (isMajor) {
      const tx = Math.cos(rad) * (rWtg + 16);
      const ty = -Math.sin(rad) * (rWtg + 16);
      const t = svgEl('text', {
        x: tx,
        y: ty,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        fill: '#1d4e6f',
        'font-size': 8.5,
        'font-weight': 500,
        'font-family': 'IBM Plex Sans, sans-serif',
      });
      t.textContent = wtg.toFixed(2);
      g.appendChild(t);
    }
  }

  const dirLabel = svgEl('text', {
    x: 0,
    y: -(rWtg + 29),
    'text-anchor': 'middle',
    fill: '#1d4e6f',
    'font-size': 8.5,
    'font-family': 'IBM Plex Sans, sans-serif',
  });
  dirLabel.textContent = 'Verso il generatore (d/λ in senso orario)';
  g.appendChild(dirLabel);

  g.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 2.3, fill: '#1c1b19' }));

  // Bottom Linear Scales
  const scaleY1 = CHART_R + 62;
  const scaleY2 = CHART_R + 104;
  const xLeft = -CHART_R;

  g.appendChild(
    svgEl('line', { x1: xLeft, y1: scaleY1, x2: CHART_R, y2: scaleY1, stroke: '#58544d', 'stroke-width': 1 })
  );
  g.appendChild(
    svgEl('line', { x1: 0, y1: scaleY1 - 6, x2: 0, y2: scaleY1 + 6, stroke: '#1c1b19', 'stroke-width': 1.2 })
  );

  for (let i = 0; i <= 10; i++) {
    const val = i / 10;
    const x = -val * CHART_R;
    g.appendChild(
      svgEl('line', { x1: x, y1: scaleY1 - 4, x2: x, y2: scaleY1 + 4, stroke: '#1c1b19', 'stroke-width': i % 2 === 0 ? 1 : 0.6 })
    );
    if (i % 2 === 0) {
      const t = svgEl('text', {
        x: i === 0 ? -4 : x,
        y: scaleY1 + 13,
        'text-anchor': i === 0 ? 'end' : 'middle',
        fill: '#58544d',
        'font-size': 8,
        'font-family': 'IBM Plex Sans, sans-serif',
      });
      t.textContent = val.toFixed(1);
      g.appendChild(t);
    }
  }
  const gammaScaleTitle = svgEl('text', {
    x: -CHART_R / 2,
    y: scaleY1 - 8,
    'text-anchor': 'middle',
    fill: '#1c1b19',
    'font-size': 8.5,
    'font-family': 'Newsreader, Georgia, serif',
  });
  gammaScaleTitle.textContent = '|Γ| (scala lineare dall’origine O)';
  g.appendChild(gammaScaleTitle);

  const rosTicks = [1, 1.2, 1.5, 2, 3, 5, 10, Infinity];
  for (const ros of rosTicks) {
    const mag = Number.isFinite(ros) ? (ros - 1) / (ros + 1) : 1;
    const x = mag * CHART_R;
    g.appendChild(
      svgEl('line', { x1: x, y1: scaleY1 - 4, x2: x, y2: scaleY1 + 4, stroke: '#b04626', 'stroke-width': 0.9 })
    );
    const t = svgEl('text', {
      x: ros === 1 ? 4 : x,
      y: scaleY1 + 13,
      'text-anchor': ros === 1 ? 'start' : 'middle',
      fill: '#b04626',
      'font-size': 8,
      'font-family': 'IBM Plex Sans, sans-serif',
    });
    t.textContent = Number.isFinite(ros) ? String(ros) : '∞';
    g.appendChild(t);
  }
  const rosScaleTitle = svgEl('text', {
    x: CHART_R / 2,
    y: scaleY1 - 8,
    'text-anchor': 'middle',
    fill: '#b04626',
    'font-size': 8.5,
    'font-family': 'Newsreader, Georgia, serif',
  });
  rosScaleTitle.textContent = 'ROS';
  g.appendChild(rosScaleTitle);

  g.appendChild(
    svgEl('line', { x1: xLeft, y1: scaleY2, x2: CHART_R, y2: scaleY2, stroke: '#58544d', 'stroke-width': 1 })
  );
  g.appendChild(
    svgEl('line', { x1: 0, y1: scaleY2 - 6, x2: 0, y2: scaleY2 + 6, stroke: '#1c1b19', 'stroke-width': 1.2 })
  );

  for (const g2 of [0, 0.1, 0.25, 0.5, 0.75, 1.0]) {
    const mag = Math.sqrt(g2);
    const x = -mag * CHART_R;
    g.appendChild(
      svgEl('line', { x1: x, y1: scaleY2 - 4, x2: x, y2: scaleY2 + 4, stroke: '#1d4e6f', 'stroke-width': 0.9 })
    );
    const t = svgEl('text', {
      x: g2 === 0 ? -4 : x,
      y: scaleY2 + 13,
      'text-anchor': g2 === 0 ? 'end' : 'middle',
      fill: '#1d4e6f',
      'font-size': 8,
      'font-family': 'IBM Plex Sans, sans-serif',
    });
    t.textContent = g2.toFixed(2).replace(/\.00$/, '');
    g.appendChild(t);
  }
  const g2Title = svgEl('text', {
    x: -CHART_R / 2,
    y: scaleY2 - 8,
    'text-anchor': 'middle',
    fill: '#1d4e6f',
    'font-size': 8.5,
    'font-family': 'Newsreader, Georgia, serif',
  });
  g2Title.textContent = '|Γ|² (potenza riflessa)';
  g.appendChild(g2Title);

  for (const pr of [1, 0.9, 0.75, 0.5, 0.25, 0]) {
    const mag = Math.sqrt(1 - pr);
    const x = mag * CHART_R;
    g.appendChild(
      svgEl('line', { x1: x, y1: scaleY2 - 4, x2: x, y2: scaleY2 + 4, stroke: '#2d6a4f', 'stroke-width': 0.9 })
    );
    const t = svgEl('text', {
      x: pr === 1 ? 4 : x,
      y: scaleY2 + 13,
      'text-anchor': pr === 1 ? 'start' : 'middle',
      fill: '#2d6a4f',
      'font-size': 8,
      'font-family': 'IBM Plex Sans, sans-serif',
    });
    t.textContent = pr.toFixed(2).replace(/\.00$/, '');
    g.appendChild(t);
  }
  const prTitle = svgEl('text', {
    x: CHART_R / 2,
    y: scaleY2 - 8,
    'text-anchor': 'middle',
    fill: '#2d6a4f',
    'font-size': 8.5,
    'font-family': 'Newsreader, Georgia, serif',
  });
  prTitle.textContent = '1 − |Γ|²';
  g.appendChild(prTitle);

  return g;
}

export function describeArcPath(cx, cy, radius, startRad, endRad, clockwise = true) {
  if (radius < 1e-3) return '';
  const x1 = cx + radius * Math.cos(startRad);
  const y1 = cy - radius * Math.sin(startRad);
  const x2 = cx + radius * Math.cos(endRad);
  const y2 = cy - radius * Math.sin(endRad);

  let diff = clockwise ? startRad - endRad : endRad - startRad;
  diff = ((diff % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  if (diff < 1e-4) return '';
  if (diff > 2 * Math.PI - 1e-4) {
    const mid = startRad + (clockwise ? -Math.PI : Math.PI);
    const xm = cx + radius * Math.cos(mid);
    const ym = cy - radius * Math.sin(mid);
    const sweep = clockwise ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweep} ${xm.toFixed(2)} ${ym.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }
  const largeArc = diff > Math.PI ? 1 : 0;
  const sweep = clockwise ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${largeArc} ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
