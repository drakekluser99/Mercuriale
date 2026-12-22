import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  PCFShadowMap,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  Shape,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { INK_HEX, NO_DATA_FILL } from "@/lib/divergingColor";
import { placeLabels, project, type LabelBox } from "@/lib/italy3d";
import { polygonsOf, puntoInterno, type Poligoni } from "@/lib/puntoInterno.mjs";

/**
 * Il motore della mappa 3D: three.js nudo, senza React. Chi lo usa
 * (ItalyMap3D) gli dà forme, altezze e colori e riceve "sopra cosa sta il
 * mouse" e "cosa è stato cliccato". È in un file a parte perché three.js
 * pesa più di tutto il resto della pagina: si scarica solo quando la mappa
 * sta per entrare in vista.
 *
 * Il piano della mappa è XY (nord = +Y) e i prezzi salgono lungo Z.
 *
 * Si disegna solo quando qualcosa cambia (`invalidate`): una mappa ferma non
 * consuma batteria.
 */

export interface MapShape {
  id: string;
  geometry: Poligoni;
}

/** Come appare una forma: altezza 0–1 e colore CSS. */
export interface ShapeStyle {
  height: number;
  color: string;
}

export interface MapLabel {
  id: string;
  title: string;
  detail: string;
}

export type Layer = "province" | "comune";
export interface Target {
  layer: Layer;
  id: string;
}

export interface SceneCallbacks {
  onHover(target: Target | null): void;
  onPick(target: Target): void;
  /** Rotella senza Ctrl: la pagina scorre, ma si può suggerire come fare. */
  onPlainWheel(): void;
}

interface Item {
  id: string;
  mesh: Mesh<ExtrudeGeometry, MeshLambertMaterial[]>;
  outline: LineSegments<BufferGeometry, LineBasicMaterial>;
  anchor: [number, number];
  bounds: Box3;
  height: number;
  targetHeight: number;
  color: Color;
  targetColor: Color;
}

const BG_HEX = "#0e2127"; // system-bg
const OUTLINE = new Color(BG_HEX);
const HIGHLIGHT = new Color(INK_HEX);
const DIMMED = new Color(NO_DATA_FILL);

/** Altezza di scena del prezzo più alto, vista Italia. */
const NATIONAL_RELIEF = 6;
/** Zoccolo: anche il prezzo più basso resta una lastra che si vede e si clicca. */
const BASE_SHARE = 0.12;
const FLIGHT_MS = 950;
const DEFAULT_POLAR = MathUtils.degToRad(38);
const DEFAULT_AZIMUTH = MathUtils.degToRad(-12);
const FOV = 32;
/** Quanta parte del riquadro occupa la sagoma: il resto è aria per le etichette. */
const FRAME_FILL = 0.88;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function buildItem(shape: MapShape, layer: Layer): Item {
  const shapes: Shape[] = [];
  const line: number[] = [];
  for (const polygon of polygonsOf(shape.geometry)) {
    const rings = polygon.map((ring) => ring.map(([lon, lat]) => project(lon, lat)));
    // L'anello GeoJSON si chiude ripetendo il primo punto: a Shape non serve.
    const outer = new Shape(rings[0].slice(0, -1).map(([x, y]) => new Vector2(x, y)));
    outer.holes.push(...rings.slice(1).map((r) => new Path(r.slice(0, -1).map(([x, y]) => new Vector2(x, y)))));
    shapes.push(outer);
    for (const ring of rings) {
      for (let i = 0; i + 1 < ring.length; i++) line.push(...ring[i], 1, ...ring[i + 1], 1);
    }
  }
  // Spessore 1: l'altezza vera è `scale.z`, così animarla non ricrea nulla.
  const geometry = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false });
  const cap = new MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const side = new MeshLambertMaterial();
  const mesh = new Mesh(geometry, [cap, side]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { layer, id: shape.id } satisfies Target;

  const lineGeometry = new BufferGeometry();
  lineGeometry.setAttribute("position", new Float32BufferAttribute(line, 3));
  const outline = new LineSegments(lineGeometry, new LineBasicMaterial({ color: OUTLINE }));
  mesh.add(outline);

  const [lon, lat] = puntoInterno(shape.geometry);
  geometry.computeBoundingBox();
  const item: Item = {
    id: shape.id,
    mesh,
    outline,
    anchor: project(lon, lat),
    bounds: geometry.boundingBox!.clone(),
    height: 0.05,
    targetHeight: 0.05,
    color: DIMMED.clone(),
    targetColor: DIMMED.clone(),
  };
  paint(item);
  return item;
}

function paint(item: Item) {
  item.mesh.scale.z = item.height;
  const [cap, side] = item.mesh.material;
  cap.color.copy(item.color);
  side.color.copy(item.color).multiplyScalar(0.62);
}

function disposeItem(item: Item) {
  item.mesh.geometry.dispose();
  for (const m of item.mesh.material) m.dispose();
  item.outline.geometry.dispose();
  item.outline.material.dispose();
}

export class ItalyScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.5, 1200);
  private controls: OrbitControls;
  private sun = new DirectionalLight(0xffffff, 1);
  private provinces = new Map<string, Item>();
  private comuni = new Map<string, Item>();
  private provinceGroup = new Group();
  private comuneGroup = new Group();
  private regionLines: LineSegments<BufferGeometry, LineBasicMaterial> | null = null;
  private open: string | null = null;
  private relief = NATIONAL_RELIEF;

  private labelLayer: HTMLDivElement;
  private labels: MapLabel[] = [];
  private labelNodes = new Map<string, { node: HTMLDivElement; width: number; height: number }>();

  private hovered: Target | null = null;
  private selectedComune: string | null = null;
  private raycaster = new Raycaster();
  private pointer: { x: number; y: number } | null = null;
  private pointerDirty = false;
  private pressed: { x: number; y: number; t: number } | null = null;

  private frame = 0;
  private lastTime = 0;
  private settling = false;
  private flight: {
    start: number;
    fromTarget: Vector3;
    toTarget: Vector3;
    fromPos: Vector3;
    toPos: Vector3;
  } | null = null;

  private resizeObserver: ResizeObserver;
  private abort = new AbortController();
  private freeGestures = false;
  /** Vero finché chi guarda non ha mosso la mappa: solo allora un riquadro
   *  che cambia misura (schermo intero, telefono ruotato) la reinquadra. */
  private untouched = true;

  /** Lancia un errore se il browser non ha WebGL: chi chiama passa alla mappa piatta. */
  constructor(
    private container: HTMLElement,
    private callbacks: SceneCallbacks,
    private reducedMotion: boolean,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    const canvas = this.renderer.domElement;
    canvas.style.display = "block";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    this.labelLayer = document.createElement("div");
    this.labelLayer.className = "mappa3d-etichette";
    this.labelLayer.setAttribute("aria-hidden", "true");
    container.appendChild(this.labelLayer);

    // Le luci sono tarate perché una faccia superiore al sole abbia ESATTAMENTE
    // il colore della legenda: per il materiale di Lambert vale
    // colore × (ambiente + sole × cos θ) / π, e la somma deve fare π.
    const SUN_SHARE = 0.5;
    const direction = new Vector3(-0.55, -0.5, 1).normalize();
    this.sun.intensity = (Math.PI * SUN_SHARE) / direction.z;
    this.sun.position.copy(direction);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(new AmbientLight(0xffffff, Math.PI * (1 - SUN_SHARE)), this.sun, this.sun.target);

    const sea = new Mesh(new PlaneGeometry(600, 600), new ShadowMaterial({ opacity: 0.4 }));
    sea.receiveShadow = true;
    this.scene.add(sea, this.provinceGroup, this.comuneGroup, this.graticule());

    this.camera.up.set(0, 0, 1);
    // Prima di OrbitControls, che registra il suo ascoltatore sulla rotella:
    // il nostro (fase di cattura) deve poterlo fermare.
    canvas.addEventListener("wheel", this.onWheel, { capture: true, passive: true, signal: this.abort.signal });
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = !reducedMotion;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = MathUtils.degToRad(76);
    this.controls.zoomToCursor = true;
    // Mezzo giro ogni riquadro trascinato: col valore di serie basta un gesto
    // breve per trovarsi a guardare l'Italia da nord.
    this.controls.rotateSpeed = 0.5;
    this.controls.screenSpacePanning = false;
    this.controls.addEventListener("change", this.invalidate);
    this.controls.addEventListener("start", this.onGestureStart);
    this.setFreeGestures(false);

    const opts = { signal: this.abort.signal };
    canvas.addEventListener("pointermove", this.onPointerMove, opts);
    canvas.addEventListener("pointerleave", this.onPointerLeave, opts);
    canvas.addEventListener("pointerdown", this.onPointerDown, opts);
    canvas.addEventListener("pointerup", this.onPointerUp, opts);
    // Dopo una perdita del contesto (telefono che libera memoria) si ridisegna.
    canvas.addEventListener("webglcontextrestored", () => this.refreshShadows(), opts);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }

  // ─── Contenuto ────────────────────────────────────────────────────────

  setProvinces(shapes: MapShape[], regionBorders: number[][][]) {
    for (const shape of shapes) {
      const item = buildItem(shape, "province");
      this.provinces.set(shape.id, item);
      this.provinceGroup.add(item.mesh);
    }
    const points: number[] = [];
    for (const line of regionBorders) {
      const p = line.map(([lon, lat]) => project(lon, lat));
      for (let i = 0; i + 1 < p.length; i++) points.push(...p[i], 0, ...p[i + 1], 0);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    this.regionLines = new LineSegments(
      geometry,
      new LineBasicMaterial({ color: INK_HEX, transparent: true, opacity: 0.28, depthTest: false }),
    );
    // Sopra il rilievo, come i confini stampati su una carta trasparente.
    this.regionLines.position.z = NATIONAL_RELIEF * 0.55;
    this.scene.add(this.regionLines);
    this.frameCurrent(false);
    this.refreshShadows();
  }

  setProvinceStyles(styles: Map<string, ShapeStyle>) {
    this.provinceStyles = styles;
    this.applyProvinceTargets();
  }
  private provinceStyles = new Map<string, ShapeStyle>();

  /** Apre una provincia nei suoi comuni; le altre si abbassano e si spengono. */
  openProvince(id: string, shapes: MapShape[]) {
    const province = this.provinces.get(id);
    if (!province) return;
    this.clearComuni();
    if (this.open) this.provinces.get(this.open)!.mesh.visible = true;
    this.open = id;
    province.mesh.visible = false;

    const size = province.bounds.getSize(new Vector3());
    this.relief = Math.min(NATIONAL_RELIEF, Math.max(size.x, size.y) * 0.22);
    for (const shape of shapes) {
      const item = buildItem(shape, "comune");
      item.height = item.targetHeight = this.relief * BASE_SHARE;
      item.color.copy(province.color);
      paint(item);
      this.comuni.set(shape.id, item);
      this.comuneGroup.add(item.mesh);
    }
    if (this.regionLines) this.regionLines.visible = false;
    this.applyProvinceTargets();
    this.frameCurrent(true);
    this.refreshShadows();
  }

  setComuneStyles(styles: Map<string, ShapeStyle>) {
    for (const item of this.comuni.values()) {
      const style = styles.get(item.id);
      this.setTarget(item, style?.height ?? null, style?.color ?? NO_DATA_FILL);
    }
    this.settle();
  }

  closeProvince() {
    if (!this.open) return;
    this.provinces.get(this.open)!.mesh.visible = true;
    this.open = null;
    this.relief = NATIONAL_RELIEF;
    this.selectedComune = null;
    this.clearComuni();
    if (this.regionLines) this.regionLines.visible = true;
    this.applyProvinceTargets();
    this.frameCurrent(true);
    this.refreshShadows();
  }

  setSelectedComune(id: string | null) {
    this.selectedComune = id;
    this.refreshOutlines();
  }

  /** Evidenziazione comandata da fuori (es. il mouse su una riga dell'elenco). */
  setHighlight(target: Target | null) {
    this.hovered = target;
    this.refreshOutlines();
  }

  /** In ordine di importanza: quelle che non ci stanno saltano. */
  setLabels(labels: MapLabel[]) {
    this.labels = labels;
    this.labelLayer.replaceChildren();
    this.labelNodes.clear();
    this.invalidate();
  }

  // ─── Camera ───────────────────────────────────────────────────────────

  zoom(factor: number) {
    this.untouched = false;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const length = MathUtils.clamp(offset.length() / factor, this.controls.minDistance, this.controls.maxDistance);
    this.flyTo(this.controls.target.clone(), offset.setLength(length).add(this.controls.target), 350);
  }

  rotate(degrees: number) {
    this.untouched = false;
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new Vector3(0, 0, 1), MathUtils.degToRad(degrees));
    this.flyTo(this.controls.target.clone(), offset.add(this.controls.target), 350);
  }

  resetView() {
    this.frameCurrent(true);
  }

  /** A schermo intero non c'è una pagina da far scorrere: gesti liberi. */
  setFreeGestures(free: boolean) {
    this.freeGestures = free;
    // `pan-y`: un dito in verticale scorre la pagina, in orizzontale ruota la
    // mappa; due dita (che il browser non reclama) ingrandiscono e spostano.
    this.renderer.domElement.style.touchAction = free ? "none" : "pan-y";
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.abort.abort();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.clearComuni();
    for (const item of this.provinces.values()) disposeItem(item);
    this.scene.traverse((o) => {
      if (o instanceof LineSegments || o instanceof Mesh) {
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      }
    });
    this.sun.shadow.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }

  // ─── Interni: stile ───────────────────────────────────────────────────

  private graticule() {
    // Reticolo ogni 2 gradi: dà la misura del piano e il senso della rotazione.
    const points: number[] = [];
    const segment = (a: [number, number], b: [number, number]) => points.push(...a, 0, ...b, 0);
    for (let lon = 2; lon <= 24; lon += 2) segment(project(lon, 33), project(lon, 50));
    for (let lat = 34; lat <= 50; lat += 2) segment(project(2, lat), project(24, lat));
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return new LineSegments(geometry, new LineBasicMaterial({ color: NO_DATA_FILL, transparent: true, opacity: 0.55 }));
  }

  private setTarget(item: Item, height: number | null, color: string) {
    item.targetHeight = this.relief * (height === null ? BASE_SHARE * 0.5 : BASE_SHARE + (1 - BASE_SHARE) * height);
    item.targetColor.set(color);
  }

  private applyProvinceTargets() {
    for (const item of this.provinces.values()) {
      const style = this.provinceStyles.get(item.id);
      if (this.open && item.id !== this.open) {
        item.targetHeight = this.relief * BASE_SHARE * 0.4;
        // Spente ma riconoscibili: un quarto del loro colore sul fondo.
        item.targetColor.copy(DIMMED).lerp(new Color(style?.color ?? NO_DATA_FILL), 0.22);
      } else {
        this.setTarget(item, style?.height ?? null, style?.color ?? NO_DATA_FILL);
      }
    }
    this.settle();
  }

  private settle() {
    if (this.reducedMotion) {
      for (const item of this.allItems()) {
        item.height = item.targetHeight;
        item.color.copy(item.targetColor);
        paint(item);
      }
      this.renderer.shadowMap.needsUpdate = true;
    } else {
      this.settling = true;
    }
    this.invalidate();
  }

  private *allItems() {
    yield* this.provinces.values();
    yield* this.comuni.values();
  }

  private refreshOutlines() {
    for (const item of this.allItems()) {
      const { layer } = item.mesh.userData as Target;
      const on =
        (this.hovered?.layer === layer && this.hovered.id === item.id) ||
        (layer === "comune" && this.selectedComune === item.id);
      item.outline.material.color.copy(on ? HIGHLIGHT : OUTLINE);
      // Il contorno acceso si vede anche dietro un vicino più alto.
      item.outline.material.depthTest = !on;
      item.outline.renderOrder = on ? 2 : 0;
    }
    this.invalidate();
  }

  private clearComuni() {
    for (const item of this.comuni.values()) {
      this.comuneGroup.remove(item.mesh);
      disposeItem(item);
    }
    this.comuni.clear();
    if (this.hovered?.layer === "comune") this.hovered = null;
  }

  // ─── Interni: camera ──────────────────────────────────────────────────

  private frameCurrent(animated: boolean) {
    const open = this.open && this.provinces.get(this.open);
    this.frameItems(open ? [open] : [...this.provinces.values()], animated);
  }

  /** Inquadra la sagoma vera, non il rettangolo che la contiene: l'Italia è
   *  in diagonale, e il suo rettangolo è per metà mare. */
  private frameItems(items: Item[], animated: boolean) {
    const points: Vector3[] = [];
    for (const item of items) {
      const position = item.outline.geometry.getAttribute("position");
      const step = Math.max(2, Math.floor(position.count / 40));
      for (let i = 0; i < position.count; i += step) {
        points.push(new Vector3(position.getX(i), position.getY(i), 0));
        points.push(new Vector3(position.getX(i), position.getY(i), this.relief));
      }
    }
    const direction = new Vector3(
      Math.sin(DEFAULT_POLAR) * Math.sin(DEFAULT_AZIMUTH),
      -Math.sin(DEFAULT_POLAR) * Math.cos(DEFAULT_AZIMUTH),
      Math.cos(DEFAULT_POLAR),
    );
    const target = new Box3().setFromPoints(points).getCenter(new Vector3()).setZ(0);
    let distance = 200;
    const probe = this.camera.clone();
    const place = () => {
      probe.position.copy(target).addScaledVector(direction, distance);
      probe.lookAt(target);
      probe.updateMatrixWorld();
    };
    const ray = new Raycaster();
    // Ogni giro corregge distanza e centro in base a dove cadono i punti sullo
    // schermo; con la prospettiva l'errore si riduce in fretta.
    for (let i = 0; i < 12; i++) {
      place();
      const seen = new Box3().setFromPoints(points.map((p) => p.clone().project(probe)));
      const span = Math.max(seen.max.x - seen.min.x, seen.max.y - seen.min.y) / 2;
      const center = new Vector2((seen.max.x + seen.min.x) / 2, (seen.max.y + seen.min.y) / 2);
      ray.setFromCamera(center, probe);
      const ground = ray.ray.direction.z < 0 ? -ray.ray.origin.z / ray.ray.direction.z : 0;
      target.copy(ray.ray.at(ground, new Vector3())).setZ(0);
      distance = MathUtils.clamp(distance * (span / FRAME_FILL), 2, 330);
    }
    place();
    this.controls.minDistance = Math.min(6, distance * 0.2);
    this.controls.maxDistance = 330;
    this.flyTo(target, probe.position.clone(), animated ? FLIGHT_MS : 0);
    this.untouched = true;
  }

  private flyTo(target: Vector3, position: Vector3, ms: number) {
    if (this.reducedMotion || ms === 0) {
      this.flight = null;
      this.controls.target.copy(target);
      this.camera.position.copy(position);
      this.controls.update();
    } else {
      this.flight = {
        start: performance.now(),
        fromTarget: this.controls.target.clone(),
        toTarget: target,
        fromPos: this.camera.position.clone(),
        toPos: position,
      };
      this.flightMs = ms;
    }
    this.invalidate();
  }
  private flightMs = FLIGHT_MS;

  /** Le ombre coprono solo la zona guardata: più piccola è, più sono nitide. */
  private refreshShadows() {
    const box = new Box3();
    if (this.open) box.copy(this.provinces.get(this.open)!.bounds).expandByScalar(4);
    else for (const item of this.provinces.values()) box.union(item.bounds);
    const center = box.getCenter(new Vector3()).setZ(0);
    const radius = box.getSize(new Vector3()).length() / 2 + 2;
    const direction = this.sun.position.clone().sub(this.sun.target.position).normalize();
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(direction, radius * 2);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = 0.1;
    cam.far = radius * 4;
    cam.updateProjectionMatrix();
    this.sun.shadow.normalBias = radius * 0.0012;
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.provinces.size > 0 && this.untouched) this.frameCurrent(false);
    this.invalidate();
  }

  // ─── Interni: gesti ───────────────────────────────────────────────────

  private onWheel = (e: WheelEvent) => {
    // Il pizzico sul trackpad arriva come rotella con ctrlKey: funziona da sé.
    if (this.freeGestures || e.ctrlKey || e.metaKey) {
      this.flight = null;
      this.untouched = false;
      return;
    }
    e.stopImmediatePropagation();
    this.callbacks.onPlainWheel();
  };

  private onGestureStart = () => {
    this.flight = null;
    this.untouched = false;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    this.pointer = { x: e.offsetX, y: e.offsetY };
    this.pointerDirty = true;
    this.invalidate();
  };

  private onPointerLeave = () => {
    this.pointer = null;
    this.hover(null);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pressed = e.isPrimary && e.button === 0 ? { x: e.offsetX, y: e.offsetY, t: performance.now() } : null;
  };

  private onPointerUp = (e: PointerEvent) => {
    const p = this.pressed;
    this.pressed = null;
    // Un clic è breve e fermo; il resto è un trascinamento.
    if (!p || Math.hypot(e.offsetX - p.x, e.offsetY - p.y) > 6 || performance.now() - p.t > 600) return;
    const target = this.pick(e.offsetX, e.offsetY);
    if (target) this.callbacks.onPick(target);
  };

  private pick(x: number, y: number): Target | null {
    const { clientWidth: w, clientHeight: h } = this.container;
    this.raycaster.setFromCamera(new Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1), this.camera);
    const meshes = [...this.comuneGroup.children, ...this.provinceGroup.children.filter((o) => o.visible)];
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    return hit ? (hit.object.userData as Target) : null;
  }

  private hover(target: Target | null) {
    if (this.hovered?.id === target?.id && this.hovered?.layer === target?.layer) return;
    this.renderer.domElement.style.cursor = target ? "pointer" : "grab";
    this.setHighlight(target);
    this.callbacks.onHover(target);
  }

  // ─── Interni: disegno ─────────────────────────────────────────────────

  private invalidate = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    this.frame = 0;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.settling) {
      const k = 1 - Math.exp(-dt * 7);
      let moving = false;
      for (const item of this.allItems()) {
        const dh = item.targetHeight - item.height;
        const dc =
          Math.abs(item.targetColor.r - item.color.r) +
          Math.abs(item.targetColor.g - item.color.g) +
          Math.abs(item.targetColor.b - item.color.b);
        if (Math.abs(dh) < 0.004 && dc < 0.006) {
          item.height = item.targetHeight;
          item.color.copy(item.targetColor);
        } else {
          item.height += dh * k;
          item.color.lerp(item.targetColor, k);
          moving = true;
        }
        paint(item);
      }
      this.settling = moving;
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.flight) {
      const { start, fromPos, toPos, fromTarget, toTarget } = this.flight;
      const t = Math.min((now - start) / this.flightMs, 1);
      const k = easeInOut(Math.max(t, 0));
      this.camera.position.lerpVectors(fromPos, toPos, k);
      this.controls.target.lerpVectors(fromTarget, toTarget, k);
      if (t >= 1) this.flight = null;
    }
    // Con lo smorzamento `update` emette "change" finché la mappa scivola, e
    // ogni "change" chiede il fotogramma dopo.
    this.controls.update();

    if (this.pointerDirty && !this.flight && !this.pressed) {
      this.pointerDirty = false;
      if (this.pointer) this.hover(this.pick(this.pointer.x, this.pointer.y));
    }

    this.renderer.render(this.scene, this.camera);
    this.drawLabels();
    if (this.settling || this.flight) this.invalidate();
  };

  private drawLabels() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    const items = this.open ? this.comuni : this.provinces;
    const boxes: LabelBox[] = [];
    const point = new Vector3();
    for (const label of this.labels) {
      const item = items.get(label.id);
      if (!item) continue;
      point.set(item.anchor[0], item.anchor[1], item.height).project(this.camera);
      if (point.z > 1) continue;
      const { width: w, height: h } = this.labelNode(label);
      boxes.push({ id: label.id, x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, width: w, height: h });
    }
    // I pulsanti disegnati da ItalyMap3D: zoom a destra, "Tutta Italia" a sinistra.
    const buttons = [{ l: width - 52, r: width, t: 0, b: 196 }];
    if (this.open) buttons.push({ l: 0, r: 124, t: 0, b: 50 });
    const kept = placeLabels(boxes, { width, height }, buttons);
    for (const node of this.labelNodes.values()) node.node.style.visibility = "hidden";
    for (const box of boxes) {
      if (!kept.has(box.id)) continue;
      const { node } = this.labelNodes.get(box.id)!;
      node.style.visibility = "visible";
      node.style.transform = `translate(${Math.round(box.x - box.width / 2)}px, ${Math.round(box.y - box.height)}px)`;
    }
  }

  private labelNode(label: MapLabel) {
    let entry = this.labelNodes.get(label.id);
    if (!entry) {
      const node = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = label.title;
      const detail = document.createElement("span");
      detail.textContent = label.detail;
      node.append(title, detail);
      this.labelLayer.appendChild(node);
      // Misurata una volta sola: il testo non cambia finché cambia l'elenco.
      entry = { node, width: node.offsetWidth, height: node.offsetHeight };
      this.labelNodes.set(label.id, entry);
    }
    return entry;
  }
}
