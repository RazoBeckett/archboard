import type { Edge, Node, ReactFlowInstance } from "@xyflow/react";
import type { Types } from "effect";

import type {
  shapeKindSchema,
  connectionPointCountSchema,
  edgeDataSchema,
  labelShapeSchema,
  nodeDataSchema,
} from "./dataSchemas";
import type { DiagramReference } from "./diagram";

export type ShapeKind = typeof shapeKindSchema.Type;
export type ConnectionPointCount = typeof connectionPointCountSchema.Type;
export type LabelShape = typeof labelShapeSchema.Type;
export type ConnectionSide = "top" | "right" | "bottom" | "left";
export type ConnectionPoint = { id: string; side: ConnectionSide; x: number; y: number };
export type NodeData = Types.Mutable<typeof nodeDataSchema.Type>;
export type EdgeData = Types.Mutable<typeof edgeDataSchema.Type>;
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
