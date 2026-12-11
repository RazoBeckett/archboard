import type { EdgeData, NodeData } from "./types";

export function lineConnectorData(data: NodeData): EdgeData {
  const result: EdgeData = {
    route: data.lineRoute ?? "straight",
    arrow: data.lineArrow ?? "single",
    stroke: data.lineStroke ?? "#27576B",
    width: data.lineWidth ?? 1.5,
    dashed: data.lineDashed ?? false,
    dash: data.lineDash ?? 6,
    gap: data.lineGap ?? 5,
    label: data.label,

    labelColor: data.textColor,
    labelFill: data.fill,
    labelBorder: data.border,
    labelBorderWidth: data.borderWidth,
    labelRadius: data.radius,
    labelPadding: data.padding,
    labelFontFamily: data.fontFamily,
    labelFontSize: data.fontSize,
    labelFontWeight: data.fontWeight,
    labelAlign: data.align,
  };
  if (data.lineLabelDirection !== undefined) {
    result.labelDirection = data.lineLabelDirection;
  }
  if (data.lineLabelHtml !== undefined) {
    result.labelHtml = data.lineLabelHtml;
  }
  return result;
}

export function lineNodePatch(patch: Partial<EdgeData>): Partial<NodeData> {
  const result: Partial<NodeData> = {};
  if (patch.route) {
    result.lineRoute = patch.route;
  }
  if (patch.arrow) {
    result.lineArrow = patch.arrow;
  }
  if (patch.stroke) {
    result.lineStroke = patch.stroke;
  }
  if (patch.width !== undefined) {
    result.lineWidth = patch.width;
  }
  if (patch.dashed !== undefined) {
    result.lineDashed = patch.dashed;
  }
  if (patch.dash !== undefined) {
    result.lineDash = patch.dash;
  }
  if (patch.gap !== undefined) {
    result.lineGap = patch.gap;
  }
  if (patch.label !== undefined) {
    result.label = patch.label;
  }
  if (patch.labelDirection) {
    result.lineLabelDirection = patch.labelDirection;
  }
  if (patch.labelHtml !== undefined) {
    result.lineLabelHtml = patch.labelHtml;
  }
  if (patch.labelColor) {
    result.textColor = patch.labelColor;
  }
  if (patch.labelFill) {
    result.fill = patch.labelFill;
  }
  if (patch.labelBorder) {
    result.border = patch.labelBorder;
  }
  if (patch.labelBorderWidth !== undefined) {
    result.borderWidth = patch.labelBorderWidth;
  }
  if (patch.labelRadius !== undefined) {
    result.radius = patch.labelRadius;
  }
  if (patch.labelPadding !== undefined) {
    result.padding = patch.labelPadding;
  }
  if (patch.labelFontFamily) {
    result.fontFamily = patch.labelFontFamily;
  }
  if (patch.labelFontSize !== undefined) {
    result.fontSize = patch.labelFontSize;
  }
  if (patch.labelFontWeight !== undefined) {
    result.fontWeight = patch.labelFontWeight;
  }
  if (patch.labelAlign) {
    result.align = patch.labelAlign;
  }
  return result;
}
