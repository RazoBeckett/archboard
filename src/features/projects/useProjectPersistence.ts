import type { Edge, Node } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";

import { useLatestValue } from "@/components/useLatestValue";
import type { EdgeData, NodeData, Project } from "@/features/diagram/types";
import { logger } from "@/lib/logger";

import { createLatestProjectSave } from "./latestProjectSave";
import type { ProjectSave } from "./latestProjectSave";
import { createProjectSaveSchedule } from "./projectSaveSchedule";
import { saveActiveDiagram } from "./projectStorage";
import { observeProjectSyncLifecycle } from "./projectSyncLifecycle";
import type { ProjectSyncStatus } from "./projectSyncRetry";

type PersistenceOptions = {
  projectId: string;
  referenceImage: Project["referenceImage"];
  nodes: Array<Node<NodeData>>;
  edges: Array<Edge<EdgeData>>;
  setDiagram: (nodes: Array<Node<NodeData>>, edges: Array<Edge<EdgeData>>) => void;
  syncProjectToRemote: ProjectSave<Project>;
};

type DiagramEdit = Pick<PersistenceOptions, "projectId" | "nodes" | "edges" | "referenceImage">;

function persistDiagram(edit: DiagramEdit) {
  return saveActiveDiagram(edit.projectId, edit.nodes, edit.edges, edit.referenceImage);
}

export function useProjectPersistence(options: PersistenceOptions) {
  const { projectId, nodes, edges, referenceImage, setDiagram, syncProjectToRemote } = options;
  const [status, setStatus] = useState<ProjectSyncStatus>("idle");
  const latest = useRef(options);
  useLatestValue(latest, options);
  const scheduler = useRef<ReturnType<typeof createProjectSaveSchedule<DiagramEdit>> | null>(null);
  const worker = useRef<ReturnType<typeof createLatestProjectSave<Project>> | null>(null);
  useEffect(() => {
    const session = createLatestProjectSave(
      syncProjectToRemote,
      (error) => logger.warn("Project sync failed:", error),
      {
        onStatusChange: setStatus,
        isOnline: () => navigator.onLine,
      },
    );
    let cached: { edit: DiagramEdit; project: Project } | undefined;
    const schedule = createProjectSaveSchedule<DiagramEdit>((edit, keepalive) => {
      const project = cached?.edit === edit ? cached.project : persistDiagram(edit);
      if (!project) {
        session.storageFailed();
        return;
      }
      cached = { edit, project };
      if (keepalive) {
        session.flushKeepalive(project);
      } else {
        session.submit(project);
      }
    });
    worker.current = session;
    scheduler.current = schedule;
    const flushLocal = () => {
      persistDiagram(latest.current);
    };
    const cleanup = observeProjectSyncLifecycle(
      window,
      document,
      () => schedule.flush(true),
      () => {
        if (!schedule.flushPending()) {
          session.retryNow();
        }
      },
    );
    return () => {
      cleanup();
      schedule.close();
      scheduler.current = null;
      worker.current = null;
      flushLocal();
      void session.close();
    };
  }, [projectId, syncProjectToRemote]);
  const initialSnapshotRef = useRef<DiagramEdit | null>(null);
  useEffect(() => {
    setDiagram(nodes, edges);
    const initial = initialSnapshotRef.current;
    if (
      !initial ||
      initial.projectId !== projectId ||
      (initial.nodes === nodes && initial.edges === edges && initial.referenceImage === referenceImage)
    ) {
      if (!initial || initial.projectId !== projectId) {
        initialSnapshotRef.current = { projectId, nodes, edges, referenceImage };
      }
      return;
    }
    worker.current?.markDirty();
    scheduler.current?.submit({ projectId, nodes, edges, referenceImage });
  }, [nodes, edges, referenceImage, projectId, setDiagram, syncProjectToRemote]);
  return status;
}
