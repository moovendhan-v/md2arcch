import { BRANDS, CLOUD, GENERIC } from "@/domain/icons/registry";

export function NodeIcon({ name, x, y, color, size = 20 }: { name: string; x: number; y: number; color: string; size?: number }) {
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
