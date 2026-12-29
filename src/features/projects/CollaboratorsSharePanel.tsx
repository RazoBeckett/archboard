import { Effect, Fiber } from "effect";
import { Copy, Trash2, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

import { addProjectCollaborator, getProjectCollaborators, removeProjectCollaborator } from "./project-api";
import type { ProjectCollaborator } from "./project-api";

export function CollaboratorsSharePanel({
  projectId,
  getAccessToken,
}: {
  projectId: string;
  getAccessToken: () => Promise<string | null>;
}) {
  const [collaborators, setCollaborators] = useState<Array<ProjectCollaborator>>([]);
  const [canManage, setCanManage] = useState(true);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [removingEmail, setRemovingEmail] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const editUrl = `${window.location.origin}/project/${encodeURIComponent(projectId)}`;

  useEffect(() => {
    let active = true;
    const fiber = Effect.runFork(
      getProjectCollaborators(getAccessToken, projectId).pipe(
        Effect.match({
          onSuccess: (result) => {
            if (!active) {
              return;
            }
            setCollaborators(result.collaborators);
            setCanManage(result.canManage);
            setError("");
            setLoading(false);
          },
          onFailure: () => {
            if (!active) {
              return;
            }
            setError("Could not load collaborators.");
            setLoading(false);
          },
        }),
      ),
    );
    return () => {
      active = false;
      Effect.runFork(Fiber.interrupt(fiber));
    };
  }, [getAccessToken, projectId]);

  const copyEditLink = () => {
    Effect.runFork(
      Effect.tryPromise({
        try: () => navigator.clipboard.writeText(editUrl),
        catch: () => new Error("Copy failed"),
      }).pipe(
        Effect.match({
          onSuccess: () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          },
          onFailure: () => setError("Could not copy the project link."),
        }),
      ),
    );
  };

  const handleInvite = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      setError("Enter an email address.");
      return;
    }
    setBusy(true);
    setError("");
    Effect.runFork(
      addProjectCollaborator(getAccessToken, projectId, normalized).pipe(
        Effect.match({
          onSuccess: ({ collaborator }) => {
            setCollaborators((current) => {
              const filtered = current.filter((item) => item.email !== collaborator.email);
              return [...filtered, collaborator];
            });
            setEmail("");
            setBusy(false);
          },
          onFailure: (failure) => {
            setError(failure.message || "Could not share this project.");
            setBusy(false);
          },
        }),
      ),
    );
  };

  const handleRemove = (targetEmail: string) => {
    setRemovingEmail(targetEmail);
    setError("");
    Effect.runFork(
      removeProjectCollaborator(getAccessToken, projectId, targetEmail).pipe(
        Effect.match({
          onSuccess: () => {
            setCollaborators((current) => current.filter((item) => item.email !== targetEmail));
            setRemovingEmail("");
          },
          onFailure: (failure) => {
            setError(failure.message || "Could not remove collaborator.");
            setRemovingEmail("");
          },
        }),
      ),
    );
  };

  return (
    <div className="mb-4 border-b border-(--color-ui-slate-40) pb-4 dark:border-(--border-subtle)">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-ui-11 font-bold text-(--color-ui-blue-170) dark:text-(--text-primary)">
          <Users size={14} />
          <span>Share with people (Edit access)</span>
        </div>
        <Button variant="secondary" type="button" onClick={copyEditLink}>
          <Copy size={12} /> {copied ? "Copied" : "Copy edit link"}
        </Button>
      </div>
      <p className="m-0 mb-2.5 text-ui-10 leading-[1.45] text-(--color-ui-slate-160) dark:text-(--text-secondary)">
        Invited people can sign in and edit this project using the exact same URL.
      </p>
      {canManage && (
        <form onSubmit={handleInvite} className="mb-2.5 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Text
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="teammate@example.com"
              aria-label="Collaborator email address"
              disabled={busy}
            />
          </div>
          <Button variant="primary" type="submit" disabled={busy || !email.trim()}>
            <UserPlus size={13} /> {busy ? "Adding…" : "Add"}
          </Button>
        </form>
      )}
      {error && (
        <p className="m-0 mb-2 text-ui-10 text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <p className="m-0 text-ui-10 text-(--color-ui-slate-160) dark:text-(--text-secondary)">
          Loading collaborators…
        </p>
      ) : collaborators.length > 0 ? (
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {collaborators.map((person) => {
            const initial = (person.email[0] ?? "?").toUpperCase();
            return (
              <li
                key={person.email}
                className="flex items-center justify-between gap-2 rounded-(--ui-radius) border border-(--color-ui-teal-330) bg-(--surface-panel) px-2.5 py-1.5 dark:border-(--border-subtle)"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-(--color-ui-teal-150) text-ui-10 font-bold text-(--color-ui-teal-880) dark:bg-(--surface-hover) dark:text-(--text-primary)"
                    aria-hidden="true"
                  >
                    {initial}
                  </span>
                  <span className="truncate text-ui-11 text-(--text-primary)">{person.email}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-(--ui-radius) bg-(--color-ui-teal-100) px-1.5 py-0.5 text-ui-9 font-bold tracking-[0.04em] text-(--color-ui-teal-880) uppercase dark:bg-(--surface-hover) dark:text-(--text-secondary)">
                    Editor
                  </span>
                  {canManage && (
                    <Button
                      variant="quiet"
                      type="button"
                      aria-label={`Remove ${person.email}`}
                      disabled={removingEmail === person.email}
                      onClick={() => handleRemove(person.email)}
                    >
                      <Trash2 size={12} />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 text-ui-10 text-(--color-ui-slate-160) dark:text-(--text-secondary)">
          No collaborators added yet.
        </p>
      )}
    </div>
  );
}
