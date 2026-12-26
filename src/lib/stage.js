import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  ColorManagement,
  PerspectiveCamera,
  Points,
  Raycaster,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import * as shapes from './shapes.js';

ColorManagement.enabled = false;

const MOVE_SECONDS = 2.1;
const SCAN_SECONDS = 120;

const vertexShader = /* glsl */ `
  attribute vec3 aFrom, aTee, aSheets, aTangle, aBlock, aDisc;
  attribute float aRand, aRank;
  uniform float uStage, uMove, uScan, uHit, uLit, uPixels, uFocus, uDistance;
  uniform vec3 uInk, uGround, uSignal;
  varying vec3 vColor;

  vec3 shape(int i, vec3 home) {
    if (i <= 0) return home;
    if (i == 1) return aTee;
    if (i == 2) return aSheets;
    if (i == 3) return aTangle;
    if (i == 4) return aBlock;
    return aDisc;
  }

  // Light comes from the front left: fronts are bright, sides fall into shade, tops catch the most.
  float faces(vec3 local, vec3 halfSize) {
    vec3 n = abs(local) / halfSize;
    if (local.y > 0.0 && n.y > 0.985) return 1.0;
    if (n.z >= n.x) return local.z > 0.0 ? 0.8 : 0.5;
    return 0.42;
  }

  float lit(int i, vec3 home) {
    if (i <= 0) {
      float turn = 6.28318 / 5.0;
      float angle = floor((atan(home.z, home.x) - 1.5708) / turn + 0.5) * turn + 1.5708;
      vec2 local = home.xz - vec2(cos(angle), sin(angle)) * 2.05;
      float face = local.y > 0.45 ? 0.82 : abs(local.x) > 0.45 ? 0.4 : 0.95;
      float shelf = fract((home.y + 0.02) / 0.33);
      return face * (0.74 + 0.36 * shelf);
    }
    if (i == 1) {
      if (aTee.y > 3.05) return faces(vec3(aTee.x - floor(aTee.x / 1.28 + 0.5) * 1.28, aTee.y - 3.45, aTee.z), vec3(0.57, 0.33, 0.45));
      return faces(vec3(aTee.x, aTee.y - 1.23, aTee.z), vec3(0.57, 1.77, 0.45)) * mix(0.55, 1.0, clamp(aTee.y / 3.0 + 0.2, 0.0, 1.0));
    }
    if (i == 2) return max(abs(aSheets.x) / 2.7, abs(aSheets.z) / 1.7) > 0.975 ? 0.95 : 0.6;
    if (i == 3) return clamp(0.62 + aTangle.z * 0.34, 0.2, 1.0);
    if (i == 4) {
      vec2 cell = vec2(floor(aBlock.x / 1.2 + 2.0) - 1.5, floor((aBlock.y - 0.35) / 1.05 + 0.5));
      return faces(vec3(aBlock.x - cell.x * 1.2, aBlock.y - 0.35 - cell.y * 1.05, aBlock.z), vec3(0.495, 0.42, 0.75));
    }
    return 0.85;
  }

  float ease(float t) { return t * t * (3.0 - 2.0 * t); }

  void main() {
    float order = fract(aRand * 7.13);

    float move = ease(clamp(uMove * 1.6 - aRand * 0.6, 0.0, 1.0));
    float moved = step(0.02, distance(aFrom, position));
    vec3 home = mix(aFrom, position, move);
    float air = sin(move * 3.14159) * moved;
    home.y += air * (0.7 + aRand * 1.3);

    int index = int(floor(uStage));
    float t = ease(clamp(fract(uStage) * 1.5 - order * 0.5, 0.0, 1.0));
    vec3 p = mix(shape(index, home), shape(index + 1, home), t);
    float flight = sin(t * 3.14159);
    float a = aRand * 6.28318;
    p += flight * vec3(cos(a), sin(a * 3.0), sin(a)) * (0.12 + order * 0.38);

    float atTee = 1.0 - clamp(abs(uStage - 1.0) * 2.0, 0.0, 1.0);
    float atSheets = 1.0 - clamp(abs(uStage - 2.0) * 2.0, 0.0, 1.0);
    float atDisc = clamp((uStage - 4.4) * 2.0, 0.0, 1.0);

    float tone = mix(lit(index, home), lit(index + 1, home), t) * (0.84 + 0.16 * fract(aRand * 91.7));
    float hot = max(air, 0.0);

    float inBar = step(3.05, aTee.y);
    float part = inBar * (floor(aTee.x / 1.28 + 0.5) + 2.0) + (1.0 - inBar) * 5.0;
    float focus = step(0.0, uFocus) * (1.0 - step(0.5, abs(part - uFocus)));
    hot = max(hot, focus * atTee);
    p.z += focus * atTee * 0.35;

    float year = floor((aSheets.y - 1.4) / 0.32 + 5.0);
    float at = (9.0 - year + aSheets.x / 5.4 + 0.5) / 10.0;
    float band = 1.0 - smoothstep(0.0, 0.006, abs(at - uScan));
    float read = step(at, uScan);
    tone *= mix(1.0, mix(1.0, 0.38, read), atSheets);
    hot = max(hot, band * atSheets);
    float target = step(abs(aSheets.x - 1.3), 0.11) * step(abs(aSheets.z - 0.9), 0.11);
    hot = max(hot, target * uHit * atSheets);
    p.y += target * uHit * atSheets * 0.12;

    tone *= mix(1.0, mix(0.13, 1.0, step(aRank, uLit)), atDisc);
    float edge = (1.0 - smoothstep(0.0, 0.03, abs(aRank - uLit))) * step(aRank, uLit);
    hot = max(hot, edge * atDisc * step(uLit, 0.985));

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    float fog = smoothstep(-2.5, 6.0, -view.z - uDistance) * 0.7;
    vColor = mix(mix(uGround, uInk, tone * (1.0 - fog)), uSignal, clamp(hot, 0.0, 1.0));
    gl_Position = projectionMatrix * view;
    gl_PointSize = max(1.0, uPixels * (1.0 + hot * 0.5) / -view.z);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, 1.0); }
`;

// One camera per shape: position, then the point it looks at.
const SHOTS = [
  [[2.1, 5.9, 9.6], [0, 0.85, 0]],
  [[-4.6, 4.4, 13.2], [0, 1.6, 0]],
  [[5.4, 6.4, 11.6], [0, 1.3, 0]],
  [[0.6, 2.2, 12.6], [0, 1.4, 0]],
  [[-5.2, 4.9, 10.6], [0, 1.35, 0]],
  [[0, -0.6, 13.6], [0, 1.4, 0]],
].map((shot) => shot.map((v) => new Vector3(...v)));

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v) => Math.min(1, Math.max(0, v));

export function createStage(canvas, { calm, onFrame }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const small = Math.min(innerWidth, innerHeight) < 600;
  const total = small ? 60000 : 240000;
  const ranks = shapes.shuffledRanks(total);
  const random = shapes.mulberry(99);
  const alive = Array(shapes.NODES).fill(true);
  let home = shapes.towers(total, alive);

  const geometry = new BufferGeometry();
  const attribute = (name, data, size = 3) => geometry.setAttribute(name, new BufferAttribute(data, size));
  attribute('position', home.slice());
  attribute('aFrom', home.slice());
  attribute('aTee', shapes.tee(total));
  attribute('aSheets', shapes.sheets(total));
  attribute('aTangle', shapes.tangle(total));
  attribute('aBlock', shapes.block(total));
  attribute('aDisc', shapes.disc(total, ranks));
  const rand = Float32Array.from({ length: total }, random);
  attribute('aRand', rand, 1);
  attribute('aRank', ranks, 1);

  const uniforms = Object.fromEntries(
    Object.entries({ uStage: 0, uMove: 1, uScan: -1, uHit: 0, uLit: 1, uPixels: 1, uFocus: -1, uDistance: 10 }).map(
      ([k, value]) => [k, { value }],
    ),
  );
  Object.assign(uniforms, {
    uInk: { value: new Color() },
    uGround: { value: new Color() },
    uSignal: { value: new Color() },
  });

  const points = new Points(geometry, new ShaderMaterial({ vertexShader, fragmentShader, uniforms }));
  points.frustumCulled = false;
  const scene = new Scene().add(points);
  const camera = new PerspectiveCamera(33, 1, 0.1, 60);

  const state = { goal: 0, stage: 0, moveStart: -10, scanStart: null, lit: 1, pointer: [0, 0], lean: [0, 0] };
  let count = total;
  let ratio = Math.min(devicePixelRatio, 2);
  let dirty = true;
  let shown = true;
  let last = 0;
  let slow = 0;
  let measured = 0;
  const eye = new Vector3();
  const aim = new Vector3();
  const probe = new Vector3();
  const ray = new Raycaster();
  const box = new Box3();
  const tops = Array(shapes.NODES).fill(0);
  const heights = [...tops];

  function measure() {
    tops.fill(0);
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [home[i * 3], home[i * 3 + 1], home[i * 3 + 2]];
      const n = (Math.round((Math.atan2(z, x) - Math.PI / 2) / ((Math.PI * 2) / shapes.NODES)) + 5) % 5;
      if (y > tops[n]) tops[n] = y;
    }
  }
  measure();
  heights.splice(0, 5, ...tops);

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const wide = width > 960;
    camera.fov = wide ? 33 : 33 * Math.max(1.25, Math.min(2.1, (height / width) * 1.02));
    if (wide) camera.setViewOffset(width, height, -width * 0.215, 0, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.22, width, height);
    camera.updateProjectionMatrix();
    const focal = (height * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    uniforms.uPixels.value = focal * 0.029 * Math.cbrt(240000 / count);
    dirty = true;
  }

  function theme() {
    const css = getComputedStyle(document.documentElement);
    for (const [name, key] of [['--ink', 'uInk'], ['--ground', 'uGround'], ['--signal', 'uSignal']]) {
      uniforms[key].value.setStyle(css.getPropertyValue(name).trim());
    }
    renderer.setClearColor(uniforms.uGround.value);
    dirty = true;
  }

  // The first rows fill the lowest slots, so the towers are restacked to keep their height.
  function thin() {
    count /= 2;
    home = shapes.towers(count, alive);
    measure();
    for (const name of ['aFrom', 'position']) {
      geometry.attributes[name].array.set(home);
      geometry.attributes[name].needsUpdate = true;
    }
    geometry.setDrawRange(0, count);
  }

  // Slow machines get fewer pixels first, then fewer points. Points are in random order, so it thins evenly.
  function adapt(ms) {
    if (ms > 200 || measured > 400) return;
    measured++;
    slow = slow * 0.92 + ms * 0.08;
    if (measured < 40 || slow < 27) return;
    if (ratio > 1) ratio = 1;
    else if (count > 60000) thin();
    else return;
    measured = 0;
    slow = 0;
    resize();
  }

  function moveValue(now) {
    return calm ? 1 : clamp((now - state.moveStart) / MOVE_SECONDS);
  }

  function toggle(node) {
    if (alive[node] && alive.filter(Boolean).length === 1) return false;
    const now = performance.now() / 1000;
    const m = moveValue(now);
    const from = geometry.attributes.aFrom.array;
    const to = geometry.attributes.position.array;
    for (let i = 0; i < total; i++) {
      const t = smooth(clamp(m * 1.6 - rand[i] * 0.6));
      for (let k = i * 3; k < i * 3 + 3; k++) from[k] += (to[k] - from[k]) * t;
    }
    alive[node] = !alive[node];
    home = shapes.towers(count, alive);
    measure();
    to.set(home);
    geometry.attributes.aFrom.needsUpdate = true;
    geometry.attributes.position.needsUpdate = true;
    state.moveStart = now;
    dirty = true;
    return true;
  }

  // Which node is under this point on screen, or -1.
  function pick(x, y) {
    if (state.stage > 0.3) return -1;
    const at = new Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2);
    ray.setFromCamera(at, camera);
    let found = -1;
    let nearest = Infinity;
    alive.forEach((up, n) => {
      if (!up) return;
      const [cx, cz] = shapes.nodeCenter(n);
      const half = shapes.NODE_WIDTH / 2;
      box.min.set(cx - half, 0, cz - half);
      box.max.set(cx + half, tops[n], cz + half);
      const hit = ray.ray.intersectBox(box, probe);
      const distance = hit ? hit.distanceTo(camera.position) : Infinity;
      if (distance < nearest) [nearest, found] = [distance, n];
    });
    return found;
  }

  // Screen position just above each node, for its HTML button.
  function labels() {
    return alive.map((_, n) => {
      const [x, z] = shapes.nodeCenter(n);
      heights[n] += (tops[n] - heights[n]) * (calm ? 1 : 0.07);
      probe.set(x, heights[n] + 0.12, z).project(camera);
      return { x: (probe.x * 0.5 + 0.5) * canvas.clientWidth, y: (0.5 - probe.y * 0.5) * canvas.clientHeight };
    });
  }

  function frame(time) {
    requestAnimationFrame(frame);
    const now = time / 1000;
    const dt = Math.min(0.1, now - last);
    const gap = time - last * 1000;
    last = now;
    if (!shown) return;

    const goal = calm ? Math.round(state.goal) : state.goal;
    const before = state.stage;
    state.stage += (goal - state.stage) * (calm ? 1 : 1 - Math.exp(-dt * 9));
    if (Math.abs(goal - state.stage) < 0.0005) state.stage = goal;

    const lean = state.lean.map((v, i) => v + (state.pointer[i] - v) * (calm ? 0 : 1 - Math.exp(-dt * 4)));
    const leaning = Math.abs(lean[0] - state.lean[0]) + Math.abs(lean[1] - state.lean[1]) > 0.0004;
    state.lean = lean;

    const move = moveValue(now);
    const elapsed = state.scanStart === null ? null : now - state.scanStart;
    const scanning = elapsed !== null && elapsed < SCAN_SECONDS && Math.abs(state.stage - 2) < 0.9;
    onFrame({ elapsed });
    const busy = dirty || before !== state.stage || leaning || scanning || move !== uniforms.uMove.value;
    if (!busy) return;
    dirty = false;

    uniforms.uStage.value = Math.min(state.stage, 4.9999);
    uniforms.uMove.value = move;
    uniforms.uLit.value = state.lit;
    uniforms.uScan.value = elapsed === null ? -1 : Math.min(1, elapsed / SCAN_SECONDS);
    uniforms.uHit.value = elapsed === null ? 0 : smooth(clamp((elapsed - 1.2) / 0.3));

    const i = Math.min(SHOTS.length - 2, Math.floor(state.stage));
    const t = smooth(clamp(state.stage - i));
    eye.lerpVectors(SHOTS[i][0], SHOTS[i + 1][0], t);
    aim.lerpVectors(SHOTS[i][1], SHOTS[i + 1][1], t);
    eye.x += state.lean[0] * 0.9;
    eye.y -= state.lean[1] * 0.5;
    camera.position.copy(eye);
    camera.lookAt(aim);
    uniforms.uDistance.value = eye.distanceTo(aim);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    adapt(gap);
  }

  theme();
  resize();
  new ResizeObserver(resize).observe(canvas);
  requestAnimationFrame(frame);

  return {
    alive,
    toggle,
    theme,
    labels,
    pick,
    rowsPerPoint: () => 24e6 / count,
    pointCount: () => count,
    setStage: (v) => (state.goal = v),
    setLit(v) {
      if (v !== state.lit) dirty = true;
      state.lit = v;
    },
    setFocus(v) {
      uniforms.uFocus.value = v;
      dirty = true;
    },
    setPointer: (x, y) => (state.pointer = [x, y]),
    setShown(v) {
      shown = v;
      dirty = true;
    },
    race() {
      state.scanStart = performance.now() / 1000;
      dirty = true;
    },
    racing: () => state.scanStart !== null,
  };
}
