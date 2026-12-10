import { ReactFlowProvider } from "@xyflow/react";
import md5 from "md5";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useAppAuth } from "../features/auth/useAppAuth";
import { edgeTypes, nodeTypes } from "../features/diagram/diagramNodes";
import { connectionPointsFor, useCanvasWheelNavigation } from "../features/diagram/editorModel";
import type { Project } from "../features/diagram/types";
import { Editor } from "../features/editor/Editor";
import { LivePresentationView, PresentationView } from "../features/presentation/PresentationView";
import { listRemoteProjects, saveRemoteProject } from "../features/projects/project-api";
import { BrandMark, HomeScreen, PremiumAuthScreen, ProfileScreen } from "../features/projects/ProjectScreens";
import {
  clearLegacySharedProjectStorage,
  clearProjectStorage,
  closeActiveProject,
  compressProject,
  decompressProject,
  findProjectIdByRouteHash,
  navigate,
  openProject,
  projectFromViewPayload,
  readProject,
  readProjectSummaries,
  readViewProject,
  readWorkspaces,
  remoteProjectSummary,
  setProjectStorageScope,
  writeProjectSummaries,
} from "../features/projects/projectStorage";
import type { ProjectSummary } from "../features/projects/types";

const presentationDependencies = {
  nodeTypes,
  edgeTypes,
  useCanvasWheelNavigation,
  connectionPointsFor,
};

const PROJECTS_CHANGED_EVENT = "archboard:projects-changed";

const authButtonBaseClass =
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-control border px-[17px] py-[11px] text-[12px] font-semibold transition-[background,border-color,color,box-shadow] duration-150 focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#1a8494]/24 motion-reduce:transition-none";
const authPrimaryButtonClass = `${authButtonBaseClass} border-brand bg-brand text-white hover:border-[#0f596a] hover:bg-[#0f596a] hover:text-white`;
const authSecondaryButtonClass = `${authButtonBaseClass} border-[#cddfe1] bg-white text-[#3f6069] hover:border-[#b9dce1] hover:bg-[#edf7f8] hover:text-[#176b7d]`;
const authCardTextClass = "m-0 max-w-[400px] text-[15px] leading-[1.8] text-muted-2";

const authShellClass =
  "auth-shell grid w-full min-h-screen grid-cols-[minmax(0,1.15fr)_minmax(430px,0.85fr)] bg-[#f8fbfa] max-[1050px]:grid-cols-[minmax(0,1fr)_minmax(380px,0.86fr)] max-[800px]:block";
const authCardClass =
  "flex w-full min-h-screen flex-col justify-center bg-[#fbfdfc] p-[clamp(44px,8vw,116px)] max-[1050px]:px-[56px] max-[800px]:min-h-[46vh] max-[800px]:px-[26px] max-[800px]:pb-[58px] max-[800px]:pt-[50px] max-[520px]:min-h-[51vh] max-[520px]:pt-[38px]";
const authActionsClass = "flex max-w-[520px] mt-9 max-[520px]:w-full max-[520px]:flex-wrap max-[520px]:gap-2";
const authLoadingClass = "grid h-screen w-full place-items-center bg-canvas-2 text-center text-[16px] text-[#55727a]";
const presentationMissingClass = "grid h-screen w-screen place-items-center text-[14px] text-[#60777e]";

function notifyProjectsChanged() {
  window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));
}

function redirectTo(next: string) {
  window.history.replaceState({}, "", next);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
function App() {
  const { isLoading, isDev, user, signIn, signOut, getAccessToken } = useAppAuth();
  if (isDev) {
    setProjectStorageScope("dev-user");
  }
  const startAuth = () => {
    // Start with a clean PKCE callback state. Keep only Archboard's own return-state keys.
    sessionStorage.removeItem("workos:code-verifier");
    sessionStorage.removeItem("workos_organization_id");
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith("workos-org-id:")) {
        sessionStorage.removeItem(key);
      }
    }
    const currentPath = window.location.pathname;
    const returnTo =
      currentPath === "/callback" || currentPath === "/login"
        ? "/"
        : `${currentPath}${window.location.search}${window.location.hash}`;
    sessionStorage.setItem("archboard-post-auth-return", returnTo);
    if (profileHash) {
      sessionStorage.setItem("archboard-profile-hash", profileHash);
    }
    void signIn({ state: { returnTo } });
  };
  const [path, setPath] = useState(window.location.pathname);
  const [hash, setHash] = useState(window.location.hash);
  const [projects, setProjects] = useState<Array<ProjectSummary>>(() => {
    if (isDev) {
      return readProjectSummaries(false);
    }
    clearLegacySharedProjectStorage();
    return [];
  });
  const [devLoadedProject, setDevLoadedProject] = useState<Project | null>(null);
  const normalizedEmail = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
  const profileHash = isDev ? md5("dev@localhost") : normalizedEmail ? md5(normalizedEmail) : "";
  const redirectProfileId = path.match(/^\/([a-f0-9]{32})\/?$/)?.[1];
  const isAuthRoute = path === "/auth";
  const isRootRoute = path === "/";
  const [remoteError, setRemoteError] = useState("");
  const [authTimedOut, setAuthTimedOut] = useState(false);
  const [previousIsLoading, setPreviousIsLoading] = useState(isLoading);
  const storageScope = isDev ? "dev-user" : (user?.id ?? null);
  const [previousStorageScope, setPreviousStorageScope] = useState(storageScope);
  const [remotePresentationResult, setRemotePresentationResult] = useState<{
    id: string;
    project: Project | null;
    loading: boolean;
  }>({ id: "", project: null, loading: false });
  if (isLoading !== previousIsLoading) {
    setPreviousIsLoading(isLoading);
    if (!isLoading) {
      setAuthTimedOut(false);
    }
  }
  if (storageScope !== previousStorageScope) {
    setPreviousStorageScope(storageScope);
    setProjects(isDev ? readProjectSummaries(false) : []);
  }

  const handleSignOut = useCallback(async () => {
    clearProjectStorage(user?.id ?? null);
    setProjectStorageScope(null);
    setProjects([]);
    signOut();
  }, [signOut, setProjects, user?.id]);
  const syncProjectToRemote = useCallback(
    async (project: Project) => {
      if (!user && !isDev) {
        return;
      }
      await saveRemoteProject(getAccessToken, {
        ...compressProject(project),
        workspaceId: readWorkspaces().membership[project.id] ?? null,
      });
    },
    [getAccessToken, user, isDev],
  );

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname);
      setHash(window.location.hash);
      setProjects(readProjectSummaries(false));
    };
    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);
  useEffect(() => {
    if (isDev) {
      return;
    }
    if (window.location.pathname === "/callback") {
      return;
    }
    if (!isLoading && user && isAuthRoute) {
      redirectTo("/");
      return;
    }
    if (
      !isLoading &&
      user &&
      profileHash &&
      (isRootRoute || isAuthRoute || (redirectProfileId && redirectProfileId !== profileHash))
    ) {
      redirectTo(`/${profileHash}`);
      return;
    }
    if (!isLoading && user && profileHash && redirectProfileId && redirectProfileId !== profileHash) {
      redirectTo(`/${profileHash}`);
    }
  }, [isLoading, isDev, user, profileHash, isRootRoute, isAuthRoute, redirectProfileId]);
  useEffect(() => {
    if (!isLoading) {
      return;
    }
    const timeout = window.setTimeout(() => setAuthTimedOut(true), 12_000);
    return () => window.clearTimeout(timeout);
  }, [isLoading]);

  useEffect(() => {
    setProjectStorageScope(storageScope);
  }, [storageScope]);

  useEffect(() => {
    const refreshProjects = () => setProjects(readProjectSummaries(false));
    window.addEventListener(PROJECTS_CHANGED_EVENT, refreshProjects);
    return () => window.removeEventListener(PROJECTS_CHANGED_EVENT, refreshProjects);
  }, []);
  useEffect(() => {
    if (isLoading) {
      return;
    }
    if (!user && !isDev) {
      return;
    }
    let cancelled = false;
    const deadline = <T,>(promise: Promise<T>, timeoutMs = 12_000) =>
      Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          window.setTimeout(() => reject(new Error("Project sync timed out.")), timeoutMs);
        }),
      ]);
    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error("Authentication required: no WorkOS access token.");
        }
        const remote = await deadline(listRemoteProjects(getAccessToken));
        if (cancelled) {
          return;
        }
        const summaries = remote.projects.map(remoteProjectSummary);
        writeProjectSummaries(summaries);
        setProjects(summaries);
        setRemoteError("");
      } catch {
        if (cancelled) {
          return;
        }
        setRemoteError("");
        setProjects(readProjectSummaries(false));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoading, user, isDev, getAccessToken]);
  useEffect(() => {
    const routePresentationId = path.match(/^\/present\/([^/]+)\/?$/)?.[1] ?? null;
    if (!routePresentationId || isLoading || (!user && !isDev)) {
      return;
    }
    if (readProject(routePresentationId)) {
      return;
    }

    let cancelled = false;
    void listRemoteProjects(getAccessToken)
      .then((remote) => {
        if (cancelled) {
          return;
        }
        const summary = remote.projects.find((project) => project.id === routePresentationId);
        setRemotePresentationResult({
          id: routePresentationId,
          project: summary ? decompressProject(remoteProjectSummary(summary)) : null,
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setRemotePresentationResult({ id: routePresentationId, project: null, loading: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [path, isLoading, user, isDev, getAccessToken]);
  const legacyProjectId = path.match(/^\/project\/([^/]+)\/?$/)?.[1] ?? null;
  const hashedProjectRoute = path.match(/^\/([a-f0-9]{32})\/projects\/([^/]+)\/?$/);
  const routeProjectHash = hashedProjectRoute?.[2];
  const projectId = hashedProjectRoute
    ? profileHash && hashedProjectRoute[1] === profileHash && routeProjectHash
      ? findProjectIdByRouteHash(routeProjectHash)
      : null
    : legacyProjectId;
  const presentationId = path.match(/^\/present\/([^/]+)\/?$/)?.[1];
  const livePresentationId = path.match(/^\/live\/presentation\/([^/]+)\/?$/)?.[1] ?? null;
  const profileId = !hashedProjectRoute ? path.match(/^\/([a-f0-9]{32})\/?$/)?.[1] : undefined;
  const routeProject = useMemo(() => (projectId ? readProject(projectId) : null), [projectId]);
  const loadedProject = routeProject ?? (devLoadedProject?.id === projectId ? devLoadedProject : null);
  const remotePresentation = useMemo(() => {
    if (!presentationId || isLoading || (!user && !isDev) || readProject(presentationId)) {
      return { id: presentationId ?? "", project: null, loading: false };
    }
    if (remotePresentationResult.id === presentationId) {
      return remotePresentationResult;
    }
    return { id: presentationId, project: null, loading: true };
  }, [presentationId, isLoading, user, isDev, remotePresentationResult]);
  const isAuth = path === "/auth" || path === "/login";
  const isRoot = path === "/";
  const isProfilePage = path === "/profile";
  const isHome =
    profileId !== undefined ||
    (!projectId &&
      !presentationId &&
      !livePresentationId &&
      !hashedProjectRoute &&
      !isAuth &&
      !isRoot &&
      !isProfilePage &&
      !/^\/view-archboard-dig\/?$/.test(path));
  useEffect(() => {
    if (isRoot || isAuth) {
      document.title = "Archboard";
      return;
    }
    if (path === "/projects" || isHome || profileId) {
      document.title = "Archboard | Projects";
      return;
    }
    if (isProfilePage) {
      document.title = "Archboard | Profile";
      return;
    }
    if (projectId) {
      const projectName =
        loadedProject?.name.trim() || projects.find((project) => project.id === projectId)?.name.trim() || "Project";
      document.title = `Archboard | ${projectName}`;
    }
  }, [isAuth, isHome, isProfilePage, isRoot, loadedProject?.name, path, profileId, projectId, projects]);
  useEffect(() => {
    if (isHome) {
      closeActiveProject();
      notifyProjectsChanged();
      return;
    }
    if (!projectId) {
      return;
    }
    const project = openProject(projectId);
    if (project) {
      return;
    }
    if (!isDev) {
      navigate(profileHash ? `/${profileHash}` : "/");
      return;
    }
    let cancelled = false;
    void listRemoteProjects(getAccessToken)
      .then((remote) => {
        if (cancelled) {
          return;
        }
        const summary = remote.projects.find((item) => item.id === projectId);
        if (!summary) {
          return;
        }
        const summaries = remote.projects.map(remoteProjectSummary);
        writeProjectSummaries(summaries);
        setProjects(summaries);
        const loaded = openProject(projectId);
        if (loaded) {
          setDevLoadedProject(loaded);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isHome, projectId, profileHash, isDev, getAccessToken]);
  if (livePresentationId) {
    return (
      <LivePresentationView
        shareId={livePresentationId}
        projectFromViewPayload={projectFromViewPayload}
        {...presentationDependencies}
      />
    );
  }
  if (/^\/view-archboard-dig\/?$/.test(path)) {
    const project = readViewProject(hash);
    return project ? (
      <ReactFlowProvider>
        <PresentationView
          project={project}
          showExit={false}
          showToolbar={project.presentation === true}
          {...presentationDependencies}
        />
      </ReactFlowProvider>
    ) : (
      <div className={presentationMissingClass}>
        No uploaded diagram found. Send a PUT request to <code>/view-archboard-dig</code> with a JSON file and
        auth_token.
      </div>
    );
  }
  if (presentationId) {
    const localProject = readProject(presentationId);
    const project = localProject ?? (remotePresentation.id === presentationId ? remotePresentation.project : null);
    if (
      isLoading ||
      ((isDev || Boolean(user)) &&
        !localProject &&
        (remotePresentation.id !== presentationId || remotePresentation.loading))
    ) {
      return (
        <div className={authLoadingClass}>
          <span>Loading presentation…</span>
        </div>
      );
    }
    if (!user && !isDev) {
      return (
        <main className={authShellClass}>
          <section className={authCardClass}>
            <BrandMark />
            <h1>Authentication required</h1>
            <p className={authCardTextClass}>Sign in to open this project.</p>
            <div className={authActionsClass}>
              <button className={authPrimaryButtonClass} type="button" onClick={() => startAuth()}>
                Sign in
              </button>
            </div>
          </section>
        </main>
      );
    }
    return project ? (
      <ReactFlowProvider>
        <PresentationView project={project} {...presentationDependencies} />
      </ReactFlowProvider>
    ) : (
      <div className={presentationMissingClass}>Project not found.</div>
    );
  }
  if (isLoading) {
    if (authTimedOut) {
      return (
        <main className={authShellClass}>
          <section className={authCardClass}>
            <BrandMark />
            <h1>Login is taking too long</h1>
            <p className={authCardTextClass}>
              The callback may not have completed. Retry sign-in or clear this browser session and try again.
            </p>
            <div className={authActionsClass}>
              <button type="button" className={authPrimaryButtonClass} onClick={() => startAuth()}>
                Retry sign-in
              </button>
              <button
                type="button"
                className={authSecondaryButtonClass}
                onClick={() => {
                  for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
                    const key = sessionStorage.key(index);
                    if (key?.startsWith("workos") || key?.includes("authkit") || key === "archboard-post-auth-return") {
                      sessionStorage.removeItem(key);
                    }
                  }
                  window.location.replace("/auth");
                }}
              >
                Reset login state
              </button>
            </div>
          </section>
        </main>
      );
    }
    return (
      <div className={authLoadingClass}>
        <span>Checking Your Workspace...</span>
      </div>
    );
  }
  if (!user && !isDev) {
    if (isRoot) {
      return <PremiumAuthScreen onStart={() => startAuth()} />;
    }
    if (isAuth || isHome || isProfilePage) {
      return <PremiumAuthScreen onStart={() => startAuth()} />;
    }
    return (
      <main className={authShellClass}>
        <section className={authCardClass}>
          <BrandMark />
          <h1>Authentication required</h1>
          <p className={authCardTextClass}>Sign in to open this project.</p>
          <div className={authActionsClass}>
            <button type="button" className={authPrimaryButtonClass} onClick={() => startAuth()}>
              Sign in
            </button>
          </div>
        </section>
      </main>
    );
  }
  if (isDev && isRoot) {
    return (
      <HomeScreen
        projects={projects}
        refresh={() => setProjects(readProjectSummaries(false))}
        userName="Local workspace"
        userEmail="dev@localhost"
        remoteError={remoteError}
        getAccessToken={getAccessToken}
        isDev
      />
    );
  }
  if (isProfilePage) {
    const displayName = isDev
      ? "Local workspace"
      : [user?.firstName, user?.lastName]
          .filter((value): value is string => Boolean(value))
          .join(" ")
          .trim() ||
        (typeof user?.email === "string" ? (user.email.split("@")[0] ?? "Archboard user") : "Archboard user");
    return (
      <ProfileScreen
        userName={displayName}
        userEmail={isDev ? "dev@localhost" : (user?.email ?? "")}
        profileHash={profileHash}
        getAccessToken={getAccessToken}
        signOut={handleSignOut}
        isDev={isDev}
      />
    );
  }
  if (isHome) {
    const displayName = isDev
      ? "Local workspace"
      : [user?.firstName, user?.lastName]
          .filter((value): value is string => Boolean(value))
          .join(" ")
          .trim() ||
        (typeof user?.email === "string" ? (user.email.split("@")[0] ?? "Archboard user") : "Archboard user");
    return (
      <HomeScreen
        projects={projects}
        refresh={() => setProjects(readProjectSummaries(false))}
        userName={displayName}
        userEmail={isDev ? "dev@localhost" : (user?.email ?? "")}
        remoteError={remoteError}
        getAccessToken={getAccessToken}
        isDev={isDev}
      />
    );
  }
  // Remote sync runs in the background. Cached projects render immediately,
  // so a slow or unavailable SQLite API cannot block an authenticated user.
  if (!loadedProject || loadedProject.id !== projectId) {
    if (isDev && projectId) {
      return (
        <div className={authLoadingClass}>
          <span>Loading local project…</span>
        </div>
      );
    }
    return null;
  }
  return (
    <ReactFlowProvider>
      <Editor
        key={loadedProject.id}
        project={loadedProject}
        profileHash={profileHash}
        getAccessToken={getAccessToken}
        syncProjectToRemote={syncProjectToRemote}
      />
    </ReactFlowProvider>
  );
}
export default App;
