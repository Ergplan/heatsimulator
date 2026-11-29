"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Inputs } from "@/lib/inputs";
import { tempColor, type Model, type SystemId } from "@/lib/model";
import { defaultControls, initialState, makeParams, settle, step, type Controls, type SimParams, type SimState } from "@/lib/dynamics";
import { int } from "@/lib/format";

type V3 = [number, number, number];
const v = (p: V3) => new THREE.Vector3(p[0], p[2], p[1]); // plant x, y, height -> three x, up, z

type TempKey = "th" | "tc" | "oil" | "oilIn" | "oilOut" | "amb" | "feed" | "exh" | "exp" | "hpSink" | "other" | "cond" | "bypass";
type FlowKey = "tf" | "hx" | "bypass" | "oil" | "feed" | "none";

type PipeDef = { path: V3[]; key: TempKey; r: number; flow: FlowKey; hp?: boolean; noHp?: boolean };
const PIPES: PipeDef[] = [
  { path: [[6.2, 11.9, 1.5], [6.2, 11.9, 2.6], [6.2, 7.0, 2.6], [14.9, 7.0, 2.6], [14.9, 8.9, 2.6], [14.9, 8.9, 1.7]], key: "th", r: 0.14, flow: "tf" },
  { path: [[14.9, 8.9, 1.7], [14.9, 8.9, 0.9]], key: "th", r: 0.14, flow: "hx" },
  { path: [[14.9, 8.9, 1.7], [15.7, 8.9, 1.7]], key: "th", r: 0.1, flow: "bypass" },
  { path: [[15.7, 8.9, 0.9], [15.7, 8.9, 1.7]], key: "bypass", r: 0.14, flow: "hx" },
  { path: [[15.7, 8.9, 1.7], [15.7, 8.9, 2.1], [15.7, 7.6, 2.1], [8.6, 7.6, 2.1], [8.6, 11.9, 2.1], [8.6, 11.9, 1.5]], key: "tc", r: 0.14, flow: "tf" },
  { path: [[14.5, 5.6, 0.6], [14.5, 8.5, 0.6]], key: "oilOut", r: 0.12, flow: "oil" },
  { path: [[16.1, 8.5, 0.6], [16.1, 5.6, 0.6]], key: "oilIn", r: 0.12, flow: "oil" },
  { path: [[25.6, 7.6, 0.4], [25.6, 9.0, 0.4], [24.8, 9.0, 0.4]], key: "amb", r: 0.08, flow: "feed" },
  { path: [[23.4, 9.0, 0.4], [21.0, 9.0, 0.4], [21.0, 5.6, 0.4], [21.0, 5.6, 0.7]], key: "feed", r: 0.08, flow: "feed" },
  { path: [[20.2, 4.6, 2.66], [20.2, 4.6, 6.0]], key: "exh", r: 0.24, flow: "feed", noHp: true },
  { path: [[20.2, 4.6, 2.66], [20.2, 4.6, 4.3], [20.2, 11.4, 4.3], [20.2, 11.4, 1.9]], key: "exh", r: 0.24, flow: "feed", hp: true },
  { path: [[22.6, 11.1, 1.2], [24.1, 11.1, 1.2], [24.1, 9.4, 1.2], [24.1, 9.4, 0.8]], key: "hpSink", r: 0.08, flow: "feed", hp: true },
  { path: [[22.6, 11.9, 1.2], [27.3, 11.9, 1.2]], key: "other", r: 0.08, flow: "oil", hp: true },
  { path: [[19.4, 12.0, 0.3], [18.4, 12.0, 0.3], [18.4, 13.6, 0.3]], key: "cond", r: 0.06, flow: "feed", hp: true },
  { path: [[1.6, 2.2, 4.1], [1.6, 7.6, 4.1], [1.6, 7.6, 2.1], [8.6, 7.6, 2.1]], key: "exp", r: 0.05, flow: "none" },
];

const STANDBY: V3[][] = [
  [[4.2, 4.35, 2.6], [4.2, 7.0, 2.6], [6.2, 7.0, 2.6]],
  [[8.6, 7.6, 2.3], [3.4, 7.6, 2.3], [3.4, 4.3, 2.3], [3.4, 4.3, 0.8]],
  [[9.8, 0, 0.6], [9.8, 3.2, 0.6], [6.3, 3.2, 0.6], [6.3, 3.2, 1.0]],
];

type BoxDef = { at: V3; size: V3; color: string; ghost?: boolean; opacity?: number; hp?: boolean; id?: string };
const BOXES: BoxDef[] = [
  { at: [3.2, 2.2, 0], size: [2, 2, 0.2], color: "#C3CECB" },
  { at: [9.2, 0.6, 0], size: [1.2, 1.0, 0.9], color: "#D3DBD9", ghost: true },
  { at: [5.35, 2.8, 0.9], size: [0.9, 0.8, 0.7], color: "#D3DBD9", ghost: true },
  { at: [12.1, 4.1, 0], size: [1.3, 1.0, 1.25], color: "#D3DBD9" },
  { at: [12.35, 4.25, 1.25], size: [0.8, 0.7, 0.9], color: "#E6ECEA" },
  { at: [13.7, 3.7, 0], size: [0.2, 0.2, 0.3], color: "#35434D" },
  { at: [21.1, 3.7, 0], size: [0.2, 0.2, 0.3], color: "#35434D" },
  { at: [13.7, 5.3, 0], size: [0.2, 0.2, 0.3], color: "#35434D" },
  { at: [21.1, 5.3, 0], size: [0.2, 0.2, 0.3], color: "#35434D" },
  { at: [13.5, 3.6, 0.3], size: [8, 2, 0.78], color: "#D3DBD9" },
  { at: [21.5, 4.1, 0.75], size: [2.8, 1.0, 0.14], color: "#35434D" },
  { at: [21.9, 4.3, 0.89], size: [2.0, 0.6, 0.12], color: "#E3BE3F" },
  { at: [16.0, 3.65, 2.3], size: [4.8, 1.9, 0.36], color: "#E6ECEA", opacity: 0.55 },
  { at: [14.0, 8.5, 0.2], size: [2.6, 0.8, 0.7], color: "#D3DBD9" },
  { at: [14.12, 6.5, 0], size: [0.75, 0.6, 0.5], color: "#35434D" },
  { at: [14.72, 8.72, 1.52], size: [0.36, 0.36, 0.36], color: "#1F5FBF", id: "valve" },
  { at: [1.2, 11.5, 0], size: [1.7, 1.5, 1.6], color: "#35434D" },
  { at: [3.5, 11.3, 0], size: [0.8, 1.8, 2.1], color: "#213F5E" },
  { at: [5.7, 11.2, 0], size: [3.4, 1.4, 0.3], color: "#35434D" },
  { at: [5.8, 11.3, 0.3], size: [3.2, 1.2, 1.2], color: "#35A06B", id: "heater" },
  { at: [23.4, 8.6, 0.2], size: [1.4, 0.8, 0.6], color: "#8B67C4", hp: true },
  { at: [19.4, 10.6, 0], size: [3.2, 1.7, 1.9], color: "#8B67C4", hp: true },
];

type CylDef = { at: V3; r: number; h: number; color: string; ghost?: boolean };
const CYLS: CylDef[] = [
  { at: [1.6, 1.5, 3.9], r: 0.72, h: 1.0, color: "#D3DBD9" },
  { at: [4.2, 3.2, 0.2], r: 1.15, h: 3.0, color: "#D3DBD9", ghost: true },
  { at: [4.2, 3.2, 3.2], r: 0.28, h: 3.2, color: "#D3DBD9", ghost: true },
  { at: [25.6, 6.8, 0], r: 0.8, h: 2.2, color: "#D3DBD9" },
];

// Flight path: camera position and where it looks, in plant coordinates
const ROUTE: { pos: V3; look: V3; name: string }[] = [
  { pos: [-5, 21, 10], look: [10, 9, 1], name: "Approaching the plant" },
  { pos: [1.5, 16.5, 4.6], look: [5.5, 12, 1.2], name: "Power room" },
  { pos: [6, 15, 2.6], look: [7.4, 11.9, 1.0], name: "Electric heater" },
  { pos: [10.6, 13.4, 2.5], look: [7.6, 11.6, 1.5], name: "Electric heater" },
  { pos: [10.4, 10.2, 3.4], look: [7.6, 8.4, 2.3], name: "Heater outlet and return" },
  { pos: [9.6, 8.9, 3.5], look: [12.5, 7.3, 2.3], name: "Thermic fluid headers" },
  { pos: [12.2, 8.7, 3.1], look: [15, 7.6, 2.2], name: "Thermic fluid headers" },
  { pos: [13.2, 10.6, 2.6], look: [15.3, 8.9, 1.3], name: "Three-way valve and oil heat exchanger" },
  { pos: [17.6, 10.2, 2.0], look: [15.3, 7.4, 0.7], name: "Oil loop to the fryer" },
  { pos: [18.8, 8.4, 2.6], look: [17, 4.6, 1.1], name: "Fryer" },
  { pos: [23, 7.6, 3.0], look: [19, 4.6, 1.1], name: "Fryer" },
  { pos: [25.6, 4.4, 4.4], look: [20.5, 4.6, 1.4], name: "Take-off end" },
  { pos: [21.5, 1.4, 5.2], look: [18, 4.6, 1.1], name: "Over the fryer hood" },
  { pos: [15, 1.3, 5.4], look: [14.5, 5.4, 1.1], name: "Over the oil tank" },
  { pos: [9, 2.0, 5.6], look: [5, 3.4, 2], name: "Heater yard: PNG heater on standby" },
  { pos: [2.5, 5.5, 6.8], look: [8, 8.5, 2], name: "Heater yard: PNG heater on standby" },
  { pos: [-3.5, 12, 8.5], look: [9, 9.5, 1.5], name: "Climbing out" },
];

type LabelDef = { at: V3; key: string; label: string; hero?: boolean; hp?: boolean };
const LABELS: LabelDef[] = [
  { at: [15.6, 4.6, 1.5], key: "oil", label: "Frying oil in the tank", hero: true },
  { at: [10.4, 7.0, 2.9], key: "th", label: "Thermic fluid supply" },
  { at: [11.8, 7.6, 1.8], key: "tc", label: "Thermic fluid return" },
  { at: [7.4, 11.9, 1.8], key: "film", label: "Heater element film" },
  { at: [14.5, 7.1, 0.9], key: "oilOut", label: "Oil leaving fryer" },
  { at: [16.1, 7.1, 0.9], key: "oilIn", label: "Oil back to fryer" },
  { at: [15.3, 8.9, 2.0], key: "valve", label: "Three-way valve open" },
  { at: [20.2, 4.6, 4.0], key: "exh", label: "Fryer vapour" },
  { at: [21.0, 7.4, 0.7], key: "feed", label: "Oil feed" },
  { at: [1.6, 1.5, 5.1], key: "exp", label: "Expansion tank" },
  { at: [24.1, 10.4, 1.5], key: "hpSink", label: "Heat pump delivery", hp: true },
];

function stripeTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 4;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 64, 4);
  g.fillStyle = "#b9b9b9";
  g.fillRect(0, 0, 14, 4);
  g.fillStyle = "#dedede";
  g.fillRect(14, 0, 8, 4);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function polyCurve(path: V3[]) {
  const cp = new THREE.CurvePath<THREE.Vector3>();
  for (let k = 1; k < path.length; k++) cp.add(new THREE.LineCurve3(v(path[k - 1]), v(path[k])));
  return cp;
}

const clock = (t: number) => {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

export default function DroneView({ inputs, model, system }: { inputs: Inputs; model: Model; system: SystemId }) {
  const hpOn = system === "combo";
  const params = useMemo<SimParams>(() => makeParams(inputs, model, system), [inputs, model, system]);
  const [controls, setControls] = useState<Controls>(() => defaultControls(inputs));
  const [snap, setSnap] = useState<SimState>(() => settle(params, defaultControls(inputs)));
  const [speed, setSpeed] = useState(30);
  const [flying, setFlying] = useState(true);
  const [where, setWhere] = useState(ROUTE[0].name);
  const [webgl, setWebgl] = useState(true);

  const mount = useRef<HTMLDivElement>(null);
  const labelLayer = useRef<HTMLDivElement>(null);
  const trend = useRef<HTMLCanvasElement>(null);
  const scrub = useRef<HTMLInputElement>(null);
  const sim = useRef<SimState>(snap);
  const ctl = useRef(controls);
  const par = useRef(params);
  const spd = useRef(speed);
  const fly = useRef(flying);
  const u = useRef(0);
  const look = useRef({ yaw: 0, pitch: 0 });
  const history = useRef<{ oil: number; th: number; kw: number }[]>([]);

  ctl.current = controls;
  spd.current = speed;
  fly.current = flying;

  // New plant design: restart from rest
  useEffect(() => {
    par.current = params;
    const c = { ...ctl.current, tfSetpoint: inputs.tfSupplyC, oilSetpoint: inputs.oilTankC };
    setControls(c);
    sim.current = settle(params, c);
    history.current = [];
    setSnap(sim.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      setWebgl(false);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#DDE8EC");
    scene.fog = new THREE.Fog("#DDE8EC", 30, 85);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb4c0bd, 1.25));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(12, 22, 26);
    scene.add(sun);

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(o: T) => {
      disposables.push(o);
      return o;
    };
    const edgeMat = track(new THREE.LineBasicMaterial({ color: "#1B2F36" }));
    const ghostEdge = track(new THREE.LineBasicMaterial({ color: "#7E8C89" }));

    // floor, zones, walls
    const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 16)), track(new THREE.MeshLambertMaterial({ color: "#E3EAE7" })));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(14, 0, 8);
    scene.add(floor);
    const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(120, 120)), track(new THREE.MeshLambertMaterial({ color: "#CBD6D2" })));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(14, -0.02, 8);
    scene.add(apron);
    const grid = new THREE.GridHelper(28, 14, "#C2CDCA", "#D0D9D6");
    grid.scale.z = 16 / 28;
    grid.position.set(14, 0.01, 8);
    scene.add(grid);
    const zone = (x0: number, y0: number, x1: number, y1: number, color: string) => {
      const m = new THREE.Mesh(track(new THREE.PlaneGeometry(x1 - x0, y1 - y0)), track(new THREE.MeshLambertMaterial({ color })));
      m.rotation.x = -Math.PI / 2;
      m.position.set((x0 + x1) / 2, 0.02, (y0 + y1) / 2);
      scene.add(m);
    };
    zone(0.5, 10.4, 9.8, 14.6, "#D5E6DB");
    zone(17.6, 9.8, 27.6, 14.6, "#E1DAEE");
    const wallMat = track(new THREE.MeshBasicMaterial({ color: "#EDF1F0", side: THREE.DoubleSide }));
    const back = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 7)), wallMat);
    back.position.set(14, 3.5, 0);
    scene.add(back);
    const side = new THREE.Mesh(track(new THREE.PlaneGeometry(16, 7)), wallMat);
    side.rotation.y = Math.PI / 2;
    side.position.set(28, 3.5, 8);
    scene.add(side);
    for (let k = 0; k <= 7; k++) {
      const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 7, 0.25)), track(new THREE.MeshLambertMaterial({ color: "#B7C3C1" })));
      col.position.set(k * 4, 3.5, 0.12);
      scene.add(col);
    }

    // equipment
    const named: Record<string, THREE.Mesh> = {};
    const addBox = (b: BoxDef) => {
      if (b.hp && !hpOn) b = { ...b, ghost: true, color: "#D3DBD9" };
      const geo = track(new THREE.BoxGeometry(b.size[0], b.size[2], b.size[1]));
      const mat = track(new THREE.MeshLambertMaterial({ color: b.color, transparent: b.ghost || b.opacity !== undefined, opacity: b.ghost ? 0.16 : b.opacity ?? 1, depthWrite: !(b.ghost || b.opacity !== undefined) }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.at[0] + b.size[0] / 2, b.at[2] + b.size[2] / 2, b.at[1] + b.size[1] / 2);
      scene.add(mesh);
      const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo)), b.ghost ? ghostEdge : edgeMat);
      edges.position.copy(mesh.position);
      scene.add(edges);
      if (b.id) named[b.id] = mesh;
    };
    BOXES.forEach(addBox);
    CYLS.forEach((c) => {
      const geo = track(new THREE.CylinderGeometry(c.r, c.r, c.h, 28));
      const mat = track(new THREE.MeshLambertMaterial({ color: c.color, transparent: !!c.ghost, opacity: c.ghost ? 0.16 : 1, depthWrite: !c.ghost }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(c.at[0], c.at[2] + c.h / 2, c.at[1]);
      scene.add(mesh);
      const edges = new THREE.LineSegments(track(new THREE.EdgesGeometry(geo, 30)), c.ghost ? ghostEdge : edgeMat);
      edges.position.copy(mesh.position);
      scene.add(edges);
    });
    for (const [lx, ly] of [[1.1, 1.0], [2.1, 1.0], [1.1, 2.0], [2.1, 2.0]]) {
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 3.9, 8)), track(new THREE.MeshLambertMaterial({ color: "#5E6E76" })));
      leg.position.set(lx, 1.95, ly);
      scene.add(leg);
    }
    // solar array
    const panelMat = track(new THREE.MeshLambertMaterial({ color: "#2C4E73" }));
    for (const y0 of [0.5, 1.4, 2.3])
      for (const x0 of [16.0, 18.6, 21.2, 23.8]) {
        const p = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.05, 0.85)), panelMat);
        p.position.set(x0 + 1.15, 0.48, y0 + 0.35);
        p.rotation.x = 0.62;
        scene.add(p);
      }
    // frying oil surface
    const oilMat = track(new THREE.MeshStandardMaterial({ color: "#EC8A2B", emissive: "#EC8A2B", emissiveIntensity: 0.35, roughness: 0.25 }));
    const oilSurface = new THREE.Mesh(track(new THREE.PlaneGeometry(7.5, 1.56)), oilMat);
    oilSurface.rotation.x = -Math.PI / 2;
    oilSurface.position.set(17.5, 1.1, 4.6);
    scene.add(oilSurface);
    // standby PNG lines
    STANDBY.forEach((path) => {
      const g = track(new THREE.BufferGeometry().setFromPoints(path.map(v)));
      const line = new THREE.Line(g, track(new THREE.LineDashedMaterial({ color: "#7E8C89", dashSize: 0.25, gapSize: 0.18 })));
      line.computeLineDistances();
      scene.add(line);
    });

    // pipes: glass shell with the fluid moving inside
    const stripe = track(stripeTexture());
    const shellMat = track(new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.2, depthWrite: false }));
    const pipes: { def: PipeDef; mat: THREE.MeshStandardMaterial; tex: THREE.Texture }[] = [];
    PIPES.forEach((def) => {
      if ((def.hp && !hpOn) || (def.noHp && hpOn)) return;
      const curve = polyCurve(def.path);
      const len = curve.getLength();
      const seg = Math.max(8, Math.round(len * 7));
      const tex = track(stripe.clone());
      tex.needsUpdate = true;
      tex.repeat.set(len * 1.4, 1);
      const mat = track(new THREE.MeshStandardMaterial({ color: "#ffffff", map: tex, emissive: "#000000", emissiveIntensity: 0.4, roughness: 0.35 }));
      scene.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, seg, def.r * 0.74, 12, false)), mat));
      const shell = new THREE.Mesh(track(new THREE.TubeGeometry(curve, seg, def.r, 14, false)), shellMat);
      shell.renderOrder = 2;
      scene.add(shell);
      pipes.push({ def, mat, tex });
    });

    // labels
    const layer = labelLayer.current!;
    layer.innerHTML = "";
    const labels = LABELS.filter((l) => !l.hp || hpOn).map((l) => {
      const el = document.createElement("div");
      el.className = l.hero ? "dlabel hero" : "dlabel";
      el.innerHTML = `<i></i><b class="num"></b><span>${l.label}</span>`;
      layer.appendChild(el);
      return { def: l, el, bar: el.querySelector("i") as HTMLElement, val: el.querySelector("b") as HTMLElement, last: "" };
    });

    // flight path
    const posCurve = new THREE.CatmullRomCurve3(ROUTE.map((r) => v(r.pos)), true, "catmullrom", 0.5);
    const lookCurve = new THREE.CatmullRomCurve3(ROUTE.map((r) => v(r.look)), true, "catmullrom", 0.5);

    const size = { w: 1, h: 1 };
    const resize = () => {
      size.w = host.clientWidth;
      size.h = host.clientHeight;
      renderer.setSize(size.w, size.h, false);
      camera.aspect = size.w / Math.max(1, size.h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // free look
    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY, yaw: look.current.yaw, pitch: look.current.pitch };
      host.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      look.current.yaw = Math.max(-1.6, Math.min(1.6, drag.yaw - (e.clientX - drag.x) * 0.004));
      look.current.pitch = Math.max(-0.8, Math.min(0.8, drag.pitch - (e.clientY - drag.y) * 0.004));
    };
    const up = () => (drag = null);
    const centre = () => (look.current = { yaw: 0, pitch: 0 });
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("dblclick", centre);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) fly.current = false;
    const tmp = new THREE.Vector3();
    const col = new THREE.Color();
    let last = performance.now();
    let sinceSnap = 0;
    let sinceSample = 0;
    let lastWhere = "";
    let raf = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const real = Math.max(0, (now - last) / 1000);
      const dt = Math.min(0.06, real);
      last = now;

      // plant time
      let remaining = Math.min(0.5, real) * spd.current; // plant time keeps pace even when frames are slow
      while (remaining > 1e-6) {
        const h = Math.min(1, remaining);
        sim.current = step(par.current, sim.current, ctl.current, h);
        remaining -= h;
        sinceSample += h;
        if (sinceSample >= 10) {
          sinceSample = 0;
          history.current.push({ oil: sim.current.oil, th: sim.current.th, kw: sim.current.heaterKw });
          if (history.current.length > 360) history.current.shift();
        }
      }
      const s = sim.current;
      const p = par.current;
      const c = ctl.current;
      const inp = p.inputs;

      // drone
      if (fly.current && !drag) u.current = (u.current + dt / 95) % 1;
      if (!Number.isFinite(u.current)) u.current = 0;
      u.current = Math.max(0, Math.min(0.9999, u.current));
      camera.position.copy(posCurve.getPointAt(u.current));
      camera.lookAt(lookCurve.getPointAt(u.current));
      camera.rotateY(look.current.yaw);
      camera.rotateX(look.current.pitch);
      const name = ROUTE[Math.min(ROUTE.length - 1, Math.floor(u.current * ROUTE.length + 0.5) % ROUTE.length)].name;
      if (name !== lastWhere) {
        lastWhere = name;
        setWhere(name);
      }
      if (scrub.current && document.activeElement !== scrub.current) scrub.current.value = String(Math.round(u.current * 1000));

      // temperatures at each point
      const feed = hpOn ? Math.min(s.oil, Math.max(inp.ambientC, inp.hpSinkC - inp.hpApproachK)) : inp.ambientC;
      const temps: Record<string, number> = {
        th: s.th,
        tc: s.tc,
        bypass: s.tx,
        oil: s.oil,
        oilIn: s.oilIn,
        oilOut: s.oilOut,
        amb: inp.ambientC,
        feed,
        exh: c.loadPct > 2 ? Math.min(inp.exhaustC, Math.max(inp.ambientC, s.oil - 40)) : Math.max(inp.ambientC, s.oil * 0.4),
        exp: Math.min(s.tc, inp.ambientC + (s.tc - inp.ambientC) * 0.3),
        hpSink: inp.hpSinkC,
        other: inp.otherLowTempC,
        cond: Math.max(inp.ambientC + 5, inp.hpSourceC - 25),
        film: s.film,
      };
      const flowFrac = c.pumpPct / 100;
      const flows: Record<FlowKey, number> = { tf: flowFrac, hx: flowFrac * s.valve, bypass: flowFrac * (1 - s.valve), oil: 1, feed: c.loadPct / 100, none: 0 };
      for (const pipe of pipes) {
        col.set(tempColor(temps[pipe.def.key]));
        pipe.mat.color.copy(col);
        pipe.mat.emissive.copy(col);
        pipe.tex.offset.x -= dt * flows[pipe.def.flow] * 1.6;
      }
      col.set(tempColor(s.oil));
      oilMat.color.copy(col);
      oilMat.emissive.copy(col);
      const heater = named.heater?.material as THREE.MeshLambertMaterial | undefined;
      if (heater) heater.emissive.setRGB(0.55 * (s.heaterKw / p.installedKw), 0.16 * (s.heaterKw / p.installedKw), 0);

      // labels
      for (const l of labels) {
        tmp.copy(v(l.def.at));
        const dist = tmp.distanceTo(camera.position);
        tmp.project(camera);
        const visible = tmp.z < 1 && dist < (l.def.hero ? 40 : 17) && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
        if (!visible) {
          l.el.style.opacity = "0";
          continue;
        }
        const text = l.def.key === "valve" ? `${Math.round(s.valve * 100)}%` : `${Math.round(temps[l.def.key])}°C`;
        if (text !== l.last) {
          l.last = text;
          l.val.textContent = text;
          l.bar.style.background = l.def.key === "valve" ? "#1F5FBF" : tempColor(temps[l.def.key]);
        }
        l.el.style.opacity = "1";
        l.el.style.transform = `translate(${((tmp.x + 1) / 2) * size.w}px, ${((1 - tmp.y) / 2) * size.h}px) translate(-50%, -115%) scale(${Math.max(0.72, Math.min(1.12, 7 / dist))})`;
      }

      renderer.render(scene, camera);

      sinceSnap += dt;
      if (sinceSnap > 0.2) {
        sinceSnap = 0;
        setSnap(s);
        drawTrend(trend.current, history.current, p.installedKw);
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("dblclick", centre);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      layer.innerHTML = "";
    };
  }, [hpOn]);

  const set = (patch: Partial<Controls>) => setControls((c) => ({ ...c, ...patch }));
  const restart = (cold: boolean) => {
    const c = cold ? { ...controls, loadPct: 0 } : controls;
    if (cold) setControls(c);
    sim.current = cold ? initialState(params, true) : settle(params, c);
    history.current = [];
    setSnap(sim.current);
  };
  const resetTrip = () => {
    sim.current = { ...sim.current, trip: null };
  };

  const s = snap;
  const dev = s.oil - controls.oilSetpoint;
  const alarms: { level: "trip" | "warn"; text: string }[] = [];
  if (s.trip === "film") alarms.push({ level: "trip", text: `Heater tripped: element film went above ${inputs.fluidMaxFilmC}°C. Raise the pump flow or lower the output, then reset.` });
  if (s.trip === "flow") alarms.push({ level: "trip", text: "Heater tripped: thermic fluid flow fell below 30%. Raise the pump flow, then reset." });
  if (s.underfried) alarms.push({ level: "warn", text: "Oil is below 150°C: the bhujia is coming out under-fried." });
  else if (dev < -4) alarms.push({ level: "warn", text: `Oil is ${Math.abs(Math.round(dev))}°C below its setpoint.` });
  else if (dev > 4) alarms.push({ level: "warn", text: `Oil is ${Math.round(dev)}°C above its setpoint.` });
  if (!s.trip && s.heaterKw > params.installedKw * 0.995) alarms.push({ level: "warn", text: "Heater is at full output." });
  if (controls.valveAuto && s.valve > 0.995 && dev < -1) alarms.push({ level: "warn", text: "Three-way valve is fully open: the loop cannot deliver more heat at this supply temperature." });

  return (
    <main className="drone">
      {system === "png" || system === "bio" ? <p className="drone-note">The fly-by runs the electric heater. The PNG heater is shown on standby{system === "bio" ? " and the biomass heater is not drawn" : ""}.</p> : null}
      <div className="cockpit">
        <div className="viewport">
          <div className="gl" ref={mount} aria-label="Drone view of the thermic fluid loop. Drag to look around." />
          {!webgl ? <p className="nogl">This browser could not start 3D graphics. The controls and readings still work.</p> : null}
          <div className="dlabels" ref={labelLayer} aria-hidden="true" />
          <svg className="canopy" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0,0H100V100H0Z M5,6 Q50,1.5 95,6 L98.5,92 Q50,97 1.5,92 Z" fillRule="evenodd" />
          </svg>
          <div className="reticle" aria-hidden="true" />
          <div className="hud hud-left">
            <span className="hud-k">Drone over</span>
            <b>{where}</b>
          </div>
          <div className="hud hud-right">
            <span className="hud-k">Plant time</span>
            <b className="num">{clock(s.t)}</b>
          </div>
          <div className="flight">
            <button type="button" onClick={() => setFlying((f) => !f)}>
              {flying ? "Pause flight" : "Resume flight"}
            </button>
            <input ref={scrub} type="range" min={0} max={1000} defaultValue={0} aria-label="Position along the flight path" onChange={(e) => (u.current = Number(e.target.value) / 1000)} />
            <span>Drag the view to look around</span>
          </div>
        </div>

        <div className="console">
          <section className="gauges" aria-label="Live readings">
            <div className="gauge big" style={{ borderColor: tempColor(s.oil) }}>
              <span>Frying oil in the tank</span>
              <b className="num">{s.oil.toFixed(1)}°C</b>
              <em>
                setpoint {controls.oilSetpoint}°C, {dev >= 0 ? "+" : "−"}
                {Math.abs(dev).toFixed(1)}
              </em>
            </div>
            <div className="gauge" style={{ borderColor: tempColor(s.th) }}>
              <span>Thermic fluid supply</span>
              <b className="num">{s.th.toFixed(1)}°C</b>
            </div>
            <div className="gauge" style={{ borderColor: tempColor(s.tc) }}>
              <span>Thermic fluid return</span>
              <b className="num">{s.tc.toFixed(1)}°C</b>
            </div>
            <div className="gauge" style={{ borderColor: tempColor(s.film) }}>
              <span>Element film, limit {inputs.fluidMaxFilmC}°C</span>
              <b className="num">{s.film.toFixed(0)}°C</b>
            </div>
            <div className="gauge">
              <span>Heater draw of {int(params.installedKw)} kW</span>
              <b className="num">{int(s.heaterKw)} kW</b>
            </div>
            <div className="gauge">
              <span>Heat into oil / taken by frying</span>
              <b className="num">
                {int(s.qHx)} / {int(s.qLoad)} kW
              </b>
            </div>
          </section>

          <section className="trend" aria-label="Last hour of plant time">
            <canvas ref={trend} width={520} height={150} />
            <p>
              <i style={{ background: "#EC8A2B" }} /> Oil <i style={{ background: "#D8453A" }} /> Thermic fluid supply <i style={{ background: "#5FD39A" }} /> Heater draw
            </p>
          </section>

          <section className="ctl" aria-label="Electric heater controls">
            <h3>Electric heater</h3>
            <div className="seg">
              <button type="button" aria-pressed={controls.heaterAuto} onClick={() => set({ heaterAuto: true })}>
                Hold supply temperature
              </button>
              <button type="button" aria-pressed={!controls.heaterAuto} onClick={() => set({ heaterAuto: false, powerPct: Math.round((s.heaterKw / params.installedKw) * 100) })}>
                Manual output
              </button>
            </div>
            {controls.heaterAuto ? (
              <Slider label="Supply setpoint" unit="°C" min={150} max={300} step={1} value={controls.tfSetpoint} onChange={(n) => set({ tfSetpoint: n })} />
            ) : (
              <Slider label="Output" unit="%" min={0} max={100} step={1} value={controls.powerPct} onChange={(n) => set({ powerPct: n })} />
            )}
            {s.trip ? (
              <button type="button" className="reset" onClick={resetTrip}>
                Reset heater trip
              </button>
            ) : null}
          </section>

          <section className="ctl" aria-label="Thermic fluid controls">
            <h3>Thermic fluid</h3>
            <Slider label="Pump flow" unit="%" min={20} max={120} step={1} value={controls.pumpPct} onChange={(n) => set({ pumpPct: n })} note={`${int(s.flowM3H)} m³/h`} />
            <div className="seg">
              <button type="button" aria-pressed={controls.valveAuto} onClick={() => set({ valveAuto: true })}>
                Valve holds oil temperature
              </button>
              <button type="button" aria-pressed={!controls.valveAuto} onClick={() => set({ valveAuto: false, valvePct: Math.round(s.valve * 100) })}>
                Manual valve
              </button>
            </div>
            {controls.valveAuto ? (
              <p className="readline">
                Three-way valve <b className="num">{Math.round(s.valve * 100)}%</b> open to the oil heat exchanger
              </p>
            ) : (
              <Slider label="Valve to heat exchanger" unit="%" min={0} max={100} step={1} value={controls.valvePct} onChange={(n) => set({ valvePct: n })} />
            )}
          </section>

          <section className="ctl" aria-label="Fryer controls">
            <h3>Fryer</h3>
            <Slider label="Oil setpoint" unit="°C" min={150} max={220} step={1} value={controls.oilSetpoint} onChange={(n) => set({ oilSetpoint: n })} />
            <Slider label="Production" unit="%" min={0} max={130} step={5} value={controls.loadPct} onChange={(n) => set({ loadPct: n })} note={`${int((inputs.productKgH * controls.loadPct) / 100)} kg/h`} />
          </section>

          <section className="ops" aria-label="Simulation">
            <div className="seg">
              {[1, 30, 120].map((x) => (
                <button key={x} type="button" aria-pressed={speed === x} onClick={() => setSpeed(x)}>
                  {x === 1 ? "Real time" : `${x}× faster`}
                </button>
              ))}
            </div>
            <div className="seg">
              <button type="button" onClick={() => restart(true)}>
                Cold start
              </button>
              <button type="button" onClick={() => restart(false)}>
                Back to steady running
              </button>
            </div>
            <ul className="alarms" aria-live="polite">
              {alarms.length === 0 ? <li className="ok">Plant is steady. Move a control and watch the oil respond.</li> : alarms.map((a, k) => <li key={k} className={a.level}>{a.text}</li>)}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}

function Slider({ label, unit, min, max, step, value, onChange, note }: { label: string; unit: string; min: number; max: number; step: number; value: number; onChange: (n: number) => void; note?: string }) {
  return (
    <label className="slider">
      <span>
        {label}
        <b className="num">
          {value}
          {unit}
          {note ? <em> · {note}</em> : null}
        </b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function drawTrend(canvas: HTMLCanvasElement | null, data: { oil: number; th: number; kw: number }[], installed: number) {
  if (!canvas) return;
  const g = canvas.getContext("2d");
  if (!g) return;
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = "rgba(255,255,255,0.14)";
  g.lineWidth = 1;
  g.font = "11px Barlow, sans-serif";
  g.fillStyle = "rgba(255,255,255,0.6)";
  const temps = data.flatMap((d) => [d.oil, d.th]);
  const lo = Math.floor((Math.min(180, ...temps) - 5) / 10) * 10;
  const hi = Math.ceil((Math.max(260, ...temps) + 5) / 10) * 10;
  const y = (t: number) => H - 6 - ((t - lo) / (hi - lo)) * (H - 18);
  for (let t = Math.ceil(lo / 50) * 50; t <= hi; t += 50) {
    g.beginPath();
    g.moveTo(34, y(t));
    g.lineTo(W, y(t));
    g.stroke();
    g.fillText(`${t}°C`, 0, y(t) + 4);
  }
  if (data.length < 2) {
    g.fillText("The trend fills as plant time passes", 44, H / 2);
    return;
  }
  const x = (k: number) => 34 + (k / 359) * (W - 38);
  const line = (pick: (d: { oil: number; th: number; kw: number }) => number, color: string, width: number) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    data.forEach((d, k) => (k === 0 ? g.moveTo(x(k), pick(d)) : g.lineTo(x(k), pick(d))));
    g.stroke();
  };
  line((d) => H - 6 - (d.kw / Math.max(1, installed)) * (H - 18), "#5FD39A", 1.4);
  line((d) => y(d.th), "#D8453A", 1.8);
  line((d) => y(d.oil), "#EC8A2B", 2.4);
}
