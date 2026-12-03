#!/usr/bin/env node
// Moved to tools/setup/config.mjs in v2.0 (run it as `node es.mjs config`); this forwarder keeps old commands working until v3.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
export * from "./setup/config.mjs";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./setup/config.mjs", import.meta.url)), ...process.argv.slice(2)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
