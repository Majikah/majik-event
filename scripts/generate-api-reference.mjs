import ts from "typescript";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const entryPoints = [
  { path: "src/index.ts", label: "Package root — @majikah/majik-event" },
  { path: "src/node.ts", label: "Node adapter — @majikah/majik-event/node" },
  { path: "src/core/utils/index.ts", label: "Utilities — @majikah/majik-event/utils" },
];
const program = ts.createProgram({
  rootNames: entryPoints.map(({ path }) => resolve(repositoryRoot, path)),
  options: {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
  },
});
const checker = program.getTypeChecker();

function symbolKind(symbol) {
  const resolved = symbol.flags & ts.SymbolFlags.Alias
    ? checker.getAliasedSymbol(symbol)
    : symbol;
  if (resolved.flags & ts.SymbolFlags.Class) return "class";
  const declaration = resolved.valueDeclaration;
  if (
    declaration &&
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer &&
    ts.isClassExpression(declaration.initializer)
  ) return "class";
  if (resolved.flags & ts.SymbolFlags.Function) return "function";
  if (resolved.flags & ts.SymbolFlags.Interface) return "interface";
  if (resolved.flags & ts.SymbolFlags.TypeAlias) return "type";
  if (resolved.flags & ts.SymbolFlags.Enum) return "enum";
  if (resolved.flags & ts.SymbolFlags.Variable) return "value";
  return "symbol";
}

const sections = [];
for (const entry of entryPoints) {
  const sourceFile = program.getSourceFile(resolve(repositoryRoot, entry.path));
  if (!sourceFile) throw new Error("Could not load API entry point: " + entry.path);
  const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
  if (!moduleSymbol) throw new Error("Could not resolve module exports: " + entry.path);
  const exports = checker.getExportsOfModule(moduleSymbol)
    .map((symbol) => ({ name: symbol.getName(), kind: symbolKind(symbol) }))
    .sort((left, right) => left.name.localeCompare(right.name));
  sections.push("### " + entry.label + "\n\n" +
    "| Export | Kind |\n| --- | --- |\n" +
    exports.map(({ name, kind }) => "| `" + name + "` | " + kind + " |").join("\n"));
}

const referencePath = resolve(repositoryRoot, "API_REFERENCE.md");
const current = await readFile(referencePath, "utf8");
const startMarker = "<!-- API-EXPORTS:START -->";
const endMarker = "<!-- API-EXPORTS:END -->";
const start = current.indexOf(startMarker);
const end = current.indexOf(endMarker);
if (start < 0 || end < start) throw new Error("API_REFERENCE.md is missing generated-export markers.");

const next = current.slice(0, start + startMarker.length) + "\n\n" +
  sections.join("\n\n") + "\n\n" + current.slice(end);
await writeFile(referencePath, next, "utf8");
process.stdout.write("API_REFERENCE.md updated from TypeScript package entry points.\n");
