import type { Edge, Node, ReactFlowInstance } from "@xyflow/react";
import type { z } from "zod";

import type {
  shapeKindSchema,
  connectionPointCountSchema,
  edgeDataSchema,
  labelShapeSchema,
  nodeDataSchema,
} from "./dataSchemas";
import type { DiagramReference } from "./diagram";

export type ShapeKind = z.infer<typeof shapeKindSchema>;
export type ConnectionPointCount = z.infer<typeof connectionPointCountSchema>;
export type LabelShape = z.infer<typeof labelShapeSchema>;
export type ConnectionSide = "top" | "right" | "bottom" | "left";
export type ConnectionPoint = { id: string; side: ConnectionSide; x: number; y: number };
export type NodeData = z.infer<typeof nodeDataSchema>;
export type EdgeData = z.infer<typeof edgeDataSchema>;
export type Theme = { name: string; fill: string; border: string; text: string };
export type DiagramSnapshot = {
  nodes: Array<Node<NodeData>>;
  edges: Array<Edge<EdgeData>>;
  referenceImage?: DiagramReference | null;
};
export type Project = DiagramSnapshot & {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  presentation?: boolean;
};
export type CanvasFlow = Pick<ReactFlowInstance, "getViewport" | "setViewport">;
