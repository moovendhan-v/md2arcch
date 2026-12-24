import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = {
  ...defineCloudflareConfig(),
  // `npm run build` runs OpenNext, so OpenNext must not call it back.
  buildCommand: "npm run build:next",
};

export default config;
