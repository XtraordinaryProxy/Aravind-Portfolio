/* The particle field: one set of points that re-forms for every section.
   Raw WebGL2, no libraries. The page is complete without it; see site.js for
   how sections drive it.

   The opening form is a real chaotic system (a Halvorsen attractor) integrated
   live. Every later form is a fixed target the same particles settle into. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  /* ---------- Shape building blocks. Each returns [x, y, z, shade 0..1] ---------- */

  const box = (cx, cy, cz, w, h, d, lift = 0) => {
    const faces = [w * h, w * h, d * h, d * h, w * d, w * d];
    const total = faces.reduce((a, b) => a + b, 0);
    const light = [0.62, 0.3, 0.5, 0.36, 0.85, 0.25];
    return () => {
      let x = rnd(-0.5, 0.5), y = rnd(-0.5, 0.5), z = rnd(-0.5, 0.5), shade;
      if (Math.random() < 0.34) { // edges, so solids read crisply
        const s = () => (Math.random() < 0.5 ? -0.5 : 0.5);
        const pick = Math.random() * (w + h + d);
        if (pick < w) { y = s(); z = s(); } else if (pick < w + h) { x = s(); z = s(); } else { x = s(); y = s(); }
        shade = 1;
      } else {
        let r = Math.random() * total, f = 0;
        while (r > faces[f] && f < 5) r -= faces[f++];
        if (f < 2) z = f ? -0.5 : 0.5; else if (f < 4) x = f === 2 ? 0.5 : -0.5; else y = f === 4 ? 0.5 : -0.5;
        shade = light[f];
      }
      return [cx + x * w, cy + y * h, cz + z * d, clamp(shade + lift, 0, 1)];
    };
  };

  const sphere = (cx, cy, cz, r, lift = 0) => () => {
    const u = rnd(-1, 1), a = rnd(TAU), q = Math.sqrt(1 - u * u);
    const nx = q * Math.cos(a), ny = u, nz = q * Math.sin(a);
    return [cx + nx * r, cy + ny * r, cz + nz * r, clamp(0.45 + 0.35 * ny + 0.3 * nz + lift, 0.1, 1)];
  };

  const line = (a, b, r = 0.008, shade = 0.5) => () => {
    const t = Math.random();
    return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t + rnd(-r, r)).concat(shade);
  };

  const ring = (r, thick, shade, from = 0, to = TAU, y = 0) => () => {
    const a = rnd(from, to), q = r + rnd(-thick, thick);
    return [Math.cos(a) * q, y + rnd(-thick, thick), Math.sin(a) * q, shade];
  };

  // A flat outline pushed into depth: rim walls, edges and both faces.
  const extrude = (pts, depth) => {
    const seg = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return { p, q, len: Math.hypot(q[0] - p[0], q[1] - p[1]) };
    });
    const total = seg.reduce((s, e) => s + e.len, 0);
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const bb = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const inside = (x, y) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    return () => {
      const k = Math.random();
      if (k < 0.55) {
        let r = Math.random() * total, i = 0;
        while (r > seg[i].len && i < seg.length - 1) r -= seg[i++].len;
        const { p, q, len } = seg[i], t = r / len;
        const edge = k < 0.3;
        const z = edge ? (Math.random() < 0.5 ? -0.5 : 0.5) : rnd(-0.5, 0.5);
        return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, z * depth, edge ? 1 : 0.4];
      }
      let x, y;
      do { x = rnd(bb[0], bb[1]); y = rnd(bb[2], bb[3]); } while (!inside(x, y));
      const front = Math.random() < 0.7;
      return [x, y, (front ? 0.5 : -0.5) * depth, front ? 0.6 : 0.25];
    };
  };

  const fill = (n, parts) => {
    const out = new Float32Array(n * 4);
    const total = parts.reduce((s, p) => s + p[0], 0);
    for (let i = 0; i < n; i++) {
      let r = Math.random() * total, k = 0;
      while (r > parts[k][0] && k < parts.length - 1) r -= parts[k++][0];
      out.set(parts[k][1](), i * 4);
    }
    return out;
  };

  /* ---------- The forms ---------- */

  const forms = {
    dust: n => fill(n, [[1, () => [rnd(-2.6, 2.6), rnd(-1.7, 1.7), rnd(-1.6, 1.2), Math.pow(Math.random(), 3)]]]),

    // Roles as schedule bars, to scale from Dec 2019 to Jun 2026.
    schedule: n => {
      const X = y => ((y - 2019.5) / 7) * 2.4 - 1.2;
      const bars = [[2019.92, 2020.08], [2020.08, 2021.08], [2021.08, 2022.95], [2022.95, 2025], [2025, 2026.5]];
      const parts = [];
      bars.forEach(([a, b], i) => {
        const y = 0.72 - i * 0.36, w = X(b) - X(a) - 0.02;
        parts.push([0.35 + w, box((X(a) + X(b)) / 2, y, 0, w, 0.17, 0.3, i * 0.04)]);
        if (i) {
          const x = X(a) + 0.03;
          parts.push([0.07, line([x, y + 0.36, 0], [x, y + 0.09, 0], 0.006, 1)]);
        }
      });
      for (let yr = 2020; yr <= 2026; yr++) parts.push([0.06, line([X(yr), -0.95, -0.25], [X(yr), 0.95, -0.25], 0.003, 0.25)]);
      return fill(n, parts);
    },

    // An S-curve of columns, the shape of a well-run budget.
    scurve: n => {
      const parts = [], cols = 11, rows = 4;
      const s = t => 1 / (1 + Math.exp(-9 * (t - 0.5)));
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        const h = 0.08 + 1.35 * s(c / (cols - 1)) * (1 - r * 0.13);
        parts.push([0.1 + h, box((c - (cols - 1) / 2) * 0.205, h / 2 - 0.75, (r - 1.5) * -0.21, 0.13, h, 0.13)]);
      }
      for (let i = 0; i < 40; i++) {
        const p = t => [(t - 0.5) * 2.1, 0.08 + 1.35 * s(t) - 0.56, 0.45];
        parts.push([0.06, line(p(i / 40), p((i + 1) / 40), 0.012, 1)]);
      }
      return fill(n, parts);
    },

    // A play button inside a ring of audience bars.
    play: n => {
      const tri = [], R = 0.52, round = 0.13;
      for (let k = 0; k < 3; k++) {
        const a = (k * TAU) / 3;
        for (let j = -5; j <= 5; j++) {
          const b = a + (j / 5) * (TAU / 6);
          tri.push([Math.cos(a) * (R - round) + Math.cos(b) * round, Math.sin(a) * (R - round) + Math.sin(b) * round]);
        }
      }
      const parts = [[7, extrude(tri, 0.26)]];
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU;
        const len = 0.09 + 0.3 * Math.pow(Math.abs(Math.sin(a * 1.5) * Math.cos(a * 3.5 + 1)), 0.8);
        const p = r => [Math.cos(a) * r, Math.sin(a) * r, 0];
        parts.push([0.05 + len * 0.45, line(p(0.76), p(0.76 + len), 0.012, 0.45 + len * 1.2)]);
      }
      return fill(n, parts);
    },

    // A multi-track edit in layers, with a waveform and a playhead.
    tracks: n => {
      const parts = [];
      const lanes = [
        [[-1.1, -0.5], [-0.45, 0.35], [0.4, 1.0]],
        [[-0.8, 0.05], [0.1, 1.15]],
        [[-1.15, -0.25], [-0.2, 0.2], [0.25, 0.7], [0.75, 1.1]]
      ];
      lanes.forEach((clips, i) => clips.forEach(([a, b]) => {
        parts.push([0.25 + (b - a), box((a + b) / 2, 0.72 - i * 0.36, 0.42 - i * 0.28, b - a, 0.25, 0.07)]);
      }));
      for (let i = 0; i < 110; i++) {
        const x = -1.15 + (i / 109) * 2.3;
        const h = 0.03 + 0.2 * Math.abs(Math.sin(i * 0.31) * Math.sin(i * 0.083 + 1));
        parts.push([0.012 + h * 0.14, line([x, -0.5 - h, -0.35], [x, -0.5 + h, -0.35], 0.005, 0.45 + h * 2)]);
      }
      parts.push([0.5, line([0.14, -0.85, 0.55], [0.14, 1.02, 0.55], 0.008, 1)]);
      parts.push([0.18, sphere(0.14, 1.04, 0.55, 0.055, 0.4)]);
      return fill(n, parts);
    },

    // Evidence nodes tied to one decision.
    graph: n => {
      const parts = [[3, sphere(0, 0, 0, 0.27, 0.1)]], nodes = [], count = 13;
      for (let i = 0; i < count; i++) {
        const y = 1 - (2 * (i + 0.5)) / count, q = Math.sqrt(1 - y * y), a = i * 2.39996;
        const r = i % 3 === 0 ? 1.12 : 0.86;
        nodes.push([Math.cos(a) * q * r, y * r, Math.sin(a) * q * r]);
      }
      nodes.forEach((p, i) => {
        const size = 0.055 + (i % 4) * 0.022;
        parts.push([size * 7, sphere(...p, size, 0.15)], [0.34, line([0, 0, 0], p, 0.005, 0.5)]);
        const near = nodes.map((m, j) => [Math.hypot(...m.map((v, k) => v - p[k])), j]).sort((x, y) => x[0] - y[0]);
        for (const [, j] of near.slice(1, 3)) parts.push([0.12, line(p, nodes[j], 0.003, 0.28)]);
      });
      return fill(n, parts);
    },

    // An orb and the chime leaving it.
    chime: n => {
      const parts = [[5, sphere(0, 0, 0, 0.36, 0.05)]];
      [0.56, 0.75, 0.95, 1.16].forEach((r, i) => {
        const spread = 0.95 - i * 0.07;
        for (const side of [0, Math.PI]) {
          const arc = ring(r, 0.02 - i * 0.003, 1 - i * 0.18, side - spread, side + spread);
          parts.push([1.1 - i * 0.1, () => { const [x, y, z, s] = arc(); return [x, z, y - i * 0.09, s]; }]);
        }
      });
      return fill(n, parts);
    },

    // A bolt held inside gated rings.
    bolt: n => {
      const pts = [[0.14, 0.78], [-0.36, -0.08], [-0.04, -0.08], [-0.16, -0.78], [0.38, 0.14], [0.05, 0.14], [0.32, 0.78]];
      const parts = [[6, extrude(pts, 0.22)]];
      const upright = f => () => { const [x, y, z, s] = f(); return [x, z, y, s]; };
      for (let k = 0; k < 4; k++) {
        const a = (k * TAU) / 4 + TAU / 8;
        parts.push([0.62, upright(ring(1.0, 0.014, 0.8, a + 0.13, a + TAU / 4 - 0.13))]);
        parts.push([0.42, upright(ring(1.13, 0.008, 0.45, a + 0.13, a + TAU / 4 - 0.13))]);
        parts.push([0.34, box(Math.cos(a) * 1.06, Math.sin(a) * 1.06, 0, 0.13, 0.13, 0.13, 0.1)]);
      }
      return fill(n, parts);
    },

    // Crop rows and a hoop house.
    farm: n => {
      const ground = (x, z) => 0.05 * Math.sin(x * 2.2 + 1) + 0.04 * Math.cos(z * 2.6) - 0.35;
      const rows = 13;
      const parts = [
        [2.2, () => { const x = rnd(-1.25, 1.25), z = rnd(-0.9, 0.9); return [x, ground(x, z), z, 0.22]; }],
        [5, () => {
          const z = -0.15 + (Math.floor(rnd(rows)) / (rows - 1)) * 1.02;
          const x = -1.2 + Math.floor(rnd(30)) * (2.4 / 29);
          const a = rnd(TAU), t = Math.random(), r = 0.036 * Math.sin(t * Math.PI);
          return [x + Math.cos(a) * r, ground(x, z) + t * 0.13, z + Math.sin(a) * r, 0.4 + t * 0.6];
        }]
      ];
      for (let i = 0; i < 9; i++) {
        const x = -0.95 + i * 0.2375;
        parts.push([0.32, () => { const a = rnd(Math.PI); return [x, ground(x, -0.55) + Math.sin(a) * 0.52, -0.55 + Math.cos(a) * 0.34, 0.95]; }]);
      }
      parts.push([1.5, () => {
        const a = rnd(Math.PI), x = rnd(-0.95, 0.95);
        return [x, ground(x, -0.55) + Math.sin(a) * 0.52, -0.55 + Math.cos(a) * 0.34, 0.3 + 0.25 * Math.sin(a)];
      }]);
      return fill(n, parts);
    },

    // A calm grid.
    sheet: n => fill(n, [[1, () => {
      const c = 46, x = (Math.floor(rnd(c)) / (c - 1) - 0.5) * 5.2, z = (Math.floor(rnd(30)) / 29 - 0.5) * 3.2;
      const y = 0.12 * Math.sin(x * 1.5) * Math.cos(z * 1.4);
      return [x + rnd(-0.008, 0.008), y + rnd(-0.008, 0.008), z + rnd(-0.008, 0.008), 0.5 + y * 3];
    }]]),

    // Everything in its place.
    lattice: n => {
      const c = 9, at = i => (i / (c - 1) - 0.5) * 1.4;
      const node = () => {
        const [x, y, z] = [0, 0, 0].map(() => Math.floor(rnd(c)));
        const p = sphere(at(x), at(y), at(z), 0.022)();
        p[3] = 0.35 + 0.65 * (z / (c - 1));
        return p;
      };
      const parts = [[8, node]];
      const e = 0.7;
      for (const a of [-e, e]) for (const b of [-e, e]) {
        parts.push([0.16, line([-e, a, b], [e, a, b], 0.004, 0.9)], [0.16, line([a, -e, b], [a, e, b], 0.004, 0.9)], [0.16, line([a, b, -e], [a, b, e], 0.004, 0.9)]);
      }
      return fill(n, parts);
    }
  };

  const portrait = (n, img) => {
    const S = img.naturalWidth, c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const px = x.getImageData(0, 0, S, S).data;
    const out = new Float32Array(n * 4);
    // An even (R2) sequence rather than random points keeps the features sharp.
    for (let i = 0, k = 1; i < n; k++) {
      const u = (k * 0.7548776662466927) % 1, v = (k * 0.5698402909980532) % 1;
      const l = px[((v * S | 0) * S + (u * S | 0)) * 4] / 255;
      if (l < 0.012 || Math.random() > 0.22 + l * 1.3) continue;
      const fade = clamp((1 - v) / 0.16, 0, 1); // dissolve along the bottom
      if (Math.random() > fade) continue;
      out.set([(u - 0.52) * 2.5, (0.5 - v) * 2.5, (l - 0.4) * 0.34 - Math.pow(Math.abs(u - 0.52) * 1.6, 2) * 0.5, clamp(Math.pow(l, 1.25) * 1.45, 0, 1)], i * 4);
      i++;
    }
    return out;
  };

  /* ---------- Look of each form: colours cool from vermilion to cobalt ---------- */

  const LOOK = {
    chaos:    { c: ['#a11c3c', '#ff6a3c'], yaw: 0.5, pitch: -0.25, spin: 0.05, size: 1.0, scale: 1.18, alpha: 0.85 },
    portrait: { c: ['#8f1f3c', '#ffd8c2'], yaw: 0, pitch: 0, sway: 0.16, size: 0.8, alpha: 1 },
    schedule: { c: ['#b8244f', '#ffb196'], yaw: -0.42, pitch: 0.22, sway: 0.12 },
    dust:     { c: ['#c0285f', '#ffa6a6'], yaw: 0, pitch: 0, sway: 0.1, alpha: 0.75, flat: true },
    scurve:   { c: ['#c4286f', '#ffa3b9'], yaw: -0.55, pitch: 0.3, sway: 0.16, scale: 0.92 },
    play:     { c: ['#b82c8c', '#ff9fd5'], yaw: -0.4, pitch: 0.12, sway: 0.24 },
    tracks:   { c: ['#9634b4', '#eeaaff'], yaw: -0.6, pitch: 0.28, sway: 0.14 },
    graph:    { c: ['#7a40cf', '#d3b5ff'], yaw: 0, pitch: 0.2, spin: 0.14 },
    chime:    { c: ['#624be0', '#c0b9ff'], yaw: -0.35, pitch: 0.12, sway: 0.3, scale: 0.92 },
    bolt:     { c: ['#4d58f0', '#b2c1ff'], yaw: -0.4, pitch: 0.08, sway: 0.3 },
    farm:     { c: ['#3b63f3', '#abcaff'], yaw: -0.55, pitch: 0.42, sway: 0.14, scale: 0.9 },
    sheet:    { c: ['#2d41de', '#6f88ff'], yaw: 0.3, pitch: 0.42, sway: 0.05, alpha: 0.42, light: true, flat: true },
    lattice:  { c: ['#1d2cc4', '#3f5cff'], yaw: 0.6, pitch: 0.42, spin: 0.09, alpha: 0.95, light: true }
  };

  const VERT = `#version 300 es
  layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in float aR;
  uniform mat3 uRA, uRB; uniform vec3 uOA, uOB;
  uniform vec3 uA0, uA1, uB0, uB1; uniform vec2 uAl, uSz;
  uniform float uT, uTime, uAspect, uHH, uPx, uTurb, uPtrOn; uniform vec2 uPtr; uniform vec4 uQ[3];
  out vec4 vC;
  void main(){
    float t = clamp(uT*1.55 - aR*.55, 0., 1.); t = t*t*(3.-2.*t);
    vec3 a = uRA*aA.xyz*uOA.z + vec3(uOA.xy,0.);
    vec3 b = uRB*aB.xyz*uOB.z + vec3(uOB.xy,0.);
    vec3 p = mix(a,b,t);
    float k = sin(3.14159*t)*uTurb;
    p += (k*.42 + .004)*vec3(
      sin(p.y*3.1+uTime*.9+aR*4.) + .5*sin(p.z*6.3-uTime),
      sin(p.z*2.7-uTime*.8+aR*5.) + .5*sin(p.x*5.7+uTime),
      sin(p.x*2.9+uTime*.7+aR*6.));
    vec2 d = p.xy-uPtr; float r = length(d);
    float f = uPtrOn*exp(-r*r*11.);
    p.xy += d/(r+.001)*f*.24; p.z += f*.3*(aR-.3);
    float w = max(5.-p.z, .5);
    vec2 n = p.xy*(5./w)/vec2(uHH*uAspect,uHH);
    gl_Position = vec4(n,0.,1.);
    float s = mix(aA.w,aB.w,t), j = fract(aR*57.31);
    float q = 1.;
    for(int i=0;i<3;i++){
      vec2 e = max(abs(n-uQ[i].xy)-uQ[i].zw, 0.)*vec2(uAspect,1.);
      q = min(q, uQ[i].z<=0. ? 1. : mix(.07,1.,smoothstep(0.,.34,length(e))));
    }
    gl_PointSize = max(1., uPx*mix(uSz.x,uSz.y,t)*(.55+.75*j*j+.35*s)*(5./w));
    vC = vec4(mix(mix(uA0,uA1,s),mix(uB0,uB1,s),t), mix(uAl.x,uAl.y,t)*(.3+.7*s)*q);
  }`;
  const FRAG = `#version 300 es
  precision mediump float; in vec4 vC; uniform float uAdd; out vec4 o;
  void main(){
    float a = smoothstep(.5,.22,length(gl_PointCoord-.5))*vC.a;
    o = vec4(vC.rgb*a, a*(1.-uAdd));
  }`;

  class Field {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = this.gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL2 unavailable');
      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      this.u = new Proxy({}, { get: (c, k) => (k in c ? c[k] : (c[k] = gl.getUniformLocation(prog, k))) });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const small = Math.min(innerWidth, screen.width) < 820;
      this.n = this.draw = small ? 36000 : 72000;
      this.maxDpr = small ? 2 : 1.75;
      this.time = 0;
      this.ptr = [0, 0]; this.ptrOn = 0; this.ptrGoal = 0;
      this.quiet = new Float32Array(12);
      this.buffers = {};

      const r = new Float32Array(this.n);
      for (let i = 0; i < this.n; i++) r[i] = Math.random();
      const rb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, rb);
      gl.bufferData(gl.ARRAY_BUFFER, r, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);

      this.seedChaos();
      this.resize();
    }

    store(name, data, usage = this.gl.STATIC_DRAW) {
      const gl = this.gl;
      const b = this.buffers[name] || (this.buffers[name] = gl.createBuffer());
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    }

    ensure(name) {
      if (this.buffers[name]) return name;
      if (name === 'portrait') return this.ensure('dust'); // until the image arrives
      this.store(name, forms[name](this.n));
      return name;
    }

    loadPortrait(src) {
      const img = new Image();
      img.onload = () => { this.store('portrait', portrait(this.n, img)); this.dirty = true; };
      img.src = src;
    }

    // Halvorsen attractor. One in ten particles is loose dust around it.
    seedChaos() {
      const n = this.n, s = this.state = new Float32Array(n * 3);
      let x = -1.5, y = -1.5, z = 0.5;
      for (let i = -400; i < n; i++) {
        const h = 0.009;
        const dx = -1.89 * x - 4 * y - 4 * z - y * y, dy = -1.89 * y - 4 * z - 4 * x - z * z, dz = -1.89 * z - 4 * x - 4 * y - x * x;
        x += dx * h; y += dy * h; z += dz * h;
        if (i < 0) continue;
        if (i % 10) { s[i * 3] = x; s[i * 3 + 1] = y; s[i * 3 + 2] = z; }
        else { s[i * 3] = rnd(-26, 22); s[i * 3 + 1] = rnd(-20, 16); s[i * 3 + 2] = rnd(-14, 10); }
      }
      this.chaos = new Float32Array(n * 4);
      this.stepChaos(0);
    }

    stepChaos(h) {
      const s = this.state, o = this.chaos, K = 1 / 7.4;
      for (let i = 0, a = 0, b = 0; i < this.n; i++, a += 3, b += 4) {
        const x = s[a], y = s[a + 1], z = s[a + 2];
        let v = 0.25;
        if (i % 10) {
          const dx = -1.89 * x - 4 * y - 4 * z - y * y, dy = -1.89 * y - 4 * z - 4 * x - z * z, dz = -1.89 * z - 4 * x - 4 * y - x * x;
          s[a] = x + dx * h; s[a + 1] = y + dy * h; s[a + 2] = z + dz * h;
          if (!(Math.abs(s[a]) + Math.abs(s[a + 1]) + Math.abs(s[a + 2]) < 60)) { s[a] = s[a + 1] = -1.5; s[a + 2] = rnd(0.4, 0.6); }
          v = Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / 95);
        } else if (h) {
          s[a] = x > 22 ? -26 : x + h * 14;
        }
        o[b] = (s[a] + 2.6) * K; o[b + 1] = (s[a + 1] + 2.6) * K; o[b + 2] = (s[a + 2] + 2.6) * K; o[b + 3] = v;
      }
      this.store('chaos', o, this.gl.DYNAMIC_DRAW);
    }

    resize() {
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, this.maxDpr);
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.w = w; this.h = h; this.aspect = w / h; this.hh = 1.5;
      this.px = Math.max(1.7, Math.min(w, h) / 900 * 2.1) * dpr;
      this.dirty = true;
    }

    pointer(x, y, on) {
      this.ptrGoal = on ? 1 : 0;
      if (on) this.ptr = [((x / this.w) * 2 - 1) * this.hh * this.aspect, (1 - (y / this.h) * 2) * this.hh];
      this.look = on ? [x / this.w - 0.5, y / this.h - 0.5] : [0, 0];
    }

    place(look, side, fit = 1) {
      const hw = this.hh * this.aspect, s = (look.scale || 1) * fit;
      if (look.flat) return [0, look.light ? -0.35 : 0, 1];
      if (this.w < 820) return [0, this.hh * 0.44, Math.min(0.6, (hw * 0.86) / 1.25) * s];
      return [hw * 0.49 * side, 0, Math.min(1.04, (hw * 0.47) / 1.2) * s];
    }

    turn(look) {
      const [lx, ly] = this.lookNow || [0, 0];
      const y = look.yaw + (look.spin || 0) * this.time + Math.sin(this.time * 0.42) * (look.sway || 0) + lx * 0.35;
      const x = look.pitch + ly * 0.25;
      const cy = Math.cos(y), sy = Math.sin(y), cx = Math.cos(x), sx = Math.sin(x);
      return [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy]; // column-major Rx * Ry
    }

    // from/to: { form, side }, t: 0..1 between them
    render(from, to, t, dt, turbulence) {
      const gl = this.gl, u = this.u;
      this.time += dt;
      this.ptrOn += (this.ptrGoal - this.ptrOn) * 0.09;
      const goal = this.look || [0, 0], now = this.lookNow || (this.lookNow = [0, 0]);
      now[0] += (goal[0] - now[0]) * 0.05; now[1] += (goal[1] - now[1]) * 0.05;

      const live = (from.form === 'chaos' && t < 1) || (to.form === 'chaos' && t > 0);
      if (live && dt) this.stepChaos(Math.min(dt, 0.033) * 0.22);

      [[0, from], [1, to]].forEach(([loc, s]) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[this.ensure(s.form)]);
        gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
      });
      const A = LOOK[from.form], B = LOOK[to.form];
      gl.uniformMatrix3fv(u.uRA, false, this.turn(A));
      gl.uniformMatrix3fv(u.uRB, false, this.turn(B));
      gl.uniform3fv(u.uOA, this.place(A, from.side, from.fit));
      gl.uniform3fv(u.uOB, this.place(B, to.side, to.fit));
      gl.uniform3fv(u.uA0, hex(A.c[0])); gl.uniform3fv(u.uA1, hex(A.c[1]));
      gl.uniform3fv(u.uB0, hex(B.c[0])); gl.uniform3fv(u.uB1, hex(B.c[1]));
      gl.uniform2f(u.uAl, A.alpha || 0.9, B.alpha || 0.9);
      gl.uniform2f(u.uSz, A.size || 1, B.size || 1);
      gl.uniform1f(u.uT, t);
      gl.uniform1f(u.uTime, this.time);
      gl.uniform1f(u.uAspect, this.aspect);
      gl.uniform1f(u.uHH, this.hh);
      gl.uniform1f(u.uPx, this.px);
      gl.uniform1f(u.uTurb, turbulence);
      gl.uniform2fv(u.uPtr, this.ptr);
      gl.uniform1f(u.uPtrOn, this.ptrOn);
      gl.uniform4fv(u.uQ, this.quiet);
      const la = A.light ? 1 : 0, lb = B.light ? 1 : 0;
      gl.uniform1f(u.uAdd, 0.62 * (1 - (la + (lb - la) * t)));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, this.draw);
      this.dirty = false;
    }
  }

  window.ParticleField = Field;
  window.ParticleField.LOOK = LOOK;
})();
