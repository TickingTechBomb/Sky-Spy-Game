// Every script on the page shares one set of names. If two files both
// make the same name at the top (const, let, class or function), the
// second file stops loading. This test finds those clashes.
// Run it with:  node --test tests/*.test.js

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOP_LEVEL_NAME = /^(?:const|let|class|function|async function)\s+([A-Za-z_$][\w$]*)/gm;

function pageScripts() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  return [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map((match) => match[1]);
}

test("no two page scripts make the same top-level name", () => {
  const firstFile = new Map();
  const clashes = [];
  for (const file of pageScripts()) {
    const code = fs.readFileSync(path.join(ROOT, file), "utf8");
    for (const [, name] of code.matchAll(TOP_LEVEL_NAME)) {
      if (firstFile.has(name) && firstFile.get(name) !== file) clashes.push(`${name} in ${firstFile.get(name)} and ${file}`);
      else firstFile.set(name, file);
    }
  }
  assert.deepEqual(clashes, []);
});
