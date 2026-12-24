import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { readFile } from "node:fs/promises";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(await readFile(resolve(repositoryRoot, "package.json"), "utf8"));

assert.equal(packageJson.type, "module", "The package must remain ESM.");
assert.equal(packageJson.exports?.["."].import, "./dist/index.js");
assert.equal(packageJson.exports?.["."].types, "./dist/index.d.ts");
assert.equal(packageJson.exports?.["./node"].import, "./dist/node.js");
assert.equal(packageJson.exports?.["./node"].types, "./dist/node.d.ts");

const rootApi = await import(packageJson.name);
assert.equal(typeof rootApi.MajikEvent, "function");
assert.equal(typeof rootApi.createMajikEvent, "function");
assert.equal(rootApi.createEvent, rootApi.createMajikEvent);
assert.equal(rootApi.MajikEvent.create, rootApi.createMajikEvent);
assert.equal(rootApi.EVENT_PROTOCOL_V1.version, 1);
assert.equal(typeof rootApi.EventRepositoryConflictError, "function");
assert.equal("NodeFileEventRepository" in rootApi, false,
  "The package root must not pull the Node filesystem adapter into consumers.");

const nodeApi = await import(packageJson.name + "/node");
assert.equal(typeof nodeApi.NodeFileEventRepository, "function");
assert.equal(typeof nodeApi.EventRepositoryBusyError, "function");

const npmResult = spawnSync("npm", ["pack", "--dry-run", "--json"], {
  cwd: repositoryRoot,
  encoding: "utf8",
  shell: process.platform === "win32",
});
if (npmResult.error) throw npmResult.error;
assert.equal(npmResult.status, 0,
  "npm pack --dry-run failed: " + (npmResult.stderr || npmResult.stdout));

const packedManifests = JSON.parse(npmResult.stdout);
assert.ok(Array.isArray(packedManifests) && packedManifests.length === 1);
const packedFiles = new Set(packedManifests[0].files.map((file) => file.path));

for (const requiredFile of [
  "dist/index.js",
  "dist/index.d.ts",
  "dist/majik-event.js",
  "dist/majik-event.d.ts",
  "dist/node.js",
  "dist/node.d.ts",
  "README.md",
  "LICENSE",
  "SECURITY.md",
  "API_REFERENCE.md",
  "CHANGELOG.md",
]) {
  assert.ok(packedFiles.has(requiredFile), "Package is missing " + requiredFile);
}

for (const file of packedFiles) {
  assert.equal(file.startsWith("src/"), false, "Source files must not leak into the package.");
  assert.equal(file.startsWith("test/"), false, "Tests must not leak into the package.");
  assert.equal(file.startsWith("scripts/"), false, "Development scripts must not leak into the package.");
}

process.stdout.write("Package entry points and npm pack contents verified (" +
  packedFiles.size + " files).\n");
