import { Effect, Schema } from "effect";

import type { ProjectRequestOptions } from "./projectRequest";
import {
  authenticatedProjectRequest,
  timedProjectRequest,
  ProjectRequestError,
  readResponseMetadata,
  responseMetadata,
} from "./projectRequest";

function looseStruct<Fields extends Schema.Struct.Fields>(fields: Fields) {
  return Schema.StructWithRest(Schema.Struct(fields), [responseMetadata]);
}

export const remoteProjectSchema = looseStruct({
  id: Schema.String,
  name: Schema.String,
  createdAt: Schema.Finite,
  updatedAt: Schema.Finite,
  presentation: Schema.optional(Schema.Boolean),
  nodeCount: Schema.Finite,
  compression: Schema.Struct({ codec: Schema.Literal("deflate"), data: Schema.String, originalSize: Schema.Finite }),
  workspaceId: Schema.optional(Schema.NullOr(Schema.String)),
});
export type RemoteProject = typeof remoteProjectSchema.Type;

export type ProjectLimitError = Error & { status: number; limit?: number; count?: number };

export const listRemoteProjects = (getAccessToken: () => Promise<string | null>, options: ProjectRequestOptions = {}) =>
  authenticatedProjectRequest(
    looseStruct({
      ok: Schema.Literal(true),
      limit: Schema.NullOr(Schema.Finite),
      count: Schema.Finite,
      projects: Schema.mutable(Schema.Array(remoteProjectSchema)),
    }),
    getAccessToken,
    "/api/projects",
    options,
  );

export const saveRemoteProject = (
  getAccessToken: () => Promise<string | null>,
  project: RemoteProject,
  options: ProjectRequestOptions = {},
) =>
  authenticatedProjectRequest(
    looseStruct({ ok: Schema.Literal(true), project: remoteProjectSchema }),
    getAccessToken,
    "/api/projects",
    {
      ...options,
      method: "POST",
      body: JSON.stringify(project),
    },
  );

export const deleteRemoteProjects = (getAccessToken: () => Promise<string | null>, ids: Array<string>) =>
  authenticatedProjectRequest(
    looseStruct({ ok: Schema.Literal(true), deleted: Schema.Finite }),
    getAccessToken,
    "/api/projects",
    {
      method: "DELETE",
      body: JSON.stringify({ ids }),
    },
  );

export const shareFormatSchema = Schema.Literals(["png", "svg"]);
export type ShareFormat = typeof shareFormatSchema.Type;
const projectShareSchema = looseStruct({
  format: shareFormatSchema,
  url: Schema.String,
  revision: Schema.String,
  publishedAt: Schema.Finite,
});
export type ProjectShare = typeof projectShareSchema.Type;

export const getProjectShares = (getAccessToken: () => Promise<string | null>, projectId: string) =>
  timedProjectRequest(
    looseStruct({
      ok: Schema.Literal(true),
      shares: Schema.mutable(Schema.Array(projectShareSchema)),
    }),
    getAccessToken,
    `/api/project-share?projectId=${encodeURIComponent(projectId)}`,
  );

export const saveProjectShare = (
  getAccessToken: () => Promise<string | null>,
  payload: { projectId: string; format: ShareFormat; data: string; revision: string; sourceUpdatedAt: number },
) =>
  timedProjectRequest(
    looseStruct({
      ok: Schema.Literal(true),
      share: projectShareSchema,
    }),
    getAccessToken,
    "/api/project-share",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );

export const deleteProjectShare = (
  getAccessToken: () => Promise<string | null>,
  projectId: string,
  format: ShareFormat,
) =>
  timedProjectRequest(
    looseStruct({ ok: Schema.Literal(true), deleted: Schema.Boolean }),
    getAccessToken,
    "/api/project-share",
    {
      method: "DELETE",
      body: JSON.stringify({ projectId, format }),
    },
  );

const liveSettingsSchema = looseStruct({ enabled: Schema.Boolean, tools: Schema.Boolean, sharePath: Schema.String });
export type LiveShareSettings = typeof liveSettingsSchema.Type;

export const getLiveShareSettings = (getAccessToken: () => Promise<string | null>, projectId: string) =>
  timedProjectRequest(
    liveSettingsSchema,
    getAccessToken,
    `/api/live-presentation?projectId=${encodeURIComponent(projectId)}`,
  );

export const setLiveShareSettings = (
  getAccessToken: () => Promise<string | null>,
  projectId: string,
  enabled: boolean,
  tools: boolean,
) =>
  timedProjectRequest(liveSettingsSchema, getAccessToken, "/api/live-presentation", {
    method: "POST",
    body: JSON.stringify({ projectId, enabled, tools }),
  });

const livePresentationSchema = Schema.Struct({
  ok: Schema.Literal(true),
  name: Schema.String,
  presentation: Schema.Boolean,
  nodes: Schema.Array(Schema.Unknown),
  edges: Schema.Array(Schema.Unknown),
});
export type LivePresentationPayload = typeof livePresentationSchema.Type;

export function fetchLivePresentation(shareId: string) {
  return Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: (signal) =>
        fetch(`/live/presentation/${encodeURIComponent(shareId)}?response=json`, {
          headers: { Accept: "application/json" },
          signal,
        }),
      catch: (cause) => new ProjectRequestError({ message: "Presentation request failed.", cause }),
    }).pipe(Effect.withSpan("presentation.fetch"));
    const payload = yield* readResponseMetadata(response);
    if (!response.ok || !payload.ok) {
      return yield* new ProjectRequestError({
        message:
          typeof payload.error === "string" && payload.error
            ? payload.error
            : `Presentation request failed (${response.status}).`,
      });
    }
    return yield* Schema.decodeUnknownEffect(livePresentationSchema)(payload).pipe(
      Effect.mapError(
        (cause) => new ProjectRequestError({ message: "Presentation server returned invalid data.", cause }),
      ),
    );
  }).pipe(Effect.withSpan("presentation.load"));
}
