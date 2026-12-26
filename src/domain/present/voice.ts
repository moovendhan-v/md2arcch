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
