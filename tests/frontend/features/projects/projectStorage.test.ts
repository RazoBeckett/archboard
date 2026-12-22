import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { assistantContentParts } from "../../../../src/features/assistant/contentParts";
import { initialEdges, initialNodes } from "../../../../src/features/diagram/editorModel";
import { huffmanCompress } from "../../../../src/features/diagram/huffman";
import type { Project } from "../../../../src/features/diagram/types";
import {
  activeProjectKey,
  projectsKey,
  readActiveProject,
  readProjectSummaries,
  compressProject,
  decompressProject,
  readWorkspaces,
  scopedStorageKey,
  workspacesKey,
} from "../../../../src/features/projects/projectStorage";

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("project storage compatibility", () => {
  it("round-trips fonts and diagram metadata while preserving omitted presentation flags", () => {
    const project: Project = {
      id: "sample",
      name: "Sample",
      createdAt: 1,
      updatedAt: 2,
      nodes: initialNodes.map((node) => ({
        ...node,
        data: { ...node.data, fontFamily: "DM Mono", customData: "kept" },
      })),
      edges: initialEdges,
    };
    const summary = compressProject(project);
    expect(summary).not.toHaveProperty("presentation");
    const restored = decompressProject(summary);
    expect(restored).toMatchObject(project);
    expect(restored).not.toHaveProperty("presentation");
    expect(decompressProject(compressProject({ ...project, presentation: false }))).toHaveProperty(
      "presentation",
      false,
    );
  });

  it("keeps valid workspace membership and discards malformed workspace records", () => {
    localStorage.setItem(
      scopedStorageKey(workspacesKey),
      JSON.stringify({
        workspaces: [{ id: "workspace-1", name: "Workspace", createdAt: 1 }, { id: 4 }],
        membership: { project: "workspace-1", missing: "unknown", invalid: 42 },
      }),
    );
    expect(readWorkspaces()).toEqual({
      workspaces: [{ id: "workspace-1", name: "Workspace", createdAt: 1 }],
      membership: { project: "workspace-1" },
    });
  });
});

describe("stored input compatibility", () => {
  const project = { id: "p", name: "P", createdAt: 1, updatedAt: 2, nodes: [], edges: [] };

  it("restores opaque active snapshots but requires both arrays", () => {
    const record = { project: { ...project, nodes: [null], extra: 1 }, savedAt: 3 };
    localStorage.setItem(scopedStorageKey(activeProjectKey), JSON.stringify(record));
    expect(readActiveProject()).toEqual(record);
    localStorage.setItem(
      scopedStorageKey(activeProjectKey),
      JSON.stringify({ ...record, project: { ...project, edges: null } }),
    );
    expect(readActiveProject()).toBeNull();
  });

  it("keeps current extensions and migrates both legacy formats in order", () => {
    const summary = compressProject(project);
    const current = { ...summary, presentation: "false", extra: true };
    const legacy = {
      ...project,
      nodeCount: 0,
      huffman: huffmanCompress('{"nodes":[],"edges":[]}'),
      presentation: false,
    };
    const key = scopedStorageKey(projectsKey);
    localStorage.setItem(key, JSON.stringify([current, legacy, null, project]));
    const expected = [current, { ...summary, presentation: false }, summary];
    expect(readProjectSummaries()).toEqual(expected);
    expect(localStorage.getItem(key)).toBe(JSON.stringify(expected));
  });

  it("retains object entries in mixed assistant content", () => {
    const part = { type: "text", text: "hello" };
    expect(assistantContentParts([null, 1, [], part])).toEqual([[], part]);
    expect(assistantContentParts(part)).toEqual([part]);
    expect(assistantContentParts("text")).toEqual([]);
  });
});
