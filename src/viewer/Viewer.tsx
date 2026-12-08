// 3D preview. The scene is created once; new meshes replace old ones without
// touching the camera, so the view stays where the user left it.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PreviewPart } from '../geometry/protocol';
import { measure, snapHit, type MeasureResult, type Pick, type SnapMode } from './measure';

export type Layout = 'assembled' | 'exploded' | 'side';
export type Theme = 'light' | 'dark';

export interface MeasureState {
  a: Pick | null;
  b: Pick | null;
  result: MeasureResult | null;
}

export interface ViewerProps {
  parts: PreviewPart[] | null;
  /** hidden: names of extra parts switched off in the preview. */
  show: { base: boolean; lid: boolean; hidden: string[]; board: boolean };
  layout: Layout;
  theme: Theme;
  /** Increment to reset the camera. */
  resetToken: number;
  /** Total height of the box, used for the exploded offset. */
  height: number;
  measuring: boolean;
  /** Show Front/Back/Left/Right/Top/Bottom labels around the box. */
  showFaces: boolean;
  /** Outer box size, used to place the face labels. */
  boxSize: { L: number; W: number; H: number } | null;
  snap: SnapMode;
  /** Increment to clear the current measurement. */
  clearToken: number;
  onMeasure: (m: MeasureState) => void;
  /** Formats a length in mm for the on-screen measurement label. */
  formatLength: (mm: number) => string;
}

const THEMES = {
  light: { bg: 0xf1f3f6, grid1: 0xc5cbd5, grid2: 0xdde1e7, edge: 0x2c3a4f, edgeOpacity: 0.35, gimbalBg: 'rgba(255,255,255,0.7)', gimbalText: '#fff' },
  dark: { bg: 0x000000, grid1: 0x3a3a3a, grid2: 0x1c1c1c, edge: 0xe6edf7, edgeOpacity: 0.22, gimbalBg: 'rgba(20,20,20,0.75)', gimbalText: '#000' },
};

const AXIS_COLORS = { x: '#e5484d', y: '#30a46c', z: '#3e7bfa' };
const SNAP_COLORS: Record<SnapMode, number> = { vertex: 0xff8a00, face: 0x00b3c7, center: 0xd61fd6 };
const LINE_COLOR = 0xa04bff;
/** Marker dots are drawn at a fixed size on screen, in pixels (radius). */
const DOT_PX = 4;

function dot(color: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
  m.renderOrder = 22;
  m.userData.dot = true;
  return m;
}

/** Translucent overlay on a picked face. */
function faceHighlight(tris: Float32Array, color: number, opacity: number): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(tris, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  m.renderOrder = 19;
  return m;
}

/** Outline of the circle a centre was fitted to. */
function circleLine(center: THREE.Vector3, axis: THREE.Vector3, radius: number, color: number): THREE.LineLoop {
  const u = Math.abs(axis.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  u.sub(axis.clone().multiplyScalar(u.dot(axis))).normalize();
  const v = axis.clone().cross(u);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    pts.push(center.clone().addScaledVector(u, Math.cos(a) * radius).addScaledVector(v, Math.sin(a) * radius));
  }
  const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
  l.renderOrder = 21;
  return l;
}

/** Everything that shows one pick: a dot, a face overlay or a circle outline. */
function pickVisual(p: Pick, hover: boolean): THREE.Group {
  const g = new THREE.Group();
  const color = SNAP_COLORS[p.kind];
  if (p.kind === 'face' && p.face) {
    g.add(faceHighlight(p.face, color, hover ? 0.3 : 0.5));
    return g;
  }
  const d = dot(color);
  d.position.copy(p.point);
  g.add(d);
  if (p.kind === 'center') {
    if (p.radius && p.axis) g.add(circleLine(p.point, p.axis, p.radius, color));
    else if (p.face) g.add(faceHighlight(p.face, color, hover ? 0.2 : 0.3));
  }
  return g;
}

interface SceneRefs {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  group: THREE.Group;
  grid: THREE.GridHelper;
  axes: THREE.Group;
  faces: THREE.Group;
  marks: THREE.Group;
  hover: THREE.Group;
  hoverKey: string | null;
  meshes: Map<string, THREE.Group>;
  fitted: boolean;
  modelSize: number;
}

function disposeObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else if (mat) {
      mat.map?.dispose();
      mat.dispose();
    }
  });
}

function visibleBox(r: SceneRefs): THREE.Box3 {
  const box = new THREE.Box3();
  r.group.children.forEach((c) => {
    if (c.visible) box.expandByObject(c);
  });
  if (box.isEmpty()) box.set(new THREE.Vector3(-40, -30, 0), new THREE.Vector3(40, 30, 30));
  return box;
}

function fitCamera(r: SceneRefs) {
  const sphere = visibleBox(r).getBoundingSphere(new THREE.Sphere());
  // Fit to whichever field of view is narrower (horizontal on tall viewports).
  const vHalf = (r.camera.fov * Math.PI) / 360;
  const hHalf = Math.atan(Math.tan(vHalf) * r.camera.aspect);
  const dist = (sphere.radius / Math.sin(Math.min(vHalf, hHalf))) * 1.05;
  const dir = new THREE.Vector3(0.9, -1.5, 1.1).normalize();
  r.camera.position.copy(sphere.center).addScaledVector(dir, dist);
  r.camera.near = Math.max(0.1, dist / 100);
  r.camera.far = dist * 50;
  r.camera.updateProjectionMatrix();
  r.controls.target.copy(sphere.center);
  r.controls.update();
}

/** Look at the target from along an axis, keeping the current distance. */
function viewFrom(r: SceneRefs, dir: THREE.Vector3) {
  const dist = r.camera.position.distanceTo(r.controls.target);
  const d = dir.clone();
  if (Math.abs(d.z) > 0.99) d.y -= 0.001; // avoid looking exactly along "up"
  r.camera.position.copy(r.controls.target).addScaledVector(d.normalize(), dist);
  r.controls.update();
}

const GRID_MIN = 400;

function makeGrid(theme: Theme, size = GRID_MIN): THREE.GridHelper {
  const t = THEMES[theme];
  // 10 mm squares, coarser on very large grids so the line count stays reasonable.
  const cell = [10, 20, 50, 100, 200].find((c) => size / c <= 200) ?? 500;
  const grid = new THREE.GridHelper(size, Math.round(size / cell), t.grid1, t.grid2);
  grid.rotation.x = Math.PI / 2;
  (grid.material as THREE.Material).depthWrite = false;
  grid.userData.size = size;
  return grid;
}

/** Grow (or shrink) the ground grid so it always extends past every part, wherever it is placed. */
function fitGrid(r: SceneRefs, theme: Theme) {
  const box = new THREE.Box3();
  r.group.children.forEach((c) => box.expandByObject(c));
  const reach = box.isEmpty() ? 0 : Math.max(Math.abs(box.min.x), box.max.x, Math.abs(box.min.y), box.max.y);
  // Leave a margin of at least 60 mm and round up to 100 mm steps so small edits don't resize it.
  const size = Math.max(GRID_MIN, Math.ceil(((reach + 60) * 2) / 100) * 100);
  if (r.grid.userData.size === size) return;
  r.scene.remove(r.grid);
  disposeObject(r.grid);
  r.grid = makeGrid(theme, size);
  r.scene.add(r.grid);
}

/** On-screen height of face labels (fraction of the view); constant whatever the zoom. */
const LABEL_SCREEN_HEIGHT = 0.019;

/** A rounded text tag that always faces the camera and keeps the same size on screen. */
function labelSprite(text: string): THREE.Sprite {
  const px = 48;
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = `600 ${px}px system-ui, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + px;
  c.width = w;
  c.height = px * 1.6;
  g.fillStyle = 'rgba(47, 111, 222, 0.92)';
  const r = c.height / 2;
  g.beginPath();
  g.roundRect(0, 0, w, c.height, r);
  g.fill();
  g.font = `600 ${px}px system-ui, sans-serif`;
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, sizeAttenuation: false }));
  s.scale.set((LABEL_SCREEN_HEIGHT * w) / c.height, LABEL_SCREEN_HEIGHT, 1);
  s.renderOrder = 5;
  return s;
}

/** Labels just outside each face of the box, named as in the settings (Lid = top). */
function buildFaceLabels(group: THREE.Group, size: { L: number; W: number; H: number }, lidLift: number) {
  group.children.slice().forEach((c) => {
    group.remove(c);
    disposeObject(c);
  });
  const { L, W, H } = size;
  const big = Math.max(L, W, H);
  // Distance of each label from its face (labels themselves are a fixed screen size).
  const off = Math.max(4, big * 0.08);
  const items: [string, number, number, number][] = [
    ['Front', 0, -W / 2 - off, H / 2],
    ['Back', 0, W / 2 + off, H / 2],
    ['Left', -L / 2 - off, 0, H / 2],
    ['Right', L / 2 + off, 0, H / 2],
    ['Top', 0, 0, H + off + lidLift],
    ['Bottom', 0, 0, -off],
  ];
  for (const [text, x, y, z] of items) {
    const s = labelSprite(text);
    s.position.set(x, y, z);
    group.add(s);
  }
}

function textSprite(text: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.beginPath();
  g.arc(32, 32, 28, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 36px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  return s;
}

/** X and Y axis lines with labels on the ground plane, sized to the model. */
function buildPlaneAxes(axes: THREE.Group, len: number) {
  axes.children.slice().forEach((c) => {
    axes.remove(c);
    disposeObject(c);
  });
  const line = (to: THREE.Vector3, color: string, opacity: number) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.02), to]);
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    return new THREE.Line(g, m);
  };
  axes.add(line(new THREE.Vector3(len, 0, 0.02), AXIS_COLORS.x, 0.9));
  axes.add(line(new THREE.Vector3(-len, 0, 0.02), AXIS_COLORS.x, 0.3));
  axes.add(line(new THREE.Vector3(0, len, 0.02), AXIS_COLORS.y, 0.9));
  axes.add(line(new THREE.Vector3(0, -len, 0.02), AXIS_COLORS.y, 0.3));
  const size = Math.max(4, len * 0.07);
  const sx = textSprite('X', AXIS_COLORS.x);
  sx.position.set(len + size * 0.7, 0, 0.02);
  sx.scale.setScalar(size);
  const sy = textSprite('Y', AXIS_COLORS.y);
  sy.position.set(0, len + size * 0.7, 0.02);
  sy.scale.setScalar(size);
  axes.add(sx, sy);
}

export function Viewer(props: ViewerProps) {
  const { parts, show, layout, theme, resetToken, height, measuring, snap, clearToken, onMeasure, showFaces, boxSize } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const gimbalRef = useRef<HTMLCanvasElement>(null);
  const refs = useRef<SceneRefs | null>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  /** The measured line (its length is shown at its midpoint). */
  const line = useRef<{ from: THREE.Vector3; to: THREE.Vector3 } | null>(null);
  const live = useRef({ measuring, snap, onMeasure, theme, formatLength: props.formatLength });
  live.current = { measuring, snap, onMeasure, theme, formatLength: props.formatLength };
  const picks = useRef<{ a: Pick | null; b: Pick | null }>({ a: null, b: null });

  // Create the scene once.
  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(THEMES[live.current.theme].bg);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.screenSpacePanning = true;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a93a3, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(60, -80, 120);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.6);
    fill.position.set(-80, 60, 40);
    scene.add(fill);

    const grid = makeGrid(live.current.theme);
    scene.add(grid);
    const faces = new THREE.Group();
    faces.visible = false;
    scene.add(faces);
    const axes = new THREE.Group();
    buildPlaneAxes(axes, 60);
    scene.add(axes);
    const group = new THREE.Group();
    scene.add(group);
    const marks = new THREE.Group();
    marks.renderOrder = 20;
    scene.add(marks);
    const hover = new THREE.Group();
    scene.add(hover);

    const r: SceneRefs = { renderer, scene, camera, controls, group, grid, axes, faces, marks, hover, hoverKey: null, meshes: new Map(), fitted: false, modelSize: 80 };
    refs.current = r;

    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // ---- Measure tool: hover snapping and click-to-pick.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pickAt = (ev: PointerEvent): Pick | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const targets: THREE.Mesh[] = [];
      r.meshes.forEach((g) => {
        if (g.visible && g.userData.role !== 'ghost') targets.push(g.children[0] as THREE.Mesh);
      });
      const hit = raycaster.intersectObjects(targets, false)[0];
      if (!hit) return null;
      return snapHit(hit.object as THREE.Mesh, hit, live.current.snap);
    };
    let down: { x: number; y: number } | null = null;
    let raf = 0;
    let pending: PointerEvent | null = null;
    let lastMove: PointerEvent | null = null;
    let lastSnap = live.current.snap;
    const onMove = (ev: PointerEvent) => {
      lastMove = ev;
      if (!live.current.measuring) return;
      pending = ev;
    };
    const onDown = (ev: PointerEvent) => {
      down = { x: ev.clientX, y: ev.clientY };
    };
    const onUp = (ev: PointerEvent) => {
      if (!live.current.measuring || !down || ev.button !== 0) return;
      const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
      down = null;
      if (moved > 5) return;
      const p = pickAt(ev);
      if (!p) return;
      const cur = picks.current;
      if (!cur.a || cur.b) picks.current = { a: p, b: null };
      else picks.current = { a: cur.a, b: p };
      const { a, b } = picks.current;
      const result = a && b ? measure(a, b) : null;
      drawMarks(r, picks.current, result);
      line.current = result ? { from: result.from.clone(), to: result.to.clone() } : null;
      live.current.onMeasure({ a, b, result });
    };
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    // ---- Gimbal: shows X/Y/Z; click an axis to look along it.
    const gimbal = gimbalRef.current!;
    const gctx = gimbal.getContext('2d')!;
    const gsize = 104;
    const dpr = Math.min(window.devicePixelRatio, 2);
    gimbal.width = gimbal.height = gsize * dpr;
    let gTargets: { x: number; y: number; dir: THREE.Vector3 }[] = [];
    const drawGimbal = () => {
      const t = THEMES[live.current.theme];
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.clearRect(0, 0, gsize, gsize);
      gctx.fillStyle = t.gimbalBg;
      gctx.beginPath();
      gctx.arc(gsize / 2, gsize / 2, gsize / 2 - 2, 0, Math.PI * 2);
      gctx.fill();
      const q = camera.quaternion.clone().invert();
      const c = gsize / 2;
      const R = 34;
      const items: { x: number; y: number; z: number; label: string; color: string; pos: boolean; dir: THREE.Vector3 }[] = [];
      (['x', 'y', 'z'] as const).forEach((a) => {
        for (const sgn of [1, -1]) {
          const dir = new THREE.Vector3(a === 'x' ? sgn : 0, a === 'y' ? sgn : 0, a === 'z' ? sgn : 0);
          const v = dir.clone().applyQuaternion(q);
          items.push({ x: c + v.x * R, y: c - v.y * R, z: v.z, label: a.toUpperCase(), color: AXIS_COLORS[a], pos: sgn > 0, dir });
        }
      });
      items.sort((p, q2) => p.z - q2.z);
      gTargets = items.map((i) => ({ x: i.x, y: i.y, dir: i.dir }));
      for (const it of items) {
        if (it.pos) {
          gctx.strokeStyle = it.color;
          gctx.lineWidth = 2.5;
          gctx.beginPath();
          gctx.moveTo(c, c);
          gctx.lineTo(it.x, it.y);
          gctx.stroke();
          gctx.fillStyle = it.color;
          gctx.beginPath();
          gctx.arc(it.x, it.y, 9, 0, Math.PI * 2);
          gctx.fill();
          gctx.fillStyle = '#fff';
          gctx.font = 'bold 11px system-ui, sans-serif';
          gctx.textAlign = 'center';
          gctx.textBaseline = 'middle';
          gctx.fillText(it.label, it.x, it.y + 0.5);
        } else {
          gctx.fillStyle = it.color;
          gctx.globalAlpha = 0.45;
          gctx.beginPath();
          gctx.arc(it.x, it.y, 6, 0, Math.PI * 2);
          gctx.fill();
          gctx.globalAlpha = 1;
        }
      }
    };
    const onGimbalClick = (ev: MouseEvent) => {
      const rect = gimbal.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      let best: (typeof gTargets)[number] | null = null;
      let bestD = 12;
      for (const t of gTargets) {
        const d = Math.hypot(t.x - x, t.y - y);
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      if (best) viewFrom(r, best.dir);
    };
    gimbal.addEventListener('click', onGimbalClick);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      controls.update();
      if (live.current.snap !== lastSnap) {
        // Snap mode changed: re-snap under the cursor.
        lastSnap = live.current.snap;
        pending = lastMove;
      }
      if (pending && live.current.measuring) {
        const p = pickAt(pending);
        pending = null;
        // Rebuild the hover visual only when the snapped feature changes.
        const key = p ? `${p.kind}:${p.key ?? ''}:${p.kind === 'face' ? '' : p.point.toArray().join(',')}` : null;
        if (key !== r.hoverKey) {
          r.hoverKey = key;
          clearGroup(hover);
          if (p) hover.add(pickVisual(p, true));
        }
      }
      if (!live.current.measuring && hover.children.length) {
        clearGroup(hover);
        r.hoverKey = null;
      }
      // Keep marker dots the same size on screen whatever the zoom.
      const perPx = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, renderer.domElement.clientHeight);
      const sizeDots = (o: THREE.Object3D) => {
        if (o.userData.dot) o.scale.setScalar(camera.position.distanceTo(o.getWorldPosition(tmpV)) * perPx * DOT_PX);
      };
      hover.traverse(sizeDots);
      marks.traverse(sizeDots);
      renderer.render(scene, camera);
      // Length of the measured line, shown at its midpoint.
      const label = labelRef.current;
      if (label) {
        const ln = live.current.measuring ? line.current : null;
        const mid = ln ? ln.from.clone().add(ln.to).multiplyScalar(0.5).project(camera) : null;
        if (ln && mid && mid.z < 1) {
          const text = live.current.formatLength(ln.from.distanceTo(ln.to));
          if (label.textContent !== text) label.textContent = text;
          const w = renderer.domElement.clientWidth;
          const h = renderer.domElement.clientHeight;
          label.style.transform = `translate(${((mid.x + 1) / 2) * w}px, ${((1 - mid.y) / 2) * h}px) translate(-50%, -50%)`;
          label.style.display = 'block';
        } else label.style.display = 'none';
      }
      drawGimbal();
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      gimbal.removeEventListener('click', onGimbalClick);
      r.meshes.forEach(disposeObject);
      disposeObject(axes);
      disposeObject(marks);
      renderer.dispose();
      host.removeChild(renderer.domElement);
      refs.current = null;
    };
  }, []);

  // Replace meshes when new geometry arrives.
  useEffect(() => {
    const r = refs.current;
    if (!r || !parts) return;
    r.meshes.forEach((o) => {
      r.group.remove(o);
      disposeObject(o);
    });
    r.meshes.clear();
    const t = THEMES[theme];
    for (const p of parts) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(p.positions, 3));
      geom.setIndex(new THREE.BufferAttribute(p.indices, 1));
      geom.computeVertexNormals();
      geom.computeBoundingBox();
      const ghost = p.role === 'ghost';
      const mat = new THREE.MeshStandardMaterial({
        color: p.color,
        flatShading: ghost,
        roughness: 0.75,
        metalness: 0.0,
        transparent: ghost,
        opacity: ghost ? 0.55 : 1,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
      // Children: [0] the indexed mesh (used for picking and sizes), [1] the shaded
      // mesh, [2] the edge lines. Curved surfaces are shaded smooth (normals are
      // shared across facets meeting at under 25°); sharp edges stay crisp.
      const obj = new THREE.Group();
      if (ghost) obj.add(new THREE.Mesh(geom, mat));
      else {
        obj.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ visible: false })));
        obj.add(new THREE.Mesh(toCreasedNormals(geom, (25 * Math.PI) / 180), mat));
        obj.add(
          new THREE.LineSegments(
            new THREE.EdgesGeometry(geom, 28),
            new THREE.LineBasicMaterial({ color: t.edge, transparent: true, opacity: t.edgeOpacity }),
          ),
        );
      }
      obj.userData = { role: p.role, place: p.place };
      r.group.add(obj);
      r.meshes.set(p.name, obj);
    }
    // Size the plane axes and measure markers to the model.
    const base = r.meshes.get('base');
    const bb = base ? (base.children[0] as THREE.Mesh).geometry.boundingBox! : null;
    if (bb) {
      r.modelSize = bb.getSize(new THREE.Vector3()).length();
      buildPlaneAxes(r.axes, Math.max(Math.abs(bb.min.x), bb.max.x, Math.abs(bb.min.y), bb.max.y) + 15);
    }
    applyLayout(r, show, layout, height);
    fitGrid(r, live.current.theme);
    clearPicks();
    if (!r.fitted) {
      fitCamera(r);
      r.fitted = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts]);

  useEffect(() => {
    if (refs.current) {
      applyLayout(refs.current, show, layout, height);
      fitGrid(refs.current, live.current.theme);
    }
  }, [show, layout, height]);

  // Refit when the layout changes, since the side-by-side view is wider.
  const firstLayout = useRef(true);
  useEffect(() => {
    if (firstLayout.current) {
      firstLayout.current = false;
      return;
    }
    if (refs.current) fitCamera(refs.current);
    clearPicks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  useEffect(() => {
    if (refs.current && resetToken > 0) fitCamera(refs.current);
  }, [resetToken]);

  // Face labels: rebuilt when the box size changes.
  const sizeKey = boxSize ? `${boxSize.L},${boxSize.W},${boxSize.H}` : '';
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    // The top label rides above the lid when it is lifted (exploded view).
    const lift = layout === 'exploded' ? Math.max(15, height * 0.6) : 0;
    if (boxSize && showFaces) buildFaceLabels(r.faces, boxSize, lift);
    r.faces.visible = showFaces && !!boxSize;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showFaces, sizeKey, layout, height]);

  // Theme colours.
  useEffect(() => {
    const r = refs.current;
    if (!r) return;
    const t = THEMES[theme];
    r.renderer.setClearColor(t.bg);
    r.scene.remove(r.grid);
    disposeObject(r.grid);
    r.grid = makeGrid(theme, r.grid.userData.size);
    r.scene.add(r.grid);
    r.meshes.forEach((g) => {
      const lines = g.children[2] as THREE.LineSegments | undefined;
      if (lines) {
        const m = lines.material as THREE.LineBasicMaterial;
        m.color.setHex(t.edge);
        m.opacity = t.edgeOpacity;
      }
    });
  }, [theme]);

  const clearPicks = () => {
    line.current = null;
    picks.current = { a: null, b: null };
    if (refs.current) drawMarks(refs.current, picks.current, null);
    live.current.onMeasure({ a: null, b: null, result: null });
  };
  useEffect(() => {
    if (clearToken > 0) clearPicks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearToken]);
  useEffect(() => {
    if (!measuring) clearPicks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measuring]);

  return (
    <>
      <div className={`viewer-canvas${measuring ? ' measuring' : ''}`} ref={hostRef} />
      <canvas className="gimbal" ref={gimbalRef} title="Click an axis to look along it" />
      <div className="measure-label" ref={labelRef} aria-hidden />
    </>
  );
}

const tmpV = new THREE.Vector3();

function clearGroup(g: THREE.Object3D) {
  g.children.slice().forEach((c) => {
    g.remove(c);
    disposeObject(c);
  });
}

function drawMarks(r: SceneRefs, p: { a: Pick | null; b: Pick | null }, result: MeasureResult | null) {
  clearGroup(r.marks);
  for (const pick of [p.a, p.b]) if (pick) r.marks.add(pickVisual(pick, false));
  if (result) {
    const g = new THREE.BufferGeometry().setFromPoints([result.from, result.to]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: LINE_COLOR, depthTest: false, transparent: true }));
    l.renderOrder = 23;
    r.marks.add(l);
    // Small end dots on the measured line.
    for (const q of [result.from, result.to]) {
      const d = dot(LINE_COLOR);
      d.position.copy(q);
      r.marks.add(d);
    }
  }
}

/** Space between the hinge pin and the lid when the parts are shown apart. */
const PIN_GAP = 4;

function applyLayout(r: SceneRefs, show: ViewerProps['show'], layout: Layout, height: number) {
  const lift = layout === 'exploded' ? Math.max(15, height * 0.6) : 0;
  const base = r.meshes.get('base');
  const baseBox = base ? (base.children[0] as THREE.Mesh).geometry.boundingBox! : new THREE.Box3(new THREE.Vector3(-40, -30, 0), new THREE.Vector3(40, 30, 30));
  const lid = r.meshes.get('lid');
  const lidBox = lid ? (lid.children[0] as THREE.Mesh).geometry.boundingBox! : null;
  const gap = 12;
  r.meshes.forEach((o, name) => {
    const { role, place } = o.userData as { role: string; place: string | null };
    const withLid = role === 'lid' || place === 'lid' || place === 'pin';
    o.visible = role === 'base' ? show.base : role === 'lid' ? show.lid : role === 'ghost' ? show.board : !show.hidden.includes(name);
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    const pinBox = place === 'pin' ? (o.children[0] as THREE.Mesh).geometry.boundingBox! : null;
    if (layout === 'side') {
      if (pinBox && lidBox) {
        // Hinge pin lying on the bed just beyond the lid's hinge edge (the lid is flipped, so that edge faces -Y).
        const lidY = (baseBox.min.y + baseBox.max.y) / 2 + (lidBox.min.y + lidBox.max.y) / 2;
        const pinW = pinBox.max.y - pinBox.min.y;
        o.position.set(baseBox.max.x + gap - lidBox.min.x, lidY - lidBox.max.y - PIN_GAP - pinW - pinBox.min.y, -pinBox.min.z);
      } else if (withLid && lidBox) {
        // Lid upside down (as printed) to the right of the base.
        o.rotation.x = Math.PI;
        o.position.set(baseBox.max.x + gap - lidBox.min.x, (baseBox.min.y + baseBox.max.y) / 2 + (lidBox.min.y + lidBox.max.y) / 2, lidBox.max.z);
      } else if (place === 'between') {
        const gb = (o.children[0] as THREE.Mesh).geometry.boundingBox!;
        o.position.set(baseBox.min.x - gap - gb.max.x, 0, -gb.min.z);
      }
    } else if (pinBox && lidBox && layout === 'exploded') {
      // Lifted with the lid and pulled out past the hinge knuckles.
      o.position.set(0, lidBox.max.y + PIN_GAP - pinBox.min.y, lift);
    } else if (withLid) o.position.z = lift;
    else if (place === 'between') o.position.z = lift * 0.45;
  });
}
