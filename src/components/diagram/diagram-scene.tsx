import { BADGE, edgeLabel, groupHeader, HEADER, ICON, ICON_GAP, ROW, textBlock, textWidth, TILE, type TextLine } from "@/domain/layout/size";
import type { Point, Scene, SceneNode } from "@/domain/layout/types";
import { PALETTES, tint, type Palette } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import { CardIcon, IconTile, NodeIcon } from "./node-icon";

const FONT = "ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif";

function Outline({ n, ...paint }: { n: Scene["nodes"][number] } & React.SVGProps<SVGPathElement>) {
  const { x, y, width: w, height: h } = n;
  if (n.fields) return <path {...paint} d={box(x, y, w, h, 8)} />;
  if (n.shape === "diamond") return <path {...paint} strokeLinejoin="round" d={`M ${x + w / 2} ${y} L ${x + w} ${y + h / 2} L ${x + w / 2} ${y + h} L ${x} ${y + h / 2} Z`} />;
  if (n.shape === "cylinder") return <path {...paint} d={`M ${x} ${y + 9} v ${h - 18} a ${w / 2} 9 0 0 0 ${w} 0 v ${18 - h} a ${w / 2} 9 0 0 0 ${-w} 0`} />;
  return <path {...paint} d={box(x, y, w, h, n.shape === "pill" ? h / 2 : 8)} />;
}

const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M ${x + r} ${y} h ${w - 2 * r} a ${r} ${r} 0 0 1 ${r} ${r} v ${h - 2 * r} a ${r} ${r} 0 0 1 ${-r} ${r} h ${2 * r - w} a ${r} ${r} 0 0 1 ${-r} ${-r} v ${2 * r - h} a ${r} ${r} 0 0 1 ${r} ${-r} Z`;

function Lines({ lines, x, y, p, color, middle }: { lines: TextLine[]; x: number; y: number; p: Palette; color?: string; middle?: boolean }) {
  return lines.map((l, i) => (
    <text key={i} x={x} y={y + l.y} textAnchor={middle ? "middle" : undefined} fontSize={l.size} fontWeight={l.bold ? 700 : 400} fill={l.bold ? (color ?? p.text) : p.muted}>{l.text}</text>
  ));
}

/** The colour of a connection, light enough to follow on a dark page. */
const line = (e: { color?: string }, p: Palette) => tint(e.color, p.text, p.background === PALETTES.dark.background ? 0.65 : 1) ?? p.edge;

/** A service: its tile, and its name with the small text below or beside it. */
function Card({ n, tile, p }: { n: SceneNode; tile: NonNullable<SceneNode["tile"]>; p: Palette }) {
  const [x, y] = [n.x + tile.x, n.y + tile.y];
  const text = textBlock(n);
  return (
    <g data-node={n.id} className="cursor-pointer">
      {/* All of it can be clicked, also between the tile and the name. */}
      <rect x={n.x} y={n.y} width={n.width} height={n.height} fill="transparent" />
      <CardIcon name={n.icon!} x={x} y={y} palette={p} color={n.color} />
      <rect data-outline="" x={x - 4} y={y - 4} width={TILE + 8} height={TILE + 8} rx={11} fill="none" stroke="none" />
      <Lines lines={text.lines} x={tile.side ? x + TILE + 10 : x + TILE / 2} y={tile.side ? n.y + (n.height - text.height) / 2 : y + TILE + 8} p={p} middle={!tile.side} />
    </g>
  );
}

function Node({ n, p }: { n: SceneNode; p: Palette }) {
  if (n.tile) return <Card n={n} tile={n.tile} p={p} />;
  if (n.shape === "text" && !n.fields) {
    return (
      <g data-node={n.id} className="cursor-pointer">
        <rect data-outline="" x={n.x} y={n.y} width={n.width} height={n.height} rx={4} fill="transparent" stroke="none" />
        <Lines lines={textBlock(n, 260).lines} x={n.x + 6} y={n.y + 4} p={p} color={n.color} />
      </g>
    );
  }
  const notes = n.fields ? [] : (n.note?.split("\n") ?? []);
  const stroke = n.color ?? p.border;
  const cx = n.x + n.width / 2;
  const cy = n.y + n.height / 2 + (n.shape === "cylinder" && !n.fields ? 7 : 0);
  const icon = n.icon ? ICON + ICON_GAP : 0;
  const left = cx - (icon + textWidth(n.label)) / 2;
  /** The name moves up to make room for the small text. */
  const lift = notes.length * 9;
  return (
    <g data-node={n.id} className="cursor-pointer">
      <Outline n={{ ...n, y: n.y + 1.5 }} fill={p.shadow} fillOpacity={0.06} />
      <Outline n={n} fill={n.shape === "diamond" && !n.color ? p.decision : p.node} />
      <Outline n={n} data-outline="" fill={n.color ?? p.node} fillOpacity={n.color ? 0.08 : 0} stroke={stroke} strokeWidth={1.4} />
      {n.fields ? (
        <>
          <path d={`M ${n.x} ${n.y + HEADER} h ${n.width}`} stroke={stroke} />
          {n.icon && <IconTile name={n.icon} x={n.x + 10} y={n.y + 9} size={26} palette={p} color={n.color} />}
          <text x={n.x + (n.icon ? 46 : 14)} y={n.y + 27} fontSize={14} fontWeight={600} fill={p.text}>{n.label}</text>
          {n.fields.map((f, i) => (
            <g key={`${f.name}${i}`} fontSize={12.5}>
              <text x={n.x + 14} y={n.y + HEADER + 20 + i * ROW} fill={p.text}>{f.name}</text>
              <text x={n.x + n.width - 14} y={n.y + HEADER + 20 + i * ROW} textAnchor="end" fill={p.muted}>{[f.type, ...f.flags].join(" ")}</text>
            </g>
          ))}
        </>
      ) : (
        <>
          {n.shape === "cylinder" && <path d={`M ${n.x} ${n.y + 9} a ${n.width / 2} 9 0 0 0 ${n.width} 0`} fill="none" stroke={stroke} strokeWidth={1.5} />}
          {n.icon && <IconTile name={n.icon} x={left} y={cy - ICON / 2} size={ICON} palette={p} color={n.color} />}
          <text x={left + icon + textWidth(n.label) / 2} y={cy + 5 - lift} textAnchor="middle" fontSize={14} fontWeight={600} fill={p.text}>{n.label}</text>
          {notes.map((t, i) => <text key={i} x={left + icon + textWidth(n.label) / 2} y={cy + 23 + i * 18 - lift} textAnchor="middle" fontSize={12.5} fill={p.muted}>{t}</text>)}
        </>
      )}
    </g>
  );
}

/** The number of the step in a circle, and the label after it. */
export function EdgeText({ index, e, at, p }: { index: number; e: Scene["edges"][number]; at: Point; p: Palette }) {
  const { width, badge } = edgeLabel(e);
  const left = at.x - width / 2;
  return (
    <g data-edge={index} className="cursor-pointer">
      {e.label && <rect x={left} y={at.y - 10} width={width} height={20} rx={6} fill={p.background} />}
      {e.step && (
        <g data-step={e.label ? "label" : "alone"}>
          <rect x={left} y={at.y - BADGE / 2} width={badge} height={BADGE} rx={BADGE / 2} fill={e.color ?? p.step} stroke={p.background} strokeWidth={2} />
          <text x={left + badge / 2} y={at.y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#ffffff">{e.step}</text>
        </g>
      )}
      {e.label && <text x={left + badge + (width - badge) / 2} y={at.y + 4} textAnchor="middle" fontSize={12.5} fontWeight={500} fill={e.color ? line(e, p) : p.muted}>{e.label}</text>}
    </g>
  );
}

/** Each colour has its own arrow head, since not every program can take the colour from the line. */
const arrow = (color: string) => `arrow-${color.slice(1)}`;

/** The drawing itself, as SVG children. Colours are literal so the markup exports as is. */
export function DiagramScene({ scene, palette: p }: { scene: Scene; palette: Palette }) {
  const fill = (g: { color?: string }) => tint(g.color, p.background, 0.06) ?? p.group;
  return (
    <g fontFamily={FONT}>
      <defs>
        {[...new Set([p.edge, ...scene.edges.map((e) => line(e, p))])].map((color) => (
          <marker key={color} id={arrow(color)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
          </marker>
        ))}
      </defs>
      {scene.title && <text x={scene.title.x} y={scene.title.y} textAnchor="middle" fontSize={24} fontWeight={700} fill={p.text}>{scene.title.text}</text>}
      {scene.groups.map((g) => (
        <g key={g.id} data-group={g.id} className="cursor-pointer">
          <rect data-outline="" x={g.x} y={g.y} width={g.width} height={g.height} rx={4} fill={fill(g)} stroke={g.color ?? p.edge} strokeOpacity={g.color ? 0.6 : 0.55} strokeWidth={1.3} />
        </g>
      ))}
      {scene.lifelines.map((l, i) => (
        <path key={i} d={`M ${l.x} ${l.y1} V ${l.y2}`} stroke={p.border} strokeDasharray="4 4" />
      ))}
      {scene.edges.map((e, i) => (
        <path key={i} data-edge={i} d={roundedPath(e.points, 8)} fill="none" stroke={line(e, p)} strokeWidth={1.8} strokeDasharray={e.dashed ? "6 4" : undefined} markerEnd={`url(#${arrow(line(e, p))})`} markerStart={e.both ? `url(#${arrow(line(e, p))})` : undefined} />
      ))}
      {/* Above the connections, so that none runs through a name. */}
      {scene.groups.map((g) => (
        <g key={g.id} data-group={g.id} data-header="" className="cursor-pointer">
          <rect x={g.x + 9} y={g.y + 8} width={groupHeader(g)} height={28} rx={4} fill={fill(g)} />
          {g.icon && <NodeIcon name={g.icon} x={g.x + 16} y={g.y + 12} size={20} color={g.color ?? p.muted} />}
          <text x={g.x + (g.icon ? 43 : 18)} y={g.y + 27} fontSize={14} fontWeight={700} fill={g.color ? (tint(g.color, p.text, 0.6) ?? g.color) : p.text}>{g.label}</text>
        </g>
      ))}
      {scene.nodes.map((n) => (
        <Node key={n.id} n={n} p={p} />
      ))}
      {scene.edges.map((e, i) => e.labelAt && <EdgeText key={i} index={i} e={e} at={e.labelAt} p={p} />)}
    </g>
  );
}
