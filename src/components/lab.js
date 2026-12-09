import {
  zToGamma,
  gammaToZ,
  gammaToY,
  gammaToT,
  rotateGamma,
  rotateGammaLossy,
  sampleLossySpiral,
  dbPerKmToNpPerKm,
  physicalDistanceKm,
  gammaToWTG,
  gammaToWTL,
  vswrFromMag,
  returnLossDb,
  powerTransferRatio,
  cAbs,
  cArgDeg,
  cArgRad,
  fmtNum,
} from '../math/smith.js';
import {
  CHART_R,
  svgEl,
  svgSubLabel,
  gToSvg,
  svgToG,
  buildSmithBackdrop,
  describeArcPath,
} from './smithSvg.js';

const BASE_VB = { x: -292, y: -286, w: 584, h: 628 };

function tex(expr) {
  if (window.katex && typeof window.katex.renderToString === 'function') {
    return window.katex.renderToString(expr, { throwOnError: false });
  }
  return expr;
}

function fmtComplexTex(cVal, decimals = 2) {
  if (!Number.isFinite(cVal.re) || !Number.isFinite(cVal.im)) return '\\infty';
  const re = Math.abs(cVal.re) < 1e-9 ? 0 : cVal.re;
  const im = Math.abs(cVal.im) < 1e-9 ? 0 : cVal.im;
  const sign = im >= 0 ? '+' : '-';
  return `${re.toFixed(decimals)} ${sign} j${Math.abs(im).toFixed(decimals)}`;
}

const CHALLENGES = [
  {
    id: 'ex-line',
    title: 'Linea ideale: spostamento verso il generatore',
    promptHtml:
      'Carico $Z_L = 100 + j50\\,\\Omega$ su linea ideale con $Z_C = 50\\,\\Omega$ ($z_L = 2 + j1$). Piazza $P_L$, traccia col compasso il cerchio a $|\\Gamma|$ costante e individua $P_d$ a $d = 0.15\\,\\lambda$ verso il generatore.',
    Zc: 50,
    ZL: { re: 100, im: 50 },
    dOverLambda: 0.15,
    direction: 'generator',
    lossy: false,
    alphaDbPerKm: 0,
    lambdaMeters: 1000,
    targetType: 'moved-point',
  },
  {
    id: 'ex-admittance',
    title: 'Linea ideale: ammettenza e quarto d’onda',
    promptHtml:
      'Carico $Z_L = 25 - j50\\,\\Omega$ su $Z_C = 50\\,\\Omega$ ($z_L = 0.5 - j1$). Piazza $P_L$, traccia col righello il diametro passante per $O(0,0)$ e trova il punto simmetrico $y_L$ ($d = \\lambda/4$).',
    Zc: 50,
    ZL: { re: 25, im: -50 },
    dOverLambda: 0.25,
    direction: 'generator',
    lossy: false,
    alphaDbPerKm: 0,
    lambdaMeters: 1000,
    targetType: 'admittance-point',
  },
  {
    id: 'ex-transmission',
    title: 'Linea ideale: coefficiente di trasmissione',
    promptHtml:
      'Carico normalizzato $z_L = 0.5 - j0.8$ ($Z_C = 50\\,\\Omega$). Piazza $P_L$ e traccia col righello il vettore $T_L = 1 + \\Gamma_L$ dal punto di cortocircuito $C(-1,0)$ fino a $P_L$.',
    Zc: 50,
    ZL: { re: 25, im: -40 },
    dOverLambda: 0,
    direction: 'generator',
    lossy: false,
    alphaDbPerKm: 0,
    lambdaMeters: 1000,
    targetType: 'transmission-point',
  },
  {
    id: 'ex-lossy-spiral',
    title: 'Linea con perdite: metodo con spirale',
    promptHtml:
      'Carico $Z_L = 100 + j50\\,\\Omega$, $Z_C = 50\\,\\Omega$, attenuazione $A = 6\\text{ dB/km}$ e $\\lambda = 1000\\text{ m}$. Piazza $P_L$ e usa lo strumento Spirale fino a $d = 0.20\\,\\lambda$ ($0.20\\text{ km}$) verso il generatore per trovare $P_d$.',
    Zc: 50,
    ZL: { re: 100, im: 50 },
    dOverLambda: 0.20,
    direction: 'generator',
    lossy: true,
    alphaDbPerKm: 6,
    lambdaMeters: 1000,
    targetType: 'lossy-point',
  },
  {
    id: 'ex-lossy-two-step',
    title: 'Linea con perdite: cerchio e attenuazione radiale',
    promptHtml:
      'Carico $Z_L = 25 - j50\\,\\Omega$, $Z_C = 50\\,\\Omega$, attenuazione $A = 8\\text{ dB/km}$ e $\\lambda = 1000\\text{ m}$. Traccia col Compasso il cerchio $|\\Gamma_L|$ costante, ruota col Righello di $d = 0.25\\,\\lambda$ fino al punto $P\'$, poi usa Attenuazione radiale verso $O$ per trovare $P_d$.',
    Zc: 50,
    ZL: { re: 25, im: -50 },
    dOverLambda: 0.25,
    direction: 'generator',
    lossy: true,
    alphaDbPerKm: 8,
    lambdaMeters: 1000,
    targetType: 'lossy-point',
  },
];

export function initLabSimulator(container) {
  if (!container) return;

  // Read optional initial load parameters from URL (?zc=50&rl=78&xl=36)
  const urlParams = new URLSearchParams(window.location.search);
  const pZc = parseFloat(urlParams.get('zc'));
  const pRl = parseFloat(urlParams.get('rl'));
  const pXl = parseFloat(urlParams.get('xl'));

  const state = {
    mode: 'auto', // 'auto' | 'manual' | 'challenge'
    Zc: Number.isFinite(pZc) && pZc > 0 ? pZc : 50,
    ZL: {
      re: Number.isFinite(pRl) && pRl >= 0 ? pRl : 100,
      im: Number.isFinite(pXl) ? pXl : 50,
    },
    dOverLambda: 0.15,
    direction: 'generator',
    lossy: false,
    alphaDbPerKm: 6,
    lambdaMeters: 1000,
    lossyView: 'both', // 'both' | 'spiral' | 'circle-atten'
    overlays: {
      vswrCircle: true,
      admittance: true,
      gammaVec: true,
      transmissionVec: false,
      admittanceGrid: false,
    },
    tool: 'point', // 'point' | 'compass' | 'ruler' | 'spiral' | 'attenuate' | 'pan'
    points: [],
    circles: [],
    rays: [],
    spirals: [], // { id, startG, dOverLambda, alphaDbPerKm, lambdaMeters, direction }
    attenuations: [], // { id, fromG, toG, factor }
    history: [],
    draftCompassCenter: null,
    draftRulerStart: null,
    draftSpiralStart: null,
    draftAttenStart: null,
    manualRefDistance: 0.2,
    pointerG: null,
    snapTarget: null,
    draggingAutoPoint: false,
    panning: false,
    panStartClient: null,
    panStartVb: null,
    zoom: 1,
    pan: { x: 0, y: 0 },
    challengeIdx: 0,
    verificationResult: null,
    showExactOverlay: false,
  };

  container.innerHTML = `
    <div class="workbench__bar">
      <div>
        <h3 class="workbench__title">Laboratorio Carta di Smith</h3>
        <div class="workbench__sub" id="lab-mode-desc"></div>
      </div>
      <div class="tab-bar" role="tablist" aria-label="Modalità del simulatore">
        <button type="button" class="tab-btn is-active" data-lab-mode="auto">Automatico</button>
        <button type="button" class="tab-btn" data-lab-mode="manual">Manuale (Compasso e Riga)</button>
        <button type="button" class="tab-btn" data-lab-mode="challenge">Sfide e Verifica</button>
      </div>
    </div>

    <div class="lab-layout">
      <div class="lab-canvas-col">
        <div class="lab-toolbar">
          <div class="tool-group" id="lab-manual-tools" style="display:none;">
            <button type="button" class="btn btn--sm is-active" data-tool="point" title="Segna un punto sulla carta">Puntina $P$</button>
            <button type="button" class="btn btn--sm" data-tool="compass" title="Fissa centro e raggio">Compasso</button>
            <button type="button" class="btn btn--sm" data-tool="ruler" title="Traccia una retta tra due punti">Righello</button>
            <button type="button" class="btn btn--sm" data-tool="spiral" id="tool-spiral-btn" style="display:none;" title="Traccia la spirale con perdite">Spirale</button>
            <button type="button" class="btn btn--sm" data-tool="attenuate" id="tool-atten-btn" style="display:none;" title="Riduci il raggio verso l'origine">Attenuazione</button>
            <button type="button" class="btn btn--sm" data-tool="pan" title="Sposta la vista">Sposta</button>
            <span class="tool-group--actions">
              <button type="button" class="btn btn--sm" id="lab-undo-btn" title="Annulla ultima costruzione">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M9 14L4 9l5-5" />
                  <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                </svg>
                <span>Annulla</span>
              </button>
              <button type="button" class="btn btn--sm btn--danger-subtle" id="lab-clear-btn" title="Pulisci tutte le costruzioni">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                </svg>
                <span>Pulisci</span>
              </button>
            </span>
          </div>

          <div class="tool-group" id="lab-auto-hint">
            <span style="font-family:var(--font-sans); font-size:0.82rem; color:var(--ink-secondary);">
              Trascina $P_L$ direttamente sulla carta oppure usa Ctrl e rotella per ingrandire.
            </span>
          </div>

          <div class="tool-group">
            <button type="button" class="btn btn--sm" id="lab-zoom-in" title="Ingrandisci">+</button>
            <button type="button" class="btn btn--sm" id="lab-zoom-out" title="Riduci">−</button>
            <button type="button" class="btn btn--sm" id="lab-zoom-reset" title="Ripristina zoom">1:1</button>
          </div>
        </div>

        <div class="tool-hint-bar" id="lab-tool-hint" style="display:none;"></div>

        <div class="smith-stage" id="lab-stage">
          <svg
            class="smith-svg"
            id="lab-svg"
            viewBox="${BASE_VB.x} ${BASE_VB.y} ${BASE_VB.w} ${BASE_VB.h}"
            aria-label="Carta di Smith interattiva"
          ></svg>

          <div class="loupe-box" id="lab-loupe">
            <div class="loupe-box__title">
              <span>Lente 3×</span>
              <span id="loupe-snap-tag"></span>
            </div>
            <svg id="lab-loupe-svg" viewBox="-45 -45 90 90" width="166" height="108" style="display:block; border:1px solid var(--hairline); background:#ffffff;"></svg>
            <div class="loupe-box__readout" id="loupe-readout"></div>
          </div>
        </div>
      </div>

      <aside class="lab-sidebar" id="lab-sidebar"></aside>
    </div>
  `;

  const svg = container.querySelector('#lab-svg');
  const stage = container.querySelector('#lab-stage');
  const sidebar = container.querySelector('#lab-sidebar');
  const modeDesc = container.querySelector('#lab-mode-desc');
  const manualToolsGroup = container.querySelector('#lab-manual-tools');
  const autoHint = container.querySelector('#lab-auto-hint');
  const toolHintBar = container.querySelector('#lab-tool-hint');
  const spiralBtn = container.querySelector('#tool-spiral-btn');
  const attenBtn = container.querySelector('#tool-atten-btn');
  const loupeBox = container.querySelector('#lab-loupe');
  const loupeSvg = container.querySelector('#lab-loupe-svg');
  const loupeReadout = container.querySelector('#loupe-readout');
  const loupeSnapTag = container.querySelector('#loupe-snap-tag');

  function getActiveLossyParams() {
    if (state.mode === 'challenge') {
      const ch = CHALLENGES[state.challengeIdx];
      return {
        lossy: ch.lossy,
        alphaDbPerKm: ch.alphaDbPerKm,
        lambdaMeters: ch.lambdaMeters,
        direction: ch.direction,
      };
    }
    return {
      lossy: state.lossy,
      alphaDbPerKm: state.alphaDbPerKm,
      lambdaMeters: state.lambdaMeters,
      direction: state.direction,
    };
  }

  function syncLossyToolVisibility() {
    const isManualLike = state.mode === 'manual' || state.mode === 'challenge';
    const lp = getActiveLossyParams();
    const showLossyTools = isManualLike && lp.lossy;
    spiralBtn.style.display = showLossyTools ? 'inline-flex' : 'none';
    attenBtn.style.display = showLossyTools ? 'inline-flex' : 'none';
    if (!showLossyTools && (state.tool === 'spiral' || state.tool === 'attenuate')) {
      state.tool = 'point';
      container.querySelectorAll('[data-tool]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-tool') === 'point');
      });
    }
  }

  function clearDrafts() {
    state.draftCompassCenter = null;
    state.draftRulerStart = null;
    state.draftSpiralStart = null;
    state.draftAttenStart = null;
  }

  function updateModeDesc() {
    if (state.mode === 'auto') {
      modeDesc.innerHTML = 'Modalità analitica: imposta i parametri o trascina ' + tex('P_L') + ' sulla carta.';
    } else if (state.mode === 'manual') {
      modeDesc.innerHTML = 'Tavolo da disegno: costruisci a mano con puntina, compasso, righello e strumenti per linee con perdite.';
    } else {
      modeDesc.innerHTML = 'Esercizi guidati: esegui la costruzione manuale e confrontala con il tracciato esatto.';
    }
  }

  function updateToolHint() {
    if (state.mode === 'auto') {
      toolHintBar.style.display = 'none';
      return;
    }
    toolHintBar.style.display = 'block';
    if (state.tool === 'point') {
      toolHintBar.innerHTML = '<strong>Puntina:</strong> clicca sulla carta per segnare un punto ' + tex('P') + '.';
    } else if (state.tool === 'compass') {
      toolHintBar.innerHTML = state.draftCompassCenter
        ? '<strong>Compasso (passo 2 di 2):</strong> muovi fino al raggio desiderato e clicca per tracciare il cerchio.'
        : '<strong>Compasso (passo 1 di 2):</strong> clicca il centro del cerchio (aggancio automatico in ' + tex('O') + ').';
    } else if (state.tool === 'ruler') {
      toolHintBar.innerHTML = state.draftRulerStart
        ? '<strong>Righello (passo 2 di 2):</strong> clicca il secondo punto per fissare la retta (se passa per ' +
          tex('O') +
          ', si estende alla scala esterna e a ' +
          tex('180^\\circ') +
          ').'
        : '<strong>Righello (passo 1 di 2):</strong> clicca il primo punto della retta, ad esempio ' +
          tex('O(0,0)') +
          ', ' +
          tex('C(-1,0)') +
          ' o un punto già segnato.';
    } else if (state.tool === 'spiral') {
      toolHintBar.innerHTML = state.draftSpiralStart
        ? '<strong>Spirale con perdite (passo 2 di 2):</strong> ruota attorno a ' +
          tex('O') +
          ' fino alla distanza desiderata e clicca per tracciare la spirale e il punto finale.'
        : '<strong>Spirale con perdite (passo 1 di 2):</strong> clicca sul punto di partenza ' + tex('P_L') + '.';
    } else if (state.tool === 'attenuate') {
      toolHintBar.innerHTML = state.draftAttenStart
        ? '<strong>Attenuazione radiale (passo 2 di 2):</strong> muoviti verso ' +
          tex('O') +
          ' lungo il raggio (la lente mostra ' +
          tex('e^{-2\\alpha d}') +
          ' ed ' +
          tex('e^{-\\alpha d}') +
          ') e clicca per fissare ' +
          tex('P_d') +
          '.'
        : '<strong>Attenuazione radiale (passo 1 di 2):</strong> clicca sul punto ruotato ' +
          tex("P'") +
          ' già individuato sul cerchio a ' +
          tex('|\\Gamma|') +
          ' costante.';
    } else {
      toolHintBar.innerHTML = '<strong>Sposta:</strong> trascina sulla carta per spostare la vista.';
    }
  }

  function getViewBox() {
    const w = BASE_VB.w / state.zoom;
    const h = BASE_VB.h / state.zoom;
    const cx = BASE_VB.x + BASE_VB.w / 2 + state.pan.x;
    const cy = BASE_VB.y + BASE_VB.h / 2 + state.pan.y;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  function applyViewBox() {
    const vb = getViewBox();
    svg.setAttribute('viewBox', `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`);
  }

  function clientToSvg(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const vb = getViewBox();
    return {
      x: vb.x + ((clientX - rect.left) / rect.width) * vb.w,
      y: vb.y + ((clientY - rect.top) / rect.height) * vb.h,
    };
  }

  function getSnapCandidate(rawG) {
    const anchors = [
      { g: { re: 0, im: 0 }, label: 'O(0,0)' },
      { g: { re: -1, im: 0 }, label: 'C(−1,0)' },
      { g: { re: 1, im: 0 }, label: 'CA(1,0)' },
    ];
    for (let i = 0; i < state.points.length; i++) {
      anchors.push({ g: state.points[i].g, label: `P${i + 1}` });
    }
    const thresh = 0.055 / state.zoom;
    let best = null;
    let bestDist = thresh;
    for (const a of anchors) {
      const d = Math.hypot(rawG.re - a.g.re, rawG.im - a.g.im);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best;
  }

  function clampToUnitDisk(g) {
    const mag = cAbs(g);
    if (mag > 1) return { re: g.re / mag, im: g.im / mag };
    return g;
  }

  function getActiveProblem() {
    if (state.mode === 'challenge') {
      const ch = CHALLENGES[state.challengeIdx];
      return {
        Zc: ch.Zc,
        ZL: ch.ZL,
        dOverLambda: ch.dOverLambda,
        direction: ch.direction,
        lossy: ch.lossy,
        alphaDbPerKm: ch.alphaDbPerKm,
        lambdaMeters: ch.lambdaMeters,
        challenge: ch,
      };
    }
    return {
      Zc: state.Zc,
      ZL: state.ZL,
      dOverLambda: state.dOverLambda,
      direction: state.direction,
      lossy: state.lossy,
      alphaDbPerKm: state.alphaDbPerKm,
      lambdaMeters: state.lambdaMeters,
      challenge: null,
    };
  }

  function computeRadialAttenTarget(startG, rawG) {
    const mag0 = cAbs(startG);
    if (mag0 < 1e-6) return { g: { re: 0, im: 0 }, factor: 1 };
    const ux = startG.re / mag0;
    const uy = startG.im / mag0;
    const proj = rawG.re * ux + rawG.im * uy;
    const clampedProj = Math.max(0, Math.min(1, proj));
    return {
      g: { re: ux * clampedProj, im: uy * clampedProj },
      factor: clampedProj / mag0,
    };
  }

  function computeSpiralSweepDistance(startG, curG, direction) {
    const startRad = cArgRad(startG);
    const curRad = cArgRad(curG);
    let deltaRad;
    if (direction === 'generator') {
      deltaRad = ((startRad - curRad) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    } else {
      deltaRad = ((curRad - startRad) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    }
    return deltaRad / (4 * Math.PI);
  }

  function renderChart() {
    applyViewBox();
    svg.innerHTML = '';

    const prob = getActiveProblem();
    const showAdmGrid = state.mode === 'auto' ? state.overlays.admittanceGrid : false;
    svg.appendChild(buildSmithBackdrop('lab', { showAdmittanceGrid: showAdmGrid }));

    const dyn = svgEl('g');
    if (state.mode === 'auto') {
      renderAutoOverlay(dyn, prob);
    } else {
      renderManualConstructions(dyn);
      if (state.mode === 'challenge' && state.showExactOverlay) {
        renderChallengeExactOverlay(dyn, prob);
      }
    }
    svg.appendChild(dyn);
    renderLoupe();
  }

  function renderAutoOverlay(layer, prob) {
    const zL = { re: prob.ZL.re / prob.Zc, im: prob.ZL.im / prob.Zc };
    const gammaL = zToGamma(zL);
    const rho = cAbs(gammaL);
    const pL = gToSvg(gammaL.re, gammaL.im);

    if (state.overlays.vswrCircle && rho > 1e-4) {
      layer.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: rho * CHART_R,
          fill: 'none',
          stroke: 'rgba(176, 70, 38, 0.48)',
          'stroke-width': 1.25,
          'stroke-dasharray': '5 3',
        })
      );
    }

    if (state.overlays.admittance) {
      const gammaY = { re: -gammaL.re, im: -gammaL.im };
      const pY = gToSvg(gammaY.re, gammaY.im);
      layer.appendChild(
        svgEl('line', {
          x1: pL.x,
          y1: pL.y,
          x2: pY.x,
          y2: pY.y,
          stroke: 'rgba(45, 106, 79, 0.5)',
          'stroke-width': 1.1,
          'stroke-dasharray': '3 3',
        })
      );
      layer.appendChild(
        svgEl('circle', { cx: pY.x, cy: pY.y, r: 4.8, fill: '#2d6a4f', stroke: '#ffffff', 'stroke-width': 1.5 })
      );
      layer.appendChild(svgSubLabel(pY.x + 8, pY.y + 5, 'y', 'L', { fill: '#2d6a4f' }));
    }

    if (state.overlays.gammaVec && rho > 1e-3) {
      layer.appendChild(
        svgEl('line', {
          x1: 0,
          y1: 0,
          x2: pL.x,
          y2: pL.y,
          stroke: '#1c1b19',
          'stroke-width': 1.45,
          'marker-end': 'url(#lab-arrow-ink)',
        })
      );
    }

    if (state.overlays.transmissionVec) {
      const pC = gToSvg(-1, 0);
      layer.appendChild(
        svgEl('line', {
          x1: pC.x,
          y1: pC.y,
          x2: pL.x,
          y2: pL.y,
          stroke: '#8c5e14',
          'stroke-width': 1.7,
          'marker-end': 'url(#lab-arrow-ochre)',
        })
      );
      const midX = (pC.x + pL.x) / 2;
      const midY = (pC.y + pL.y) / 2;
      layer.appendChild(svgSubLabel(midX - 10, midY - 9, 'T', 'L', { fill: '#8c5e14' }));
    }

    if (prob.dOverLambda > 1e-4 && rho > 1e-4) {
      if (!prob.lossy) {
        const gammaD = rotateGamma(gammaL, prob.dOverLambda, prob.direction);
        const pD = gToSvg(gammaD.re, gammaD.im);
        const arcD = describeArcPath(
          0,
          0,
          rho * CHART_R,
          cArgRad(gammaL),
          cArgRad(gammaD),
          prob.direction === 'generator'
        );
        if (arcD) {
          layer.appendChild(
            svgEl('path', {
              d: arcD,
              fill: 'none',
              stroke: '#b04626',
              'stroke-width': 2.1,
              'marker-end': 'url(#lab-arrow-terra)',
            })
          );
        }
        layer.appendChild(
          svgEl('line', {
            x1: 0,
            y1: 0,
            x2: pD.x,
            y2: pD.y,
            stroke: 'rgba(176, 70, 38, 0.45)',
            'stroke-width': 1.1,
            'stroke-dasharray': '3 2',
          })
        );
        layer.appendChild(
          svgEl('circle', { cx: pD.x, cy: pD.y, r: 5.2, fill: '#b04626', stroke: '#ffffff', 'stroke-width': 1.8 })
        );
        layer.appendChild(svgSubLabel(pD.x + 8, pD.y - 8, 'P', 'd', { fill: '#b04626' }));
      } else {
        const lossyRes = rotateGammaLossy(
          gammaL,
          prob.dOverLambda,
          prob.alphaDbPerKm,
          prob.lambdaMeters,
          prob.direction
        );
        const pD0 = gToSvg(lossyRes.losslessGamma.re, lossyRes.losslessGamma.im);
        const pD = gToSvg(lossyRes.gamma.re, lossyRes.gamma.im);

        // Method 2: constant |Gamma| rotation + radial attenuation
        if (state.lossyView === 'both' || state.lossyView === 'circle-atten') {
          const arcD = describeArcPath(
            0,
            0,
            rho * CHART_R,
            cArgRad(gammaL),
            cArgRad(lossyRes.losslessGamma),
            prob.direction === 'generator'
          );
          if (arcD) {
            layer.appendChild(
              svgEl('path', {
                d: arcD,
                fill: 'none',
                stroke: '#b04626',
                'stroke-width': 1.75,
                'stroke-dasharray': '5 3',
                'marker-end': 'url(#lab-arrow-terra)',
              })
            );
          }
          layer.appendChild(
            svgEl('line', {
              x1: 0,
              y1: 0,
              x2: pD0.x,
              y2: pD0.y,
              stroke: 'rgba(28, 27, 25, 0.25)',
              'stroke-width': 0.9,
              'stroke-dasharray': '2 3',
            })
          );
          layer.appendChild(
            svgEl('line', {
              x1: pD0.x,
              y1: pD0.y,
              x2: pD.x,
              y2: pD.y,
              stroke: '#2d6a4f',
              'stroke-width': 2.0,
              'marker-end': 'url(#lab-arrow-sage)',
            })
          );
          layer.appendChild(
            svgEl('circle', { cx: pD0.x, cy: pD0.y, r: 4.2, fill: '#ffffff', stroke: '#b04626', 'stroke-width': 1.6 })
          );
          layer.appendChild(svgSubLabel(pD0.x + 8, pD0.y - 8, 'P′', '', { fill: '#b04626', 'font-size': 12 }));
        }

        // Method 1: logarithmic spiral
        if (state.lossyView === 'both' || state.lossyView === 'spiral') {
          const pts = sampleLossySpiral(
            gammaL,
            prob.dOverLambda,
            prob.alphaDbPerKm,
            prob.lambdaMeters,
            prob.direction,
            108
          );
          const spiralD = pts
            .map((pt, i) => {
              const s = gToSvg(pt.re, pt.im);
              return `${i === 0 ? 'M' : 'L'}${s.x.toFixed(2)},${s.y.toFixed(2)}`;
            })
            .join(' ');
          layer.appendChild(
            svgEl('path', {
              d: spiralD,
              fill: 'none',
              stroke: '#1d4e6f',
              'stroke-width': 2.2,
              'marker-end': 'url(#lab-arrow-ink)',
            })
          );
        }

        layer.appendChild(
          svgEl('circle', { cx: pD.x, cy: pD.y, r: 5.5, fill: '#1d4e6f', stroke: '#ffffff', 'stroke-width': 1.8 })
        );
        layer.appendChild(svgSubLabel(pD.x + 8, pD.y + 13, 'P', 'd', { fill: '#1d4e6f' }));
      }
    }

    layer.appendChild(
      svgEl('circle', {
        cx: pL.x,
        cy: pL.y,
        r: 6.5,
        fill: '#1c1b19',
        stroke: '#ffffff',
        'stroke-width': 2,
        style: 'cursor:grab',
        'data-auto-handle': 'pl',
      })
    );
    layer.appendChild(svgSubLabel(pL.x + 10, pL.y - 9, 'P', 'L', { fill: '#1c1b19' }));
  }

  function drawRulerGeometry(layer, fromG, toG, isPreview) {
    const p1 = gToSvg(fromG.re, fromG.im);
    const p2 = gToSvg(toG.re, toG.im);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;

    const ux = dx / len;
    const uy = dy / len;
    const crossOriginDist = Math.abs(p1.x * uy - p1.y * ux);
    const passesOrigin = crossOriginDist < 4;
    const strokeColor = isPreview ? 'rgba(176, 70, 38, 0.6)' : '#b04626';

    if (passesOrigin) {
      const pRef = Math.hypot(p2.x, p2.y) >= Math.hypot(p1.x, p1.y) ? p2 : p1;
      const rLen = Math.hypot(pRef.x, pRef.y);
      const rx = rLen > 1 ? pRef.x / rLen : ux;
      const ry = rLen > 1 ? pRef.y / rLen : uy;

      const fwdEnd = { x: rx * (CHART_R + 31), y: ry * (CHART_R + 31) };
      layer.appendChild(
        svgEl('line', {
          x1: 0,
          y1: 0,
          x2: fwdEnd.x,
          y2: fwdEnd.y,
          stroke: strokeColor,
          'stroke-width': isPreview ? 1.25 : 1.5,
          'stroke-dasharray': isPreview ? '4 3' : 'none',
        })
      );
      layer.appendChild(svgEl('circle', { cx: fwdEnd.x, cy: fwdEnd.y, r: 2.8, fill: strokeColor }));

      const oppEnd = { x: -rx * (CHART_R + 10), y: -ry * (CHART_R + 10) };
      layer.appendChild(
        svgEl('line', {
          x1: 0,
          y1: 0,
          x2: oppEnd.x,
          y2: oppEnd.y,
          stroke: isPreview ? 'rgba(45, 106, 79, 0.45)' : 'rgba(45, 106, 79, 0.72)',
          'stroke-width': 1.15,
          'stroke-dasharray': '4 3',
        })
      );
    } else {
      layer.appendChild(
        svgEl('line', {
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          stroke: strokeColor,
          'stroke-width': isPreview ? 1.25 : 1.55,
          'stroke-dasharray': isPreview ? '4 3' : 'none',
        })
      );
    }

    if (isPreview) {
      layer.appendChild(svgEl('circle', { cx: p1.x, cy: p1.y, r: 3.5, fill: '#b04626' }));
    }
  }

  function drawSpiralGeometry(layer, sp, isPreview) {
    const pts = sampleLossySpiral(
      sp.startG,
      sp.dOverLambda,
      sp.alphaDbPerKm,
      sp.lambdaMeters,
      sp.direction,
      84
    );
    if (pts.length < 2) return;
    const d = pts
      .map((pt, i) => {
        const s = gToSvg(pt.re, pt.im);
        return `${i === 0 ? 'M' : 'L'}${s.x.toFixed(2)},${s.y.toFixed(2)}`;
      })
      .join(' ');
    layer.appendChild(
      svgEl('path', {
        d,
        fill: 'none',
        stroke: isPreview ? 'rgba(29, 78, 111, 0.6)' : '#1d4e6f',
        'stroke-width': isPreview ? 1.5 : 2,
        'stroke-dasharray': isPreview ? '4 3' : 'none',
        'marker-end': isPreview ? 'none' : 'url(#lab-arrow-ink)',
      })
    );
  }

  function renderManualConstructions(layer) {
    for (const cItem of state.circles) {
      const cSvg = gToSvg(cItem.center.re, cItem.center.im);
      layer.appendChild(
        svgEl('circle', {
          cx: cSvg.x,
          cy: cSvg.y,
          r: cItem.radius * CHART_R,
          fill: 'none',
          stroke: '#1d4e6f',
          'stroke-width': 1.5,
          'stroke-dasharray': '6 3',
        })
      );
      layer.appendChild(svgEl('circle', { cx: cSvg.x, cy: cSvg.y, r: 2.3, fill: '#1d4e6f' }));
    }

    for (const rItem of state.rays) {
      drawRulerGeometry(layer, rItem.from, rItem.to, false);
    }

    for (const sp of state.spirals) {
      drawSpiralGeometry(layer, sp, false);
    }

    for (const at of state.attenuations) {
      const p1 = gToSvg(at.fromG.re, at.fromG.im);
      const p2 = gToSvg(at.toG.re, at.toG.im);
      layer.appendChild(
        svgEl('line', {
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          stroke: '#2d6a4f',
          'stroke-width': 1.9,
          'marker-end': 'url(#lab-arrow-sage)',
        })
      );
    }

    // Live previews
    if (state.tool === 'compass' && state.draftCompassCenter && state.pointerG) {
      const cSvg = gToSvg(state.draftCompassCenter.re, state.draftCompassCenter.im);
      const rPx =
        Math.hypot(state.pointerG.re - state.draftCompassCenter.re, state.pointerG.im - state.draftCompassCenter.im) *
        CHART_R;
      layer.appendChild(
        svgEl('circle', {
          cx: cSvg.x,
          cy: cSvg.y,
          r: rPx,
          fill: 'none',
          stroke: 'rgba(29, 78, 111, 0.5)',
          'stroke-width': 1.2,
          'stroke-dasharray': '3 3',
        })
      );
    }

    if (state.tool === 'ruler' && state.draftRulerStart && state.pointerG) {
      const targetG = state.snapTarget ? state.snapTarget.g : state.pointerG;
      drawRulerGeometry(layer, state.draftRulerStart, targetG, true);
    }

    if (state.tool === 'spiral' && state.draftSpiralStart && state.pointerG) {
      const lp = getActiveLossyParams();
      const d = computeSpiralSweepDistance(state.draftSpiralStart, state.pointerG, lp.direction);
      drawSpiralGeometry(
        layer,
        {
          startG: state.draftSpiralStart,
          dOverLambda: d,
          alphaDbPerKm: lp.alphaDbPerKm,
          lambdaMeters: lp.lambdaMeters,
          direction: lp.direction,
        },
        true
      );
    }

    if (state.tool === 'attenuate' && state.draftAttenStart && state.pointerG) {
      const target = computeRadialAttenTarget(state.draftAttenStart, state.pointerG);
      const p1 = gToSvg(state.draftAttenStart.re, state.draftAttenStart.im);
      const p2 = gToSvg(target.g.re, target.g.im);
      layer.appendChild(
        svgEl('line', {
          x1: p1.x,
          y1: p1.y,
          x2: 0,
          y2: 0,
          stroke: 'rgba(45, 106, 79, 0.35)',
          'stroke-width': 1,
          'stroke-dasharray': '3 3',
        })
      );
      layer.appendChild(
        svgEl('line', {
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          stroke: '#2d6a4f',
          'stroke-width': 1.7,
          'stroke-dasharray': '4 2',
        })
      );
      layer.appendChild(svgEl('circle', { cx: p2.x, cy: p2.y, r: 4.5, fill: '#2d6a4f' }));
    }

    if (state.snapTarget) {
      const sp = gToSvg(state.snapTarget.g.re, state.snapTarget.g.im);
      layer.appendChild(
        svgEl('circle', {
          cx: sp.x,
          cy: sp.y,
          r: 8,
          fill: 'none',
          stroke: '#2d6a4f',
          'stroke-width': 1.4,
        })
      );
    }

    for (let idx = 0; idx < state.points.length; idx++) {
      const pt = state.points[idx];
      const s = gToSvg(pt.g.re, pt.g.im);
      layer.appendChild(
        svgEl('circle', {
          cx: s.x,
          cy: s.y,
          r: 5.2,
          fill: '#1c1b19',
          stroke: '#ffffff',
          'stroke-width': 1.8,
        })
      );
      layer.appendChild(svgSubLabel(s.x + 8, s.y - 8, 'P', String(idx + 1), { fill: '#1c1b19' }));
    }
  }

  function renderChallengeExactOverlay(layer, prob) {
    const zL = { re: prob.ZL.re / prob.Zc, im: prob.ZL.im / prob.Zc };
    const gammaL = zToGamma(zL);
    const rho = cAbs(gammaL);
    const pL = gToSvg(gammaL.re, gammaL.im);

    layer.appendChild(
      svgEl('circle', {
        cx: 0,
        cy: 0,
        r: rho * CHART_R,
        fill: 'none',
        stroke: '#2d6a4f',
        'stroke-width': 1.5,
        'stroke-dasharray': '4 3',
      })
    );
    layer.appendChild(
      svgEl('circle', { cx: pL.x, cy: pL.y, r: 5.8, fill: 'none', stroke: '#2d6a4f', 'stroke-width': 2 })
    );

    const ch = prob.challenge;
    let targetG = gammaL;
    let base = 'P';
    let sub = 'L';

    if (ch.targetType === 'moved-point') {
      targetG = rotateGamma(gammaL, ch.dOverLambda, ch.direction);
      base = 'P';
      sub = 'd';
    } else if (ch.targetType === 'admittance-point') {
      targetG = { re: -gammaL.re, im: -gammaL.im };
      base = 'y';
      sub = 'L';
      const pT = gToSvg(targetG.re, targetG.im);
      layer.appendChild(
        svgEl('line', { x1: pL.x, y1: pL.y, x2: pT.x, y2: pT.y, stroke: '#2d6a4f', 'stroke-width': 1.5 })
      );
    } else if (ch.targetType === 'transmission-point') {
      const pC = gToSvg(-1, 0);
      layer.appendChild(
        svgEl('line', { x1: pC.x, y1: pC.y, x2: pL.x, y2: pL.y, stroke: '#2d6a4f', 'stroke-width': 1.8 })
      );
    } else if (ch.targetType === 'lossy-point') {
      const lossyRes = rotateGammaLossy(
        gammaL,
        ch.dOverLambda,
        ch.alphaDbPerKm,
        ch.lambdaMeters,
        ch.direction
      );
      targetG = lossyRes.gamma;
      base = 'P';
      sub = 'd';

      // Draw both exact spiral and exact radial attenuation segment in sage green
      const pts = sampleLossySpiral(
        gammaL,
        ch.dOverLambda,
        ch.alphaDbPerKm,
        ch.lambdaMeters,
        ch.direction,
        96
      );
      const spD = pts
        .map((pt, i) => {
          const s = gToSvg(pt.re, pt.im);
          return `${i === 0 ? 'M' : 'L'}${s.x.toFixed(2)},${s.y.toFixed(2)}`;
        })
        .join(' ');
      layer.appendChild(svgEl('path', { d: spD, fill: 'none', stroke: '#2d6a4f', 'stroke-width': 1.9 }));

      const pD0 = gToSvg(lossyRes.losslessGamma.re, lossyRes.losslessGamma.im);
      const pD = gToSvg(lossyRes.gamma.re, lossyRes.gamma.im);
      layer.appendChild(
        svgEl('circle', { cx: pD0.x, cy: pD0.y, r: 4, fill: '#ffffff', stroke: '#2d6a4f', 'stroke-width': 1.5 })
      );
      layer.appendChild(
        svgEl('line', {
          x1: pD0.x,
          y1: pD0.y,
          x2: pD.x,
          y2: pD.y,
          stroke: '#2d6a4f',
          'stroke-width': 1.5,
          'stroke-dasharray': '3 2',
        })
      );
    }

    const pTarget = gToSvg(targetG.re, targetG.im);
    layer.appendChild(
      svgEl('circle', {
        cx: pTarget.x,
        cy: pTarget.y,
        r: 7,
        fill: 'rgba(45,106,79,0.2)',
        stroke: '#2d6a4f',
        'stroke-width': 2,
      })
    );
    layer.appendChild(svgSubLabel(pTarget.x + 9, pTarget.y + 12, base, sub, { fill: '#2d6a4f' }));
  }

  function renderLoupe() {
    if (state.mode === 'auto' || !state.pointerG) {
      loupeBox.classList.remove('is-visible');
      return;
    }
    loupeBox.classList.add('is-visible');
    const g = state.snapTarget ? state.snapTarget.g : state.pointerG;
    const lp = getActiveLossyParams();

    let focusG = g;
    let readoutHtml = '';

    if (state.tool === 'spiral' && state.draftSpiralStart) {
      const d = computeSpiralSweepDistance(state.draftSpiralStart, g, lp.direction);
      const res = rotateGammaLossy(state.draftSpiralStart, d, lp.alphaDbPerKm, lp.lambdaMeters, lp.direction);
      focusG = res.gamma;
      const zS = gammaToZ(res.gamma);
      readoutHtml = `${tex(`d/\\lambda = ${fmtNum(d, 3)}\\; (${fmtNum(res.dKm, 3)}\\text{ km})`)}<br>${tex(`|\\Gamma| = ${fmtNum(cAbs(res.gamma), 3)},\\; z = ${fmtComplexTex(zS, 2)}`)}`;
    } else if (state.tool === 'attenuate' && state.draftAttenStart) {
      const target = computeRadialAttenTarget(state.draftAttenStart, g);
      focusG = target.g;
      const k = target.factor;
      const waveK = Math.sqrt(Math.max(0, k));
      readoutHtml =
        `${tex(`e^{-2\\alpha d} = ${fmtNum(k, 3)}`)}<br>` +
        `${tex(`e^{-\\alpha d} = ${fmtNum(waveK, 3)}`)}`;
    } else if (state.tool === 'compass' && state.draftCompassCenter) {
      const rComp = Math.hypot(g.re - state.draftCompassCenter.re, g.im - state.draftCompassCenter.im);
      readoutHtml = `${tex(`|\\Gamma| = ${fmtNum(rComp, 3)}`)}<br>${tex(`\\text{ROS} = ${fmtNum(vswrFromMag(rComp), 2)}`)}`;
    } else if (cAbs(g) <= 1.02) {
      const z = gammaToZ(g);
      const wtg = gammaToWTG(g);
      const deg = cArgDeg(g);
      readoutHtml = `${tex(`z = ${fmtComplexTex(z, 2)}`)}<br>${tex(`d/\\lambda = ${fmtNum(wtg, 3)}\\; (${fmtNum(deg, 1)}^\\circ)`)}`;
    } else {
      const wtg = gammaToWTG(g);
      const deg = cArgDeg(g);
      readoutHtml = `${tex(`d/\\lambda = ${fmtNum(wtg, 3)}`)}<br>${tex(`\\theta = ${fmtNum(deg, 1)}^\\circ`)}`;
    }

    const ptSvg = gToSvg(focusG.re, focusG.im);
    loupeSnapTag.textContent = state.snapTarget ? `Aggancio ${state.snapTarget.label}` : '';
    loupeSvg.setAttribute('viewBox', `${(ptSvg.x - 32).toFixed(1)} ${(ptSvg.y - 32).toFixed(1)} 64 64`);
    loupeSvg.innerHTML = '';
    loupeSvg.appendChild(buildSmithBackdrop('loupe'));
    loupeSvg.appendChild(
      svgEl('line', { x1: ptSvg.x - 10, y1: ptSvg.y, x2: ptSvg.x + 10, y2: ptSvg.y, stroke: '#b04626', 'stroke-width': 0.8 })
    );
    loupeSvg.appendChild(
      svgEl('line', { x1: ptSvg.x, y1: ptSvg.y - 10, x2: ptSvg.x, y2: ptSvg.y + 10, stroke: '#b04626', 'stroke-width': 0.8 })
    );
    loupeReadout.innerHTML = readoutHtml;
  }

  function renderSidebar() {
    if (state.mode === 'auto') {
      renderAutoSidebar();
    } else if (state.mode === 'manual') {
      renderManualSidebar();
    } else {
      renderChallengeSidebar();
    }
  }

  function getAutoTelemetryRows() {
    const zL = { re: state.ZL.re / state.Zc, im: state.ZL.im / state.Zc };
    const gammaL = zToGamma(zL);
    const rho = cAbs(gammaL);
    const thetaL = cArgDeg(gammaL);
    const yL = gammaToY(gammaL);
    const tL = gammaToT(gammaL);
    const ros = vswrFromMag(rho);
    const rl = returnLossDb(rho);
    const pRatio = powerTransferRatio(rho);
    const wtgL = gammaToWTG(gammaL);
    const wtlL = gammaToWTL(gammaL);

    let gammaFinal = rotateGamma(gammaL, state.dOverLambda, state.direction);
    let lossyInfo = null;
    if (state.lossy) {
      lossyInfo = rotateGammaLossy(
        gammaL,
        state.dOverLambda,
        state.alphaDbPerKm,
        state.lambdaMeters,
        state.direction
      );
      gammaFinal = lossyInfo.gamma;
    }

    const zIn = gammaToZ(gammaFinal);
    const ZIn = { re: zIn.re * state.Zc, im: zIn.im * state.Zc };

    const rows = [
      { label: 'Normalizzata $z_L = Z_L / Z_C$', val: tex(fmtComplexTex(zL, 3)) },
      { label: 'Ammettenza $y_L = 1 / z_L$', val: tex(fmtComplexTex(yL, 3)) },
      { label: 'Riflessione al carico $\\Gamma_L$', val: tex(`${fmtNum(rho, 3)}\\,\\angle\\,${fmtNum(thetaL, 1)}^\\circ`) },
      { label: 'Trasmissione $T_L = 1 + \\Gamma_L$', val: tex(`${fmtNum(cAbs(tL), 3)}\\,\\angle\\,${fmtNum(cArgDeg(tL), 1)}^\\circ`) },
      { label: 'Rapporto d’onda stazionaria $\\text{ROS}$', val: tex(fmtNum(ros, 2)) },
      { label: 'Attenuazione di riflessione', val: Number.isFinite(rl) ? tex(`${fmtNum(rl, 2)}\\text{ dB}`) : tex('\\infty') },
      { label: 'Frazione di potenza $1 - |\\Gamma_L|^2$', val: tex(`${fmtNum(pRatio * 100, 1)}\\%`) },
      { label: 'Scala verso generatore / carico', val: tex(`${fmtNum(wtgL, 3)}\\lambda \\; / \\; ${fmtNum(wtlL, 3)}\\lambda`) },
    ];

    if (lossyInfo) {
      rows.push(
        { label: 'Distanza fisica $d$', val: tex(`${fmtNum(lossyInfo.dKm, 3)}\\text{ km}`) },
        { label: 'Costante $\\alpha$', val: tex(`${fmtNum(lossyInfo.alphaNpPerKm, 3)}\\text{ Np/km}`) },
        { label: 'Fattore d’onda $e^{-\\alpha d}$', val: tex(fmtNum(lossyInfo.waveFactor, 4)) },
        { label: 'Fattore su $\\Gamma$ ($e^{-2\\alpha d}$)', val: tex(fmtNum(lossyInfo.reflFactor, 4)) },
        { label: 'Modulo attenuato $|\\Gamma(d)|$', val: tex(fmtNum(cAbs(gammaFinal), 3)) }
      );
    }

    rows.push(
      { label: 'Impedenza normalizzata $z_{\\text{in}}(d)$', val: tex(fmtComplexTex(zIn, 3)) },
      { label: 'Impedenza di ingresso $Z_{\\text{in}}(d)$', val: tex(`${fmtComplexTex(ZIn, 1)}\\,\\Omega`) }
    );
    return rows;
  }

  function renderAutoSidebar() {
    const rows = getAutoTelemetryRows();
    const maxDist = state.lossy ? 1.0 : 0.5;
    if (state.dOverLambda > maxDist) state.dOverLambda = maxDist;

    const lossyControlsHtml = state.lossy
      ? `
      <div class="input-grid" style="margin-top:0.7rem;">
        <div class="field">
          <label for="inp-alpha">Attenuazione $A$ (dB/km)</label>
          <input id="inp-alpha" type="number" step="0.5" min="0" value="${state.alphaDbPerKm}" />
        </div>
        <div class="field">
          <label for="inp-lambda">Lunghezza d’onda $\\lambda$ (m)</label>
          <input id="inp-lambda" type="number" step="50" min="1" value="${state.lambdaMeters}" />
        </div>
      </div>
      <div class="field" style="margin-top:0.6rem;">
        <label for="inp-lossy-view">Metodo grafico per le perdite</label>
        <select id="inp-lossy-view">
          <option value="both" ${state.lossyView === 'both' ? 'selected' : ''}>Entrambi i metodi a confronto</option>
          <option value="spiral" ${state.lossyView === 'spiral' ? 'selected' : ''}>Metodo della spirale</option>
          <option value="circle-atten" ${state.lossyView === 'circle-atten' ? 'selected' : ''}>Cerchio |Γ| costante e attenuazione</option>
        </select>
      </div>
      `
      : '';

    sidebar.innerHTML = `
      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Parametri della linea e del carico</h4>
        <div class="input-grid">
          <div class="field">
            <label for="inp-zc">Impedenza caratteristica $Z_C$ ($\\Omega$)</label>
            <input id="inp-zc" type="number" step="1" min="1" value="${state.Zc}" />
          </div>
          <div class="field">
            <label for="inp-dir">Verso dello spostamento</label>
            <select id="inp-dir">
              <option value="generator" ${state.direction === 'generator' ? 'selected' : ''}>Verso il generatore</option>
              <option value="load" ${state.direction === 'load' ? 'selected' : ''}>Verso il carico</option>
            </select>
          </div>
          <div class="field">
            <label for="inp-rl">Resistenza $R_L = \\text{Re}(Z_L)$ ($\\Omega$)</label>
            <input id="inp-rl" type="number" step="1" min="0" value="${Number(state.ZL.re.toFixed(2))}" />
          </div>
          <div class="field">
            <label for="inp-xl">Reattanza $X_L = \\text{Im}(Z_L)$ ($\\Omega$)</label>
            <input id="inp-xl" type="number" step="1" value="${Number(state.ZL.im.toFixed(2))}" />
          </div>
        </div>
        <div class="slider-row" style="margin-top:0.85rem;">
          <div class="slider-row__head">
            <label for="inp-dist">Lunghezza elettrica $d / \\lambda$</label>
            <span class="num" id="lab-dist-val">${tex(`${state.dOverLambda.toFixed(3)}\\,\\lambda`)}</span>
          </div>
          <input id="inp-dist" type="range" min="0" max="${maxDist}" step="0.005" value="${state.dOverLambda}" />
        </div>

        <div class="lossy-box">
          <label class="lossy-toggle">
            <input type="checkbox" id="inp-lossy" ${state.lossy ? 'checked' : ''} />
            <span>Linea con perdite</span>
          </label>
          ${lossyControlsHtml}
        </div>
      </div>

      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Letture analitiche</h4>
        <table class="telemetry-table">
          <tbody>
            ${rows.map((r) => `<tr><td>${r.label}</td><td>${r.val}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Costruzioni visibili</h4>
        <div class="check-list">
          <label><input type="checkbox" data-ov="vswrCircle" ${state.overlays.vswrCircle ? 'checked' : ''} /> Cerchio a $|\\Gamma|$ costante</label>
          <label><input type="checkbox" data-ov="admittance" ${state.overlays.admittance ? 'checked' : ''} /> Punto simmetrico $y_L$</label>
          <label><input type="checkbox" data-ov="gammaVec" ${state.overlays.gammaVec ? 'checked' : ''} /> Vettore $\\Gamma_L$</label>
          <label><input type="checkbox" data-ov="transmissionVec" ${state.overlays.transmissionVec ? 'checked' : ''} /> Vettore $T_L$</label>
          <label><input type="checkbox" data-ov="admittanceGrid" ${state.overlays.admittanceGrid ? 'checked' : ''} /> Griglia ammettenze</label>
        </div>
      </div>
    `;

    const inpZc = sidebar.querySelector('#inp-zc');
    const inpRl = sidebar.querySelector('#inp-rl');
    const inpXl = sidebar.querySelector('#inp-xl');
    const inpDir = sidebar.querySelector('#inp-dir');
    const inpDist = sidebar.querySelector('#inp-dist');
    const inpLossy = sidebar.querySelector('#inp-lossy');

    inpZc.addEventListener('change', () => {
      state.Zc = Math.max(1, parseFloat(inpZc.value) || 50);
      renderAll();
    });
    inpRl.addEventListener('input', () => {
      state.ZL.re = Math.max(0, parseFloat(inpRl.value) || 0);
      renderChart();
      updateAutoReadoutOnly();
    });
    inpXl.addEventListener('input', () => {
      state.ZL.im = parseFloat(inpXl.value) || 0;
      renderChart();
      updateAutoReadoutOnly();
    });
    inpDir.addEventListener('change', () => {
      state.direction = inpDir.value;
      renderAll();
    });
    inpDist.addEventListener('input', () => {
      state.dOverLambda = parseFloat(inpDist.value);
      sidebar.querySelector('#lab-dist-val').innerHTML = tex(`${state.dOverLambda.toFixed(3)}\\,\\lambda`);
      renderChart();
      updateAutoReadoutOnly();
    });
    inpLossy.addEventListener('change', () => {
      state.lossy = inpLossy.checked;
      renderAll();
    });

    if (state.lossy) {
      const inpAlpha = sidebar.querySelector('#inp-alpha');
      const inpLambda = sidebar.querySelector('#inp-lambda');
      const inpLossyView = sidebar.querySelector('#inp-lossy-view');

      inpAlpha.addEventListener('input', () => {
        state.alphaDbPerKm = Math.max(0, parseFloat(inpAlpha.value) || 0);
        renderChart();
        updateAutoReadoutOnly();
      });
      inpLambda.addEventListener('input', () => {
        state.lambdaMeters = Math.max(1, parseFloat(inpLambda.value) || 1000);
        renderChart();
        updateAutoReadoutOnly();
      });
      inpLossyView.addEventListener('change', () => {
        state.lossyView = inpLossyView.value;
        renderChart();
      });
    }

    sidebar.querySelectorAll('[data-ov]').forEach((cb) => {
      cb.addEventListener('change', () => {
        state.overlays[cb.getAttribute('data-ov')] = cb.checked;
        renderChart();
      });
    });

    renderMathIn(sidebar);
  }

  function updateAutoReadoutOnly() {
    const table = sidebar.querySelector('.telemetry-table tbody');
    if (!table) return;
    const rows = getAutoTelemetryRows();
    const cells = table.querySelectorAll('tr td:last-child');
    cells.forEach((td, i) => {
      if (rows[i] !== undefined) td.innerHTML = rows[i].val;
    });
  }

  function renderManualSidebar() {
    const ptsHtml =
      state.points.length === 0
        ? '<p style="font-family:var(--font-sans); font-size:0.84rem; color:var(--ink-muted); margin:0;">Nessun punto piazzato.</p>'
        : `<table class="telemetry-table"><tbody>${state.points
            .map((p, idx) => {
              const z = gammaToZ(p.g);
              const wtg = gammaToWTG(p.g);
              return `<tr><td>${tex(`P_${idx + 1}`)} (${tex(`${fmtNum(wtg, 3)}\\lambda`)})</td><td>${tex(`z = ${fmtComplexTex(z, 2)}`)}</td></tr>`;
            })
            .join('')}</tbody></table>`;

    const circHtml =
      state.circles.length === 0
        ? '<p style="font-family:var(--font-sans); font-size:0.84rem; color:var(--ink-muted); margin:0;">Nessun cerchio tracciato.</p>'
        : `<table class="telemetry-table"><tbody>${state.circles
            .map(
              (cItem, idx) =>
                `<tr><td>Cerchio ${idx + 1}</td><td>${tex(`|\\Gamma| = ${fmtNum(cItem.radius, 3)},\\; \\text{ROS} = ${fmtNum(vswrFromMag(cItem.radius), 2)}`)}</td></tr>`
            )
            .join('')}</tbody></table>`;

    const raysHtml =
      state.rays.length === 0
        ? '<p style="font-family:var(--font-sans); font-size:0.84rem; color:var(--ink-muted); margin:0;">Nessuna retta tracciata.</p>'
        : `<table class="telemetry-table"><tbody>${state.rays
            .map((rItem, idx) => {
              const vec = { re: rItem.to.re - rItem.from.re, im: rItem.to.im - rItem.from.im };
              const len = cAbs(vec);
              const fromOrigin = cAbs(rItem.from) < 0.02;
              const toOrigin = cAbs(rItem.to) < 0.02;
              const radialVec = toOrigin ? { re: rItem.from.re, im: rItem.from.im } : vec;
              const deg = cArgDeg(radialVec);
              const wtg = gammaToWTG(radialVec);
              const label =
                fromOrigin || toOrigin
                  ? tex(`\\theta = ${fmtNum(deg, 1)}^\\circ,\\; d/\\lambda = ${fmtNum(wtg, 3)}`)
                  : tex(`|\\Delta\\Gamma| = ${fmtNum(len, 3)},\\; \\theta = ${fmtNum(deg, 1)}^\\circ`);
              return `<tr><td>Retta ${idx + 1}</td><td>${label}</td></tr>`;
            })
            .join('')}</tbody></table>`;

    const lossyExtrasHtml =
      state.spirals.length > 0 || state.attenuations.length > 0
        ? `<table class="telemetry-table"><tbody>
            ${state.spirals
              .map((sp, i) => {
                const res = rotateGammaLossy(sp.startG, sp.dOverLambda, sp.alphaDbPerKm, sp.lambdaMeters, sp.direction);
                return `<tr><td>Spirale ${i + 1} (${tex(`${fmtNum(sp.dOverLambda, 3)}\\lambda`)})</td><td>${tex(`z = ${fmtComplexTex(gammaToZ(res.gamma), 2)}`)}</td></tr>`;
              })
              .join('')}
            ${state.attenuations
              .map(
                (at, i) =>
                  `<tr><td>Riduzione ${i + 1} (${tex(`\\times ${fmtNum(at.factor, 3)}`)})</td><td>${tex(`z = ${fmtComplexTex(gammaToZ(at.toG), 2)}`)}</td></tr>`
              )
              .join('')}
          </tbody></table>`
        : '';

    const alphaNpCur = dbPerKmToNpPerKm(state.alphaDbPerKm);

    const lossyPanelHtml = state.lossy
      ? `
      <div class="input-grid" style="margin-top:0.75rem;">
        <div class="field">
          <label for="man-alpha">Attenuazione $A$ (dB/km)</label>
          <input id="man-alpha" type="number" step="0.5" min="0" value="${state.alphaDbPerKm}" />
        </div>
        <div class="field">
          <label for="man-lambda">Lunghezza d’onda $\\lambda$ (m)</label>
          <input id="man-lambda" type="number" step="50" min="1" value="${state.lambdaMeters}" />
        </div>
      </div>
      <div id="man-lossy-calc" style="margin-top:0.55rem; font-family:var(--font-sans); font-size:0.82rem; color:var(--ink-secondary); line-height:1.55;">
        <span id="man-alpha-val">${tex(`\\alpha = \\frac{A}{20\\log_{10} e} = ${fmtNum(alphaNpCur, 3)}\\text{ Np/km}`)}</span>
      </div>
      `
      : '';

    sidebar.innerHTML = `
      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Parametri delle perdite</h4>
        <label class="lossy-toggle">
          <input type="checkbox" id="man-lossy" ${state.lossy ? 'checked' : ''} />
          <span>Linea con perdite</span>
        </label>
        ${lossyPanelHtml}
      </div>

      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Punti segnati</h4>
        ${ptsHtml}
      </div>

      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Cerchi e rette</h4>
        ${circHtml}
        <div style="margin-top:0.65rem;">${raysHtml}</div>
        ${lossyExtrasHtml ? `<div style="margin-top:0.65rem;">${lossyExtrasHtml}</div>` : ''}
      </div>
    `;

    const manLossy = sidebar.querySelector('#man-lossy');
    manLossy.addEventListener('change', () => {
      state.lossy = manLossy.checked;
      syncLossyToolVisibility();
      renderAll();
    });

    if (state.lossy) {
      const manAlpha = sidebar.querySelector('#man-alpha');
      const manLambda = sidebar.querySelector('#man-lambda');
      const calcOut = sidebar.querySelector('#man-lossy-calc');

      const refreshCalc = () => {
        const aNp = dbPerKmToNpPerKm(state.alphaDbPerKm);
        const target = calcOut.querySelector('#man-alpha-val');
        if (target) {
          target.innerHTML = tex(`\\alpha = \\frac{A}{20\\log_{10} e} = ${fmtNum(aNp, 3)}\\text{ Np/km}`);
        }
      };

      manAlpha.addEventListener('input', () => {
        state.alphaDbPerKm = Math.max(0, parseFloat(manAlpha.value) || 0);
        refreshCalc();
      });
      manLambda.addEventListener('input', () => {
        state.lambdaMeters = Math.max(1, parseFloat(manLambda.value) || 1000);
      });
    }

    renderMathIn(sidebar);
  }

  function renderChallengeSidebar() {
    const ch = CHALLENGES[state.challengeIdx];
    const zL = { re: ch.ZL.re / ch.Zc, im: ch.ZL.im / ch.Zc };

    let verifyHtml = '';
    if (state.verificationResult) {
      const vr = state.verificationResult;
      const cls =
        vr.level === 'good'
          ? 'verify-result--good'
          : vr.level === 'warn'
            ? 'verify-result--warn'
            : 'verify-result--bad';
      verifyHtml = `
        <div class="verify-result ${cls}">
          <strong>${vr.headlineHtml}</strong>
          <p style="margin:0.35rem 0 0;">${vr.detailsHtml}</p>
        </div>
      `;
    }

    let lossyHintHtml = '';
    if (ch.lossy) {
      const dKm = physicalDistanceKm(ch.dOverLambda, ch.lambdaMeters);
      const aNp = dbPerKmToNpPerKm(ch.alphaDbPerKm);
      const wf = Math.exp(-aNp * dKm);
      const rf = wf * wf;
      lossyHintHtml = `
        <div style="margin-top:0.55rem; font-family:var(--font-sans); font-size:0.81rem; color:var(--ink-secondary); line-height:1.5;">
          Parametri perdite: $A = ${ch.alphaDbPerKm}\\text{ dB/km}$, $d = ${fmtNum(dKm, 3)}\\text{ km}$, $e^{-2\\alpha d} = ${fmtNum(rf, 4)}$.
        </div>
      `;
    }

    sidebar.innerHTML = `
      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Esercizio guidato</h4>
        <div class="field">
          <select id="ch-select">
            ${CHALLENGES.map((cItem, i) => `<option value="${i}" ${i === state.challengeIdx ? 'selected' : ''}>${cItem.title}</option>`).join('')}
          </select>
        </div>
        <p style="font-family:var(--font-sans); font-size:0.86rem; color:var(--ink); margin:0.8rem 0 0.45rem; line-height:1.55;">
          ${ch.promptHtml}
        </p>
        <div style="font-family:var(--font-sans); font-size:0.82rem; color:var(--ink-secondary);">
          Dato iniziale: $z_L = ${fmtComplexTex(zL, 2)}$, $Z_C = ${ch.Zc}\\,\\Omega$.
        </div>
        ${lossyHintHtml}
      </div>

      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Verifica della costruzione</h4>
        <p style="font-family:var(--font-sans); font-size:0.83rem; color:var(--ink-secondary); margin:0 0 0.75rem;">
          Esegui la costruzione con gli strumenti manuali, poi confrontala con il tracciato esatto in verde.
        </p>
        <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
          <button type="button" class="btn btn--sm btn--sage" id="ch-verify-btn">Verifica costruzione</button>
          <button type="button" class="btn btn--sm" id="ch-toggle-exact">${state.showExactOverlay ? 'Nascondi soluzione' : 'Mostra soluzione'}</button>
        </div>
        ${verifyHtml}
      </div>

      <div class="sidebar-section">
        <h4 class="sidebar-section__title">Punti segnati (${state.points.length})</h4>
        ${
          state.points.length === 0
            ? '<p style="font-family:var(--font-sans); font-size:0.84rem; color:var(--ink-muted); margin:0;">Ancora nessun punto segnato.</p>'
            : `<table class="telemetry-table"><tbody>${state.points
                .map((p, idx) => `<tr><td>${tex(`P_${idx + 1}`)}</td><td>${tex(`z = ${fmtComplexTex(gammaToZ(p.g), 2)}`)}</td></tr>`)
                .join('')}</tbody></table>`
        }
      </div>
    `;

    sidebar.querySelector('#ch-select').addEventListener('change', (e) => {
      state.challengeIdx = parseInt(e.target.value, 10);
      state.points = [];
      state.circles = [];
      state.rays = [];
      state.spirals = [];
      state.attenuations = [];
      state.history = [];
      clearDrafts();
      state.verificationResult = null;
      state.showExactOverlay = false;
      syncLossyToolVisibility();
      renderAll();
    });

    sidebar.querySelector('#ch-verify-btn').addEventListener('click', () => {
      runVerification();
    });

    sidebar.querySelector('#ch-toggle-exact').addEventListener('click', () => {
      state.showExactOverlay = !state.showExactOverlay;
      renderAll();
    });

    renderMathIn(sidebar);
  }

  function runVerification() {
    const ch = CHALLENGES[state.challengeIdx];
    const zL = { re: ch.ZL.re / ch.Zc, im: ch.ZL.im / ch.Zc };
    const gammaL = zToGamma(zL);

    let targetG = gammaL;
    let targetTex = `P_L = ${fmtComplexTex(zL, 2)}`;
    if (ch.targetType === 'moved-point') {
      targetG = rotateGamma(gammaL, ch.dOverLambda, ch.direction);
      targetTex = `P_d:\\; z_{\\text{in}} = ${fmtComplexTex(gammaToZ(targetG), 2)}`;
    } else if (ch.targetType === 'admittance-point') {
      targetG = { re: -gammaL.re, im: -gammaL.im };
      targetTex = `y_L = ${fmtComplexTex(gammaToZ(targetG), 2)}`;
    } else if (ch.targetType === 'transmission-point') {
      targetG = gammaL;
      const tL = gammaToT(gammaL);
      targetTex = `P_L:\\; |T_L| = ${fmtNum(cAbs(tL), 3)}`;
    } else if (ch.targetType === 'lossy-point') {
      const res = rotateGammaLossy(gammaL, ch.dOverLambda, ch.alphaDbPerKm, ch.lambdaMeters, ch.direction);
      targetG = res.gamma;
      targetTex = `P_d:\\; z_{\\text{in}} = ${fmtComplexTex(gammaToZ(targetG), 2)}\\; (|\\Gamma| = ${fmtNum(cAbs(targetG), 3)})`;
    }

    if (state.points.length === 0) {
      state.verificationResult = {
        level: 'bad',
        headlineHtml: 'Nessun punto trovato',
        detailsHtml: 'Piazza almeno un punto sulla carta prima di eseguire la verifica.',
      };
      state.showExactOverlay = true;
      renderAll();
      return;
    }

    let bestIdx = 0;
    let minErr = Infinity;
    state.points.forEach((pt, idx) => {
      const err = Math.hypot(pt.g.re - targetG.re, pt.g.im - targetG.im);
      if (err < minErr) {
        minErr = err;
        bestIdx = idx;
      }
    });
    const bestPt = state.points[bestIdx];
    const bestLabelTex = tex(`P_${bestIdx + 1}`);
    const rhoErr = Math.abs(cAbs(bestPt.g) - cAbs(targetG));
    const wtgErr = Math.abs(gammaToWTG(bestPt.g) - gammaToWTG(targetG));

    state.showExactOverlay = true;
    if (minErr < 0.045) {
      state.verificationResult = {
        level: 'good',
        headlineHtml: `Ottima precisione su ${bestLabelTex}`,
        detailsHtml: `Scarto geometrico ${tex(`\\Delta|\\Gamma| = ${fmtNum(rhoErr, 3)}`)}, ${tex(`\\Delta(d/\\lambda) = ${fmtNum(wtgErr, 3)}`)}. Soluzione esatta: ${tex(targetTex)}.`,
      };
    } else if (minErr < 0.12) {
      state.verificationResult = {
        level: 'warn',
        headlineHtml: `Vicino al bersaglio (${bestLabelTex})`,
        detailsHtml: `Scarto ${tex(`\\Delta\\Gamma = ${fmtNum(minErr, 3)}`)} (${tex(`\\Delta(d/\\lambda) = ${fmtNum(wtgErr, 3)}`)}). Usa la lente o lo zoom per affinare rispetto a ${tex(targetTex)}.`,
      };
    } else {
      state.verificationResult = {
        level: 'bad',
        headlineHtml: 'Costruzione distante dal bersaglio',
        detailsHtml: `Il punto più vicino (${bestLabelTex}) dista ${tex(fmtNum(minErr, 3))} nel piano ${tex('\\Gamma')}. Confronta con il riferimento verde: ${tex(targetTex)}.`,
      };
    }

    renderAll();
  }

  function renderAll() {
    syncLossyToolVisibility();
    updateToolHint();
    renderChart();
    renderSidebar();
  }

  svg.addEventListener('pointerdown', (e) => {
    const sPt = clientToSvg(e.clientX, e.clientY);
    const rawG = svgToG(sPt.x, sPt.y);

    if (state.mode === 'auto') {
      if (e.button === 1 || e.shiftKey) {
        state.panning = true;
        state.panStartClient = { x: e.clientX, y: e.clientY };
        state.panStartVb = { ...state.pan };
        svg.setPointerCapture(e.pointerId);
        return;
      }
      if (cAbs(rawG) <= 1.15) {
        state.draggingAutoPoint = true;
        svg.setPointerCapture(e.pointerId);
        updateAutoPointFromG(clampToUnitDisk(rawG));
      }
      return;
    }

    if (state.tool === 'pan' || e.button === 1 || e.shiftKey) {
      state.panning = true;
      state.panStartClient = { x: e.clientX, y: e.clientY };
      state.panStartVb = { ...state.pan };
      svg.setPointerCapture(e.pointerId);
      return;
    }

    const snap = getSnapCandidate(rawG);
    const activeG = snap ? { ...snap.g } : clampToUnitDisk(rawG);
    const lp = getActiveLossyParams();

    if (state.tool === 'point') {
      const idx = state.points.length + 1;
      state.points.push({ id: Date.now(), label: `P${idx}`, g: activeG });
      state.history.push('point');
      state.verificationResult = null;
      renderAll();
    } else if (state.tool === 'compass') {
      if (!state.draftCompassCenter) {
        state.draftCompassCenter = activeG;
        updateToolHint();
        renderChart();
      } else {
        const radius = Math.hypot(activeG.re - state.draftCompassCenter.re, activeG.im - state.draftCompassCenter.im);
        if (radius > 0.01) {
          state.circles.push({ id: Date.now(), center: state.draftCompassCenter, radius });
          state.history.push('circle');
        }
        state.draftCompassCenter = null;
        renderAll();
      }
    } else if (state.tool === 'ruler') {
      if (!state.draftRulerStart) {
        state.draftRulerStart = activeG;
        updateToolHint();
        renderChart();
      } else {
        state.rays.push({ id: Date.now(), from: state.draftRulerStart, to: activeG });
        state.history.push('ray');
        state.draftRulerStart = null;
        renderAll();
      }
    } else if (state.tool === 'spiral') {
      if (!state.draftSpiralStart) {
        state.draftSpiralStart = activeG;
        updateToolHint();
        renderChart();
      } else {
        const d = computeSpiralSweepDistance(state.draftSpiralStart, rawG, lp.direction);
        const res = rotateGammaLossy(state.draftSpiralStart, d, lp.alphaDbPerKm, lp.lambdaMeters, lp.direction);
        state.spirals.push({
          id: Date.now(),
          startG: state.draftSpiralStart,
          dOverLambda: d,
          alphaDbPerKm: lp.alphaDbPerKm,
          lambdaMeters: lp.lambdaMeters,
          direction: lp.direction,
        });
        state.history.push('spiral');
        const idx = state.points.length + 1;
        state.points.push({ id: Date.now() + 1, label: `P${idx}`, g: res.gamma });
        state.history.push('point');
        state.draftSpiralStart = null;
        state.verificationResult = null;
        renderAll();
      }
    } else if (state.tool === 'attenuate') {
      if (!state.draftAttenStart) {
        state.draftAttenStart = activeG;
        updateToolHint();
        renderChart();
      } else {
        const target = computeRadialAttenTarget(state.draftAttenStart, rawG);
        state.attenuations.push({
          id: Date.now(),
          fromG: state.draftAttenStart,
          toG: target.g,
          factor: target.factor,
        });
        state.history.push('attenuation');
        const idx = state.points.length + 1;
        state.points.push({ id: Date.now() + 1, label: `P${idx}`, g: target.g });
        state.history.push('point');
        state.draftAttenStart = null;
        state.verificationResult = null;
        renderAll();
      }
    }
  });

  svg.addEventListener('pointermove', (e) => {
    if (state.panning && state.panStartClient) {
      const rect = svg.getBoundingClientRect();
      const vb = getViewBox();
      const dx = ((e.clientX - state.panStartClient.x) / rect.width) * vb.w;
      const dy = ((e.clientY - state.panStartClient.y) / rect.height) * vb.h;
      state.pan = { x: state.panStartVb.x - dx, y: state.panStartVb.y - dy };
      applyViewBox();
      return;
    }

    const sPt = clientToSvg(e.clientX, e.clientY);
    const rawG = svgToG(sPt.x, sPt.y);

    if (state.mode === 'auto' && state.draggingAutoPoint) {
      updateAutoPointFromG(clampToUnitDisk(rawG));
      return;
    }

    if (state.mode !== 'auto') {
      state.pointerG = rawG;
      state.snapTarget = getSnapCandidate(rawG);
      renderChart();
    }
  });

  svg.addEventListener('pointerup', () => {
    state.draggingAutoPoint = false;
    state.panning = false;
  });

  svg.addEventListener('pointerleave', () => {
    if (!state.draggingAutoPoint && !state.panning) {
      state.pointerG = null;
      state.snapTarget = null;
      renderLoupe();
    }
  });

  svg.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      state.zoom = Math.max(1, Math.min(4.5, state.zoom * factor));
      if (state.zoom === 1) state.pan = { x: 0, y: 0 };
      renderChart();
    },
    { passive: false }
  );

  function updateAutoPointFromG(g) {
    const z = gammaToZ(g);
    if (!Number.isFinite(z.re) || !Number.isFinite(z.im)) return;
    state.ZL = {
      re: Math.max(0, Math.min(state.Zc * 25, z.re * state.Zc)),
      im: Math.max(-state.Zc * 25, Math.min(state.Zc * 25, z.im * state.Zc)),
    };
    const inpRl = sidebar.querySelector('#inp-rl');
    const inpXl = sidebar.querySelector('#inp-xl');
    if (inpRl) inpRl.value = state.ZL.re.toFixed(2);
    if (inpXl) inpXl.value = state.ZL.im.toFixed(2);
    renderChart();
    updateAutoReadoutOnly();
  }

  container.querySelectorAll('[data-lab-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-lab-mode');
      state.mode = m;
      clearDrafts();
      container.querySelectorAll('[data-lab-mode]').forEach((b) => b.classList.toggle('is-active', b === btn));

      const isManualLike = m === 'manual' || m === 'challenge';
      manualToolsGroup.style.display = isManualLike ? 'flex' : 'none';
      autoHint.style.display = isManualLike ? 'none' : 'flex';
      updateModeDesc();
      renderAll();
    });
  });

  container.querySelectorAll('[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tool = btn.getAttribute('data-tool');
      clearDrafts();
      container.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('is-active', b === btn));
      stage.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair';
      updateToolHint();
      renderChart();
    });
  });

  container.querySelector('#lab-undo-btn').addEventListener('click', () => {
    if (state.draftCompassCenter || state.draftRulerStart || state.draftSpiralStart || state.draftAttenStart) {
      clearDrafts();
    } else if (state.history.length > 0) {
      const last = state.history.pop();
      if (last === 'point') state.points.pop();
      if (last === 'circle') state.circles.pop();
      if (last === 'ray') state.rays.pop();
      if (last === 'spiral') state.spirals.pop();
      if (last === 'attenuation') state.attenuations.pop();
    }
    state.verificationResult = null;
    renderAll();
  });

  container.querySelector('#lab-clear-btn').addEventListener('click', () => {
    state.points = [];
    state.circles = [];
    state.rays = [];
    state.spirals = [];
    state.attenuations = [];
    state.history = [];
    clearDrafts();
    state.verificationResult = null;
    state.showExactOverlay = false;
    renderAll();
  });

  container.querySelector('#lab-zoom-in').addEventListener('click', () => {
    state.zoom = Math.min(4.5, state.zoom * 1.3);
    renderChart();
  });
  container.querySelector('#lab-zoom-out').addEventListener('click', () => {
    state.zoom = Math.max(1, state.zoom / 1.3);
    if (state.zoom === 1) state.pan = { x: 0, y: 0 };
    renderChart();
  });
  container.querySelector('#lab-zoom-reset').addEventListener('click', () => {
    state.zoom = 1;
    state.pan = { x: 0, y: 0 };
    renderChart();
  });

  window.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      (state.draftCompassCenter || state.draftRulerStart || state.draftSpiralStart || state.draftAttenStart)
    ) {
      clearDrafts();
      updateToolHint();
      renderChart();
    }
  });

  updateModeDesc();
  renderAll();
}

export function renderMathIn(el) {
  if (typeof window.renderMathInElement === 'function') {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
      ],
      throwOnError: false,
    });
  }
}
