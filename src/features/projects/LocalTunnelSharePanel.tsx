import { Effect, Fiber } from "effect";
import { Check, Copy, Globe, Radio, ShieldCheck, Terminal, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Segmented } from "@/components/ui/Segmented";
import { Text } from "@/components/ui/Text";
import type { PeerPresence } from "@/features/collaboration/collaboration-protocol";
import {
  DEFAULT_LOCAL_TUNNEL_CONFIG,
  DEFAULT_TUNNEL_PROVIDER_META,
  TUNNEL_PROVIDERS,
  buildTunnelProjectUrl,
  getLocalTunnelConfig,
  normalizeTunnelBaseUrl,
  saveLocalTunnelConfig,
} from "@/features/collaboration/tunnelConfig";
import type { LocalTunnelConfig, TunnelProvider } from "@/features/collaboration/tunnelConfig";
import type { CollabConnectionStatus } from "@/features/collaboration/useCollaboration";

export function LocalTunnelSharePanel({
  projectId,
  enabled,
  onEnabledChange,
  peers,
  status,
}: {
  projectId: string;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  peers: Array<PeerPresence>;
  status: CollabConnectionStatus;
}) {
  const [config, setConfig] = useState<LocalTunnelConfig>(DEFAULT_LOCAL_TUNNEL_CONFIG);
  const [isGuest, setIsGuest] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState<"command" | "link" | null>(null);

  const port = window.location.port || (window.location.protocol === "https:" ? "443" : "80");
  const activeProvider = TUNNEL_PROVIDERS.find((item) => item.id === config.provider) ?? DEFAULT_TUNNEL_PROVIDER_META;
  const command = activeProvider.command(port);
  const isThisProjectShared = config.enabled && config.sharedProjectId === projectId;
  const isOtherProjectShared =
    config.enabled && Boolean(config.sharedProjectId) && config.sharedProjectId !== projectId;
  const shareUrl = buildTunnelProjectUrl(config.publicUrl || window.location.origin, projectId);

  useEffect(() => {
    let active = true;
    const fiber = Effect.runFork(
      getLocalTunnelConfig().pipe(
        Effect.match({
          onSuccess: (response) => {
            if (!active) {
              return;
            }
            setConfig(response.config);
            setIsGuest(response.isGuest);
            setUrlDraft(response.config.publicUrl);
            onEnabledChange(response.config.enabled && response.config.sharedProjectId === projectId);
            setError("");
            setLoading(false);
          },
          onFailure: (failure) => {
            if (!active) {
              return;
            }
            setError(failure.message);
            setLoading(false);
          },
        }),
      ),
    );
    return () => {
      active = false;
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, [onEnabledChange, projectId]);

  const persistConfig = (next: LocalTunnelConfig) => {
    setSaving(true);
    setError("");
    Effect.runFork(
      saveLocalTunnelConfig(next).pipe(
        Effect.match({
          onSuccess: (response) => {
            setConfig(response.config);
            setIsGuest(response.isGuest);
            setUrlDraft(response.config.publicUrl);
            onEnabledChange(response.config.enabled && response.config.sharedProjectId === projectId);
            setSaving(false);
          },
          onFailure: (failure) => {
            setError(failure.message);
            setSaving(false);
          },
        }),
      ),
    );
  };

  const handleToggle = (checked: boolean) => {
    persistConfig({
      ...config,
      enabled: checked,
      sharedProjectId: checked ? projectId : isThisProjectShared ? null : config.sharedProjectId,
    });
  };

  const handleShareThisProject = () => {
    persistConfig({
      ...config,
      enabled: true,
      sharedProjectId: projectId,
    });
  };

  const handleProviderChange = (provider: TunnelProvider) => {
    const next: LocalTunnelConfig = { ...config, provider };
    setConfig(next);
    persistConfig(next);
  };

  const handleSaveUrl = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = urlDraft.trim();
    if (trimmed && !normalizeTunnelBaseUrl(trimmed)) {
      setError("Enter a valid HTTP or HTTPS tunnel URL.");
      return;
    }
    const normalized = trimmed ? normalizeTunnelBaseUrl(trimmed) : "";
    persistConfig({
      ...config,
      publicUrl: normalized,
      enabled: normalized ? true : config.enabled,
      sharedProjectId: normalized ? projectId : config.sharedProjectId,
    });
  };

  const copyValue = (value: string, key: "command" | "link") => {
    Effect.runFork(
      Effect.tryPromise({
        try: () => navigator.clipboard.writeText(value),
        catch: () => new Error("Copy failed"),
      }).pipe(
        Effect.match({
          onSuccess: () => {
            setCopiedKey(key);
            window.setTimeout(() => setCopiedKey(null), 1800);
          },
          onFailure: () => setError("Could not copy to clipboard."),
        }),
      ),
    );
  };

  if (isGuest) {
    return (
      <div className="mb-4 border-b border-(--color-ui-slate-40) pb-4 dark:border-(--border-subtle)">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-ui-11 font-bold text-(--color-ui-blue-170) dark:text-(--text-primary)">
            <ShieldCheck size={14} />
            <span>Shared project session</span>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-ui-9 font-bold tracking-[0.04em] text-emerald-800 uppercase dark:bg-emerald-950/60 dark:text-emerald-300"
            role="status"
          >
            <Radio size={10} aria-hidden="true" />
            {status === "connected" ? "Live" : "Connecting"}
          </span>
        </div>
        <p className="m-0 text-ui-10 leading-[1.45] text-(--color-ui-slate-160) dark:text-(--text-secondary)">
          You have access only to this shared project. Tunnel settings can only be changed on the host machine.
        </p>
        {peers.length > 0 && (
          <ul className="m-0 mt-2.5 grid list-none gap-1.5 p-0">
            {peers.map((peer) => {
              const initial = (peer.name[0] ?? "?").toUpperCase();
              return (
                <li
                  key={peer.sessionId}
                  className="flex items-center justify-between gap-2 rounded-(--ui-radius) border border-(--color-ui-teal-330) bg-(--surface-panel) px-2.5 py-1.5 dark:border-(--border-subtle)"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="grid size-6 shrink-0 place-items-center rounded-full text-ui-10 font-bold text-white"
                      style={{ backgroundColor: peer.color }}
                      aria-hidden="true"
                    >
                      {initial}
                    </span>
                    <span className="truncate text-ui-11 text-(--text-primary)">{peer.name}</span>
                  </div>
                  <span className="rounded-(--ui-radius) bg-(--color-ui-teal-100) px-1.5 py-0.5 text-ui-9 font-bold tracking-[0.04em] text-(--color-ui-teal-880) uppercase dark:bg-(--surface-hover) dark:text-(--text-secondary)">
                    Guest
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="mb-4 border-b border-(--color-ui-slate-40) pb-4 dark:border-(--border-subtle)">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-ui-11 font-bold text-(--color-ui-blue-170) dark:text-(--text-primary)">
          <Globe size={14} />
          <span>Local tunnel sharing</span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-ui-9 font-bold tracking-[0.04em] uppercase ${
            isThisProjectShared
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "bg-(--surface-hover) text-(--text-secondary)"
          }`}
          role="status"
        >
          <Radio size={10} aria-hidden="true" />
          {isThisProjectShared ? (status === "connected" ? "Live" : "Starting") : "Local only"}
        </span>
      </div>

      <p className="m-0 mb-2.5 text-ui-10 leading-[1.45] text-(--color-ui-slate-160) dark:text-(--text-secondary)">
        Expose only this project through ngrok, Cloudflare Tunnel, or Tailscale. Other projects, workspaces, and APIs
        stay blocked over the tunnel URL. Guests get a cosmos name from their IP.
      </p>

      {isOtherProjectShared && (
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-(--ui-radius) border border-amber-300 bg-amber-50 px-2.5 py-2 dark:border-amber-800/60 dark:bg-amber-950/30">
          <span className="text-ui-10 text-amber-900 dark:text-amber-200">
            Another project is currently shared on this tunnel.
          </span>
          <Button variant="secondary" size="compact" type="button" disabled={saving} onClick={handleShareThisProject}>
            Share this instead
          </Button>
        </div>
      )}

      <label className="mb-3 flex cursor-pointer items-center gap-2 rounded-(--ui-radius) border border-(--color-ui-teal-340) bg-(--color-ui-teal-20) px-2.5 py-2 dark:border-(--border-subtle) dark:bg-(--surface-panel)">
        <Checkbox checked={isThisProjectShared} disabled={loading || saving} onChange={handleToggle} />
        <span className="grid min-w-0 gap-0.5">
          <span className="text-ui-11 font-bold text-(--text-primary)">Share this project over tunnel</span>
          <span className="text-ui-10 text-(--color-ui-slate-160) dark:text-(--text-secondary)">
            Keep off for solo local editing; tunnel guests can access only this project.
          </span>
        </span>
      </label>

      <div className="mb-2.5">
        <Segmented label="Tunnel service" size="compact">
          {TUNNEL_PROVIDERS.map((provider) => (
            <button
              key={provider.id}
              type="button"
              className={config.provider === provider.id ? "active" : ""}
              aria-pressed={config.provider === provider.id}
              disabled={loading || saving}
              onClick={() => handleProviderChange(provider.id)}
            >
              {provider.label}
            </button>
          ))}
        </Segmented>
      </div>

      <p className="m-0 mb-2 text-ui-10 leading-[1.4] text-(--color-ui-slate-160) dark:text-(--text-secondary)">
        {activeProvider.hint}
      </p>

      {config.provider !== "custom" && (
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-(--ui-radius) border border-(--color-ui-teal-330) bg-(--surface-panel) px-2.5 py-1.5 dark:border-(--border-subtle)">
          <code className="flex min-w-0 items-center gap-1.5 truncate font-mono text-ui-10 text-(--text-primary)">
            <Terminal size={12} className="shrink-0 text-(--text-secondary)" aria-hidden="true" />
            <span className="truncate">{command}</span>
          </code>
          <Button variant="quiet" size="compact" type="button" onClick={() => copyValue(command, "command")}>
            {copiedKey === "command" ? <Check size={12} /> : <Copy size={12} />}
            {copiedKey === "command" ? "Copied" : "Copy"}
          </Button>
        </div>
      )}

      <form onSubmit={handleSaveUrl} className="mb-2.5 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Text
            type="url"
            value={urlDraft}
            onChange={(event) => setUrlDraft(event.target.value)}
            placeholder={activeProvider.placeholder}
            aria-label="Tunnel public URL"
            disabled={loading || saving}
          />
        </div>
        <Button variant="primary" type="submit" disabled={loading || saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </form>

      {error && (
        <p className="m-0 mb-2 text-ui-10 text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-1.5 rounded-(--ui-radius) border border-(--color-ui-teal-370) bg-(--color-ui-teal-100) p-2.5 dark:border-(--border-subtle) dark:bg-(--surface-panel)">
        <span className="text-ui-9 font-bold tracking-[0.08em] text-(--color-ui-slate-160) uppercase dark:text-(--text-secondary)">
          {config.publicUrl && isThisProjectShared ? "Tunnel share link (scoped to this project)" : "Project link"}
        </span>
        <code className="block max-h-14 overflow-auto font-mono text-ui-10 [overflow-wrap:anywhere] text-(--color-ui-teal-900) dark:text-(--text-primary)">
          {shareUrl}
        </code>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <Button variant="secondary" size="compact" type="button" onClick={() => copyValue(shareUrl, "link")}>
            {copiedKey === "link" ? <Check size={12} /> : <Copy size={12} />}
            {copiedKey === "link" ? "Copied" : "Copy link"}
          </Button>
          {enabled && isThisProjectShared && (
            <span className="inline-flex items-center gap-1 text-ui-10 text-(--color-ui-slate-160) dark:text-(--text-secondary)">
              <Users size={12} aria-hidden="true" />
              {peers.length === 0 ? "Waiting for peers" : `${peers.length} connected`}
            </span>
          )}
        </div>
      </div>

      {enabled && isThisProjectShared && peers.length > 0 && (
        <ul className="m-0 mt-2.5 grid list-none gap-1.5 p-0">
          {peers.map((peer) => {
            const initial = (peer.name[0] ?? "?").toUpperCase();
            return (
              <li
                key={peer.sessionId}
                className="flex items-center justify-between gap-2 rounded-(--ui-radius) border border-(--color-ui-teal-330) bg-(--surface-panel) px-2.5 py-1.5 dark:border-(--border-subtle)"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="grid size-6 shrink-0 place-items-center rounded-full text-ui-10 font-bold text-white"
                    style={{ backgroundColor: peer.color }}
                    aria-hidden="true"
                  >
                    {initial}
                  </span>
                  <span className="truncate text-ui-11 text-(--text-primary)">{peer.name}</span>
                </div>
                <span className="rounded-(--ui-radius) bg-(--color-ui-teal-100) px-1.5 py-0.5 text-ui-9 font-bold tracking-[0.04em] text-(--color-ui-teal-880) uppercase dark:bg-(--surface-hover) dark:text-(--text-secondary)">
                  Guest
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
