import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const CHOICE_INPUT_TYPES = new Set(["radio", "checkbox", "range"]);

function returnedExpression(node) {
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

function isConstAssertion(node) {
  return (
    node.type === "TSAsExpression" &&
    node.typeAnnotation.type === "TSTypeReference" &&
    node.typeAnnotation.typeName.type === "Identifier" &&
    node.typeAnnotation.typeName.name === "const"
  );
}

function isStaticLiteral(node) {
  return node.type === "Literal" || (node.type === "TemplateLiteral" && node.expressions.length === 0);
}

function isInUiPrimitives(filename) {
  const normalized = filename.replaceAll("\\", "/");
  return normalized.startsWith("src/components/ui/") || normalized.includes("/src/components/ui/");
}

function jsxTagName(openingElement) {
  return openingElement.name.type === "JSXIdentifier" ? openingElement.name.name : null;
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
    function check(node) {
      const expression = returnedExpression(node);
      if (!expression) {
        return;
      }
      if (expression.type !== "TSAsExpression" && expression.type !== "TSTypeAssertion") {
        return;
      }
      if (isConstAssertion(expression)) {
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
          (attr) => attr.type === "JSXAttribute" && attr.name.type === "JSXIdentifier" && attr.name.name === "type",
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

export default definePlugin({
  meta: {
    name: "archboard",
  },
  rules: {
    "no-casting-wrappers": noCastingWrappersRule,
    "no-raw-choice-controls": noRawChoiceControlsRule,
    "no-static-inline-styles": noStaticInlineStylesRule,
  },
});
