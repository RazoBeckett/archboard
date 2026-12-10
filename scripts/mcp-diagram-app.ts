import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Archboard diagram", version: "1.0.0" }, {});
const root = document.querySelector<HTMLElement>("#app");

type ViewState =
  | { status: "loading" }
  | {
      status: "ready";
      dataUrl: string;
      assets: ReadonlyArray<DownloadAsset>;
    }
  | { status: "error"; message: string };

type DownloadAsset = {
  filename: string;
  mimeType: string;
  text?: string;
  blob?: string;
};

type ImageContent = { type: "image"; mimeType: string; data: string };
type ResourceContent = {
  type: "resource";
  resource: { uri: string; mimeType: string; text?: string; blob?: string };
};

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | Array<JsonValue> | { [key: string]: JsonValue };
type JsonObject = { [key: string]: JsonValue };

function isRecord(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null;
}

function setView(state: ViewState): void {
  if (!root) {
    return;
  }
  root.replaceChildren();
  if (state.status === "loading") {
    const message = document.createElement("p");
    message.textContent = "Waiting for diagram…";
    root.append(message);
    return;
  }
  if (state.status === "error") {
    const message = document.createElement("p");
    message.className = "error";
    message.textContent = state.message;
    root.append(message);
    return;
  }
  const image = document.createElement("img");
  image.alt = "Generated architecture diagram";
  image.src = state.dataUrl;
  const downloads = document.createElement("div");
  downloads.className = "downloads";
  const status = document.createElement("p");
  status.className = "download-status";
  status.setAttribute("aria-live", "polite");
  for (const asset of state.assets) {
    const download = document.createElement("button");
    download.type = "button";
    download.textContent = downloadLabel(asset);
    download.addEventListener("click", () => {
      void downloadAsset(asset, status);
    });
    downloads.append(download);
  }
  const note = document.createElement("p");
  note.className = "download-note";
  note.textContent = "PNG is lossless. SVG preserves maximum detail at any size.";
  root.append(image, downloads, note, status);
}

function isImageContent(value: unknown): value is ImageContent {
  if (!isRecord(value)) {
    return false;
  }
  return value.type === "image" && typeof value.mimeType === "string" && typeof value.data === "string";
}

function isResourceContent(value: unknown): value is ResourceContent {
  if (!isRecord(value) || value.type !== "resource" || !isRecord(value.resource)) {
    return false;
  }
  const resource = value.resource;
  return (
    typeof resource.uri === "string" &&
    typeof resource.mimeType === "string" &&
    (typeof resource.text === "string" || typeof resource.blob === "string")
  );
}

function isBase64(value: string): boolean {
  return value.length > 0 && value.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(value);
}

function imageDownloadInfo(mimeType: string): {
  mimeType: "image/png" | "image/jpeg";
  filename: string;
} | null {
  if (mimeType === "image/png") {
    return { mimeType, filename: "archboard-diagram.png" };
  }
  if (mimeType === "image/jpeg") {
    return { mimeType, filename: "archboard-diagram.jpg" };
  }
  return null;
}

function resourceFilename(uri: string, fallback: string): string {
  const raw = uri.slice(uri.lastIndexOf("/") + 1);
  if (!raw) {
    return fallback;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function resourceAssets(content: ReadonlyArray<unknown>): Array<DownloadAsset> {
  const assets: Array<DownloadAsset> = [];
  for (const item of content) {
    if (!isResourceContent(item)) {
      continue;
    }
    const { resource } = item;
    const asset = {
      filename: resourceFilename(resource.uri, "archboard-export"),
      mimeType: resource.mimeType,
    };
    assets.push(
      resource.text !== undefined ? { ...asset, text: resource.text } : { ...asset, blob: resource.blob ?? "" },
    );
  }
  return assets;
}

function downloadLabel(asset: DownloadAsset): string {
  if (asset.mimeType === "image/png") {
    return "Download PNG";
  }
  if (asset.mimeType === "image/svg+xml") {
    return "Download SVG";
  }
  if (asset.mimeType === "application/json") {
    return "Download JSON";
  }
  if (asset.mimeType === "image/jpeg") {
    return "Download JPEG";
  }
  return `Download ${asset.filename}`;
}

function directDownload(asset: DownloadAsset): void {
  const bytes = asset.blob
    ? Uint8Array.from(atob(asset.blob), (character) => character.charCodeAt(0))
    : new TextEncoder().encode(asset.text ?? "");
  const url = URL.createObjectURL(new Blob([bytes], { type: asset.mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = asset.filename;
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadAsset(asset: DownloadAsset, status: HTMLElement): Promise<void> {
  status.textContent = `Preparing ${asset.filename}…`;
  const resource = asset.blob
    ? {
        type: "resource" as const,
        resource: { uri: `file:///${asset.filename}`, mimeType: asset.mimeType, blob: asset.blob },
      }
    : {
        type: "resource" as const,
        resource: { uri: `file:///${asset.filename}`, mimeType: asset.mimeType, text: asset.text ?? "" },
      };
  try {
    if (app.getHostCapabilities()?.downloadFile) {
      const result = await app.downloadFile({ contents: [resource] });
      if (!result.isError) {
        status.textContent = `${asset.filename} downloaded.`;
        return;
      }
    }
    directDownload(asset);
    status.textContent = `${asset.filename} download started.`;
  } catch {
    try {
      directDownload(asset);
      status.textContent = `${asset.filename} download started.`;
    } catch {
      status.textContent = `Could not download ${asset.filename}.`;
    }
  }
}

function imageState(content: ReadonlyArray<unknown>): ViewState {
  const image = content.find(isImageContent);
  if (!image) {
    return { status: "error", message: "The tool returned no image." };
  }
  if (!isBase64(image.data)) {
    return { status: "error", message: "The tool returned a malformed image payload." };
  }
  const downloadInfo = imageDownloadInfo(image.mimeType);
  if (!downloadInfo) {
    return { status: "error", message: "The tool returned an unsupported image format." };
  }
  try {
    atob(image.data);
    const assets = resourceAssets(content);
    if (!assets.some((asset) => asset.mimeType === downloadInfo.mimeType)) {
      assets.unshift({ filename: downloadInfo.filename, mimeType: downloadInfo.mimeType, blob: image.data });
    }
    return {
      status: "ready",
      dataUrl: `data:${image.mimeType};base64,${image.data}`,
      assets,
    };
  } catch {
    return { status: "error", message: "The tool returned a malformed image payload." };
  }
}

function errorText(content: ReadonlyArray<unknown>): string {
  const text = content.find((item): item is { type: "text"; text: string } => {
    if (!item || typeof item !== "object") {
      return false;
    }
    const candidate = item as { type?: unknown; text?: unknown };
    return candidate.type === "text" && typeof candidate.text === "string";
  });
  if (!text) {
    return "The diagram tool reported a validation error.";
  }
  try {
    const parsed: unknown = JSON.parse(text.text);
    if (parsed && typeof parsed === "object" && "message" in parsed && typeof parsed.message === "string") {
      return parsed.message;
    }
  } catch {
    return text.text;
  }
  return text.text;
}

setView({ status: "loading" });
app.ontoolresult = (params) => {
  setView(
    params.isError ? { status: "error", message: errorText(params.content ?? []) } : imageState(params.content ?? []),
  );
};
async function connectApp(): Promise<void> {
  try {
    await app.connect();
  } catch {
    setView({ status: "error", message: "Could not connect to the MCP Apps host." });
  }
}

// oxlint-disable-next-line unicorn/prefer-top-level-await
void connectApp();
