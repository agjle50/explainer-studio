// kit/glsl-loader.cjs: shader #include inlining, and lygia allowed only in a project marked non-commercial.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { resolveIncludes, LYGIA_REFUSED } = require(path.join(ROOT, "kit", "glsl-loader.cjs"));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "glsl-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const put = (rel, text) => {
  const f = path.join(tmp, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  return f;
};
// a fake lygia written the way the real one is: a bare sibling include and a relative one
put("node_modules/lygia/generative/fbm.glsl", '#include "snoise.glsl"\n#include "../math/mod289.glsl"\nfloat fbm(vec2 p){return snoise(p);}\n');
put("node_modules/lygia/generative/snoise.glsl", '#include "../math/mod289.glsl"\nfloat snoise(vec2 p){return 0.0;}\n');
put("node_modules/lygia/math/mod289.glsl", "float mod289(float x){return x;}\n");
const nodeModules = [path.join(tmp, "node_modules")];

describe("glsl loader", () => {
  it("inlines relative includes", () => {
    put("src/common.glsl", "float k = 1.0;\n");
    const f = put("src/a.frag", '#include "./common.glsl"\nvoid main(){}\n');
    const { code } = resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules });
    assert.match(code, /float k = 1\.0;/);
    assert.doesNotMatch(code, /#include/);
  });
  it("inlines lygia in a non-commercial project, each file once", () => {
    const f = put("src/b.frag", '#include "lygia/generative/fbm.glsl"\nvoid main(){}\n');
    const { code, files } = resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules, allowLygia: true });
    assert.match(code, /float fbm/);
    assert.match(code, /float snoise/);
    assert.equal(code.match(/float mod289/g).length, 1); // included by two files, inlined once
    assert.equal(files.length, 3);
    assert.doesNotMatch(code.replace(/\/\/[^\n]*/g, ""), /#include/);
  });
  it("refuses lygia unless the project is marked non-commercial", () => {
    const f = put("src/c.frag", '#include "lygia/generative/fbm.glsl"\n');
    assert.throws(
      () => resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules }),
      (e) => e.message.includes(LYGIA_REFUSED),
    );
    assert.throws(() => resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules, allowLygia: false }), /non-commercial/);
  });
  it("gives the licence reason even where lygia isn't installed (not a bare 'not found')", () => {
    const f = put("src/g.frag", '#include "lygia/generative/fbm.glsl"\n');
    assert.throws(() => resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules: [] }), /non-commercial/);
  });
  it("refuses lygia reached by a relative path too", () => {
    const f = put("src/e.frag", '#include "../node_modules/lygia/math/mod289.glsl"\n');
    assert.throws(() => resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules }), /non-commercial/);
    assert.match(resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules, allowLygia: true }).code, /float mod289/);
  });
  it("a missing include fails the build with its name", () => {
    const f = put("src/d.frag", '#include "./nope.glsl"\n');
    assert.throws(() => resolveIncludes(f, fs.readFileSync(f, "utf8"), { nodeModules }), /nope\.glsl/);
  });
});
