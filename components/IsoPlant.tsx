"use client";

import type { ReactNode } from "react";
import type { Inputs } from "@/lib/inputs";
import { tempColor, type Model, type SystemId } from "@/lib/model";
import { int } from "@/lib/format";
import { PM_LIMIT_MG } from "@/lib/rules";

const U = 27;
const OX = 480;
const OY = 190;
const VW = 1250;
const VH = 900;
const DEPTH = 18; // floor depth; the front strip holds the biomass stocking room and delivery bay

type V3 = [number, number, number];
type Rect = { x: number; y: number; w: number; h: number };
const P = (x: number, y: number, z = 0): [number, number] => [OX + (x - y) * 0.866 * U, OY + (x + y) * 0.5 * U - z * U];
const pts = (a: V3[]) => a.map((p) => P(p[0], p[1], p[2]).map((n) => n.toFixed(1)).join(",")).join(" ");

type Tone = "steel" | "graphite" | "electric" | "pump" | "floor" | "dark" | "gas" | "panel" | "bio" | "wood";
const TONES: Record<Tone, [string, string, string]> = {
  steel: ["#F3F6F5", "#D3DBD9", "#B7C3C1"],
  graphite: ["#9AA5AE", "#73808B", "#596570"],
  electric: ["#8FD3AE", "#35A06B", "#1F7E4F"],
  pump: ["#C1ABE2", "#8B67C4", "#6B3FA0"],
  floor: ["#DCE4E1", "#C3CECB", "#AEBBB8"],
  dark: ["#4A5964", "#35434D", "#27333C"],
  gas: ["#F4DE8A", "#E3BE3F", "#C39C22"],
  panel: ["#34577A", "#213F5E", "#17304A"],
  bio: ["#D8B26A", "#B0812E", "#8A6218"],
  wood: ["#CDA873", "#A77E45", "#86622F"],
};
const INK = "#1B2F36";
const GHOST = "#8A9794";

type Item =
  | { kind: "box"; at: V3; size: V3; tone?: Tone; ghost?: boolean; title?: string; opacity?: number; free?: boolean }
  | { kind: "cyl"; at: V3; r: number; h: number; tone?: Tone; ghost?: boolean; title?: string; free?: boolean }
  | { kind: "pipe"; path: V3[]; temp?: number; color?: string; width?: number; ghost?: boolean; flow?: boolean; reverse?: boolean; free?: boolean }
  | { kind: "raw"; el: ReactNode; bounds?: Rect };

type Label = { at: V3; temp?: number; value?: string; label: string; hero?: boolean; color?: string; dir?: [number, number] };

function boxBounds(at: V3, size: V3): Rect {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const dx of [0, size[0]]) for (const dy of [0, size[1]]) for (const dz of [0, size[2]]) {
    const [sx, sy] = P(at[0] + dx, at[1] + dy, at[2] + dz);
    xs.push(sx);
    ys.push(sy);
  }
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

function obstacles(items: Item[]): { r: Rect; weight: number }[] {
  const out: { r: Rect; weight: number }[] = [];
  for (const it of items) {
    if (it.kind !== "raw" && it.free) continue; // tags may sit over this outline
    if (it.kind === "box") out.push({ r: boxBounds(it.at, it.size), weight: it.ghost ? 0.35 : 1 });
    else if (it.kind === "cyl") {
      const [bx, by] = P(it.at[0], it.at[1], it.at[2]);
      const [, ty] = P(it.at[0], it.at[1], it.at[2] + it.h);
      const rx = it.r * U * 1.2247;
      const ry = it.r * U * 0.7071;
      out.push({ r: { x: bx - rx, y: ty - ry, w: rx * 2, h: by - ty + ry * 2 }, weight: it.ghost ? 0.35 : 1 });
    } else if (it.kind === "pipe") {
      const w = (it.width ?? 5) + 6;
      for (let k = 1; k < it.path.length; k++) {
        const a = P(...it.path[k - 1]);
        const b = P(...it.path[k]);
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
        for (let j = 0; j <= n; j++) {
          const x = a[0] + ((b[0] - a[0]) * j) / n;
          const y = a[1] + ((b[1] - a[1]) * j) / n;
          out.push({ r: { x: x - w / 2, y: y - w / 2, w, h: w }, weight: it.ghost ? 0.3 : 1.4 });
        }
      }
    } else if (it.bounds) out.push({ r: it.bounds, weight: 1 });
  }
  return out;
}

const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function segHitsRect(x1: number, y1: number, x2: number, y2: number, r: Rect) {
  const n = 14;
  for (let k = 1; k < n; k++) {
    const x = x1 + ((x2 - x1) * k) / n;
    const y = y1 + ((y2 - y1) * k) / n;
    if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
  }
  return false;
}

type Placed = Label & { rect: Rect; ax: number; ay: number; lx: number; ly: number; text: string };

function place(labels: Label[], items: Item[]): Placed[] {
  const obs = obstacles(items);
  const placed: Placed[] = [];
  const anchors = labels.map((l) => P(...l.at));
  const order = labels.map((_, k) => k).sort((a, b) => Number(!!labels[b].hero) - Number(!!labels[a].hero));
  for (const k of order) {
    const l = labels[k];
    const [ax, ay] = anchors[k];
    const text = l.value ?? `${Math.round(l.temp ?? 0)}°C`;
    const big = l.hero ? 21 : 14.5;
    const small = l.hero ? 12 : 10.5;
    const w = Math.max(text.length * big * 0.58, l.label.length * small * 0.5) + (l.hero ? 26 : 20);
    const h = l.hero ? 46 : 34;
    let best: { score: number; rect: Rect; lx: number; ly: number } | null = null;
    for (const d of [22, 38, 56, 78, 104, 134, 168, 206]) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const cx = ax + Math.cos(ang) * (d + w / 2) * 1.0;
        const cy = ay + Math.sin(ang) * (d + h / 2);
        const rect = { x: cx - w / 2, y: cy - h / 2, w, h };
        const lx = Math.min(Math.max(ax, rect.x + 5), rect.x + w - 5);
        const ly = Math.min(Math.max(ay, rect.y), rect.y + h);
        let score = Math.hypot(lx - ax, ly - ay) * 0.9;
        if (l.dir) score += (1 - (Math.cos(ang) * l.dir[0] + Math.sin(ang) * l.dir[1]) / Math.hypot(l.dir[0], l.dir[1])) * 70;
        if (rect.x < 6 || rect.y < 6 || rect.x + w > VW - 6 || rect.y + h > VH - 64) score += 1e6;
        for (const o of obs) {
          const ov = overlap(rect, o.r);
          if (ov > 0) score += ov * 0.55 * o.weight + 30 * o.weight;
        }
        for (const p of placed) {
          const grown = { x: p.rect.x - 5, y: p.rect.y - 5, w: p.rect.w + 10, h: p.rect.h + 10 };
          if (overlap(rect, grown) > 0) score += 1e5;
          if (segHitsRect(ax, ay, lx, ly, p.rect)) score += 4000;
          if (segHitsRect(p.ax, p.ay, p.lx, p.ly, rect)) score += 4000;
        }
        for (let j = 0; j < anchors.length; j++) {
          if (j === k) continue;
          const [ox, oy] = anchors[j];
          if (ox > rect.x - 6 && ox < rect.x + w + 6 && oy > rect.y - 6 && oy < rect.y + h + 6) score += 3000;
        }
        if (!best || score < best.score) best = { score, rect, lx, ly };
      }
    }
    if (best) placed.push({ ...l, rect: best.rect, ax, ay, lx: best.lx, ly: best.ly, text });
  }
  return placed;
}

function renderItem(it: Item, key: number) {
  if (it.kind === "raw") return <g key={key}>{it.el}</g>;
  if (it.kind === "box") {
    const [x, y, z] = it.at;
    const [w, d, h] = it.size;
    const [top, left, right] = TONES[it.tone ?? "steel"];
    const faces: [V3[], string][] = [
      [[[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], left],
      [[[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], right],
      [[[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], top],
    ];
    return (
      <g key={key} className={it.ghost ? "ghost" : undefined} opacity={it.opacity}>
        {it.title ? <title>{it.title}</title> : null}
        {faces.map(([f, fill], k) => (
          <polygon key={k} points={pts(f)} fill={it.ghost ? "none" : fill} stroke={it.ghost ? GHOST : INK} strokeWidth={it.ghost ? 1 : 0.9} strokeLinejoin="round" />
        ))}
      </g>
    );
  }
  if (it.kind === "cyl") {
    const [bx, by] = P(it.at[0], it.at[1], it.at[2]);
    const [, ty] = P(it.at[0], it.at[1], it.at[2] + it.h);
    const rx = it.r * U * 1.2247;
    const ry = it.r * U * 0.7071;
    const tone = it.tone ?? "steel";
    return (
      <g key={key} className={it.ghost ? "ghost" : undefined}>
        {it.title ? <title>{it.title}</title> : null}
        <path d={`M ${bx - rx} ${ty} L ${bx - rx} ${by} A ${rx} ${ry} 0 0 0 ${bx + rx} ${by} L ${bx + rx} ${ty} Z`} fill={it.ghost ? "none" : `url(#cyl-${tone})`} stroke={it.ghost ? GHOST : INK} strokeWidth={it.ghost ? 1 : 0.9} />
        <ellipse cx={bx} cy={ty} rx={rx} ry={ry} fill={it.ghost ? "none" : TONES[tone][0]} stroke={it.ghost ? GHOST : INK} strokeWidth={it.ghost ? 1 : 0.9} />
      </g>
    );
  }
  const d = pts(it.path);
  const width = it.width ?? 5;
  if (it.ghost) return <polyline key={key} points={d} fill="none" stroke={GHOST} strokeWidth={1.4} strokeDasharray="4 4" strokeLinejoin="round" strokeLinecap="round" />;
  const c = it.color ?? tempColor(it.temp ?? 30);
  return (
    <g key={key}>
      <polyline points={d} fill="none" stroke={INK} strokeWidth={width + 2} strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={d} fill="none" stroke={c} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
      {it.flow === false ? null : (
        <polyline className={it.reverse ? "flow flow-rev" : "flow"} points={d} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={Math.max(1.4, width * 0.34)} strokeDasharray="3 13" strokeLinejoin="round" strokeLinecap="round" />
      )}
    </g>
  );
}

function FloorText({ at, children }: { at: [number, number]; children: string }) {
  const [sx, sy] = P(at[0], at[1], 0);
  return (
    <text transform={`matrix(0.866 0.5 -0.866 0.5 ${sx} ${sy})`} fontSize={14.5} fontWeight={600} fill="#7C8B88" letterSpacing={0.3}>
      {children}
    </text>
  );
}

const PNG_COLOR = "#4F5B66";
const ELEC_COLOR = "#14804A";
const HP_COLOR = "#6B3FA0";
const BIO_COLOR = "#8A5A00";
const NAME_IN_VIEW: Record<SystemId, string> = { png: "the PNG heater", elec: "the electric heater", combo: "the electric heater and heat pump", bio: "the biomass heater" };

export default function IsoPlant({ inputs, model, system }: { inputs: Inputs; model: Model; system: SystemId }) {
  const t = model.temps;
  const s = model.systems[system];
  const pngOn = s.qFromPng > 1;
  const elecOn = s.qFromElec > 1;
  const hpOn = system === "combo";
  const bioOn = system === "bio";
  const powerOn = elecOn || hpOn;
  const oilFeed = hpOn ? t.oilPreheated : t.ambient;
  const otherOnHp = hpOn && inputs.otherLowTempC <= inputs.hpSinkC - 5;
  const plume = (at: V3, fill: string): Item => {
    const [px, py] = P(...at);
    return {
      kind: "raw",
      el: (
        <g className="plume">
          <ellipse cx={px + 6} cy={py} rx={15} ry={9} fill={fill} opacity={0.85} />
          <ellipse cx={px + 20} cy={py - 16} rx={21} ry={12} fill={fill} opacity={0.65} />
        </g>
      ),
      bounds: { x: px - 12, y: py - 30, w: 56, h: 42 },
    };
  };

  const items: Item[] = [];
  const add = (...it: Item[]) => items.push(...it);
  const raw = (el: ReactNode, bounds?: Rect): Item => ({ kind: "raw", el, bounds });
  /** Cladding bands round a vertical vessel. */
  const bands = (cx: number, cy: number, r: number, zs: number[]) =>
    raw(
      <g>
        {zs.map((z) => {
          const [bx, by] = P(cx, cy, z);
          const rx = r * U * 1.2247;
          const ry = r * U * 0.7071;
          return <path key={z} d={`M ${bx - rx} ${by} A ${rx} ${ry} 0 0 0 ${bx + rx} ${by}`} fill="none" stroke={INK} strokeOpacity={0.45} strokeWidth={0.9} />;
        })}
      </g>,
    );
  /** A window on a face in the plane y = const, glowing with the fire behind it. */
  const fireWindow = (x0: number, x1: number, y: number, z0: number, z1: number, title: string) =>
    raw(
      <g>
        <title>{title}</title>
        <polygon points={pts([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]])} fill="#E8651A" stroke={INK} strokeWidth={0.9} />
        <polygon className="fire" points={pts([[x0 + 0.06, y, z0 + 0.05], [x1 - 0.06, y, z0 + 0.05], [(x0 + x1) / 2, y, z1 - 0.05]])} fill="#FFD75A" />
      </g>,
    );
  /** Lines drawn on a face in the plane y = const (cooling fins, louvres). */
  const faceLines = (lines: [V3, V3][]) =>
    raw(
      <g>
        {lines.map((l, k) => (
          <polyline key={k} points={pts(l)} stroke={INK} strokeOpacity={0.5} strokeWidth={0.9} fill="none" />
        ))}
      </g>,
    );

  // solar array along the back wall
  add({
    kind: "raw",
    el: (
      <g>
        <title>Solar supply: daytime power rate</title>
        {[0.4, 1.3, 2.2].map((y0) =>
          [16.0, 18.6, 21.2, 23.8].map((x0) => (
            <polygon key={`${x0}-${y0}`} points={pts([[x0, y0, 0.75], [x0 + 2.3, y0, 0.75], [x0 + 2.3, y0 + 0.7, 0.2], [x0, y0 + 0.7, 0.2]])} fill="#2C4E73" stroke="#DCE6F0" strokeWidth={0.8} />
          )),
        )}
      </g>
    ),
    bounds: boxBounds([16, 0.4, 0.25], [10.1, 2.5, 0.5]),
  });

  // expansion tank
  for (const [lx, ly] of [[1.1, 1.0], [2.1, 1.0], [1.1, 2.0], [2.1, 2.0]]) add({ kind: "pipe", path: [[lx, ly, 0], [lx, ly, 3.9]], color: "#5E6E76", width: 1.6, flow: false });
  add({ kind: "cyl", at: [1.6, 1.5, 3.9], r: 0.72, h: 1.0, title: "Expansion tank" });
  add({ kind: "pipe", path: [[1.6, 2.2, 4.1], [1.6, 7.6, 4.1], [1.6, 7.6, 2.1], [3.4, 7.6, 2.1]], temp: t.expansion, width: 2.4, flow: false });

  // PNG heater and gas train
  add({ kind: "pipe", path: [[9.8, 0, 0.6], [9.8, 0.6, 0.6]], color: "#E3BE3F", width: 3.4, ghost: !pngOn });
  add({ kind: "box", at: [9.2, 0.6, 0], size: [1.2, 1.0, 0.9], tone: pngOn ? "gas" : "steel", ghost: !pngOn, title: "Gas meter and regulating skid" });
  add({ kind: "box", at: [3.2, 2.2, 0], size: [2.0, 2.0, 0.2], tone: "floor" });
  add({ kind: "cyl", at: [4.2, 3.2, 0.2], r: 1.15, h: 3.0, tone: pngOn ? "graphite" : "steel", ghost: !pngOn, title: "PNG thermic fluid heater" });
  add({ kind: "cyl", at: [4.2, 3.2, 3.2], r: 0.28, h: 3.2, tone: pngOn ? "dark" : "steel", ghost: !pngOn, title: "Flue stack" });
  if (pngOn) {
    add(bands(4.2, 3.2, 1.15, [0.9, 1.7, 2.5]));
    add(bands(4.2, 3.2, 0.28, [4.6, 5.6]));
    add(plume([4.2, 3.2, 6.9], "#CBD3D8"));
  }
  add({ kind: "box", at: [5.35, 2.8, 0.9], size: [0.9, 0.8, 0.7], tone: pngOn ? "gas" : "steel", ghost: !pngOn, title: "Gas burner" });
  add({ kind: "pipe", path: [[9.8, 1.6, 0.6], [9.8, 3.2, 0.6], [6.3, 3.2, 0.6], [6.3, 3.2, 1.0]], color: "#E3BE3F", width: 3.4, ghost: !pngOn });
  if (pngOn) {
    // gas train: slam-shut valve, then two safety shut-off valves before the burner
    add({ kind: "box", at: [9.62, 2.1, 0.42], size: [0.36, 0.36, 0.36], tone: "gas", title: "Slam-shut valve" });
    add({ kind: "box", at: [8.2, 3.02, 0.42], size: [0.36, 0.36, 0.36], tone: "gas", title: "Safety shut-off valve" });
    add({ kind: "box", at: [7.3, 3.02, 0.42], size: [0.36, 0.36, 0.36], tone: "gas", title: "Safety shut-off valve" });
    add(fireWindow(5.45, 5.8, 3.6, 1.05, 1.45, "Burner flame, seen through the sight port"));
    add({ kind: "box", at: [5.7, 4.0, 0], size: [0.75, 0.6, 0.6], tone: "dark", title: "Combustion air blower" });
    add({ kind: "pipe", path: [[6.08, 4.0, 0.45], [6.08, 3.6, 0.45], [6.08, 3.6, 1.2]], color: "#9AA5AE", width: 4, reverse: false });
  }

  // dough press, fryer, hood
  add({ kind: "box", at: [12.1, 4.1, 0], size: [1.3, 1.0, 1.25], title: "Dough press" });
  add({ kind: "box", at: [12.35, 4.25, 1.25], size: [0.8, 0.7, 0.9] });
  for (const [lx, ly] of [[13.7, 3.7], [21.1, 3.7], [13.7, 5.3], [21.1, 5.3]]) add({ kind: "box", at: [lx, ly, 0], size: [0.2, 0.2, 0.3], tone: "dark" });
  add({ kind: "box", at: [13.5, 3.6, 0.3], size: [8, 2, 0.8], title: "Continuous fryer" });
  add({
    kind: "raw",
    el: (
      <>
        <polygon points={pts([[13.75, 3.82, 1.1], [21.25, 3.82, 1.1], [21.25, 5.38, 1.1], [13.75, 5.38, 1.1]])} fill={tempColor(t.oilTank)} stroke={INK} strokeWidth={0.9}>
          <title>Frying oil</title>
        </polygon>
        <polyline className="shimmer" points={pts([[14.2, 4.2, 1.1], [20.8, 4.2, 1.1]])} stroke="#fff" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="14 22" strokeLinecap="round" />
        <polyline className="shimmer" points={pts([[14.6, 4.95, 1.1], [20.6, 4.95, 1.1]])} stroke="#fff" strokeOpacity={0.4} strokeWidth={2} strokeDasharray="10 26" strokeLinecap="round" />
      </>
    ),
  });
  add({ kind: "box", at: [21.5, 4.1, 0.75], size: [2.8, 1.0, 0.14], tone: "dark", title: "Take-off conveyor" });
  add({ kind: "box", at: [21.9, 4.3, 0.89], size: [2.0, 0.6, 0.12], tone: "gas" });
  add({ kind: "box", at: [16.0, 3.65, 2.3], size: [4.8, 1.9, 0.36], opacity: 0.8, title: "Fryer hood" });
  if (hpOn) add({ kind: "pipe", path: [[20.2, 4.6, 2.66], [20.2, 4.6, 4.3], [20.2, 11.4, 4.3], [20.2, 11.4, 1.9]], temp: t.exhaust, width: 9 });
  else {
    add({ kind: "pipe", path: [[20.2, 4.6, 2.66], [20.2, 4.6, 6.0]], temp: t.exhaust, width: 9 });
    add(plume([20.2, 4.6, 6.5], "#FFFFFF"));
  }

  // thermic fluid headers
  add({ kind: "pipe", path: [[4.2, 4.35, 2.6], [4.2, 7.0, 2.6], [6.2, 7.0, 2.6]], temp: t.tfSupply, ghost: !pngOn });
  add({ kind: "pipe", path: [[8.6, 7.6, 2.1], [3.4, 7.6, 2.1], [3.4, 4.3, 2.1], [3.4, 4.3, 0.8]], temp: t.tfReturn, ghost: !pngOn });
  add({ kind: "pipe", path: [[6.2, 7.0, 2.6], [14.9, 7.0, 2.6], [14.9, 8.9, 2.6], [14.9, 8.9, 0.9]], temp: t.tfSupply });
  add({ kind: "pipe", path: [[15.7, 8.9, 0.9], [15.7, 8.9, 2.1], [15.7, 7.6, 2.1], [8.6, 7.6, 2.1]], temp: t.tfReturn });

  add({ kind: "box", at: [13.0, 7.35, 1.85], size: [0.6, 0.5, 0.5], tone: "dark", title: "Thermic fluid circulation pump" });
  add({ kind: "box", at: [13.6, 7.4, 1.9], size: [0.55, 0.4, 0.4], tone: "electric", title: "Pump motor" });
  add({ kind: "pipe", path: [[14.9, 8.9, 1.68], [15.7, 8.9, 1.68]], temp: t.tfSupply, width: 2.6 });
  add({ kind: "box", at: [14.72, 8.72, 1.5], size: [0.36, 0.36, 0.36], tone: "panel", title: "Three-way valve holding oil temperature" });

  // oil loop
  add({ kind: "pipe", path: [[14.5, 5.6, 0.6], [14.5, 8.5, 0.6]], temp: t.oilFromFryer, width: 4.4 });
  add({ kind: "pipe", path: [[16.1, 8.5, 0.6], [16.1, 5.6, 0.6]], temp: t.oilToFryer, width: 4.4 });
  add({ kind: "box", at: [14.0, 8.5, 0.2], size: [2.6, 0.8, 0.7], title: "Oil heat exchanger" });
  add({ kind: "box", at: [14.12, 6.5, 0], size: [0.75, 0.6, 0.5], tone: "dark", title: "Oil circulation pump" });

  // power room
  add({ kind: "pipe", path: [[0, 12.25, 1.92], [2.5, 12.25, 1.92]], color: INK, width: 1.6, flow: false, ghost: !powerOn });
  add({ kind: "box", at: [1.2, 11.5, 0], size: [1.7, 1.5, 1.6], tone: powerOn ? "dark" : "steel", ghost: !powerOn, title: "Transformer" });
  if (powerOn) {
    for (const bx of [1.6, 2.05, 2.5]) add({ kind: "cyl", at: [bx, 12.25, 1.6], r: 0.07, h: 0.32, title: "HT bushing" });
    add(faceLines([1.4, 1.62, 1.84, 2.06, 2.28, 2.5, 2.72].map((fx) => [[fx, 13.0, 0.2], [fx, 13.0, 1.35]] as [V3, V3])));
  }
  add({ kind: "box", at: [3.5, 11.3, 0], size: [0.8, 1.8, 2.1], tone: elecOn ? "panel" : "steel", ghost: !elecOn, title: "Thyristor control panel" });
  add({ kind: "pipe", path: [[6.2, 11.9, 1.5], [6.2, 11.9, 2.6], [6.2, 7.0, 2.6]], temp: t.tfSupply, ghost: !elecOn });
  add({ kind: "box", at: [5.7, 11.2, 0], size: [3.4, 1.4, 0.3], tone: "dark", ghost: !elecOn });
  add({ kind: "box", at: [5.8, 11.3, 0.3], size: [3.2, 1.2, 1.2], tone: elecOn ? "electric" : "steel", ghost: !elecOn, title: "Electric thermic fluid heater" });
  add({ kind: "pipe", path: [[8.6, 7.6, 2.1], [8.6, 11.9, 2.1], [8.6, 11.9, 1.5]], temp: t.tfReturn, ghost: !elecOn });
  if (elecOn) {
    // heating element bundles glowing through the casing, each with its terminal box
    add(
      raw(
        <g className="glow">
          <title>Heating element bundles</title>
          {[11.6, 11.9, 12.2].map((gy) => (
            <polyline key={gy} points={pts([[6.05, gy, 1.5], [8.75, gy, 1.5]])} stroke={tempColor(t.film)} strokeWidth={2.4} strokeLinecap="round" fill="none" />
          ))}
        </g>,
      ),
    );
    for (const tx of [6.1, 7.15, 8.2]) add({ kind: "box", at: [tx, 12.5, 0.75], size: [0.6, 0.22, 0.6], tone: "panel", title: "Element terminal box" });
    add(faceLines([0.6, 1.0, 1.4, 1.8].map((fz) => [[3.6, 13.1, fz], [4.2, 13.1, fz]] as [V3, V3])));
    add({ kind: "pipe", path: [[2.9, 12.5, 0.08], [3.5, 12.5, 0.08]], color: "#35A06B", width: 3 });
    add({ kind: "pipe", path: [[4.3, 12.85, 0.08], [5.7, 12.85, 0.08]], color: "#35A06B", width: 3 });
  }

  // biomass yard
  add({ kind: "pipe", path: [[11.4, 11.6, 2.4], [11.4, 11.6, 2.6], [11.4, 7.0, 2.6]], temp: t.tfSupply, ghost: !bioOn, free: !bioOn });
  add({ kind: "pipe", path: [[12.4, 7.6, 2.1], [12.4, 11.2, 2.1]], temp: t.tfReturn, ghost: !bioOn, free: !bioOn });
  if (bioOn) {
    add({ kind: "box", at: [10.15, 12.0, 0], size: [0.55, 0.6, 0.55], tone: "dark", title: "Combustion air fan" });
    add({ kind: "pipe", path: [[10.7, 12.3, 0.3], [10.85, 12.3, 0.3]], color: "#9AA5AE", width: 4, flow: false });
  }
  add({ kind: "box", at: [10.8, 11.2, 0], size: [2.2, 1.8, 2.4], tone: bioOn ? "bio" : "steel", ghost: !bioOn, free: !bioOn, title: "Biomass thermic fluid heater" });
  if (bioOn) {
    add(faceLines([[[10.8, 13.0, 1.25], [13.0, 13.0, 1.25]], [[13.0, 11.2, 1.25], [13.0, 13.0, 1.25]]]));
    add(fireWindow(12.5, 12.88, 13.0, 0.4, 0.95, "Furnace grate, seen through the fire door"));
    // feed hopper on the furnace front, filled with pellets
    add({ kind: "box", at: [11.55, 13.0, 1.45], size: [0.85, 0.45, 0.75], title: "Feed hopper and screw feeder" });
    add(raw(<polygon points={pts([[11.62, 13.06, 2.2], [12.33, 13.06, 2.2], [12.33, 13.39, 2.2], [11.62, 13.39, 2.2]])} fill="#B8894A" stroke={INK} strokeWidth={0.7} />));
  }
  add({ kind: "pipe", path: [[13.0, 12.1, 2.0], [13.8, 12.1, 2.0]], temp: t.bioFlue, width: 7, ghost: !bioOn, free: !bioOn });
  if (bioOn) for (const [lx, ly] of [[13.9, 11.6], [15.1, 11.6], [13.9, 12.6], [15.1, 12.6]]) add({ kind: "pipe", path: [[lx, ly, 0], [lx, ly, 0.9]], color: "#5E6E76", width: 1.6, flow: false });
  add({ kind: "box", at: [14.05, 11.65, 0], size: [0.9, 0.9, 0.55], tone: bioOn ? "dark" : "steel", ghost: !bioOn, free: !bioOn, title: "Ash bin" });
  if (bioOn) {
    // dust hopper under the bag filter, dropping into the ash bin
    add(
      raw(
        <g>
          <title>Dust hopper</title>
          <polygon points={pts([[13.8, 12.7, 0.9], [15.2, 12.7, 0.9], [14.75, 12.4, 0.55], [14.25, 12.4, 0.55]])} fill="#D3DBD9" stroke={INK} strokeWidth={0.9} />
          <polygon points={pts([[15.2, 11.5, 0.9], [15.2, 12.7, 0.9], [14.75, 12.4, 0.55], [14.75, 11.9, 0.55]])} fill="#B7C3C1" stroke={INK} strokeWidth={0.9} />
        </g>,
      ),
    );
  }
  add({ kind: "box", at: [13.8, 11.5, 0.9], size: [1.4, 1.2, 1.7], tone: "steel", ghost: !bioOn, free: !bioOn, title: "Bag filter" });
  if (bioOn) add(faceLines([14.08, 14.36, 14.64, 14.92].map((fx) => [[fx, 12.7, 1.05], [fx, 12.7, 2.45]] as [V3, V3])));
  if (bioOn) {
    add({ kind: "pipe", path: [[15.2, 12.1, 1.4], [15.75, 12.1, 1.4], [15.75, 12.1, 0.6]], temp: t.bioFlue, width: 7 });
    add({ kind: "box", at: [15.45, 11.8, 0], size: [0.6, 0.6, 0.6], tone: "dark", title: "Induced draught fan" });
    add({ kind: "pipe", path: [[16.05, 12.1, 0.3], [16.2, 12.1, 0.3]], temp: t.bioFlue, width: 7, flow: false });
  } else add({ kind: "pipe", path: [[15.2, 12.1, 1.4], [16.1, 12.1, 1.4]], ghost: true, free: true });
  add({ kind: "cyl", at: [16.4, 12.1, 0], r: 0.3, h: 5.8, tone: bioOn ? "dark" : "steel", ghost: !bioOn, free: !bioOn, title: "Biomass flue stack" });
  if (bioOn) {
    add(bands(16.4, 12.1, 0.3, [2.4, 3.6, 4.8]));
    add(plume([16.4, 12.1, 6.3], "#D5D2C8"));
  }
  // stocking room: footprint grows with the floor area the model calls for
  const bio = model.systems.bio;
  const roomL = Math.max(1.9, Math.min(6.3, bio.storeM2 / 30));
  const pileH = Math.max(0.5, Math.min(1.25, inputs.bioStackHeightM * 0.4));
  const trucksWeek = Math.max(1, Math.round((bio.bioKgH * model.hoursYear) / 1000 / 52 / 15));
  if (bioOn) {
    // inclined belt carrying pellets from the stack up to the feed hopper
    const belt: V3[] = [[12.0, 16.7, pileH + 0.05], [12.0, 13.25, 2.5]];
    for (const [ly, lz] of [[15.3, 1.75], [14.2, 2.12]]) add({ kind: "pipe", path: [[12.0, ly, 0], [12.0, ly, lz]], color: "#5E6E76", width: 1.6, flow: false });
    add(
      raw(
        <g>
          <title>Belt conveyor carrying pellets to the heater</title>
          <polyline points={pts(belt)} stroke={INK} strokeWidth={11} strokeLinecap="round" fill="none" />
          <polyline points={pts(belt)} stroke="#6B7780" strokeWidth={8.6} strokeLinecap="round" fill="none" />
          <polyline className="flow" points={pts(belt)} stroke="#E0AE55" strokeWidth={4.8} strokeDasharray="0.1 7.9" strokeLinecap="round" fill="none" />
          <polyline className="flow" points={pts([[12.0, 13.25, 2.5], [12.0, 13.22, 2.22]])} stroke="#E0AE55" strokeWidth={3.6} strokeDasharray="0.1 7.9" strokeLinecap="round" fill="none" />
        </g>,
        boxBounds([11.8, 13.2, 1.3], [0.4, 3.4, 1.3]),
      ),
    );
    add({ kind: "box", at: [10.8, 16.1, 0], size: [roomL - 0.4, 1.3, pileH], tone: "wood", title: "Pellet stack" });
    add(
      raw(
        <g>
          {[16.35, 16.65, 16.95, 17.2].map((py) => (
            <polyline key={py} points={pts([[10.95, py, pileH], [10.25 + roomL, py, pileH]])} stroke="#7A5524" strokeWidth={2.6} strokeDasharray="0.1 5.9" strokeLinecap="round" fill="none" />
          ))}
        </g>,
      ),
    );
  }
  add({ kind: "box", at: [10.6, 15.9, 0], size: [roomL, 1.7, 1.7], tone: "steel", ghost: !bioOn, free: !bioOn, opacity: 0.3, title: "Biomass stocking room" });
  if (bioOn) {
    // delivery truck tipping pellets at the stocking room
    for (const wx of [18.1, 19.5, 20.75]) add({ kind: "box", at: [wx, 17.45, 0], size: [0.4, 0.15, 0.4], tone: "dark" });
    add({ kind: "box", at: [17.8, 16.4, 0.4], size: [2.3, 1.1, 1.15], tone: "wood", title: "Pellet delivery truck, 15 tonnes" });
    add(
      raw(
        <g>
          {[16.6, 16.9, 17.2].map((py) => (
            <polyline key={py} points={pts([[17.95, py, 1.55], [19.95, py, 1.55]])} stroke="#7A5524" strokeWidth={2.6} strokeDasharray="0.1 5.9" strokeLinecap="round" fill="none" />
          ))}
        </g>,
      ),
    );
    add({ kind: "box", at: [20.25, 16.5, 0.3], size: [0.85, 0.9, 1.05], tone: "dark", title: "Truck cab" });
  } else add({ kind: "pipe", path: [[12.0, 15.9, 1.3], [12.0, 13.0, 2.4]], ghost: true, free: true });

  // heat recovery
  add({ kind: "cyl", at: [25.6, 6.8, 0], r: 0.8, h: 2.2, title: "Fresh oil day tank" });
  add({ kind: "pipe", path: [[25.6, 7.6, 0.4], [25.6, 9.0, 0.4], [24.8, 9.0, 0.4]], temp: t.ambient, width: 3.4 });
  add({ kind: "pipe", path: [[23.4, 9.0, 0.4], [21.0, 9.0, 0.4], [21.0, 5.6, 0.4], [21.0, 5.6, 0.7]], temp: oilFeed, width: 3.4 });
  add({ kind: "box", at: [23.4, 8.6, 0.2], size: [1.4, 0.8, 0.6], tone: hpOn ? "pump" : "steel", ghost: !hpOn, title: "Fresh oil preheater" });
  add({ kind: "box", at: [19.4, 10.6, 0], size: [3.2, 1.7, 1.9], tone: hpOn ? "pump" : "steel", ghost: !hpOn, title: "High-temperature heat pump" });
  if (hpOn) {
    add(
      raw(
        <g>
          <title>Condenser fans</title>
          {[21.15, 22.0].map((fxp) => {
            const [fx, fy] = P(fxp, 11.45, 1.9);
            return (
              <g key={fxp}>
                <ellipse cx={fx} cy={fy} rx={0.34 * U * 1.2247} ry={0.34 * U * 0.7071} fill="#6B3FA0" stroke={INK} strokeWidth={0.9} />
                <ellipse cx={fx} cy={fy} rx={0.09 * U * 1.2247} ry={0.09 * U * 0.7071} fill="#C1ABE2" stroke={INK} strokeWidth={0.7} />
              </g>
            );
          })}
        </g>,
      ),
    );
    add(faceLines([0.45, 0.7, 0.95, 1.2, 1.45].map((fz) => [[19.65, 12.3, fz], [21.3, 12.3, fz]] as [V3, V3])));
    add({ kind: "pipe", path: [[22.0, 12.8, 0.7], [22.0, 12.3, 0.7]], temp: t.hpSink, width: 2.6, flow: false });
    add({ kind: "cyl", at: [22.0, 13.15, 0], r: 0.36, h: 1.05, tone: "pump", title: "Heat pump compressor" });
    add(bands(22.0, 13.15, 0.36, [0.45]));
  }
  add({ kind: "pipe", path: [[22.6, 11.1, 1.2], [24.1, 11.1, 1.2], [24.1, 9.4, 1.2], [24.1, 9.4, 0.8]], temp: t.hpSink, width: 3.4, ghost: !hpOn });
  add({ kind: "pipe", path: [[22.6, 11.9, 1.2], [27.3, 11.9, 1.2]], temp: otherOnHp ? t.otherLoad : t.ambient, width: 3.4, ghost: !otherOnHp });
  if (hpOn) add({ kind: "pipe", path: [[19.4, 12.0, 0.3], [18.4, 12.0, 0.3], [18.4, 13.6, 0.3]], temp: t.condensate, width: 2.6 });

  const labels: Label[] = [
    { at: [14.3, 4.6, 1.1], temp: t.oilTank, label: "Frying oil in the tank", hero: true },
    { at: [10.4, 7.0, 2.6], temp: t.tfSupply, label: "Thermic fluid supply", dir: [0.3, -1] },
    { at: [11.6, 7.6, 2.1], temp: t.tfReturn, label: "Thermic fluid return", dir: [-0.5, 1] },
    { at: [14.5, 7.2, 0.6], temp: t.oilFromFryer, label: "Oil leaving fryer" },
    { at: [16.1, 7.2, 0.6], temp: t.oilToFryer, label: "Oil back to fryer" },
    { at: [12.75, 4.6, 2.15], temp: t.ambient, label: "Dough in" },
    { at: [23.6, 4.6, 1.0], temp: t.productOut, label: "Bhujia out" },
    { at: [20.2, 4.6, hpOn ? 3.9 : 4.6], temp: t.exhaust, label: "Fryer vapour" },
    { at: [25.6, 6.8, 2.2], temp: t.ambient, label: "Fresh oil" },
    { at: [21.0, 7.6, 0.4], temp: oilFeed, label: hpOn ? "Preheated oil feed" : "Oil feed" },
    { at: [1.6, 1.5, 4.9], temp: t.expansion, label: "Expansion tank" },
  ];
  labels.push({ at: [13.5, 7.85, 2.1], value: `${int(model.tfFlowM3H)} m³/h`, label: "Thermic fluid pump", color: "#35434D", dir: [-0.2, 1] });
  if (powerOn) labels.push({ at: [24.9, 0.75, 0.5], value: `₹${inputs.powerSolar.toFixed(2)}/kWh`, label: "Power in solar hours", color: "#2C4E73", dir: [0.6, -1] });
  if (pngOn) {
    labels.push({ at: [4.2, 3.2, 6.4], temp: t.flue, label: "Flue gas at stack" });
    labels.push({ at: [9.8, 1.1, 0.9], value: `${int(s.pngScmH)} SCM/h`, label: "PNG burned", color: PNG_COLOR });
  }
  if (elecOn) {
    labels.push({ at: [7.4, 12.5, 1.5], temp: t.film, label: "Heater element film" });
    labels.push({ at: [3.9, 12.2, 2.1], value: `${int(s.elecHeaterKw)} kW`, label: "Electric heater draw", color: ELEC_COLOR });
  }
  if (bioOn) {
    labels.push({ at: [16.4, 12.1, 5.8], temp: t.bioFlue, label: "Flue gas at stack" });
    labels.push({ at: [12.0, 14.8, 1.95], value: `${int(s.bioKgH)} kg/h`, label: "Pellets fed to the heater", color: BIO_COLOR, dir: [-1, -0.3] });
    labels.push({ at: [19.0, 17.5, 1.55], value: `${trucksWeek} a week`, label: "Pellet trucks, 15 t each", color: BIO_COLOR, dir: [0.5, 1] });
    labels.push({ at: [10.6 + roomL / 2, 17.6, 1.7], value: `${int(s.storeM2)} m²`, label: `Stocking room: ${int(s.stockKg / 1000)} t, ${inputs.bioStockDays} days`, color: BIO_COLOR, dir: [0.3, 1] });
    labels.push({ at: [14.5, 12.7, 1.8], value: `${PM_LIMIT_MG} mg/Nm³`, label: "Dust limit after bag filter", color: "#596570", dir: [0.6, 1] });
    labels.push({ at: [14.5, 12.55, 0.3], value: `${int(s.ashKgH)} kg/h`, label: "Ash to remove", color: "#35434D", dir: [0, 1] });
  }
  if (hpOn) {
    labels.push({ at: [24.1, 10.4, 1.2], temp: t.hpSink, label: "Heat pump delivery" });
    if (otherOnHp) labels.push({ at: [27.3, 11.9, 1.2], temp: t.otherLoad, label: "Plant hot water" });
    labels.push({ at: [20.4, 12.3, 1.0], temp: t.hpEvap, label: "Heat pump evaporator" });
    labels.push({ at: [18.4, 13.6, 0.3], temp: t.condensate, label: "Condensate" });
    labels.push({ at: [21.9, 12.3, 1.5], value: `${int(s.hpKw)} kW in, ${int(s.qHeatPump)} kW heat`, label: `Heat pump, ${model.cop.toFixed(1)} units of heat per unit of power`, color: HP_COLOR });
  }
  const placed = place(labels, items);

  const grid: V3[][] = [];
  for (let gx = 0; gx <= 28; gx += 2) grid.push([[gx, 0, 0], [gx, DEPTH, 0]]);
  for (let gy = 0; gy <= DEPTH; gy += 2) grid.push([[0, gy, 0], [28, gy, 0]]);

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`Isometric view of the fryer line heated by ${NAME_IN_VIEW[system]}, with the temperature at each point`}>
      <defs>
        {(Object.keys(TONES) as Tone[]).map((tone) => (
          <linearGradient key={tone} id={`cyl-${tone}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor={TONES[tone][1]} />
            <stop offset="0.42" stopColor={TONES[tone][0]} />
            <stop offset="1" stopColor={TONES[tone][2]} />
          </linearGradient>
        ))}
        <linearGradient id="ramp" x1="0" x2="1">
          {[20, 60, 100, 150, 205, 260, 320].map((v) => (
            <stop key={v} offset={(v - 20) / 300} stopColor={tempColor(v)} />
          ))}
        </linearGradient>
      </defs>

      {/* floor */}
      <polygon points={pts([[0, 0, 0], [28, 0, 0], [28, DEPTH, 0], [0, DEPTH, 0]])} fill="#E3EAE7" stroke="#9BAAA6" strokeWidth={1.2} />
      <polygon points={pts([[0, DEPTH, 0], [28, DEPTH, 0], [28, DEPTH, -0.35], [0, DEPTH, -0.35]])} fill="#C3CECB" stroke="#9BAAA6" />
      <polygon points={pts([[28, 0, 0], [28, DEPTH, 0], [28, DEPTH, -0.35], [28, 0, -0.35]])} fill="#AEBBB8" stroke="#9BAAA6" />
      {grid.map((g, k) => (
        <polyline key={k} points={pts(g)} stroke="#D3DCD9" strokeWidth={0.8} fill="none" />
      ))}
      <polygon points={pts([[0.5, 10.4, 0], [9.8, 10.4, 0], [9.8, 14.6, 0], [0.5, 14.6, 0]])} fill="#D9E6DE" stroke="#9FBFAC" strokeDasharray="5 4" />
      <polygon points={pts([[17.6, 9.8, 0], [27.6, 9.8, 0], [27.6, 14.6, 0], [17.6, 14.6, 0]])} fill="#E3DDEE" stroke="#B3A3CF" strokeDasharray="5 4" />
      <FloorText at={[0.9, 15.7]}>Power room</FloorText>
      <FloorText at={[5.4, 1.3]}>Heater yard</FloorText>
      <FloorText at={[13.6, 3.0]}>Fryer line</FloorText>
      <polygon points={pts([[10.3, 10.4, 0], [17.2, 10.4, 0], [17.2, 17.8, 0], [10.3, 17.8, 0]])} fill="#EFE6D2" stroke="#C9B58A" strokeDasharray="5 4" />
      <polygon points={pts([[17.5, 15.9, 0], [21.6, 15.9, 0], [21.6, 17.8, 0], [17.5, 17.8, 0]])} fill="#EFE6D2" stroke="#C9B58A" strokeDasharray="5 4" />
      <FloorText at={[22.6, 14.3]}>Heat recovery</FloorText>
      <FloorText at={[12.9, 15.6]}>Biomass yard</FloorText>

      {items.map(renderItem)}

      {placed.map((p, k) => {
        const hero = !!p.hero;
        const meter = !!p.color;
        const bar = hero ? 7 : 5;
        return (
          <g key={k}>
            <line x1={p.ax} y1={p.ay} x2={p.lx} y2={p.ly} stroke={meter ? p.color : INK} strokeWidth={0.9} />
            <circle cx={p.ax} cy={p.ay} r={3.2} fill="#fff" stroke={meter ? p.color : INK} strokeWidth={1.2} />
            <rect x={p.rect.x} y={p.rect.y} width={p.rect.w} height={p.rect.h} rx={hero ? 6 : 4} fill={meter ? p.color : "#fff"} stroke={meter ? p.color : INK} strokeWidth={hero ? 1.4 : 0.9} />
            {meter ? null : <rect x={p.rect.x} y={p.rect.y} width={bar} height={p.rect.h} rx={hero ? 3 : 2} fill={tempColor(p.temp ?? 30)} />}
            <text x={p.rect.x + (hero ? 16 : 11)} y={p.rect.y + (hero ? 22 : 15.5)} fontSize={hero ? 21 : 14.5} fontWeight={600} className="num" fill={meter ? "#fff" : "#10262E"}>
              {p.text}
            </text>
            <text x={p.rect.x + (hero ? 16 : 11)} y={p.rect.y + (hero ? 38 : 28)} fontSize={hero ? 12 : 10.5} fill={meter ? "#fff" : "#4A5F66"}>
              {p.label}
            </text>
          </g>
        );
      })}

      <g transform={`translate(28 ${VH - 46})`}>
        <rect width={250} height={10} rx={5} fill="url(#ramp)" stroke={INK} strokeWidth={0.8} />
        {[30, 100, 150, 205, 300].map((v) => (
          <g key={v} transform={`translate(${((v - 20) / 300) * 250} 0)`}>
            <line y1={10} y2={15} stroke={INK} />
            <text y={28} fontSize={11} textAnchor="middle" fill="#4A5F66" className="num">
              {v}°C
            </text>
          </g>
        ))}
        <text x={270} y={10} fontSize={11.5} fill="#4A5F66">
          Pipe and tag colours show temperature. Dashed outlines are equipment not in use.
        </text>
      </g>
    </svg>
  );
}
