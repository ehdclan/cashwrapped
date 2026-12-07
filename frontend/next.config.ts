import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const api = process.env.NEXT_PUBLIC_API_URL ?? "";

/** The forwarded address of port 3000 that goes with the API's forwarded port 8000, when testing on a phone
 * ("abc123-8000.euw.devtunnels.ms" → "abc123-3000.euw.devtunnels.ms"). Only that one address may use the dev
 * server: "**.devtunnels.ms" would let anyone's tunnel in too. */
function devTunnel() {
  const host = URL.canParse(api) ? new URL(api).hostname : "";
  return host.endsWith(".devtunnels.ms") ? [host.replace(/-8000\./, "-3000.")] : [];
}

export default function config(phase: string): NextConfig {
  // Statements and their passwords go to this address, so a live site must reach it over https.
  // Plain http is fine only for a build you try on your own computer (localhost).
  if (phase === PHASE_PRODUCTION_BUILD && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api)) {
    throw new Error(`NEXT_PUBLIC_API_URL must be the backend's https:// address, not "${api}"`);
  }
  return {
    // Every page is static, so `next build` writes plain files to out/, and Cloudflare serves them for free.
    // (A static export can't use cacheComponents or partialPrefetching, so they're off. No page needs them.)
    output: "export",
    allowedDevOrigins: devTunnel(),
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
}
