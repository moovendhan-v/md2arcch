/** Voices made with a neural network name themselves so; older ones sound like a machine. */
const NATURAL = [/natural|neural/i, /premium/i, /enhanced|siri/i, /google|online/i];
const ROBOT = /espeak|compact|eloquence|albert|zarvox|trinoids|bells|bubbles|cellos|jester|organ|whisper|wobble|superstar|bad news|good news|boing|bahh/i;

/** The voice that sounds most like a person, in this language. Null leaves the choice to the browser. */
export function bestVoice<V extends Pick<SpeechSynthesisVoice, "name" | "lang" | "default">>(voices: V[], language: string): V | null {
  const code = (l: string) => l.replace("_", "-").toLowerCase();
  const [wanted, base] = [code(language), code(language).split("-")[0]];
  const score = (v: V) => {
    const at = NATURAL.findIndex((r) => r.test(v.name));
    return (at < 0 ? 0 : 40 - at * 8) + (code(v.lang) === wanted ? 5 : 0) + (v.default ? 1 : 0) - (ROBOT.test(v.name) ? 30 : 0);
  };
  const own = voices.filter((v) => code(v.lang).split("-")[0] === base);
  return own.length ? own.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
}

/** How long a sentence takes to say, in milliseconds, with the pause after it. */
const saying = (text: string) => text.length * 65 + 600;

/**
 * Whether reading can begin with the first of these lines and go on to the last without a wait: each one has to be made
 * by the time the ones before it are said. `pace` is the milliseconds it takes to make one letter, null while unknown,
 * and `hands` is how many lines are made side by side.
 */
export function canGoOn(lines: { text: string; made: boolean }[], pace: number | null, hands = 1): boolean {
  let said = 0;
  let work = 0;
  for (const { text, made } of lines) {
    if (!made) {
      if (pace === null) return false;
      work += text.length * pace;
      // However many hands there are, one line is made by one of them.
      if (Math.max(work / hands, text.length * pace) > said) return false;
    }
    said += saying(text);
  }
  return true;
}

/** What to make first: what is said now, then what follows, then what came before. */
export const inOrder = <T>(lines: T[], at: number): T[] => [...lines.slice(at), ...lines.slice(0, at).reverse()];
