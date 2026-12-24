import { BRANDS, GENERIC } from "@/domain/icons/registry";

export function NodeIcon({ name, x, y, color }: { name: string; x: number; y: number; color: string }) {
  const brand = BRANDS[name];
  if (brand) {
    return (
      <svg x={x} y={y} width={20} height={20} viewBox="0 0 24 24">
        <path d={brand.path} fill={color} />
      </svg>
    );
  }
  const Icon = GENERIC[name] ?? GENERIC.box;
  return <Icon x={x} y={y} width={20} height={20} color={color} />;
}
