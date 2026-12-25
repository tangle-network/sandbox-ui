import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseAst } from "vite";

/**
 * What a built module does to anything outside itself when it is imported: a script it loads only to run, or a call or
 * write on a global or on another module. Stylesheets are left out, because `sideEffects` in package.json covers them.
 */
export function importEffects(code) {
  const { body } = parseAst(code);
  const own = new Set();
  const declare = (pattern) => {
    if (!pattern) return;
    if (pattern.type === "Identifier") own.add(pattern.name);
    for (const part of pattern.properties ?? pattern.elements ?? []) declare(part?.value ?? part?.argument ?? part);
    if (pattern.left) declare(pattern.left);
  };
  for (const node of body) {
    const statement = node.declaration ?? node;
    if (statement.id) own.add(statement.id.name);
    for (const { id } of statement.declarations ?? []) declare(id);
  }
  const text = (node) => code.slice(node.start, node.end).replace(/\s+/g, " ").slice(0, 100);
  return body.flatMap((node) => {
    if (node.type === "ImportDeclaration") {
      const runs = node.specifiers.length === 0 && !node.source.value.startsWith(".") && !node.source.value.endsWith(".css");
      return runs ? [text(node)] : [];
    }
    if (/^(?:If|For|ForIn|ForOf|While|Try|Block)Statement$/.test(node.type)) return [text(node)];
    if (node.type !== "ExpressionStatement" || /^(?:Template)?Literal$/.test(node.expression.type)) return [];
    let target = node.expression;
    while (target && target.type !== "Identifier") target = target.left ?? target.callee ?? target.object ?? target.argument ?? target.expression;
    return target && own.has(target.name) ? [] : [text(node)];
  });
}

// The bundled xterm sets up its own classes when it is imported and touches nothing outside its file. It is in the
// terminal entry, or in a file of its own when another entry draws a terminal too.
const selfContained = /^terminal(?:-view-[^/]+)?\.js$/;

/** Reject a build whose `sideEffects` list leaves out a file that needs it: apps would drop that file without an error. */
export function assertListedImportEffects(dist, listed) {
  const found = readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js") && !selfContained.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => {
      const path = "./dist/" + relative(dist, file);
      return !listed.some((item) => item === path || (item.endsWith("/**") && path.startsWith(item.slice(0, -2))));
    })
    .flatMap((file) => importEffects(readFileSync(file, "utf8")).map((effect) => `${relative(dist, file)}: ${effect}`));
  if (found.length) {
    throw new Error(`These files act when they are imported. Add them to "sideEffects" in package.json, or move the work into a function:\n${found.join("\n")}`);
  }
}
