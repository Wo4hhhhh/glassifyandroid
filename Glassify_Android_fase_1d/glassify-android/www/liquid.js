'use strict';
window.Liquid = (() => {
  const VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  const FS = `#version 300 es
precision highp float;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;
uniform float uT;
uniform float uLod;
uniform vec2 uRes;
out vec4 o;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 art(sampler2D s, vec2 p, float lod) {
  vec2 m = abs(fract(p * 0.5) * 2.0 - 1.0);
  return textureLod(s, m, lod).rgb;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(asp, 1.0) * 1.6;
  float t = uT;
  vec2 q = p;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    q += 0.42 / (1.0 + fi * 0.6) * vec2(sin(q.y * 2.1 + t * 0.55 + fi * 1.7), cos(q.x * 2.3 - t * 0.47 + fi * 2.3));
  }
  vec2 sp = q * 0.55 + 0.5;
  vec3 c = mix(art(uA, sp, uLod), art(uB, sp, uLod), uMix);
  float h = sin(q.x * 3.1 + t * 0.7) * sin(q.y * 2.7 - t * 0.6) + 0.5 * sin((q.x + q.y) * 4.3 + t * 0.9);
  float ridge = smoothstep(0.07, 0.0, abs(h - 0.15));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(lum), c, 1.5);
  c *= 0.82 + 0.4 * smoothstep(-1.0, 1.0, h);
  c += ridge * 0.14 * (0.5 + c);
  float v = smoothstep(1.3, 0.2, length(uv - 0.5) * 1.3);
  c *= mix(0.5, 1.0, v);
  c += (hash(gl_FragCoord.xy + fract(uT)) - 0.5) / 128.0;
  o = vec4(c, 1.0);
}`;

  let canvas = null, gl = null, prog = null, U = {};
  let texA = null, texB = null, hasA = false, fading = false, mix = 0;
  let raf = 0, running = false, last = 0, t = 0, speed = 1, cw = 0, ch = 0, quality = 0.8;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function makeTex() {
    const tx = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 30, 255]));
    return tx;
  }
  function init() {
    if (gl) return true;
    if (!canvas) return false;
    try {
      gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
      if (!gl) return false;
      prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      ['uA', 'uB', 'uMix', 'uT', 'uLod', 'uRes'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
      gl.uniform1i(U.uA, 0);
      gl.uniform1i(U.uB, 1);
      texA = makeTex();
      texB = makeTex();
      return true;
    } catch { gl = null; return false; }
  }
  function upload(tex, img) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function draw() {
    const k = (0.5 + 0.5 * quality) * Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(2, Math.min(2560, Math.round(canvas.clientWidth * k)));
    const h = Math.max(2, Math.min(1440, Math.round(canvas.clientHeight * k)));
    if (w !== cw || h !== ch) { cw = w; ch = h; canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.uniform1f(U.uMix, mix);
    gl.uniform1f(U.uT, t);
    gl.uniform1f(U.uLod, 3.2 - 3.0 * quality);
    gl.uniform2f(U.uRes, w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 33) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    t += dt * speed;
    if (fading) {
      mix += dt / 1.2;
      if (mix >= 1) { const x = texA; texA = texB; texB = x; fading = false; mix = 0; }
    }
    draw();
  }

  return {
    attach(c) { canvas = c; },
    setImage(img) {
      if (!init()) return false;
      try {
        if (!hasA) { upload(texA, img); hasA = true; fading = false; mix = 0; }
        else { upload(texB, img); fading = true; mix = 0; }
        if (!running) draw();
        return true;
      } catch { return false; }
    },
    setSpeed(v) { speed = v; },
    setQuality(v) { quality = Math.min(1, Math.max(0, v)); },
    start() { if (running || !gl) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
})();
