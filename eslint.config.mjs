import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [...nextVitals, ...nextTs, { ignores: [
    // Someone else's, already built.
    "public/voice/kokoro-*.js","node_modules/**", ".next/**", ".open-next/**", ".wrangler/**", "packages/*/dist/**", "next-env.d.ts"] }];

export default eslintConfig;
