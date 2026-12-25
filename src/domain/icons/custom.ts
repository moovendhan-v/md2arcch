/** Icons people add themselves, written as `custom:name`. Drawn as pictures, so nothing inside them can run. */

const icons = new Map<string, string>();
const listeners = new Set<() => void>();

export const isCustom = (name: string) => name.startsWith("custom:");
export const customIcon = (name: string) => icons.get(name);

export function setCustomIcons(list: { icon: string; svg: string }[]) {
  icons.clear();
  for (const { icon, svg } of list) icons.set(icon, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  listeners.forEach((l) => l());
}

export function onCustomIcons(changed: () => void) {
  listeners.add(changed);
  return () => void listeners.delete(changed);
}

/** The custom icons a diagram's text uses. */
export const customIn = (source: string) => [...new Set(source.match(/\bcustom:[a-z0-9-]+/g) ?? [])];
export const ICON_ID = /^[a-z0-9-]{1,40}$/;
/** Where a custom icon is kept in a repository. */
export const iconPath = (icon: string) => `.md2arch/icons/${icon.replace(/^custom:/, "")}.svg`;
export const MAX_ICON = 200_000;
