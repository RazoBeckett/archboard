import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "Archboard diagram", version: "1.0.0" }, {});
const root = document.querySelector<HTMLElement>("#app");

type ViewState =
  | { status: "loading" }
  | {
      status: "ready";
      dataUrl: string;
      bytes: ArrayBuffer;
      mimeType: "image/png" | "image/jpeg";
      filename: string;
      downloadLabel: string;
    }
  | { status: "error"; message: string };

function setView(state: ViewState): void {
  if (!root) return;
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
  const download = document.createElement("button");
  download.type = "button";
  download.textContent = state.downloadLabel;
  download.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([state.bytes], { type: state.mimeType }));
    const link = document.createElement("a");
    link.href = url;
    link.download = state.filename;
    link.click();
    URL.revokeObjectURL(url);
  });
  root.append(image, download);
}

function isImageContent(value: unknown): value is { type: "image"; mimeType: string; data: string } {
  if (!value || typeof value !== "object") return false;
  const item = value as { type?: unknown; mimeType?: unknown; data?: unknown };
  return item.type === "image" && typeof item.mimeType === "string" && typeof item.data === "string";
}

function isBase64(value: string): boolean {
  return value.length > 0 && value.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(value);
}

function imageDownloadInfo(mimeType: string): {
  mimeType: "image/png" | "image/jpeg";
  filename: string;
  downloadLabel: string;
} | null {
  if (mimeType === "image/png") {
    return { mimeType, filename: "archboard-diagram.png", downloadLabel: "Download PNG" };
  }
  if (mimeType === "image/jpeg") {
    return { mimeType, filename: "archboard-diagram.jpg", downloadLabel: "Download JPEG" };
  }
  return null;
}

function imageState(content: readonly unknown[]): ViewState {
  const image = content.find(isImageContent);
  if (!image) return { status: "error", message: "The tool returned no image." };
  if (!isBase64(image.data)) return { status: "error", message: "The tool returned a malformed image payload." };
  const downloadInfo = imageDownloadInfo(image.mimeType);
  if (!downloadInfo) return { status: "error", message: "The tool returned an unsupported image format." };
  try {
    const decoded = atob(image.data);
    const bytes = new ArrayBuffer(decoded.length);
    new Uint8Array(bytes).set(Uint8Array.from(decoded, (character) => character.charCodeAt(0)));
    return { status: "ready", dataUrl: `data:${image.mimeType};base64,${image.data}`, bytes, ...downloadInfo };
  } catch {
    return { status: "error", message: "The tool returned a malformed image payload." };
  }
}

function errorText(content: readonly unknown[]): string {
  const text = content.find((item): item is { type: "text"; text: string } => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as { type?: unknown; text?: unknown };
    return candidate.type === "text" && typeof candidate.text === "string";
  });
  if (!text) return "The diagram tool reported a validation error.";
  try {
    const parsed: unknown = JSON.parse(text.text);
    if (parsed && typeof parsed === "object" && "message" in parsed && typeof parsed.message === "string")
      return parsed.message;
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
app.connect().catch(() => setView({ status: "error", message: "Could not connect to the MCP Apps host." }));
