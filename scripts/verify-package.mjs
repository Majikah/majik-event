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
assert.equal(packageJson.exports?.["./utils"].types, "./dist/core/utils/index.d.ts");
assert.equal(packageJson.exports?.["./utils"].import, "./dist/core/utils/index.js");
assert.equal(packageJson.exports?.["./utils"].default, "./dist/core/utils/index.js");

const rootApi = await import(packageJson.name);
assert.equal(typeof rootApi.MajikEvent, "function");
assert.equal(typeof rootApi.createMajikEvent, "function");
assert.equal(rootApi.createEvent, rootApi.createMajikEvent);
assert.equal(typeof rootApi.MajikEvent.create, "function");
assert.equal(typeof rootApi.MajikEvent.toTicketMetadata, "function");
assert.equal(typeof rootApi.MajikEvent.fromTicketMetadata, "function");
assert.equal(typeof rootApi.MajikEvent.buildPayload, "function");
assert.equal(typeof rootApi.MajikEvent.createPayload, "function");
assert.equal(typeof rootApi.MajikEvent.parsePayload, "function");
assert.equal(typeof rootApi.MajikEvent.inspectPayload, "function");
assert.equal(typeof rootApi.MajikEvent.createTicketLifecycle, "function");
assert.equal(typeof rootApi.MajikEvent.createTicketVerifier, "function");
assert.equal(typeof rootApi.MajikEvent.createTicketAdmissionService, "function");
assert.equal(rootApi.EVENT_PROTOCOL_V1.version, 1);
assert.equal(typeof rootApi.EventRepositoryConflictError, "function");
assert.equal(typeof rootApi.EventTicketLifecycle, "function");
assert.equal(typeof rootApi.EventTicketVerifier, "function");
assert.equal(typeof rootApi.EventTicketAdmissionService, "function");
assert.equal(typeof rootApi.createEventTicketLifecycle, "function");
assert.equal(typeof rootApi.createEventTicketVerifier, "function");
assert.equal(typeof rootApi.createEventTicketAdmissionService, "function");
assert.equal("NodeFileEventRepository" in rootApi, false,
  "The package root must not pull the Node filesystem adapter into consumers.");

const utilityApi = await import(packageJson.name + "/utils");
assert.equal(typeof utilityApi.isJsonValue, "function");
assert.equal(typeof utilityApi.canonicalJsonStringify, "function");
assert.equal(typeof utilityApi.buildEventPayload, "function");
assert.equal(typeof utilityApi.createEventPayload, "function");
assert.equal(typeof utilityApi.parseEventPayload, "function");
assert.equal(typeof utilityApi.inspectEventPayload, "function");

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

const packedOutput = JSON.parse(npmResult.stdout);

function getSinglePackedManifest(output, expectedPackageName) {
  let manifest;

  if (Array.isArray(output)) {
    // npm 11 and earlier return an array of pack results.
    assert.equal(output.length, 1,
      "npm pack must report exactly one package.");
    [manifest] = output;
  } else {
    // npm 12 returns an object keyed by package name.
    assert.ok(output !== null && typeof output === "object",
      "npm pack JSON must be an array or a package-name keyed object.");
    assert.deepEqual(Object.keys(output), [expectedPackageName],
      "npm pack must report exactly the current package.");
    manifest = output[expectedPackageName];
  }

  assert.ok(manifest !== null && typeof manifest === "object",
    "npm pack must return a package manifest.");
  assert.equal(manifest.name, expectedPackageName,
    "npm pack returned a manifest for an unexpected package.");
  assert.ok(Array.isArray(manifest.files),
    "npm pack manifest must include a files array.");

  return manifest;
}

// Keep the supported npm CLI output variants covered even when running on
// only one npm major version.
const compatibilityFixture = { name: packageJson.name, files: [] };
assert.equal(
  getSinglePackedManifest([compatibilityFixture], packageJson.name),
  compatibilityFixture,
  "The npm 11-and-earlier pack output shape must be supported.",
);
assert.equal(
  getSinglePackedManifest({ [packageJson.name]: compatibilityFixture }, packageJson.name),
  compatibilityFixture,
  "The npm 12 pack output shape must be supported.",
);

const packedManifest = getSinglePackedManifest(packedOutput, packageJson.name);
const packedFiles = new Set(packedManifest.files.map((file) => file.path));

for (const requiredFile of [
  "dist/index.js",
  "dist/index.d.ts",
  "dist/majik-event.js",
  "dist/majik-event.d.ts",
  "dist/node.js",
  "dist/node.d.ts",
  "dist/core/utils/index.js",
  "dist/core/utils/index.d.ts",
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
