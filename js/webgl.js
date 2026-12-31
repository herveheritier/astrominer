/* Astro-Mineur — moteur de rendu WebGL 1 sans bibliothèque externe */
(function () {
  'use strict';

  const A = (window.Astro = window.Astro || {});

  const BG_VS = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aPos;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  const BG_FS = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform vec2 uRes;',
    'uniform vec2 uHalf;',
    'uniform vec2 uCam;',
    'uniform vec2 uWorld;',
    'uniform float uTime;',
    '',
    'float hash21(vec2 p) {',
    '  p = fract(p * vec2(127.1, 311.7));',
    '  p += dot(p, p + 34.56);',
    '  return fract(p.x * p.y * 95.4307);',
    '}',
    '',
    'float starLayer(vec2 q, vec2 dims, float density, float size, float seed, float t) {',
    '  vec2 g = q * dims;',
    '  vec2 id = floor(g);',
    '  vec2 f = fract(g) - 0.5;',
    '  float h1 = hash21(id + vec2(seed, seed * 1.7));',
    '  float h2 = hash21(id + vec2(seed * 2.3, 17.0));',
    '  float present = step(density, h1);',
    '  vec2 off = (vec2(hash21(id + 7.3 + seed), hash21(id + 13.1 + seed * 0.7)) - 0.5) * 0.62;',
    '  float d = length(f - off);',
    '  float tw = 0.7 + 0.3 * sin(t * (0.9 + h2 * 2.2) + h1 * 40.0);',
    '  return smoothstep(size, 0.0, d) * present * tw * (0.55 + 0.45 * h2);',
    '}',
    '',
    'void main() {',
    '  vec2 w = mod(uCam + vec2(vUv.x * uHalf.x, -vUv.y * uHalf.y), uWorld);',
    '  vec2 q = w / uWorld;',
    '  vec2 a = q * 6.28318530718;',
    '  vec3 col = vec3(0.007, 0.014, 0.036);',
    '  col += vec3(0.010, 0.022, 0.045) * (1.0 - 0.5 * vUv.y);',
    '',
    '  // Nébuleuses périodiques (elles se raccordent aux bords du tore).',
    '  float n1 = sin(a.x * 2.0 + 1.35 * sin(a.y * 3.0 + 0.3) + uTime * 0.012) * sin(a.y * 2.0 - 1.15 * sin(a.x + 0.8));',
    '  n1 = smoothstep(-0.15, 0.95, n1);',
    '  float n2 = sin(a.x * 4.0 + 1.7 * sin(a.y * 5.0 + 1.9)) * sin(a.y * 3.0 + 0.9 * cos(a.x * 2.0 - 0.4));',
    '  n2 = smoothstep(0.05, 0.95, n2);',
    '  float n3 = sin(a.x + 0.6 * sin(a.y + 2.0) + 1.2) * sin(a.y * 3.0 + 0.9 * sin(a.x * 2.0 + 0.7));',
    '  n3 = smoothstep(-0.2, 0.9, n3);',
    '  col += vec3(0.030, 0.090, 0.205) * n1 * 0.62;',
    '  col += vec3(0.190, 0.050, 0.150) * n2 * 0.25;',
    '  col += vec3(0.018, 0.105, 0.120) * n3 * 0.34;',
    '',
    '  // Grille du secteur : 200 u, renforcée tous les 400 u.',
    '  float px = 2.0 * uHalf.x / uRes.x;',
    '  float lw = px * 1.25;',
    '  vec2 gl = abs(fract(w / 200.0 + 0.5) - 0.5) * 200.0;',
    '  float minor = 1.0 - smoothstep(lw * 0.35, lw * 1.15, min(gl.x, gl.y));',
    '  vec2 gm = abs(fract(w / 400.0 + 0.5) - 0.5) * 400.0;',
    '  float major = 1.0 - smoothstep(lw * 0.45, lw * 1.35, min(gm.x, gm.y));',
    '  col += vec3(0.10, 0.27, 0.41) * minor * 0.22;',
    '  col += vec3(0.17, 0.40, 0.60) * major * 0.24;',
    '',
    '  // Étoiles : trois couches, motifs répétés exactement sur la largeur et la hauteur.',
    '  float s0 = starLayer(q, vec2(22.0, 16.0), 0.58, 0.022, 11.0, uTime);',
    '  float s1 = starLayer(q, vec2(44.0, 32.0), 0.52, 0.032, 37.0, uTime);',
    '  float s2 = starLayer(q, vec2(88.0, 64.0), 0.48, 0.050, 59.0, uTime);',
    '  vec3 warm = vec3(1.0, 0.82, 0.64);',
    '  vec3 cool = vec3(0.66, 0.82, 1.0);',
    '  col += mix(cool, warm, 0.25) * s0 * 0.95;',
    '  col += mix(cool, warm, 0.45) * s1 * 0.62;',
    '  col += mix(cool, warm, 0.65) * s2 * 0.40;',
    '',
    '  // Vignettage doux.',
    '  col *= 1.0 - dot(vUv * 0.5, vUv * 0.5) * 0.55;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  const SHAPE_VS = [
    'attribute vec2 aPos;',
    'uniform vec2 uPos;',
    'uniform vec2 uScale;',
    'uniform float uRot;',
    'uniform vec2 uHalf;',
    'varying vec2 vLocal;',
    'void main() {',
    '  vLocal = aPos;',
    '  float c = cos(uRot);',
    '  float s = sin(uRot);',
    '  vec2 p = aPos * uScale;',
    '  p = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + uPos;',
    '  gl_Position = vec4(p.x / uHalf.x, -p.y / uHalf.y, 0.0, 1.0);',
    '}'
  ].join('\n');

  // Modes : 0 solide, 1 disque dégradé, 2 anneau (épaisseur, fraction),
  // 3 halo additif, 4 polygone dégradé.
  const SHAPE_FS = [
    'precision mediump float;',
    'varying vec2 vLocal;',
    'uniform float uMode;',
    'uniform vec4 uColor;',
    'uniform vec4 uColor2;',
    'uniform vec2 uParam;',
    'void main() {',
    '  float d = length(vLocal);',
    '  vec4 col;',
    '  if (uMode < 0.5) {',
    '    col = uColor;',
    '  } else if (uMode < 1.5) {',
    '    float a = 1.0 - smoothstep(0.92, 1.0, d);',
    '    float t = 1.0 - smoothstep(0.12, 1.0, d);',
    '    col = vec4(mix(uColor2.rgb, uColor.rgb, t), a * uColor.a);',
    '  } else if (uMode < 2.5) {',
    '    float r0 = 0.84;',
    '    float w = uParam.x;',
    '    float a = smoothstep(r0 - w, r0 - w * 0.25, d) * (1.0 - smoothstep(r0 + w * 0.25, r0 + w, d));',
    '    float frac = uParam.y;',
    '    if (frac > 0.0 && frac < 0.999) {',
    '      float ang = atan(vLocal.x, vLocal.y) / 6.2831853;',
    '      if (ang < 0.0) ang += 1.0;',
    '      a *= step(ang, frac);',
    '    }',
    '    col = vec4(uColor.rgb, uColor.a * a);',
    '  } else if (uMode < 3.5) {',
    '    float a = pow(max(0.0, 1.0 - d), 2.2);',
    '    col = vec4(uColor.rgb, uColor.a * a);',
    '  } else {',
    '    float t = clamp(0.55 - vLocal.y * 0.35 - vLocal.x * 0.28, 0.0, 1.0);',
    '    col = vec4(mix(uColor2.rgb, uColor.rgb, t), uColor.a);',
    '  }',
    '  gl_FragColor = col;',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Erreur de compilation de shader : ' + log);
    }
    return sh;
  }

  function makeProgram(gl, vsSrc, fsSrc) {
    const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Erreur de liaison du programme WebGL : ' + log);
    }
    return prog;
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      const opts = {
        alpha: false,
        antialias: true,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        powerPreference: 'high-performance'
      };
      const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!gl) throw new Error('WebGL n’est pas disponible dans ce navigateur.');
      this.gl = gl;

      this.bgProg = makeProgram(gl, BG_VS, BG_FS);
      this.shapeProg = makeProgram(gl, SHAPE_VS, SHAPE_FS);
      this._initUniforms();
      this._initBuffers();

      this.halfW = 900;
      this.halfH = 500;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    _initUniforms() {
      const gl = this.gl;
      this.bgU = {
        res: gl.getUniformLocation(this.bgProg, 'uRes'),
        half: gl.getUniformLocation(this.bgProg, 'uHalf'),
        cam: gl.getUniformLocation(this.bgProg, 'uCam'),
        world: gl.getUniformLocation(this.bgProg, 'uWorld'),
        time: gl.getUniformLocation(this.bgProg, 'uTime')
      };
      this.bgA = gl.getAttribLocation(this.bgProg, 'aPos');
      const p = this.shapeProg;
      this.sA = gl.getAttribLocation(p, 'aPos');
      this.u = {
        pos: gl.getUniformLocation(p, 'uPos'),
        scale: gl.getUniformLocation(p, 'uScale'),
        rot: gl.getUniformLocation(p, 'uRot'),
        half: gl.getUniformLocation(p, 'uHalf'),
        mode: gl.getUniformLocation(p, 'uMode'),
        color: gl.getUniformLocation(p, 'uColor'),
        color2: gl.getUniformLocation(p, 'uColor2'),
        param: gl.getUniformLocation(p, 'uParam')
      };
    }

    createMesh(verts) {
      const gl = this.gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      return { buf: buf, count: verts.length / 2 };
    }

    deleteMesh(mesh) {
      if (mesh && mesh.buf) {
        this.gl.deleteBuffer(mesh.buf);
        mesh.buf = null;
      }
    }

    _buildCircle(segments) {
      const v = [];
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * A.TAU;
        const a1 = ((i + 1) / segments) * A.TAU;
        v.push(0, 0, Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1));
      }
      return this.createMesh(v);
    }

    _initBuffers() {
      const gl = this.gl;
      this.bgBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      this.circle = this._buildCircle(64);
      this.circleLow = this._buildCircle(28);
      this.square = this.createMesh([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
      this.diamond = this.createMesh([0, -1, 0.72, 0, 0, 1, 0, -1, 0, 1, -0.72, 0]);
    }

    beginFrame(time, camX, camY, halfW, halfH, worldW, worldH) {
      const gl = this.gl;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      this.halfW = halfW;
      this.halfH = halfH;
      gl.viewport(0, 0, cw, ch);
      gl.disable(gl.BLEND);
      gl.useProgram(this.bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf);
      gl.enableVertexAttribArray(this.bgA);
      gl.vertexAttribPointer(this.bgA, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(this.bgU.res, cw, ch);
      gl.uniform2f(this.bgU.half, halfW, halfH);
      gl.uniform2f(this.bgU.cam, camX, camY);
      gl.uniform2f(this.bgU.world, worldW, worldH);
      gl.uniform1f(this.bgU.time, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disableVertexAttribArray(this.bgA);

      gl.useProgram(this.shapeProg);
      gl.enableVertexAttribArray(this.sA);
      gl.uniform2f(this.u.half, halfW, halfH);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.additive = false;
    }

    setAdditive(on) {
      const gl = this.gl;
      if (this.additive === on) return;
      this.additive = on;
      gl.blendFunc(gl.SRC_ALPHA, on ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    }

    draw(mesh, dx, dy, sx, sy, rot, mode, color, color2, p1, p2, alpha) {
      const gl = this.gl;
      const u = this.u;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
      gl.vertexAttribPointer(this.sA, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(u.pos, dx, dy);
      gl.uniform2f(u.scale, sx, sy === undefined ? sx : sy);
      gl.uniform1f(u.rot, rot || 0);
      gl.uniform1f(u.mode, mode);
      const a = alpha === undefined ? color[3] : alpha;
      gl.uniform4f(u.color, color[0], color[1], color[2], a);
      const c2 = color2 || color;
      gl.uniform4f(u.color2, c2[0], c2[1], c2[2], c2[3] === undefined ? 1 : c2[3]);
      gl.uniform2f(u.param, p1 || 0, p2 || 0);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }
  }

  A.Renderer = Renderer;
})();
