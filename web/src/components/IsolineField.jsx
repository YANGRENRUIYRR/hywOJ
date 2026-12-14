import React from 'react';

/**
 * 等高线场背景（WebGL2）。
 *
 * 完整移植自 lgzip-clone 的 isoline-field 模块：
 * - 顶点着色器铺满一个全屏三角形
 * - 片元着色器用 fwidth 求等值线的屏幕空间距离，做抗锯齿描线
 * - 颜色取自 --field-ink / --field-brand（未定义时回退 --text / --primary），
 *   主题切换时会重新采样
 *
 * 参数：
 * - intensity：线条强度（0~1），变化时指数缓动过渡
 * - focus：焦点位置 [x, y]，靠近该处线条会被推开
 * - sweep：横扫进度，>0 时右侧线条加密
 * - calm：焦点附近线条淡出（文字区域留白）
 */
const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader), source);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** 读取 CSS 变量的颜色三元组。 */
function readColor(ctx, cssVar) {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000';
  ctx.fillStyle = cssVar || '#000';
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

export default function IsolineField({
  intensity = 0,
  focus = [0.5, 0.5],
  sweep = 0,
  calm = 0,
  className = '',
  maxDpr = 1.5,
}) {
  const canvasRef = React.useRef(null);
  // WebGL 上下文一旦丢失，同一个 canvas 元素再也拿不到可用的上下文。
  // 换一个 key 重建 canvas 才能恢复，否则背景会永久停在降级渐变上
  //（观感就是「等高线忽然整片消失」，刷新一下又好了）。
  const [generation, setGeneration] = React.useState(0);
  const retriesRef = React.useRef(0);
  const stateRef = React.useRef({
    uniforms: { u_focus: focus, u_sweep: sweep, u_calm: calm },
    intensity,
  });

  stateRef.current = {
    uniforms: { u_focus: focus, u_sweep: sweep, u_calm: calm },
    intensity,
  };

  React.useEffect(() => {
    const canvas = canvasRef.current;
    // 无 WebGL2 时静默降级：canvas 保持隐藏，页面其余部分照常工作。
    const gl = canvas?.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'low-power',
    });
    if (!canvas || !gl) return undefined;

    const header = [
      '#version 300 es',
      'precision highp float;',
      'uniform float u_time;',
      'uniform vec2 u_resolution;',
      'uniform vec2 u_pointer;',
      'uniform float u_intensity;',
      'uniform float u_dpr;',
      'uniform vec3 u_ink;',
      'uniform vec3 u_brand;',
      'uniform vec2 u_focus;',
      'uniform float u_sweep;',
      'uniform float u_calm;',
      'out vec4 fragColor;',
    ].join('\n');

    const FRAGMENT_BODY = `float field(vec2 p, float t) {
  vec2 q = p + 0.30 * vec2(sin(1.15 * p.y + 0.120 * t), sin(0.85 * p.x - 0.100 * t));
  float f = 0.58 * q.y + 0.20 * q.x;
  f += 0.36 * sin(0.92 * q.x + 0.50 * q.y + 0.080 * t);
  f += 0.24 * sin(0.66 * q.x - 1.35 * q.y - 0.065 * t + 1.7);
  f += 0.10 * sin(1.90 * q.x + 1.10 * q.y + 0.100 * t + 0.6);
  return f;
}

void main() {
  float px = u_dpr;
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 size = u_resolution / px / 180.0;
  vec2 p = (uv - 0.5) * size;

  vec2 toFocus = p - (u_focus - 0.5) * size;
  float gather = smoothstep(0.2, 0.7, u_intensity);
  p += toFocus * vec2(0.10, 0.55) * gather * exp(-dot(toFocus * vec2(0.32, 0.85), toFocus * vec2(0.32, 0.85)));

  vec2 toPointer = p - (u_pointer - 0.5) * size;
  p -= toPointer * 0.16 * exp(-dot(toPointer, toPointer) * 2.2);

  float front = u_sweep > 0.0 ? 1.0 - smoothstep(u_sweep * 1.5 - 0.5, u_sweep * 1.5, uv.x) : 0.0;
  // 6.4 而不是参考站的 5.8：白底上等高线间距本来就大，再把层数压低，
  // 场里本来梯度小的那片（间距能到 200px 以上）就会空得像「线条到此为止」。
  float levels = 6.4 + 7.2 * u_intensity + 6.0 * front * u_intensity;
  float v = field(p, u_time) * levels;

  float slope = max(fwidth(v), 1e-5);
  float distancePx = abs(fract(v + 0.5) - 0.5) / slope;
  float line = 1.0 - smoothstep(0.5 * px - 0.5, 0.5 * px + 0.75, distancePx);
  // 一阶距离在曲面平坦处会失效，让这些位置溶解掉。
  // 实测这条淡出在 1080p 下几乎不触发（整屏绝大多数像素 |∇f| 都远高于阈值），
  // 所以「某片区域看起来没有线」不是它造成的：真正的原因是等值线间距本身
  // 会随梯度变化，宽的地方能到 200px 以上，再加上线太淡就成了「线条突然没了」。
  // 对策是上面的 levels 和下面的 inkAlpha，不要再动这个阈值。
  line *= smoothstep(0.0004, 0.0035, slope * px);

  float tinted = 1.0 - step(0.5, mod(floor(v + 0.5) + 2.0, 9.0));
  float lightInk = dot(u_ink, vec3(0.299, 0.587, 0.114));
  // 白底 + 深色墨时 0.085 太淡：间距大的区域整片会「看不见线」，
  // 观感就是等高线在没有内容的地方凭空断掉。抬到 0.125 保证每根线都清晰可辨。
  float inkAlpha = mix(0.125, 0.15, lightInk);
  float alpha = line * mix(inkAlpha, 0.30, tinted);
  alpha *= 1.0 + 0.5 * front * u_intensity;

  // 视口底部 12% 轻微渐隐（原来用 CSS mask 做，但大面积遮罩 +
  // 逐帧重绘的 canvas 在合成器里会整块失效，全屏时表现为硬边空白）。
  alpha *= smoothstep(0.0, 0.12, uv.y);

  // 文字块附近的线条向后退
  vec2 fromText = ((uv - u_focus) * size - vec2(-0.5, 0.45)) / vec2(1.9, 0.85);
  alpha *= 1.0 - u_calm * exp(-dot(fromText, fromText));

  vec3 color = mix(u_ink, u_brand, tinted);
  fragColor = vec4(color * alpha, alpha);
}`;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, `${header}\n${FRAGMENT_BODY}`);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return undefined;

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      return undefined;
    }
    gl.useProgram(program);

    // 一个覆盖全屏的三角形
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPosition = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    const loc = (n) => gl.getUniformLocation(program, n);
    const u = {
      time: loc('u_time'),
      resolution: loc('u_resolution'),
      pointer: loc('u_pointer'),
      intensity: loc('u_intensity'),
      dpr: loc('u_dpr'),
      ink: loc('u_ink'),
      brand: loc('u_brand'),
      focus: loc('u_focus'),
      sweep: loc('u_sweep'),
      calm: loc('u_calm'),
    };

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const syncColors = () => {
      if (!probe) return;
      const cs = getComputedStyle(canvas);
      const inkVar = cs.getPropertyValue('--field-ink').trim() || cs.getPropertyValue('--text').trim();
      const brandVar = cs.getPropertyValue('--field-brand').trim() || cs.getPropertyValue('--primary').trim();
      gl.uniform3fv(u.ink, readColor(probe, inkVar));
      gl.uniform3fv(u.brand, readColor(probe, brandVar));
    };
    syncColors();

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let dpr = 1;
    let fontScale = 1;
    let visible = true;
    let last = performance.now();
    let elapsed = 0;
    let currentIntensity = stateRef.current.intensity;
    let contextLost = false;
    let retryTimer = 0;
    const pointer = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 };

    const draw = (now) => {
      if (contextLost || gl.isContextLost()) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!reduceMotion.matches) elapsed += dt;

      const ease = 1 - Math.exp(-dt * 8);
      pointer.x += (pointer.targetX - pointer.x) * ease;
      pointer.y += (pointer.targetY - pointer.y) * ease;

      const cur = stateRef.current;
      // intensity 平滑过渡到目标值
      currentIntensity += (cur.intensity - currentIntensity) * (reduceMotion.matches ? 1 : ease);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(u.time, elapsed);
      gl.uniform2f(u.resolution, canvas.width, canvas.height);
      gl.uniform2f(u.pointer, pointer.x, pointer.y);
      gl.uniform1f(u.intensity, currentIntensity);
      gl.uniform1f(u.dpr, dpr * fontScale);
      gl.uniform2fv(u.focus, cur.uniforms.u_focus);
      gl.uniform1f(u.sweep, cur.uniforms.u_sweep);
      gl.uniform1f(u.calm, cur.uniforms.u_calm);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.dataset.ready = '';
    };

    let raf = 0;
    const loop = (now) => {
      draw(now);
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      if (visible && !reduceMotion.matches) raf = requestAnimationFrame(loop);
      else draw(performance.now());
    };

    // 画布尺寸直接按视口算（.d-field 是 fixed inset:0），并给一个像素预算：
    // 背景层用不到 DPR 满分辨率，缓冲区小一半能显著减少合成开销。
    // 注意 size = u_resolution / u_dpr / 180，缩放 dpr 只影响清晰度，不影响图案尺度。
    const MAX_PIXELS = 5e6;
    const resize = () => {
      const w = window.innerWidth || document.documentElement.clientWidth || 1;
      const h = window.innerHeight || document.documentElement.clientHeight || 1;
      fontScale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
      const budget = Math.sqrt(MAX_PIXELS / Math.max(1, w * h));
      dpr = Math.max(0.6, Math.min(window.devicePixelRatio || 1, maxDpr, budget));
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      draw(performance.now());
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    window.addEventListener('resize', resize);
    document.addEventListener('fullscreenchange', resize);

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    intersectionObserver.observe(canvas);

    // 主题切换时重新采样颜色（hywoj 通过 data-theme / style 切换变量）
    const mutationObserver = new MutationObserver(() => {
      syncColors();
      draw(performance.now());
    });
    mutationObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    });

    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.targetX = (e.clientX - rect.left) / rect.width;
      pointer.targetY = 1 - (e.clientY - rect.top) / rect.height;
    };

    // 上下文丢失时隐藏 canvas，露出容器上的 CSS 渐变降级背景；
    // 稍后换一个新的 canvas 重建（原元素拿不回可用上下文）。
    // 连续丢失时指数退避，最多重建 5 次，避免和驱动的死循环互刷。
    const onLost = (e) => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(raf);
      delete canvas.dataset.ready;
      clearTimeout(retryTimer);
      const n = retriesRef.current;
      if (n >= 5) return;
      retriesRef.current = n + 1;
      retryTimer = setTimeout(() => setGeneration((g) => g + 1), 600 * 2 ** n);
    };
    canvas.addEventListener('webglcontextlost', onLost);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', start);
    reduceMotion.addEventListener('change', start);
    start();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(retryTimer);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('fullscreenchange', resize);
      canvas.removeEventListener('webglcontextlost', onLost);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', start);
      reduceMotion.removeEventListener('change', start);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buffer);
    };
  }, [maxDpr, generation]);

  return (
    <div aria-hidden="true" className={`d-field ${className}`}>
      <canvas key={generation} ref={canvasRef} aria-hidden="true" className="d-field-canvas" />
    </div>
  );
}
