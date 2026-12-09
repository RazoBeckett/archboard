import { z } from "zod";

const compressedProjectPayloadSchema = z.object({
  codec: z.literal("deflate"),
  data: z.string(),
  originalSize: z.number(),
});

const remoteProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  presentation: z.boolean().optional(),
  nodeCount: z.number(),
  compression: compressedProjectPayloadSchema,
  workspaceId: z.string().nullable().optional(),
});

export type CompressedProjectPayload = z.infer<typeof compressedProjectPayloadSchema>;

export type RemoteProject = z.infer<typeof remoteProjectSchema>;

export class ProjectLimitError extends Error {
  readonly status: number;
  readonly limit: number | undefined;
  readonly count: number | undefined;

  constructor(message: string, details: { status: number; limit?: number | undefined; count?: number | undefined }) {
    super(message);
    this.name = "ProjectLimitError";
    this.status = details.status;
    this.limit = details.limit;
    this.count = details.count;
  }
}

const serverErrorSchema = z.object({
  error: z.string().optional(),
  limit: z.number().optional(),
  count: z.number().optional(),
});

type AccessTokenOptions = { forceRefresh?: boolean };
type GetAccessToken = (options?: AccessTokenOptions) => Promise<string | null>;

async function readResponsePayload(response: Response) {
  try {
    const payload: unknown = await response.json();
    return payload;
  } catch {
    return null;
  }
}

export async function authenticatedProjectRequest<T>(
  getAccessToken: GetAccessToken,
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  let token: string | null;
  try {
    token = await getAccessToken();
  } catch (error) {
    try {
      token = await getAccessToken({ forceRefresh: true });
    } catch {
      throw new ProjectLimitError(
        `Authentication failed before project request: ${error instanceof Error ? error.message : "could not obtain access token"}`,
        { status: 401 },
      );
    }
  }
  if (!token) {
    token = await getAccessToken({ forceRefresh: true }).catch(() => null);
  }
  if (!token) {
    throw new ProjectLimitError("Authentication required: WorkOS returned no access token.", { status: 401 });
  }

  const request = async (accessToken: string) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    if (init.body) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(path, { ...init, headers });
    return { response, payload: await readResponsePayload(response) };
  };

  let result = await request(token);
  if (result.response.status === 401) {
    const refreshedToken = await getAccessToken({ forceRefresh: true }).catch(() => null);
    if (refreshedToken) {
      result = await request(refreshedToken);
    }
  }
  const { response, payload } = result;
  const serverError = serverErrorSchema.safeParse(payload);
  if (!response.ok) {
    const serverMessage = serverError.success ? (serverError.data.error?.trim() ?? "") : "";
    throw new ProjectLimitError(serverMessage || `Project server rejected ${path} (HTTP ${response.status}).`, {
      status: response.status,
      limit: serverError.success ? serverError.data.limit : undefined,
      count: serverError.success ? serverError.data.count : undefined,
    });
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ProjectLimitError("Project server returned invalid data.", { status: response.status });
  }
  return parsed.data;
}

export const listRemoteProjects = (getAccessToken: () => Promise<string | null>) =>
  authenticatedProjectRequest(
    getAccessToken,
    "/api/projects",
    z.object({
      ok: z.literal(true),
      limit: z.number().nullable(),
      count: z.number(),
      projects: z.array(remoteProjectSchema),
    }),
  );

export const saveRemoteProject = (getAccessToken: () => Promise<string | null>, project: RemoteProject) =>
  authenticatedProjectRequest(
    getAccessToken,
    "/api/projects",
    z.object({ ok: z.literal(true), project: remoteProjectSchema }),
    {
      method: "POST",
      body: JSON.stringify(project),
    },
  );

export const deleteRemoteProjects = (getAccessToken: () => Promise<string | null>, ids: Array<string>) =>
  authenticatedProjectRequest(getAccessToken, "/api/projects", z.object({ ok: z.literal(true), deleted: z.number() }), {
    method: "DELETE",
    body: JSON.stringify({ ids }),
  });

const shareFormatSchema = z.enum(["png", "svg"]);

const projectShareSchema = z.object({
  format: shareFormatSchema,
  url: z.string(),
  revision: z.string(),
  publishedAt: z.number(),
});

export type ShareFormat = z.infer<typeof shareFormatSchema>;
export type ProjectShare = z.infer<typeof projectShareSchema>;

export const getProjectShares = (getAccessToken: () => Promise<string | null>, projectId: string) =>
  authenticatedProjectRequest(
    getAccessToken,
    `/api/project-share?projectId=${encodeURIComponent(projectId)}`,
    z.object({ ok: z.literal(true), shares: z.array(projectShareSchema) }),
  );

export const publishProjectShare = (
  getAccessToken: () => Promise<string | null>,
  payload: { projectId: string; format: ShareFormat; data: string; revision: string; sourceUpdatedAt: number },
) =>
  authenticatedProjectRequest(
    getAccessToken,
    "/api/project-share",
    z.object({ ok: z.literal(true), share: projectShareSchema }),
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
  authenticatedProjectRequest(
    getAccessToken,
    "/api/project-share",
    z.object({ ok: z.literal(true), deleted: z.boolean() }),
    {
      method: "DELETE",
      body: JSON.stringify({ projectId, format }),
    },
  );

const liveShareSettingsSchema = z
  .object({
    ok: z.literal(true),
    enabled: z.boolean(),
    tools: z.boolean(),
    sharePath: z.string(),
  })
  .transform(({ enabled, tools, sharePath }) => ({ enabled, tools, sharePath }));

export type LiveShareSettings = z.infer<typeof liveShareSettingsSchema>;

export const getLiveShareSettings = (getAccessToken: () => Promise<string | null>, projectId: string) =>
  authenticatedProjectRequest(
    getAccessToken,
    `/api/live-presentation?projectId=${encodeURIComponent(projectId)}`,
    liveShareSettingsSchema,
  );

export const setLiveShareSettings = (
  getAccessToken: () => Promise<string | null>,
  projectId: string,
  enabled: boolean,
  tools: boolean,
) =>
  authenticatedProjectRequest(getAccessToken, "/api/live-presentation", liveShareSettingsSchema, {
    method: "POST",
    body: JSON.stringify({ projectId, enabled, tools }),
  });

const livePresentationPayloadSchema = z.object({
  ok: z.literal(true),
  name: z.string(),
  presentation: z.boolean(),
  nodes: z.array(z.unknown()),
  edges: z.array(z.unknown()),
});

export type LivePresentationPayload = z.infer<typeof livePresentationPayloadSchema>;

export async function fetchLivePresentation(shareId: string): Promise<LivePresentationPayload> {
  const response = await fetch(`/live/presentation/${encodeURIComponent(shareId)}?response=json`, {
    headers: { Accept: "application/json" },
  });
  const payload = await readResponsePayload(response);
  const parsed = livePresentationPayloadSchema.safeParse(payload);
  if (!response.ok || !parsed.success) {
    const details = serverErrorSchema.safeParse(payload);
    const message = details.success ? details.data.error : undefined;
    throw new Error(message || `Presentation request failed (${response.status}).`);
  }
  return parsed.data;
}
