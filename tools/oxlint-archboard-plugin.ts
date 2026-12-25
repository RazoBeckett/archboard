import { dirname, relative, resolve } from "node:path";

import { definePlugin, defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

const CHOICE_INPUT_TYPES = new Set(["radio", "checkbox", "range"]);
const STYLESHEET_EXTENSIONS = /\.(?:css|scss|sass|less)(?:$|\?)/;
const ALLOWED_STYLESHEETS = new Set(["src/styles/tailwind.css", "src/styles/fonts.css"]);

type FunctionNode = ESTree.Function | ESTree.ArrowFunctionExpression;

function returnedExpression(node: FunctionNode): ESTree.Expression | null {
  if (node.type === "ArrowFunctionExpression" && node.body.type !== "BlockStatement") {
    return node.body;
  }
  if (node.body?.type === "BlockStatement" && node.body.body.length === 1) {
    const statement = node.body.body[0];
    if (statement?.type === "ReturnStatement") {
      return statement.argument;
    }
  }
  return null;
}

function isConstAssertion(node: ESTree.TSAsExpression): boolean {
  return (
    node.typeAnnotation.type === "TSTypeReference" &&
    node.typeAnnotation.typeName.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "const"
  );
}

function isStaticLiteral(node: ESTree.Expression): boolean {
  return node.type === "Literal" || (node.type === "TemplateLiteral" && node.expressions.length === 0);
}

function normalizePath(path: string): string {
  return path.replaceAll("\\", "/");
}

function isInUiPrimitives(filename: string): boolean {
  const normalized = normalizePath(filename);
  return normalized.startsWith("src/components/ui/") || normalized.includes("/src/components/ui/");
}

function jsxTagName(openingElement: ESTree.JSXOpeningElement): string | null {
  return openingElement.name.type === "JSXIdentifier" ? openingElement.name.name : null;
}

function isAllowedStylesheetImport(specifier: string, filename: string, cwd: string): boolean {
  const cleanSpecifier = specifier.split("?")[0] ?? specifier;
  const target = cleanSpecifier.startsWith("@/")
    ? resolve(cwd, "src", cleanSpecifier.slice(2))
    : cleanSpecifier.startsWith(".")
      ? resolve(dirname(filename), cleanSpecifier)
      : null;
  if (!target) {
    return false;
  }
  return ALLOWED_STYLESHEETS.has(normalizePath(relative(cwd, target)));
}

const noCastingWrappersRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Disallow functions whose entire body is a type cast.",
    },
    messages: {
      castingWrapper: "Casting-only wrappers are not allowed.",
    },
    schema: [],
  },
  create(context) {
    function check(node: FunctionNode) {
      const expression = returnedExpression(node);
      if (!expression) {
        return;
      }
      if (expression.type !== "TSAsExpression" && expression.type !== "TSTypeAssertion") {
        return;
      }
      if (expression.type === "TSAsExpression" && isConstAssertion(expression)) {
        return;
      }
      context.report({ node, messageId: "castingWrapper" });
    }
    return {
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check,
    };
  },
});

const noRawChoiceControlsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Require shared choice controls from src/components/ui instead of raw HTML equivalents.",
    },
    messages: {
      usePrimitive: "Use Select, Radio, Checkbox or Slider from src/components/ui.",
    },
    schema: [],
  },
  create(context) {
    if (isInUiPrimitives(context.filename)) {
      return {};
    }
    return {
      JSXOpeningElement(node) {
        const tag = jsxTagName(node);
        if (tag === "select") {
          context.report({ node, messageId: "usePrimitive" });
          return;
        }
        if (tag !== "input") {
          return;
        }
        const typeAttr = node.attributes.find(
          (attr): attr is ESTree.JSXAttribute =>
            attr.type === "JSXAttribute" && attr.name.type === "JSXIdentifier" && attr.name.name === "type",
        );
        if (
          typeAttr?.value?.type === "Literal" &&
          typeof typeAttr.value.value === "string" &&
          CHOICE_INPUT_TYPES.has(typeAttr.value.value)
        ) {
          context.report({ node, messageId: "usePrimitive" });
        }
      },
    };
  },
});

const noStaticInlineStylesRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Require Tailwind utilities instead of <style> tags or static inline style objects.",
    },
    messages: {
      noStyleTag: "Use utilities on the owning component for static styles.",
      noStaticStyle: "Replace static inline styles with Tailwind utilities.",
    },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const tag = jsxTagName(node);
        if (tag === "style") {
          context.report({ node, messageId: "noStyleTag" });
        }
        for (const attr of node.attributes) {
          if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier" || attr.name.name !== "style") {
            continue;
          }
          if (attr.value?.type !== "JSXExpressionContainer") {
            continue;
          }
          const value = attr.value.expression;
          if (
            value.type === "ObjectExpression" &&
            value.properties.length > 0 &&
            value.properties.every((prop) => prop.type === "Property" && isStaticLiteral(prop.value))
          ) {
            context.report({ node: attr, messageId: "noStaticStyle" });
          }
        }
      },
    };
  },
});

const noComponentStylesheetsRule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description: "Allow stylesheet imports only for src/styles/tailwind.css and src/styles/fonts.css.",
    },
    messages: {
      noComponentStylesheet: "Style the owning component with Tailwind utilities instead of importing '{{specifier}}'.",
    },
    schema: [],
  },
  create(context) {
    function checkSpecifier(node: ESTree.ImportDeclaration | ESTree.ImportExpression, specifier: string) {
      if (!STYLESHEET_EXTENSIONS.test(specifier)) {
        return;
      }
      if (isAllowedStylesheetImport(specifier, context.filename, context.cwd)) {
        return;
      }
      context.report({
        node,
        messageId: "noComponentStylesheet",
        data: { specifier },
      });
    }
    return {
      ImportDeclaration(node) {
        checkSpecifier(node, node.source.value);
      },
      ImportExpression(node) {
        if (node.source.type === "Literal" && typeof node.source.value === "string") {
          checkSpecifier(node, node.source.value);
        }
      },
    };
  },
});

export default definePlugin({
  meta: {
    name: "archboard",
  },
  rules: {
    "no-casting-wrappers": noCastingWrappersRule,
    "no-raw-choice-controls": noRawChoiceControlsRule,
    "no-static-inline-styles": noStaticInlineStylesRule,
    "no-component-stylesheets": noComponentStylesheetsRule,
  },
});
