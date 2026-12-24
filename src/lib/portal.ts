/**
 * Where dialogs, menus and tooltips render. The app leaves it unset (document.body);
 * embeds such as the React package point it at their own themed container.
 */
let root: HTMLElement | undefined;

export function setPortalRoot(el: HTMLElement | undefined) {
  root = el;
}

export const portalRoot = (): HTMLElement | undefined => root;
