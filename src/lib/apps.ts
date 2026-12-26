/** The apps that belong together. */
const HUB = "md2magic.cybertechmind.com";

export type AppId = "hub" | "docs" | "slides" | "arch";
export interface AppLink {
  id: AppId;
  name: string;
  makes: string;
  url: string;
}

/** Behind Md2Magic the links stay there, where one sign-in is enough for all of them. */
export function appLinks(host: string): AppLink[] {
  const together = host.endsWith(`.${HUB}`);
  const at = (id: "docs" | "slides" | "arch", start: string) => `https://${together ? `${id}.${HUB}` : `md2${id}.cybertechmind.com`}${start}`;
  return [
    { id: "hub", name: "Md2Magic", makes: "Dashboard", url: `https://${HUB}/dashboard` },
    { id: "docs", name: "md2docs", makes: "Documents", url: at("docs", "/app") },
    { id: "slides", name: "md2slides", makes: "Decks", url: at("slides", "/app") },
    { id: "arch", name: "md2arch", makes: "Diagrams", url: at("arch", "/") },
  ];
}
