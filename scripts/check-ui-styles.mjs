import { globSync, readFileSync } from "node:fs";

import ts from "typescript";

for (const file of globSync("src/**/*.tsx")) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  function report(node, message) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    process.stderr.write(`${file}:${line + 1}: ${message}\n`);
    process.exitCode = 1;
  }

  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      // Rows, tabs, swatches and editing surfaces legitimately use native controls.
      // Only reject unambiguous replacements for the choice controls.
      if (!file.startsWith("src/components/ui/") && (tag === "select" || tag === "input")) {
        const type = node.attributes.properties.find(
          (attr) => ts.isJsxAttribute(attr) && attr.name.getText() === "type",
        )?.initializer;
        if (
          tag === "select" ||
          (type && ts.isStringLiteral(type) && ["radio", "checkbox", "range"].includes(type.text))
        ) {
          report(node, "Use Select, Radio, Checkbox or Slider from src/components/ui.");
        }
      }
      if (tag === "style") {
        report(node, "Use utilities on the owning component for static styles.");
      }
      for (const attr of node.attributes.properties) {
        if (!ts.isJsxAttribute(attr) || !attr.initializer) {
          continue;
        }
        if (attr.name.getText() !== "style" || !ts.isJsxExpression(attr.initializer)) {
          continue;
        }
        const value = attr.initializer.expression;
        if (
          value &&
          ts.isObjectLiteralExpression(value) &&
          value.properties.length &&
          value.properties.every((prop) => ts.isPropertyAssignment(prop) && ts.isLiteralExpression(prop.initializer))
        ) {
          report(attr, "Replace static inline styles with Tailwind utilities.");
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
