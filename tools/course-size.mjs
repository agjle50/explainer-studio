#!/usr/bin/env node
// Moved to tools/write/course-size.mjs in v2.0 (run it as `node es.mjs course-size`); this forwarder keeps old commands working until v3.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./write/course-size.mjs", import.meta.url)), ...process.argv.slice(2)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
