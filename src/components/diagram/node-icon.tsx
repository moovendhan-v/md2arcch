import { BRANDS, CLOUD, GENERIC } from "@/domain/icons/registry";
import { readable, type Palette } from "@/domain/render/palette";

interface Props {
  name: string;
  x: number;
  y: number;
  color: string;
  size?: number;
}

export function NodeIcon({ name, x, y, color, size = 20 }: Props) {
  const cloud = CLOUD[name];
  // Markup comes from the icon packages at build time, never from a diagram.
  if (cloud) return <svg x={x} y={y} width={size} height={size} viewBox={cloud.viewBox} dangerouslySetInnerHTML={{ __html: cloud.body }} />;
  const brand = BRANDS[name];
  if (brand) {
    return (
      <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24">
        <path d={brand.path} fill={color} />
      </svg>
    );
  }
  const Icon = GENERIC[name] ?? GENERIC.box;
  return <Icon x={x} y={y} width={size} height={size} color={color} />;
}

/** An icon on a tinted tile, in the brand's own colour. Vendor icons bring their own tile. */
export function IconTile({ name, x, y, size, palette, color }: Omit<Props, "color"> & { size: number; palette: Palette; color?: string }) {
  if (CLOUD[name]) return <NodeIcon name={name} x={x} y={y} size={size} color="" />;
  const brand = BRANDS[name];
  const tint = brand ? readable(`#${brand.hex}`, palette) : (color ?? palette.accent);
  const inner = size * 0.58;
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} rx={size / 4} fill={tint} fillOpacity={0.12} />
      <NodeIcon name={name} x={x + (size - inner) / 2} y={y + (size - inner) / 2} size={inner} color={tint} />
    </g>
  );
}
