import { AlertTriangle, Check, CloudOff, RefreshCw } from "lucide-react";

import type { ProjectSyncStatus } from "@/features/projects/projectSyncRetry";

const syncStates: Record<
  ProjectSyncStatus,
  { Icon: typeof Check; label: string; color: string; detail: string; spinning?: boolean }
> = {
  idle: {
    Icon: CloudOff,
    label: "Local only",
    color: "var(--text-secondary)",
    detail: "Changes remain on this device until sync succeeds.",
  },
  saving: {
    Icon: RefreshCw,
    label: "Saving...",
    color: "var(--button-hover-color)",
    detail: "Saving...",
    spinning: true,
  },
  saved: {
    Icon: Check,
    label: "Saved",
    color: "var(--text-secondary)",
    detail: "Saved",
  },
  offline: {
    Icon: CloudOff,
    label: "Offline",
    color: "var(--text-secondary)",
    detail: "Changes are saved locally. Sync resumes when connectivity returns.",
  },
  retrying: {
    Icon: RefreshCw,
    label: "Retrying",
    color: "var(--button-hover-color)",
    detail: "A temporary error interrupted sync. Retrying with backoff.",
    spinning: true,
  },
  paused: {
    Icon: CloudOff,
    label: "Sync paused",
    color: "var(--text-secondary)",
    detail: "Changes are saved locally. Sync will try again on the next edit or reconnect.",
  },
  unsaved: {
    Icon: AlertTriangle,
    label: "Changes unsaved",
    color: "var(--button-danger-color)",
    detail: "Could not save this edit on this device. Keep this tab open and check browser storage.",
  },
  conflict: {
    Icon: AlertTriangle,
    label: "Sync conflict",
    color: "var(--button-danger-color)",
    detail: "A newer remote revision exists. Keep your local copy and reload before saving.",
  },
};

const localDatabaseStates: typeof syncStates = {
  idle: {
    Icon: Check,
    label: "Local database",
    color: "var(--text-secondary)",
    detail: "Edits save to the local development database as you make them.",
  },
  saving: {
    Icon: RefreshCw,
    label: "Saving to database",
    color: "var(--button-hover-color)",
    detail: "Writing the latest edit to the local development database.",
    spinning: true,
  },
  saved: {
    Icon: Check,
    label: "Saved to database",
    color: "var(--text-secondary)",
    detail: "The latest edit is saved to the local development database.",
  },
  offline: {
    Icon: AlertTriangle,
    label: "Database unavailable",
    color: "var(--button-danger-color)",
    detail: "The edit is in browser recovery storage while the local database is unavailable.",
  },
  retrying: {
    Icon: RefreshCw,
    label: "Retrying database save",
    color: "var(--button-hover-color)",
    detail: "Retrying the local database request.",
    spinning: true,
  },
  paused: {
    Icon: AlertTriangle,
    label: "Database save paused",
    color: "var(--button-danger-color)",
    detail: "The last local database request failed. A new edit or reconnect will retry it.",
  },
  unsaved: {
    Icon: AlertTriangle,
    label: "Changes unsaved",
    color: "var(--button-danger-color)",
    detail: "Could not save this edit in browser recovery storage.",
  },
  conflict: {
    Icon: AlertTriangle,
    label: "Database conflict",
    color: "var(--button-danger-color)",
    detail: "A newer database revision exists. Reload the project before saving again.",
  },
};

export function ProjectSyncIndicator({
  status,
  localDatabase = false,
}: {
  status: ProjectSyncStatus;
  localDatabase?: boolean;
}) {
  const state = (localDatabase ? localDatabaseStates : syncStates)[status];
  const Icon = state.Icon;
  return (
    <span
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={state.label}
      title={state.detail}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-(--ui-radius) border border-(--control-border) bg-(--surface-panel)"
      style={{ color: state.color }}
    >
      <Icon
        aria-hidden="true"
        size={17}
        strokeWidth={2}
        className={state.spinning ? "animate-spin motion-reduce:animate-none" : undefined}
      />
    </span>
  );
}
