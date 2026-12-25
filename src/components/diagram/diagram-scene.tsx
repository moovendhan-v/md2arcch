import { HEADER, iconSize, ROW, textWidth } from "@/domain/layout/size";
import type { Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import { NodeIcon } from "./node-icon";

const FONT = "ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif";

function Node({ n, p }: { n: Scene["nodes"][number]; p: Palette }) {
  const stroke = n.color ?? p.border;
  const cx = n.x + n.width / 2;
  const cy = n.y + n.height / 2;
  const box = { fill: p.node, stroke, strokeWidth: 1.5 };

  if (n.fields) {
    return (
      <g data-line={n.line} data-node={n.id} className="cursor-pointer">
        <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={8} {...box} />
        <path d={`M ${n.x} ${n.y + HEADER} h ${n.width}`} stroke={stroke} />
        {n.icon && <NodeIcon name={n.icon} x={n.x + 10} y={n.y + 7} color={n.color ?? p.accent} />}
        <text x={cx} y={n.y + 22} textAnchor="middle" fontSize={13} fontWeight={600} fill={p.text}>{n.label}</text>
        {n.fields.map((f, i) => (
          <g key={`${f.name}${i}`} fontSize={12}>
            <text x={n.x + 12} y={n.y + HEADER + 18 + i * ROW} fill={p.text}>{f.name}</text>
            <text x={n.x + n.width - 12} y={n.y + HEADER + 18 + i * ROW} textAnchor="end" fill={p.muted}>{[f.type, ...f.flags].join(" ")}</text>
          </g>
        ))}
      </g>
    );
  }

  const size = n.icon ? iconSize(n.icon) : 0;
  const textX = n.icon ? cx + (size + 8) / 2 : cx;
  return (
    <g data-line={n.line} data-node={n.id} className="cursor-pointer">
      {n.shape === "diamond" ? (
        <path d={`M ${cx} ${n.y} L ${n.x + n.width} ${cy} L ${cx} ${n.y + n.height} L ${n.x} ${cy} Z`} {...box} />
      ) : n.shape === "cylinder" ? (
        <g {...box}>
          <path d={`M ${n.x} ${n.y + 8} v ${n.height - 16} a ${n.width / 2} 8 0 0 0 ${n.width} 0 v ${16 - n.height}`} />
          <ellipse cx={cx} cy={n.y + 8} rx={n.width / 2} ry={8} />
        </g>
      ) : (
        <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={n.shape === "pill" ? n.height / 2 : 10} {...box} />
      )}
      {n.icon && <NodeIcon name={n.icon} size={size} x={textX - textWidth(n.label) / 2 - size - 8} y={cy - size / 2 + (n.shape === "cylinder" ? 6 : 0)} color={n.color ?? p.accent} />}
      <text x={textX} y={cy + (n.shape === "cylinder" ? 11 : 4.5)} textAnchor="middle" fontSize={13} fontWeight={500} fill={p.text}>{n.label}</text>
    </g>
  );
}

/** The drawing itself, as SVG children. Colours are literal so the markup exports as is. */
export function DiagramScene({ scene, palette: p }: { scene: Scene; palette: Palette }) {
  return (
    <g fontFamily={FONT}>
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={p.edge} />
        </marker>
      </defs>
      {scene.groups.map((g) => (
        <g key={g.id} data-line={g.line} className="cursor-pointer">
          <rect x={g.x} y={g.y} width={g.width} height={g.height} rx={14} fill={g.color ?? p.group} fillOpacity={g.color ? 0.08 : 0.6} stroke={g.color ?? p.border} strokeDasharray="5 4" />
          <text x={g.x + 16} y={g.y + 24} fontSize={12} fontWeight={600} fill={g.color ?? p.muted}>{g.label}</text>
        </g>
      ))}
      {scene.lifelines.map((l, i) => (
        <path key={i} d={`M ${l.x} ${l.y1} V ${l.y2}`} stroke={p.border} strokeDasharray="4 4" />
      ))}
      {scene.edges.map((e, i) => (
        <path key={i} data-edge={i} d={roundedPath(e.points)} fill="none" stroke={p.edge} strokeWidth={1.4} strokeDasharray={e.dashed ? "6 4" : undefined} markerEnd="url(#arrow)" markerStart={e.both ? "url(#arrow)" : undefined} />
      ))}
      {scene.nodes.map((n) => (
        <Node key={n.id} n={n} p={p} />
      ))}
      {scene.edges.map((e, i) =>
        e.label && e.labelAt ? (
          <g key={i} data-edge={i}>
            <rect x={e.labelAt.x - textWidth(e.label, 11) / 2 - 5} y={e.labelAt.y - 9} width={textWidth(e.label, 11) + 10} height={18} rx={4} fill={p.background} />
            <text x={e.labelAt.x} y={e.labelAt.y + 4} textAnchor="middle" fontSize={11} fill={p.muted}>{e.label}</text>
          </g>
        ) : null,
      )}
    </g>
  );
}
