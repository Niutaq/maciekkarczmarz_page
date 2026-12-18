const VERTEX_SHADER = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Inspired by Ghostty Aurora shader: domain-warped sines + IGN dithering
const FRAGMENT_SHADER = `
precision highp float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_theme; // 0.0 = dark, 1.0 = light

// Portfolio palette
const vec3 DARK_BASE   = vec3(0.075, 0.067, 0.063); // #131110
const vec3 LIGHT_BASE  = vec3(0.980, 0.965, 0.941); // #FAF6F0
const vec3 COPPER      = vec3(0.851, 0.467, 0.141); // #D97724
const vec3 UMBER       = vec3(0.239, 0.169, 0.122); // #3D2B1F
const vec3 SLATE       = vec3(0.082, 0.176, 0.239); // #152D3D
const vec3 PETROL      = vec3(0.247, 0.525, 0.600); // #3F8699
const vec3 SAND        = vec3(0.925, 0.878, 0.812); // #ECE0CF
const vec3 MIST        = vec3(0.808, 0.886, 0.910); // #CEE2E8

void main() {
  vec2 st = gl_FragCoord.xy / u_resolution.xy;
  vec2 vu = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / u_resolution.y;

  float t = u_time * 0.065;

  // Domain-warped sines (smooth, organic wave drift)
  vec2 p = vu * 0.85;
  p += 0.30 * vec2(sin(p.y * 1.9 + t),       cos(p.x * 1.5 - t * 1.2));
  p += 0.15 * vec2(sin(p.y * 3.7 - t * 0.8), cos(p.x * 3.1 + t * 0.6));

  float m = 0.5 + 0.5 * sin( p.x * 1.7 + p.y * 1.1 + t * 0.7);
  float n = 0.5 + 0.5 * sin(-p.x * 0.9 + p.y * 2.1 - t * 0.5 + 1.7);
  float k = 0.5 + 0.5 * sin( p.x * 1.15 - p.y * 1.45 + t * 0.55 + 2.4);

  // Keep center calm for text readability, gentle warm/cool accents across opposite corners
  float umberW  = (1.0 - m * 0.5) * (0.35 + 0.55 * st.y);
  float slateW  = k * k * (0.35 + 0.65 * (1.0 - st.x)) * (0.30 + 0.70 * (1.0 - st.y));
  float copperW = n * n * smoothstep(0.20, 1.0, st.y) * smoothstep(0.15, 0.95, st.x);
  float petrolW = m * k * smoothstep(0.10, 0.92, 1.0 - st.x) * mix(0.85, 0.35, st.y);

  // Dark mode composition
  vec3 darkFx = UMBER * (umberW * 0.26)
              + SLATE * (slateW * 0.36)
              + COPPER * (copperW * 0.15)
              + PETROL * (petrolW * 0.105);
  vec3 darkCol = 1.0 - (1.0 - DARK_BASE) * (1.0 - darkFx);

  // Light mode composition (layered watercolor washes on warm paper)
  vec3 lightCol = LIGHT_BASE;
  lightCol = mix(lightCol, SAND,   umberW * 0.34);
  lightCol = mix(lightCol, MIST,   slateW * 0.34);
  lightCol = mix(lightCol, COPPER, copperW * 0.085);
  lightCol = mix(lightCol, PETROL, petrolW * 0.065);

  vec3 col = mix(darkCol, lightCol, u_theme);

  // Interleaved Gradient Noise dither to eliminate 8-bit color banding
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  col = clamp(col + (ign - 0.5) / 255.0, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function initAuroraBg() {
  const canvas = document.getElementById("aurora-bg") as HTMLCanvasElement | null;
  if (!canvas) return;

  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return;

  const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
  if (!program) return;

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const posLoc = gl.getAttribLocation(program, "a_pos");
  const resLoc = gl.getUniformLocation(program, "u_resolution");
  const timeLoc = gl.getUniformLocation(program, "u_time");
  const themeLoc = gl.getUniformLocation(program, "u_theme");

  gl.useProgram(program);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const isLight = () =>
    document.documentElement.getAttribute("data-theme") === "light";

  let targetTheme = isLight() ? 1.0 : 0.0;
  let currentTheme = targetTheme;

  const resize = () => {
    // Half-resolution is plenty for a smooth gradient and keeps GPU usage near zero
    const scale = 0.5;
    const width = Math.max(2, Math.floor(window.innerWidth * scale));
    const height = Math.max(2, Math.floor(window.innerHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  };

  resize();

  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  let elapsed = 0;
  let lastTs = performance.now();
  let rafId = 0;

  const draw = (now: number) => {
    const dt = Math.min((now - lastTs) * 0.001, 0.1);
    lastTs = now;
    if (!reducedMotion) {
      elapsed += dt;
    }

    currentTheme += (targetTheme - currentTheme) * Math.min(1, dt * 6.0);

    gl.uniform2f(resLoc, canvas.width, canvas.height);
    gl.uniform1f(timeLoc, elapsed);
    gl.uniform1f(themeLoc, currentTheme);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  const loop = (now: number) => {
    draw(now);
    const themeSettled = Math.abs(targetTheme - currentTheme) < 0.002;
    if (!document.hidden && (!reducedMotion || !themeSettled)) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0;
    }
  };

  const startLoop = () => {
    if (rafId || document.hidden) return;
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  };

  const themeObserver = new MutationObserver(() => {
    targetTheme = isLight() ? 1.0 : 0.0;
    startLoop();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  window.addEventListener("resize", () => {
    resize();
    if (reducedMotion) draw(performance.now());
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) startLoop();
  });

  if (reducedMotion) {
    draw(performance.now());
  } else {
    startLoop();
  }
}

initAuroraBg();
