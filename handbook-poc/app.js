(() => {
  const BLUE = '#1E40FF';
  const BLUE_SOFT = '#E9EEFE';
  const BLUE_MID = '#C2D0FC';
  const PAPER = '#FCFCFD';
  const NS = 'http://www.w3.org/2000/svg';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  function svgEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    if (text !== null) el.textContent = text;
    return el;
  }

  function appendDotMatrix(svg, w, h, step = 6, idPrefix = 'dm') {
    const defs = svgEl('defs');
    const pat = svgEl('pattern', { id: `${idPrefix}Dot`, width: step, height: step, patternUnits: 'userSpaceOnUse' });
    pat.appendChild(svgEl('circle', { cx: step * 0.5, cy: step * 0.5, r: 0.8, fill: '#BAC7F4' }));
    const grad = svgEl('radialGradient', { id: `${idPrefix}MaskGrad`, cx: '50%', cy: '50%', r: '58%' });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 0.92 }));
    grad.appendChild(svgEl('stop', { offset: '84%', 'stop-color': '#ffffff', 'stop-opacity': 0.78 }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': 0.12 }));
    const mask = svgEl('mask', { id: `${idPrefix}Mask` });
    mask.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${idPrefix}MaskGrad)` }));
    defs.appendChild(pat);
    defs.appendChild(grad);
    defs.appendChild(mask);
    svg.appendChild(defs);
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${idPrefix}Dot)`, mask: `url(#${idPrefix}Mask)` }));
  }

  function appendPixelSquareGrid(svg, w, h, step = 11, idPrefix = 'px') {
    const defs = svgEl('defs');
    const pat = svgEl('pattern', { id: `${idPrefix}Sq`, width: step, height: step, patternUnits: 'userSpaceOnUse' });
    pat.appendChild(svgEl('path', { d: `M ${step} 0 L 0 0 0 ${step}`, fill: 'none', stroke: '#DFE6FA', 'stroke-width': 0.85 }));
    const grad = svgEl('radialGradient', { id: `${idPrefix}Fade`, cx: '50%', cy: '50%', r: '56%' });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 1 }));
    grad.appendChild(svgEl('stop', { offset: '86%', 'stop-color': '#ffffff', 'stop-opacity': 0.82 }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': 0.1 }));
    const mask = svgEl('mask', { id: `${idPrefix}Mask` });
    mask.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${idPrefix}Fade)` }));
    defs.appendChild(pat);
    defs.appendChild(grad);
    defs.appendChild(mask);
    svg.appendChild(defs);
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: w, height: h, fill: `url(#${idPrefix}Sq)`, mask: `url(#${idPrefix}Mask)` }));
  }

  function isoPt(cx, cy, rx, ry, u, v) {
    return [cx + (u - v) * (rx * 0.5), cy + (u + v) * (ry * 0.5)];
  }
  function ptsStr(pts) {
    return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  }

  // Extruded isometric polygon (uvList ordered clockwise from top/back-left so front walls extrude cleanly)
  function appendExtrudedUvPoly(parent, cx, cy, rx, ry, uvVerts, thickness, fillTop, fillSideL, fillSideR, strokeW = 1.25) {
    const pts = uvVerts.map(([u, v]) => isoPt(cx, cy, rx, ry, u, v));
    if (thickness > 0) {
      // Draw front-facing edges: edges whose outward normal points down (dy/perp > 0 -> cross with down vector)
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        // Front-facing edge in clockwise screen coordinates has p0[0] > p1[0] or edge descending left-to-right near front
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        // Outward normal for CW polygon in SVG Y-down coords is (dy, -dx). Front-visible if normal.y > 0 (i.e. -dx > 0 -> p1[0] < p0[0]!)
        // Wait: top=(-1,-1)->right=(1,-1)->bottom=(1,1)->left=(-1,1)
        // top->right: dx > 0 -> normal.y < 0 (back edge)
        // right->bottom: dx < 0 -> normal.y > 0 (front-right visible wall!)
        // bottom->left: dx < 0 -> normal.y > 0 (front-left visible wall!)
        // left->top: dx > 0 -> normal.y < 0 (back edge)
        if (dx < 0) {
          const isLeftWall = dy < 0;
          parent.appendChild(svgEl('polygon', {
            points: ptsStr([p0, p1, [p1[0], p1[1] + thickness], [p0[0], p0[1] + thickness]]),
            fill: isLeftWall ? fillSideL : fillSideR,
            stroke: BLUE,
            'stroke-width': 1.05,
            'stroke-linejoin': 'round',
          }));
        }
      }
    }
    parent.appendChild(svgEl('polygon', {
      points: ptsStr(pts),
      fill: fillTop,
      stroke: BLUE,
      'stroke-width': strokeW,
      'stroke-linejoin': 'round',
    }));
  }

  function cRingPath(cx, cy, rOuter, rInner, aStartDeg, aEndDeg, ratio = 0.52) {
    const rad = Math.PI / 180;
    const x1 = cx + Math.cos(aStartDeg * rad) * rOuter;
    const y1 = cy + Math.sin(aStartDeg * rad) * rOuter * ratio;
    const x2 = cx + Math.cos(aEndDeg * rad) * rOuter;
    const y2 = cy + Math.sin(aEndDeg * rad) * rOuter * ratio;
    const x3 = cx + Math.cos(aEndDeg * rad) * rInner;
    const y3 = cy + Math.sin(aEndDeg * rad) * rInner * ratio;
    const x4 = cx + Math.cos(aStartDeg * rad) * rInner;
    const y4 = cy + Math.sin(aStartDeg * rad) * rInner * ratio;
    return [
      `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
      `A ${rOuter} ${(rOuter * ratio).toFixed(1)} 0 1 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      `L ${x3.toFixed(1)} ${y3.toFixed(1)}`,
      `A ${rInner} ${(rInner * ratio).toFixed(1)} 0 1 0 ${x4.toFixed(1)} ${y4.toFixed(1)}`,
      'Z',
    ].join(' ');
  }

  // -----------------------------------------------------------------------
  // FIG_002 (Left Rail Top): Curved Glass & Capacitive Electrode Cutaway
  // -----------------------------------------------------------------------
  const fig2El = document.getElementById('fig002CurvedGlassSvg');
  let fig2Nodes = [];
  if (fig2El) {
    appendDotMatrix(fig2El, 396, 248, 6, 'f2');
    const cx = 204, rx = 186, ry = 88;
    // Bottom glass substrate with 4x4 diamond capacitive electrodes
    const baseUv = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    appendExtrudedUvPoly(fig2El, cx, 162, rx, ry, baseUv, 9, PAPER, BLUE_SOFT, BLUE_MID, 1.2);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        const u0 = -0.82 + i * 0.42, u1 = u0 + 0.32;
        const v0 = -0.82 + j * 0.42, v1 = v0 + 0.32;
        const poly = fig2El.appendChild(svgEl('polygon', {
          points: ptsStr([
            isoPt(cx, 162, rx, ry, u0, v0),
            isoPt(cx, 162, rx, ry, u1, v0),
            isoPt(cx, 162, rx, ry, u1, v1),
            isoPt(cx, 162, rx, ry, u0, v1),
          ]),
          fill: (i + j) % 2 === 0 ? '#2E54FF' : '#B5C5FC',
          stroke: BLUE,
          'stroke-width': 0.9,
        }));
        fig2Nodes.push({ poly, phase: (i + j) * 0.45 });
      }
    }
    // Middle curved dielectric sensing ribbon (transparent cut shell)
    const midY = 126;
    const midFrontL = isoPt(cx, midY, rx, ry, -1, 1);
    const midFrontB = isoPt(cx, midY, rx, ry, 1, 1);
    const midFrontR = isoPt(cx, midY, rx, ry, 1, -1);
    const midTop = isoPt(cx, midY, rx, ry, -1, -1);
    fig2El.appendChild(svgEl('path', {
      d: `M ${midFrontL[0]} ${midFrontL[1]} Q ${cx} ${midY + 62} ${midFrontR[0]} ${midFrontR[1]} L ${midTop[0]} ${midTop[1]} Z`,
      fill: 'rgba(252, 252, 253, 0.78)',
      stroke: BLUE,
      'stroke-width': 1.15,
    }));
    // Top curved lens cover plate (arched front bevel matching ref_s0 FIG_002)
    const topY = 92;
    const tT = isoPt(cx, topY, rx, ry, -1, -1);
    const tR = isoPt(cx, topY, rx, ry, 1, -1);
    const tB = isoPt(cx, topY, rx, ry, 1, 1);
    const tL = isoPt(cx, topY, rx, ry, -1, 1);
    fig2El.appendChild(svgEl('path', {
      d: `M ${tL[0]} ${tL[1]} L ${tL[0]} ${tL[1] + 9} Q ${cx} ${tB[1] + 15} ${tR[0]} ${tR[1] + 9} L ${tR[0]} ${tR[1]}`,
      fill: BLUE_SOFT,
      stroke: BLUE,
      'stroke-width': 1.1,
    }));
    fig2El.appendChild(svgEl('path', {
      d: `M ${tT[0]} ${tT[1]} L ${tR[0]} ${tR[1]} Q ${cx + 22} ${tB[1] + 8} ${tB[0] - 6} ${tB[1] - 4} Q ${cx - 28} ${tB[1] + 6} ${tL[0]} ${tL[1]} Z`,
      fill: 'rgba(252, 252, 253, 0.90)',
      stroke: BLUE,
      'stroke-width': 1.25,
    }));
    fig2El.appendChild(svgEl('text', { x: 14, y: 14, transform: 'rotate(90 14 14)', 'font-family': 'Consolas, monospace', 'font-size': 11, fill: '#7B8499' }, 'FIG_002'));
  }

  // -----------------------------------------------------------------------
  // FIG_003 (Left Rail Middle): Occluded 3D Gaussian Dome + Isometric 3x3 Kernel + Output Plane
  // -----------------------------------------------------------------------
  const gMeshSvg = document.getElementById('gaussianMeshSvg');
  if (gMeshSvg) {
    appendDotMatrix(gMeshSvg, 396, 330, 6, 'f3');
    const cx = 208, rx = 148, ry = 76;
    const pyOut = 248;
    const pyKern = 200;
    const pySurf = 146;

    // Plane 3 (Bottom): 3x3 Output Shaded Pixel Tiles
    const outShade = [
      [0.10, 0.24, 0.14],
      [0.24, 0.42, 0.24],
      [0.14, 0.36, 0.46],
    ];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const u0 = -1 + i * (2 / 3), u1 = u0 + 2 / 3;
        const v0 = -1 + j * (2 / 3), v1 = v0 + 2 / 3;
        gMeshSvg.appendChild(svgEl('polygon', {
          points: ptsStr([
            isoPt(cx, pyOut, rx, ry, u0, v0),
            isoPt(cx, pyOut, rx, ry, u1, v0),
            isoPt(cx, pyOut, rx, ry, u1, v1),
            isoPt(cx, pyOut, rx, ry, u0, v1),
          ]),
          fill: `rgba(30, 64, 255, ${outShade[i][j]})`,
          stroke: BLUE,
          'stroke-width': 1.05,
        }));
      }
    }

    // Vertical Dashed Projection Lines (Plane 2 <-> Plane 3 corners)
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v]) => {
      const pK = isoPt(cx, pyKern, rx, ry, u, v);
      const pO = isoPt(cx, pyOut, rx, ry, u, v);
      gMeshSvg.appendChild(svgEl('line', {
        x1: pK[0], y1: pK[1], x2: pO[0], y2: pO[1],
        stroke: BLUE, 'stroke-width': 1.15, 'stroke-dasharray': '4 4',
      }));
    });

    // Plane 2 (Middle): Opaque White 3x3 Kernel Matrix + Isometric Projected Digits
    gMeshSvg.appendChild(svgEl('polygon', {
      points: ptsStr([
        isoPt(cx, pyKern, rx, ry, -1, -1),
        isoPt(cx, pyKern, rx, ry, 1, -1),
        isoPt(cx, pyKern, rx, ry, 1, 1),
        isoPt(cx, pyKern, rx, ry, -1, 1),
      ]),
      fill: PAPER,
      stroke: BLUE,
      'stroke-width': 1.25,
    }));
    const weights = [['1', '2', '1'], ['2', '4', '2'], ['1', '2', '1']];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const u0 = -1 + i * (2 / 3), u1 = u0 + 2 / 3;
        const v0 = -1 + j * (2 / 3), v1 = v0 + 2 / 3;
        const c = isoPt(cx, pyKern, rx, ry, (u0 + u1) * 0.5, (v0 + v1) * 0.5);
        gMeshSvg.appendChild(svgEl('polygon', {
          points: ptsStr([
            isoPt(cx, pyKern, rx, ry, u0, v0),
            isoPt(cx, pyKern, rx, ry, u1, v0),
            isoPt(cx, pyKern, rx, ry, u1, v1),
            isoPt(cx, pyKern, rx, ry, u0, v1),
          ]),
          fill: 'none',
          stroke: BLUE,
          'stroke-width': 0.95,
        }));
        const gTxt = svgEl('g', {
          transform: `translate(${c[0].toFixed(1)}, ${c[1].toFixed(1)}) matrix(0.89, 0.455, -0.89, 0.455, 0, 0)`,
        });
        gTxt.appendChild(svgEl('text', {
          x: 0,
          y: 0,
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          'font-family': 'Consolas, monospace',
          'font-size': 15,
          'font-weight': 700,
          fill: BLUE,
        }, weights[i][j]));
        gMeshSvg.appendChild(gTxt);
      }
    }

    // Plane 1 (Top): 24x24 Back-to-Front Painter's-Order Opaque Gradient Gaussian Surface + Bidirectional U/V Mesh
    const N = 24;
    const peakZ = 122;
    const surfPt = (i, j) => {
      const u = (i / N) * 2 - 1;
      const v = (j / N) * 2 - 1;
      const r2 = u * u + v * v;
      const z = peakZ * Math.exp(-r2 * 3.55);
      const xy = isoPt(cx, pySurf, rx, ry, u, v);
      return { x: xy[0], y: xy[1] - z, zNorm: z / peakZ };
    };
    const ptsGrid = Array.from({ length: N + 1 }, (_, i) =>
      Array.from({ length: N + 1 }, (_, j) => surfPt(i, j))
    );

    const quads = [];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        quads.push({ i, j, depth: i + j });
      }
    }
    quads.sort((a, b) => a.depth - b.depth || a.i - b.i);

    const surfGroup = svgEl('g');
    quads.forEach(({ i, j }) => {
      const p00 = ptsGrid[i][j];
      const p10 = ptsGrid[i + 1][j];
      const p11 = ptsGrid[i + 1][j + 1];
      const p01 = ptsGrid[i][j + 1];
      const avgZ = (p00.zNorm + p10.zNorm + p11.zNorm + p01.zNorm) * 0.25;
      const rCol = Math.round(186 + avgZ * 65);
      const gCol = Math.round(202 + avgZ * 50);
      const bCol = Math.round(252 + avgZ * 3);
      const fillCol = `rgb(${rCol}, ${gCol}, ${bCol})`;

      surfGroup.appendChild(svgEl('polygon', {
        points: ptsStr([[p00.x, p00.y], [p10.x, p10.y], [p11.x, p11.y], [p01.x, p01.y]]),
        fill: fillCol,
        stroke: fillCol,
        'stroke-width': 0.55,
        'stroke-linejoin': 'round',
      }));

      // Paint major bidirectional mesh edges cleanly as we go frontwards so front peaks hide back lines!
      if (i % 4 === 0) {
        surfGroup.appendChild(svgEl('line', {
          x1: p00.x.toFixed(1), y1: p00.y.toFixed(1),
          x2: p01.x.toFixed(1), y2: p01.y.toFixed(1),
          stroke: BLUE, 'stroke-width': 1.15, 'stroke-linecap': 'round',
        }));
      }
      if (i + 1 === N) {
        surfGroup.appendChild(svgEl('line', {
          x1: p10.x.toFixed(1), y1: p10.y.toFixed(1),
          x2: p11.x.toFixed(1), y2: p11.y.toFixed(1),
          stroke: BLUE, 'stroke-width': 1.25, 'stroke-linecap': 'round',
        }));
      }
      if (j % 4 === 0) {
        surfGroup.appendChild(svgEl('line', {
          x1: p00.x.toFixed(1), y1: p00.y.toFixed(1),
          x2: p10.x.toFixed(1), y2: p10.y.toFixed(1),
          stroke: BLUE, 'stroke-width': 1.15, 'stroke-linecap': 'round',
        }));
      }
      if (j + 1 === N) {
        surfGroup.appendChild(svgEl('line', {
          x1: p01.x.toFixed(1), y1: p01.y.toFixed(1),
          x2: p11.x.toFixed(1), y2: p11.y.toFixed(1),
          stroke: BLUE, 'stroke-width': 1.25, 'stroke-linecap': 'round',
        }));
      }
    });

    // Outer 3D horizon silhouette envelope curve for crisp peak definition against light dot paper
    const horizonPts = [];
    for (let si = 0; si <= 70; si++) {
      const s = -1.4 + (si / 70) * 2.8;
      const tLim = 2 - Math.abs(s);
      const x = cx + s * (rx * 0.5);
      let minY = Infinity;
      let yBackRim = Infinity;
      for (let ti = 0; ti <= 40; ti++) {
        const t = -tLim + (ti / 40) * (2 * tLim);
        const r2 = (s * s + t * t) * 0.5;
        const y = pySurf + t * (ry * 0.5) - peakZ * Math.exp(-r2 * 3.55);
        if (ti === 0) yBackRim = y;
        if (y < minY) minY = y;
      }
      if (yBackRim - minY >= 1.5) {
        horizonPts.push([x, minY]);
      }
    }
    if (horizonPts.length >= 2) {
      surfGroup.appendChild(svgEl('polyline', {
        points: ptsStr(horizonPts),
        fill: 'none',
        stroke: BLUE,
        'stroke-width': 1.3,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }));
    }

    gMeshSvg.appendChild(surfGroup);
    gMeshSvg.appendChild(svgEl('text', { x: 14, y: 14, transform: 'rotate(90 14 14)', 'font-family': 'Consolas, monospace', 'font-size': 11, fill: '#7B8499' }, 'FIG_003'));
  }

  // -----------------------------------------------------------------------
  // FIG_001 (Right Hero Tall Canvas): Scroll-Scrubbed 6-Part Exploded Hardware/Stack Cartridge
  // -----------------------------------------------------------------------
  const heroCartridgeSvg = document.getElementById('fig001CartridgeSvg');
  let fig1Parts = null;

  if (heroCartridgeSvg) {
    appendDotMatrix(heroCartridgeSvg, 840, 960, 6, 'f1');
    const cx = 445, rx = 188, ry = 98, baseY = 548;
    const cartridgeUv = [[-1, -1], [1, -1], [1, 0.72], [0.72, 1], [-1, 1]];

    // Dashed vertical alignment axes with precision arrowheads (shown dynamically as explosion opens)
    const gAxes = svgEl('g', { id: 'fig1Axes', opacity: 0 });
    const axisLeft = isoPt(cx, 0, rx, ry, -1, 1);
    const axisRight = isoPt(cx, 0, rx, ry, 1, -1);
    const axisFront = isoPt(cx, 0, rx, ry, 0.72, 1);
    const lLine = svgEl('line', { x1: axisLeft[0], y1: baseY, x2: axisLeft[0], y2: baseY, stroke: BLUE, 'stroke-width': 1.15, 'stroke-dasharray': '10 4 2 4' });
    const rLine = svgEl('line', { x1: axisRight[0], y1: baseY, x2: axisRight[0], y2: baseY, stroke: BLUE, 'stroke-width': 1.15, 'stroke-dasharray': '10 4 2 4' });
    const fLine = svgEl('line', { x1: axisFront[0], y1: baseY, x2: axisFront[0], y2: baseY, stroke: BLUE, 'stroke-width': 1.15, 'stroke-dasharray': '10 4 2 4' });
    const arrowL = svgEl('polygon', { points: '0,0 -3.5,-7 3.5,-7', fill: BLUE });
    const arrowR = svgEl('polygon', { points: '0,0 -3.5,-7 3.5,-7', fill: BLUE });
    const arrowF = svgEl('polygon', { points: '0,0 -3.5,-7 3.5,-7', fill: BLUE });
    gAxes.appendChild(lLine);
    gAxes.appendChild(rLine);
    gAxes.appendChild(fLine);
    gAxes.appendChild(arrowL);
    gAxes.appendChild(arrowR);
    gAxes.appendChild(arrowF);
    heroCartridgeSvg.appendChild(gAxes);

    // Layer 0: Base Chassis
    const gChassis = svgEl('g', { class: 'svg-interactive-layer', 'data-stack-layer': 'chassis', 'data-scroll-scrub': 'fig1-chassis', transform: `translate(0, ${baseY})` });
    const lChassis = svgEl('g', { class: 'layer-lift' });
    appendExtrudedUvPoly(lChassis, cx, 0, rx, ry, cartridgeUv, 14, PAPER, BLUE_SOFT, BLUE_MID, 1.35);
    lChassis.appendChild(svgEl('ellipse', { cx, cy: 0, rx: 128, ry: 67, fill: PAPER, stroke: BLUE, 'stroke-width': 1.1 }));
    lChassis.appendChild(svgEl('ellipse', { cx, cy: 0, rx: 40, ry: 21, fill: BLUE_SOFT, stroke: BLUE, 'stroke-width': 1.15 }));
    lChassis.appendChild(svgEl('path', { d: `M ${cx - 56} 26 L ${cx + 22} 36 L ${cx + 34} 22`, fill: 'none', stroke: BLUE, 'stroke-width': 1.35, 'stroke-linejoin': 'round' }));
    [[-0.86, -0.86], [0.86, -0.86], [-0.86, 0.86]].forEach(([u, v]) => {
      const p = isoPt(cx, 0, rx, ry, u, v);
      lChassis.appendChild(svgEl('rect', { x: p[0] - 5, y: p[1] - 3, width: 10, height: 6, fill: BLUE_SOFT, stroke: BLUE, 'stroke-width': 1 }));
    });
    gChassis.appendChild(lChassis);
    heroCartridgeSvg.appendChild(gChassis);

    // Layer 2: Lower C-Shaped Dielectric Liner
    const gLinerBot = svgEl('g', { 'data-scroll-scrub': 'fig1-liner-bot', transform: `translate(0, ${baseY})` });
    gLinerBot.appendChild(svgEl('path', {
      d: cRingPath(cx, 0, 118, 50, 20, 326, 0.52),
      fill: PAPER, stroke: BLUE, 'stroke-width': 1.25, 'stroke-linejoin': 'round',
    }));
    heroCartridgeSvg.appendChild(gLinerBot);

    // Layer 3: Cobalt QUIC Stream Magnetic Platter Disc (with isometric rotation wrapper!)
    const gPlatter = svgEl('g', { class: 'svg-interactive-layer', 'data-stack-layer': 'platter', 'data-scroll-scrub': 'fig1-platter', transform: `translate(0, ${baseY})` });
    const lPlatter = svgEl('g', { class: 'layer-lift' });
    lPlatter.appendChild(svgEl('path', {
      d: `M ${cx - 118} 0 L ${cx - 118} 6 A 118 61.3 0 1 0 ${cx + 118} 6 L ${cx + 118} 0 Z`,
      fill: '#5D79FA', stroke: BLUE, 'stroke-width': 1.15,
    }));
    const isoWrap = svgEl('g', { transform: `translate(${cx}, 0) scale(1, 0.52)` });
    const gPlatterSpin = svgEl('g', { id: 'fig1PlatterSpin', transform: 'rotate(0)' });
    gPlatterSpin.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 118, fill: '#93A9FF', stroke: BLUE, 'stroke-width': 1.8 }));
    gPlatterSpin.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 92, fill: 'none', stroke: PAPER, 'stroke-width': 1.4, 'stroke-dasharray': '14 10' }));
    gPlatterSpin.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 68, fill: 'none', stroke: BLUE, 'stroke-width': 1.1, 'stroke-dasharray': '8 6' }));
    gPlatterSpin.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 40, fill: '#C8D6FF', stroke: BLUE, 'stroke-width': 1.6 }));
    gPlatterSpin.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 22, fill: PAPER, stroke: BLUE, 'stroke-width': 1.6 }));
    gPlatterSpin.appendChild(svgEl('rect', { x: 8, y: -12, width: 10, height: 10, fill: PAPER, stroke: BLUE, 'stroke-width': 1.4 }));
    gPlatterSpin.appendChild(svgEl('line', { x1: 48, y1: 0, x2: 110, y2: 0, stroke: PAPER, 'stroke-width': 1.5 }));
    isoWrap.appendChild(gPlatterSpin);
    lPlatter.appendChild(isoWrap);
    gPlatter.appendChild(lPlatter);
    heroCartridgeSvg.appendChild(gPlatter);

    // Layer 4: Upper C-Shaped Buffer Liner
    const gLinerTop = svgEl('g', { class: 'svg-interactive-layer', 'data-stack-layer': 'linerTop', 'data-scroll-scrub': 'fig1-liner-top', transform: `translate(0, ${baseY})` });
    const lLinerTop = svgEl('g', { class: 'layer-lift' });
    lLinerTop.appendChild(svgEl('path', {
      d: cRingPath(cx, 0, 118, 50, 26, 332, 0.52),
      fill: PAPER, stroke: BLUE, 'stroke-width': 1.25, 'stroke-linejoin': 'round',
    }));
    gLinerTop.appendChild(lLinerTop);
    heroCartridgeSvg.appendChild(gLinerTop);

    // Layer 5: Upper Cartridge Housing Shell (Opaque lid covering internal platter at p=0!)
    const gShell = svgEl('g', { class: 'svg-interactive-layer is-active', 'data-stack-layer': 'shell', 'data-scroll-scrub': 'fig1-shell', transform: `translate(0, ${baseY - 4})` });
    const lShell = svgEl('g', { class: 'layer-lift' });
    appendExtrudedUvPoly(lShell, cx, 0, rx, ry, cartridgeUv, 10, PAPER, BLUE_SOFT, BLUE_MID, 1.35);
    // Top recessed specification label box
    lShell.appendChild(svgEl('polygon', {
      points: ptsStr([
        isoPt(cx, 0, rx, ry, -0.82, -0.78),
        isoPt(cx, 0, rx, ry, 0.82, -0.78),
        isoPt(cx, 0, rx, ry, 0.82, 0.14),
        isoPt(cx, 0, rx, ry, -0.82, 0.14),
      ]),
      fill: PAPER, stroke: BLUE, 'stroke-width': 1.15,
    }));
    // Inner directional eject arrow silhouette
    const arrA = isoPt(cx, 0, rx, ry, -0.68, 0.86);
    const arrB = isoPt(cx, 0, rx, ry, -0.78, 0.68);
    const arrC = isoPt(cx, 0, rx, ry, -0.56, 0.68);
    lShell.appendChild(svgEl('polygon', { points: ptsStr([arrA, arrB, arrC]), fill: PAPER, stroke: BLUE, 'stroke-width': 1.1 }));
    // Corner lock slots
    [[-0.86, -0.86], [0.86, -0.86]].forEach(([u, v]) => {
      const p = isoPt(cx, 0, rx, ry, u, v);
      lShell.appendChild(svgEl('rect', { x: p[0] - 5, y: p[1] - 3, width: 10, height: 6, fill: BLUE_SOFT, stroke: BLUE, 'stroke-width': 1 }));
    });
    gShell.appendChild(lShell);
    heroCartridgeSvg.appendChild(gShell);

    // Layer 1 (Front Foreground): Sliding TLS Metallic Shutter (sits flush on front bay at p=0, slides down-left at p=1)
    const gShutter = svgEl('g', { class: 'svg-interactive-layer', 'data-stack-layer': 'shutter', 'data-scroll-scrub': 'fig1-shutter', transform: `translate(0, ${baseY - 4})` });
    const lShutter = svgEl('g', { class: 'layer-lift' });
    const shUv = [[-0.44, 0.24], [0.36, 0.24], [0.36, 1.01], [-0.44, 1.01]];
    appendExtrudedUvPoly(lShutter, cx, 0, rx, ry, shUv, 10, '#DDE5FF', '#BCCBFA', '#98B0FA', 1.3);
    // Metallic window aperture
    lShutter.appendChild(svgEl('polygon', {
      points: ptsStr([
        isoPt(cx, 0, rx, ry, -0.28, 0.42),
        isoPt(cx, 0, rx, ry, 0.16, 0.42),
        isoPt(cx, 0, rx, ry, 0.16, 0.86),
        isoPt(cx, 0, rx, ry, -0.28, 0.86),
      ]),
      fill: PAPER, stroke: BLUE, 'stroke-width': 1.15,
    }));
    gShutter.appendChild(lShutter);
    heroCartridgeSvg.appendChild(gShutter);

    // Rotated Marginalia matching ref_s0 / ref_s1
    heroCartridgeSvg.appendChild(svgEl('text', { x: 18, y: 18, transform: 'rotate(90 18 18)', 'font-family': 'Consolas, monospace', 'font-size': 12, fill: '#7B8499' }, 'FIG_001'));
    heroCartridgeSvg.appendChild(svgEl('text', { x: 822, y: 18, transform: 'rotate(90 822 18)', 'font-family': 'Consolas, monospace', 'font-size': 12, fill: '#7B8499' }, '[ QUIC PACKET CARTRIDGE ]'));

    fig1Parts = {
      baseY,
      axisLeft,
      axisRight,
      axisFront,
      gAxes,
      lLine,
      rLine,
      fLine,
      arrowL,
      arrowR,
      arrowF,
      gChassis,
      gLinerBot,
      gPlatter,
      gPlatterSpin,
      gLinerTop,
      gShell,
      gShutter,
    };
  }

  // -----------------------------------------------------------------------
  // FIG_004 (Beat 2 Col 1): Interactive & Scroll-Scrubbed De Casteljau Cubic Bezier
  // -----------------------------------------------------------------------
  const bezierSvg = document.getElementById('bezierSvg');
  const P0 = { x: 42, y: 214 }, P1 = { x: 112, y: 42 }, P2 = { x: 288, y: 42 }, P3 = { x: 354, y: 214 };
  let bezierLines = null;
  let userLockedT = null;

  function lerp(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  if (bezierSvg) {
    appendDotMatrix(bezierSvg, 396, 256, 6, 'f4');
    bezierSvg.appendChild(svgEl('polyline', {
      points: ptsStr([[P0.x, P0.y], [P1.x, P1.y], [P2.x, P2.y], [P3.x, P3.y]]),
      fill: 'none', stroke: '#8E9CE6', 'stroke-width': 1.2, 'stroke-dasharray': '3 3',
    }));
    bezierSvg.appendChild(svgEl('path', {
      d: `M ${P0.x} ${P0.y} C ${P1.x} ${P1.y}, ${P2.x} ${P2.y}, ${P3.x} ${P3.y}`,
      fill: 'none', stroke: BLUE, 'stroke-width': 2.5,
    }));
    bezierLines = svgEl('g');
    bezierSvg.appendChild(bezierLines);
    [P0, P1, P2, P3].forEach((pt, i) => {
      bezierSvg.appendChild(svgEl('circle', {
        cx: pt.x, cy: pt.y, r: 4.5,
        fill: i === 0 || i === 3 ? BLUE : PAPER, stroke: BLUE, 'stroke-width': 1.6,
      }));
    });
    bezierSvg.appendChild(svgEl('text', { x: 14, y: 14, transform: 'rotate(90 14 14)', 'font-family': 'Consolas, monospace', 'font-size': 11, fill: '#7B8499' }, 'FIG_004'));
  }

  function renderBezierT(tVal, syncButtons = true) {
    const t = clamp(Number(tVal) || 0.76, 0.05, 0.95);
    const q0 = lerp(P0, P1, t);
    const q1 = lerp(P1, P2, t);
    const q2 = lerp(P2, P3, t);
    const r0 = lerp(q0, q1, t);
    const r1 = lerp(q1, q2, t);
    const pt = lerp(r0, r1, t);

    if (bezierLines) {
      bezierLines.innerHTML = '';
      bezierLines.appendChild(svgEl('polyline', {
        points: ptsStr([[q0.x, q0.y], [q1.x, q1.y], [q2.x, q2.y]]),
        fill: 'none', stroke: '#9EAAD4', 'stroke-width': 1.1,
      }));
      bezierLines.appendChild(svgEl('line', {
        x1: r0.x, y1: r0.y, x2: r1.x, y2: r1.y,
        stroke: '#5B73D8', 'stroke-width': 1.35,
      }));
      [q0, q1, q2, r0, r1].forEach((p) => {
        bezierLines.appendChild(svgEl('circle', { cx: p.x, cy: p.y, r: 3, fill: PAPER, stroke: '#5B73D8', 'stroke-width': 1.25 }));
      });
      bezierLines.appendChild(svgEl('circle', { cx: pt.x, cy: pt.y, r: 5, fill: BLUE }));
      bezierLines.appendChild(svgEl('text', {
        x: 198, y: 180, 'text-anchor': 'middle',
        'font-family': 'Consolas, monospace', 'font-size': 13, 'font-weight': 700, fill: BLUE,
      }, `t = ${t.toFixed(2)}`));
    }
    document.querySelectorAll('[data-t]').forEach((b) => {
      b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.t) - t) < 0.03));
    });
  }

  // -----------------------------------------------------------------------
  // FIG_005 (Beat 2 Col 2): Aa Subpixel Vector Outline over Quantized Raster Grid
  // -----------------------------------------------------------------------
  const aaSvg = document.getElementById('aaRasterSvg');
  if (aaSvg) {
    appendPixelSquareGrid(aaSvg, 396, 286, 11, 'f5');
    const aVector = 'M 28 242 L 84 44 L 120 44 L 176 242 L 140 242 L 126 192 L 76 192 L 62 242 Z M 83 164 L 120 164 L 102 92 Z';
    const smallAVector = 'M 218 134 C 226 106, 260 98, 290 102 C 322 106, 338 126, 338 154 L 338 242 L 308 242 L 306 226 C 290 240, 270 246, 246 244 C 218 240, 206 220, 210 198 C 214 172, 240 160, 280 158 L 306 156 L 306 146 C 306 132, 292 124, 274 124 C 256 124, 244 132, 240 142 Z M 306 178 L 278 180 C 252 182, 240 190, 240 204 C 240 216, 252 222, 268 222 C 290 222, 306 208, 306 188 Z';

    const rasterGroup = svgEl('g');
    const cell = 11;
    let paintedCanvas = false;
    try {
      const c = document.createElement('canvas');
      c.width = 396;
      c.height = 286;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fill(new Path2D(aVector), 'evenodd');
      ctx.fill(new Path2D(smallAVector), 'evenodd');
      const img = ctx.getImageData(0, 0, 396, 286).data;
      for (let gx = 2; gx < 34; gx++) {
        for (let gy = 3; gy < 24; gy++) {
          let hits = 0;
          for (let sx = 0; sx < 4; sx++) {
            for (let sy = 0; sy < 4; sy++) {
              const px = gx * cell + Math.floor((sx + 0.5) * (cell / 4));
              const py = gy * cell + Math.floor((sy + 0.5) * (cell / 4));
              if (img[(py * 396 + px) * 4 + 3] > 128) hits++;
            }
          }
          if (hits > 0) {
            const cov = hits / 16;
            const alpha = (0.12 + cov * 0.36).toFixed(2);
            rasterGroup.appendChild(svgEl('rect', {
              x: gx * cell, y: gy * cell, width: cell, height: cell,
              fill: `rgba(30, 64, 255, ${alpha})`, stroke: 'rgba(190, 204, 240, 0.65)', 'stroke-width': 0.5,
            }));
          }
        }
      }
      paintedCanvas = true;
    } catch {}
    if (!paintedCanvas) {
      rasterGroup.appendChild(svgEl('path', { d: aVector, fill: BLUE_MID, 'fill-rule': 'evenodd' }));
      rasterGroup.appendChild(svgEl('path', { d: smallAVector, fill: BLUE_MID, 'fill-rule': 'evenodd' }));
    }
    aaSvg.appendChild(rasterGroup);
    aaSvg.appendChild(svgEl('path', { d: aVector, fill: 'none', 'fill-rule': 'evenodd', stroke: BLUE, 'stroke-width': 1.85 }));
    aaSvg.appendChild(svgEl('path', { d: smallAVector, fill: 'none', 'fill-rule': 'evenodd', stroke: BLUE, 'stroke-width': 1.85 }));
    [
      [28, 242], [84, 44], [120, 44], [176, 242], [140, 242], [126, 192], [76, 192], [62, 242], [102, 92],
      [218, 134], [290, 102], [338, 154], [338, 242], [246, 244], [210, 198], [280, 158], [306, 188],
    ].forEach(([ax, ay]) => {
      aaSvg.appendChild(svgEl('rect', { x: ax - 2.5, y: ay - 2.5, width: 5, height: 5, fill: PAPER, stroke: BLUE, 'stroke-width': 1.3 }));
    });
    aaSvg.appendChild(svgEl('text', { x: 14, y: 14, transform: 'rotate(90 14 14)', 'font-family': 'Consolas, monospace', 'font-size': 11, fill: '#7B8499' }, 'FIG_005'));
  }

  // -----------------------------------------------------------------------
  // FIG_006 (Beat 3 Right): Distinct-Silhouette 4-Stage V8 & GPU Execution Cutaway
  // -----------------------------------------------------------------------
  const runtimeSvg = document.getElementById('runtimeCutawaySvg');
  let fig6Parts = null;

  if (runtimeSvg) {
    appendDotMatrix(runtimeSvg, 840, 600, 6, 'f6');
    const cx = 420;
    const callouts = [
      { idx: 0, baseY: 140, left: 'Viewport Frustum', right: 'COMPOSITOR 120HZ' },
      { idx: 1, baseY: 248, left: 'Event Loop Gears', right: 'MICROTASK DRAIN' },
      { idx: 2, baseY: 360, left: 'Raster Tile Matrix', right: 'GPU TEXTURE TILES' },
      { idx: 3, baseY: 460, left: 'Framebuffer Drum', right: 'DOUBLE BUFFER RAM' },
    ];

    const axisGroup = svgEl('g');
    axisGroup.appendChild(svgEl('line', { x1: cx, y1: 76, x2: cx, y2: 516, stroke: '#9BA9D9', 'stroke-width': 1.15, 'stroke-dasharray': '8 4 2 4' }));
    runtimeSvg.appendChild(axisGroup);

    // Stage 3 (Bottom): Cylindrical 3D Framebuffer Drum (distinct cylindrical geometry!)
    const gDrum = svgEl('g', { class: 'svg-interactive-layer', 'data-runtime-layer': 3, 'data-scroll-scrub': 'fig6-drum', transform: 'translate(0, 460)' });
    const lDrum = svgEl('g', { class: 'layer-lift' });
    lDrum.appendChild(svgEl('path', {
      d: `M ${cx - 128} 0 L ${cx - 128} 24 A 128 52 0 1 0 ${cx + 128} 24 L ${cx + 128} 0 Z`,
      fill: '#D8E2FE', stroke: BLUE, 'stroke-width': 1.35, 'stroke-linejoin': 'round',
    }));
    lDrum.appendChild(svgEl('ellipse', { cx, cy: 0, rx: 128, ry: 52, fill: PAPER, stroke: BLUE, 'stroke-width': 1.35 }));
    lDrum.appendChild(svgEl('ellipse', { cx, cy: 0, rx: 86, ry: 35, fill: BLUE_SOFT, stroke: BLUE, 'stroke-width': 1.1 }));
    lDrum.appendChild(svgEl('ellipse', { cx, cy: 0, rx: 40, ry: 16, fill: PAPER, stroke: BLUE, 'stroke-width': 1.1 }));
    gDrum.appendChild(lDrum);
    runtimeSvg.appendChild(gDrum);

    // Stage 2: Suspended 4x3 Isometric Shaded Raster Tile Grid (no outer slab frame!)
    const gTiles = svgEl('g', { class: 'svg-interactive-layer', 'data-runtime-layer': 2, 'data-scroll-scrub': 'fig6-tiles', transform: 'translate(0, 360)' });
    const lTiles = svgEl('g', { class: 'layer-lift' });
    const tRx = 148, tRy = 66;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const u0 = -1 + i * 0.5, u1 = u0 + 0.44;
        const v0 = -1 + j * (2 / 3), v1 = v0 + 0.58;
        const active = (i + j) % 2 === 0;
        lTiles.appendChild(svgEl('polygon', {
          points: ptsStr([
            isoPt(cx, 0, tRx, tRy, u0, v0),
            isoPt(cx, 0, tRx, tRy, u1, v0),
            isoPt(cx, 0, tRx, tRy, u1, v1),
            isoPt(cx, 0, tRx, tRy, u0, v1),
          ]),
          fill: active ? '#B5C6FD' : PAPER,
          stroke: BLUE,
          'stroke-width': 1.15,
        }));
      }
    }
    gTiles.appendChild(lTiles);
    runtimeSvg.appendChild(gTiles);

    // Stage 1: Meshed Counter-Rotating Spur Gears in True Isometric Plane
    const gGears = svgEl('g', { class: 'svg-interactive-layer', 'data-runtime-layer': 1, 'data-scroll-scrub': 'fig6-gears', transform: 'translate(0, 248)' });
    const lGears = svgEl('g', { class: 'layer-lift' });
    function buildIsoSpurGear(parent, gx, gy, rOuter, teeth, fillCol) {
      const wrap = svgEl('g', { transform: `translate(${gx}, ${gy}) scale(1, 0.52)` });
      const spin = svgEl('g');
      const pts = [];
      for (let k = 0; k < teeth * 2; k++) {
        const a = (k / (teeth * 2)) * Math.PI * 2;
        const rad = k % 2 === 0 ? rOuter : rOuter * 0.80;
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
      }
      spin.appendChild(svgEl('polygon', { points: ptsStr(pts), fill: fillCol, stroke: BLUE, 'stroke-width': 1.6 }));
      spin.appendChild(svgEl('circle', { cx: 0, cy: 0, r: rOuter * 0.42, fill: PAPER, stroke: BLUE, 'stroke-width': 1.5 }));
      spin.appendChild(svgEl('line', { x1: -rOuter * 0.42, y1: 0, x2: rOuter * 0.42, y2: 0, stroke: BLUE, 'stroke-width': 1.2 }));
      wrap.appendChild(spin);
      parent.appendChild(wrap);
      return spin;
    }
    const gearASpin = buildIsoSpurGear(lGears, cx - 44, 0, 56, 12, '#DCE5FE');
    const gearBSpin = buildIsoSpurGear(lGears, cx + 48, 0, 46, 10, PAPER);
    gGears.appendChild(lGears);
    runtimeSvg.appendChild(gGears);

    // Stage 0 (Top): Hollow Isometric Viewport Frustum Frame
    const gFrustum = svgEl('g', { class: 'svg-interactive-layer is-active', 'data-runtime-layer': 0, 'data-scroll-scrub': 'fig6-frustum', transform: 'translate(0, 140)' });
    const lFrustum = svgEl('g', { class: 'layer-lift' });
    const fRx = 166, fRy = 74;
    const outerPts = [isoPt(cx, 0, fRx, fRy, -1, -1), isoPt(cx, 0, fRx, fRy, 1, -1), isoPt(cx, 0, fRx, fRy, 1, 1), isoPt(cx, 0, fRx, fRy, -1, 1)];
    const innerPts = [isoPt(cx, 0, fRx, fRy, -0.68, -0.68), isoPt(cx, 0, fRx, fRy, 0.68, -0.68), isoPt(cx, 0, fRx, fRy, 0.68, 0.68), isoPt(cx, 0, fRx, fRy, -0.68, 0.68)];
    const framePath = `M ${outerPts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L ')} Z M ${innerPts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L ')} Z`;
    lFrustum.appendChild(svgEl('path', { d: framePath, fill: PAPER, 'fill-rule': 'evenodd', stroke: BLUE, 'stroke-width': 1.35 }));
    lFrustum.appendChild(svgEl('path', {
      d: `M ${outerPts[3][0].toFixed(1)} ${outerPts[3][1].toFixed(1)} L ${outerPts[2][0].toFixed(1)} ${outerPts[2][1].toFixed(1)} L ${outerPts[1][0].toFixed(1)} ${outerPts[1][1].toFixed(1)} L ${outerPts[1][0].toFixed(1)} ${(outerPts[1][1] + 9).toFixed(1)} L ${outerPts[2][0].toFixed(1)} ${(outerPts[2][1] + 9).toFixed(1)} L ${outerPts[3][0].toFixed(1)} ${(outerPts[3][1] + 9).toFixed(1)} Z`,
      fill: BLUE_MID, stroke: BLUE, 'stroke-width': 1.05,
    }));
    gFrustum.appendChild(lFrustum);
    runtimeSvg.appendChild(gFrustum);

    // Callout annotations positioned cleanly outside geometries
    callouts.forEach(({ baseY, left, right }) => {
      runtimeSvg.appendChild(svgEl('line', { x1: 184, y1: baseY, x2: 248, y2: baseY, stroke: BLUE, 'stroke-width': 1 }));
      runtimeSvg.appendChild(svgEl('circle', { cx: 248, cy: baseY, r: 2.2, fill: BLUE }));
      runtimeSvg.appendChild(svgEl('text', { x: 40, y: baseY + 4, 'font-family': 'Georgia, serif', 'font-size': 13, fill: '#161922' }, left));
      runtimeSvg.appendChild(svgEl('line', { x1: 592, y1: baseY, x2: 656, y2: baseY, stroke: BLUE, 'stroke-width': 1 }));
      runtimeSvg.appendChild(svgEl('circle', { cx: 592, cy: baseY, r: 2.2, fill: BLUE }));
      runtimeSvg.appendChild(svgEl('text', { x: 666, y: baseY + 4, 'font-family': 'Consolas, monospace', 'font-size': 12, fill: '#525B6E' }, right));
    });
    runtimeSvg.appendChild(svgEl('text', { x: 18, y: 18, transform: 'rotate(90 18 18)', 'font-family': 'Consolas, monospace', 'font-size': 12, fill: '#7B8499' }, 'FIG_006'));

    fig6Parts = { gFrustum, gGears, gearASpin, gearBSpin, gTiles, gDrum };
  }

  // -----------------------------------------------------------------------
  // SCROLL-SCRUB CHOREOGRAPHY ENGINE (Live Scroll + __ceilingUpdateScrollMotion)
  // -----------------------------------------------------------------------
  const explosionReadout = document.getElementById('explosionReadout');
  let overrideExplodeP = null;

  function updateScrollChoreography(syInput, vhInput) {
    const sy = Number.isFinite(Number(syInput)) ? Number(syInput) : (window.scrollY || window.pageYOffset || 0);
    const vh = Number(vhInput) || window.innerHeight || 810;

    // 1. FIG_001 Cartridge Scroll-Scrubbed 6-Part Mechanical Explosion (0 -> 1 over first 440px scroll)
    const rawP = clamp(sy / 440, 0, 1);
    const p = overrideExplodeP !== null && sy < 40 ? overrideExplodeP : easeOutCubic(rawP);

    if (fig1Parts) {
      const {
        baseY, axisLeft, axisRight, axisFront,
        gAxes, lLine, rLine, fLine, arrowL, arrowR, arrowF,
        gChassis, gLinerBot, gPlatter, gPlatterSpin, gLinerTop, gShell, gShutter,
      } = fig1Parts;

      const yChassis = baseY + 174 * p;
      const yLinerBot = baseY + 42 * p;
      const yPlatter = baseY - 94 * p;
      const yLinerTop = baseY - 232 * p;
      const yShell = (baseY - 4) - 386 * p;
      const xShutter = -158 * p;
      const yShutter = (baseY - 4) + 236 * p;

      gChassis.setAttribute('transform', `translate(0, ${yChassis.toFixed(1)})`);
      gLinerBot.setAttribute('transform', `translate(0, ${yLinerBot.toFixed(1)})`);
      gPlatter.setAttribute('transform', `translate(0, ${yPlatter.toFixed(1)})`);
      gPlatterSpin.setAttribute('transform', `rotate(${(p * 64).toFixed(1)})`);
      gLinerTop.setAttribute('transform', `translate(0, ${yLinerTop.toFixed(1)})`);
      gShell.setAttribute('transform', `translate(0, ${yShell.toFixed(1)})`);
      gShutter.setAttribute('transform', `translate(${xShutter.toFixed(1)}, ${yShutter.toFixed(1)})`);

      const axisVis = clamp((p - 0.06) * 1.45, 0, 1);
      gAxes.setAttribute('opacity', axisVis.toFixed(2));
      const topL = yShell + axisLeft[1];
      const botL = yChassis + axisLeft[1];
      const topR = yShell + axisRight[1];
      const botR = yChassis + axisRight[1];
      const topF = yShell + axisFront[1];
      const botF = yChassis + axisFront[1];

      lLine.setAttribute('y1', topL.toFixed(1));
      lLine.setAttribute('y2', botL.toFixed(1));
      rLine.setAttribute('y1', topR.toFixed(1));
      rLine.setAttribute('y2', botR.toFixed(1));
      fLine.setAttribute('y1', topF.toFixed(1));
      fLine.setAttribute('y2', botF.toFixed(1));
      arrowL.setAttribute('transform', `translate(${axisLeft[0].toFixed(1)}, ${botL.toFixed(1)})`);
      arrowR.setAttribute('transform', `translate(${axisRight[0].toFixed(1)}, ${botR.toFixed(1)})`);
      arrowF.setAttribute('transform', `translate(${axisFront[0].toFixed(1)}, ${botF.toFixed(1)})`);

      if (explosionReadout) {
        explosionReadout.textContent = `FIG_001 · EXPLODE ${Math.round(p * 100)}%`;
      }
    }

    // 2. FIG_002 Subtle Electrode Wave Highlight synced with scroll
    if (fig2Nodes.length) {
      fig2Nodes.forEach(({ poly, phase }) => {
        const wave = 0.5 + 0.5 * Math.sin(sy * 0.014 + phase);
        poly.setAttribute('fill', wave > 0.58 ? '#2E54FF' : '#B5C5FC');
      });
    }

    // 3. FIG_004 De Casteljau Bezier scrubs across scroll unless user locked a button
    if (bezierSvg && userLockedT === null) {
      const bzP = clamp((sy - 680) / Math.max(vh * 0.75, 520), 0, 1);
      renderBezierT(0.24 + bzP * 0.58, false);
    }

    // 4. FIG_006 Beat 3 Cutaway vertical expansion & counter-rotating meshed spur gears
    if (fig6Parts) {
      const rtP = easeOutCubic(clamp((sy - 1180) / Math.max(vh * 0.9, 640), 0, 1));
      fig6Parts.gFrustum.setAttribute('transform', `translate(0, ${(140 - 36 * rtP).toFixed(1)})`);
      fig6Parts.gGears.setAttribute('transform', `translate(0, ${(248 - 12 * rtP).toFixed(1)})`);
      fig6Parts.gTiles.setAttribute('transform', `translate(0, ${(360 + 16 * rtP).toFixed(1)})`);
      fig6Parts.gDrum.setAttribute('transform', `translate(0, ${(460 + 38 * rtP).toFixed(1)})`);
      const degA = rtP * 90;
      const degB = -degA * 1.2 + 18;
      fig6Parts.gearASpin.setAttribute('transform', `rotate(${degA.toFixed(1)})`);
      fig6Parts.gearBSpin.setAttribute('transform', `rotate(${degB.toFixed(1)})`);
    }
  }

  let rafPending = false;
  window.addEventListener('scroll', () => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      updateScrollChoreography(window.scrollY || window.pageYOffset || 0, window.innerHeight || 810);
    });
  }, { passive: true });
  window.__ceilingUpdateScrollMotion = (sy, vh) => updateScrollChoreography(sy, vh);

  // -----------------------------------------------------------------------
  // Interactive Part Selectors & Tactile Transitions
  // -----------------------------------------------------------------------
  const STACK_NOTES = {
    shell: '[Upper Shell] 외부 프로토콜 엔벨로프와 제어 헤더를 감싸는 최상부 폴리머 하우징입니다.',
    linerTop: '[Buffer Liner] 전송 중 패킷 순서 어긋남과 버스트 트래픽을 흡수하는 완충 링입니다.',
    platter: '[QUIC Disc] UDP 기반 독립 스트림 멀티플렉싱이 회전하며 HOL 블로킹 없이 데이터를 기록합니다.',
    shutter: '[TLS 1.3 Shutter] 1-RTT 키 교환이 성립될 때만 전면 판독 창이 슬라이드 개방됩니다.',
    chassis: '[Base Chassis] OS 소켓 버퍼와 물리 NIC 링 버퍼를 지탱하는 하부 기준 프레임입니다.',
  };

  const stackNoteEl = document.getElementById('heroStackNote');
  function setActiveStack(key, previewExplode = false) {
    if (previewExplode && (window.scrollY || 0) < 40) {
      overrideExplodeP = key === 'shell' && overrideExplodeP === 0.92 ? 0 : 0.92;
      updateScrollChoreography(window.scrollY || 0, window.innerHeight || 810);
    }
    document.querySelectorAll('[data-stack-btn]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.stackBtn === key));
    });
    document.querySelectorAll('[data-stack-layer]').forEach((layer) => {
      layer.classList.toggle('is-active', layer.dataset.stackLayer === key);
    });
    if (stackNoteEl && STACK_NOTES[key]) stackNoteEl.textContent = STACK_NOTES[key];
  }
  document.querySelectorAll('[data-stack-btn]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveStack(btn.dataset.stackBtn, true));
  });
  document.querySelectorAll('[data-stack-layer]').forEach((layer) => {
    layer.addEventListener('click', () => setActiveStack(layer.dataset.stackLayer, true));
  });

  // Beat 3 Runtime Cutaway Interactions
  const RUNTIME_TICKS = [
    '[Viewport Frustum] 최상단 프레임이 DOM/CSSOM과 합성된 뷰포트 영역을 투사합니다.',
    '[Event Loop Gears] 콜 스택이 비워지면 마이크로태스크 기어가 맞물려 FIFO로 소진됩니다.',
    '[Raster Tile Matrix] 페인트 명령을 256px 격자 타일로 분할해 GPU 텍스처로 기록합니다.',
    '[Framebuffer Drum] 완료된 프레임을 더블 버퍼 드럼에 올려 V-Sync 주기에 맞춰 교체합니다.',
  ];
  let runtimeIdx = 0;
  const tickBtn = document.getElementById('tickStepBtn');
  const tickCounter = document.getElementById('tickCounterMono');
  const tickNote = document.getElementById('runtimeTickNote');

  function setRuntimeStep(idx) {
    runtimeIdx = idx % RUNTIME_TICKS.length;
    document.querySelectorAll('[data-runtime-layer]').forEach((el) => {
      el.classList.toggle('is-active', Number(el.dataset.runtimeLayer) === runtimeIdx);
    });
    if (tickCounter) tickCounter.textContent = `TICK 0${runtimeIdx + 1} / 04`;
    if (tickNote) tickNote.textContent = RUNTIME_TICKS[runtimeIdx];
  }
  if (tickBtn) tickBtn.addEventListener('click', () => setRuntimeStep(runtimeIdx + 1));
  document.querySelectorAll('[data-runtime-layer]').forEach((el) => {
    el.addEventListener('click', () => setRuntimeStep(Number(el.dataset.runtimeLayer) || 0));
  });

  // Beat 2 Bezier & Pipeline Controls
  document.querySelectorAll('[data-t]').forEach((b) => {
    b.addEventListener('click', () => {
      userLockedT = Number(b.dataset.t);
      renderBezierT(userLockedT, true);
    });
  });
  renderBezierT(0.76, true);

  const PIPE_NOTES = {
    dom: '[DOM & CSSOM] 바이트 스트림을 토큰화해 노드 트리와 계산된 스타일(Computed Style)을 결합합니다.',
    layout: '[Layout] 각 박스의 정확한 뷰포트 좌표(x, y, width, height)를 기하 계산합니다.',
    paint: '[Paint] 배경·텍스트·테두리 벡터 명령을 타일 단위 래스터 비트맵으로 기록합니다.',
    gpu: '[GPU Composite] 이미 래스터화된 타일 텍스처를 GPU가 직접 이동·투명도 합성해 메인 스레드 부하를 건너뜁니다.',
  };
  const pipeBtns = Array.from(document.querySelectorAll('[data-pipe]'));
  const pipeNote = document.getElementById('pipelineNote');
  pipeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      pipeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (pipeNote && PIPE_NOTES[btn.dataset.pipe]) pipeNote.textContent = PIPE_NOTES[btn.dataset.pipe];
    });
  });

  // Beat 4 Accessible Chapter Dialog
  const CHAPTERS = {
    1: {
      kicker: '1. PIXELS AND DISPLAY',
      title: '화면이 픽셀을 그리는 법',
      body: '브라우저는 수신한 HTML 바이트 스트림을 토큰화해 DOM 트리를 세우고, CSSOM과 결합해 렌더 트리를 구성합니다. 이후 기하 좌표를 계산하는 레이아웃과 페인트 기록을 거쳐, GPU 컴포지터가 타일 텍스처를 주사율에 맞춰 화면에 합성합니다.',
      meta: 'ESTIMATED READING TIME · 9 MIN (2.4K WORDS)',
    },
    2: {
      kicker: '2. FONTS AND VECTORS',
      title: '베지어 스플라인과 폰트 래스터화',
      body: '글꼴 파일은 비트맵 대신 제어점 기반의 2차·3차 베지어 곡선 방정식을 담고 있습니다. 브라우저는 각 글리프를 목표 해상도의 픽셀 및 RGB 서브픽셀 격자에 정렬(Hinting)한 뒤 커버리지를 샘플링해 또렷한 텍스트를 만듭니다.',
      meta: 'ESTIMATED READING TIME · 7 MIN (1.7K WORDS)',
    },
    3: {
      kicker: '3. RUNTIME AND MEMORY',
      title: '콜 스택·마이크로태스크·세대별 GC',
      body: '단일 스레드 이벤트 루프는 동기 실행 스택이 0이 될 때마다 마이크로태스크 큐를 모두 비우고 다음 프레임 페인트 기회를 판단합니다. 힙 메모리는 수명이 짧은 객체를 Young Generation에서 빠르게 회수해 일시 정지를 줄입니다.',
      meta: 'ESTIMATED READING TIME · 10 MIN (2.3K WORDS)',
    },
    4: {
      kicker: '4. NETWORK AND QUIC',
      title: 'TLS 1.3과 HTTP/3 QUIC 전송 계층',
      body: 'HTTP/3는 TCP 대신 UDP 기반 QUIC을 사용해 연결 수립 왕복(RTT)을 단축하고, 독립적인 스트림 멀티플렉싱으로 한 패킷 손실이 전체 리소스 대기를 유발하는 HOL 블로킹 문제를 제거합니다.',
      meta: 'ESTIMATED READING TIME · 9 MIN (2.4K WORDS)',
    },
    5: {
      kicker: '5. STORAGE AND INDEXES',
      title: 'B-Tree 인덱스와 WAL 내구성 보장',
      body: '디스크 기반 데이터베이스는 임의 덮어쓰기 전에 먼저 순차 로그(Write-Ahead Log)에 변경분을 기록해 크래시 복구력을 확보한 뒤, 고정 크기 페이지 단위로 정렬된 B-Tree 노드를 갱신합니다.',
      meta: 'ESTIMATED READING TIME · 11 MIN (2.7K WORDS)',
    },
    6: {
      kicker: '6. DISTRIBUTED SYSTEMS',
      title: '논리 시계와 Raft 분산 합의',
      body: '물리 시계가 어긋나는 분산 노드 간 인과 순서를 보장하기 위해 램포트 논리 시계와 임기(Term) 기반 리더 선출을 결합해 네트워크 파티션 상황에서도 일관된 상태 머신 복제를 달성합니다.',
      meta: 'ESTIMATED READING TIME · 12 MIN (2.9K WORDS)',
    },
  };

  const dlg = document.getElementById('chapterDialog');
  const dlgKicker = document.getElementById('dlgChapterKicker');
  const dlgTitle = document.getElementById('dlgChapterTitle');
  const dlgBody = document.getElementById('dlgChapterBody');
  const dlgMeta = document.getElementById('dlgChapterMeta');
  const dlgCloseBtn = document.getElementById('dlgCloseBtn');
  const dlgNextBtn = document.getElementById('dlgNextChapterBtn');
  const readOneBtn = document.getElementById('readChapterOneBtn');

  let activeChapter = 1;
  let lastTriggerEl = null;

  function renderChapter(chNum) {
    activeChapter = ((Number(chNum) - 1 + 6) % 6) + 1;
    const info = CHAPTERS[activeChapter];
    if (!info) return;
    dlgKicker.textContent = info.kicker;
    dlgTitle.textContent = info.title;
    dlgBody.textContent = info.body;
    dlgMeta.textContent = info.meta;
  }

  function openChapterDialog(chNum, triggerEl) {
    lastTriggerEl = triggerEl || document.activeElement;
    renderChapter(chNum);
    if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
      dlg.showModal();
      dlgCloseBtn?.focus();
    }
  }

  function closeChapterDialog() {
    if (dlg && dlg.open) dlg.close();
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') lastTriggerEl.focus();
  }

  if (readOneBtn) readOneBtn.addEventListener('click', () => openChapterDialog(1, readOneBtn));
  document.querySelectorAll('[data-chapter]').forEach((btn) => {
    btn.addEventListener('click', () => openChapterDialog(btn.dataset.chapter, btn));
  });
  if (dlgCloseBtn) dlgCloseBtn.addEventListener('click', closeChapterDialog);
  if (dlgNextBtn) dlgNextBtn.addEventListener('click', () => renderChapter(activeChapter + 1));
  if (dlg) {
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeChapterDialog();
    });
    dlg.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const focusables = [dlgCloseBtn, dlgNextBtn].filter(Boolean);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  // Stage 4C Edge-State Hook
  const stateBanner = document.getElementById('stateBanner');
  window.__designflowSetState = (mode) => {
    if (!stateBanner) return;
    if (!mode || mode === 'default') {
      stateBanner.hidden = true;
      stateBanner.removeAttribute('data-state');
      stateBanner.textContent = '';
      return;
    }
    stateBanner.hidden = false;
    stateBanner.setAttribute('data-state', mode);
    if (mode === 'loading') stateBanner.textContent = '에디토리얼 챕터 목차를 불러오는 중입니다…';
    else if (mode === 'empty') stateBanner.textContent = '선택한 필터에 해당하는 챕터가 없습니다. 전체 20개 에세이를 보려면 초기화를 누르세요.';
    else if (mode === 'error') stateBanner.textContent = '챕터 본문을 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.';
  };

  // Initial composition frame
  updateScrollChoreography(window.scrollY || 0, window.innerHeight || 810);
})();
