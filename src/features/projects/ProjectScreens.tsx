import {
  Check,
  ChevronRight,
  Copy,
  FileJson,
  Folder,
  FolderInput,
  FolderMinus,
  FolderOpen,
  FolderPlus,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import md5 from "md5";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";

import GradientWaves from "../../components/react-bits/GradientWaves/GradientWaves";
import TechText from "../../components/react-bits/TechText/TechText";
import { ARCHBOARD_VERSION } from "../../version";
import { AssistantSettings } from "../assistant/AssistantSettings";
import { normalizeDiagramEdges, normalizeDiagramNodes, useInitialFocus } from "../diagram/editorModel";
import type { Project } from "../diagram/types";
import { authenticatedProjectRequest, deleteRemoteProjects, saveRemoteProject } from "./project-api";
import {
  compressProject,
  createProjectRecord,
  createWorkspaceRecord,
  deleteProjectRecords,
  deleteWorkspaceRecord,
  downloadSkillFile,
  duplicateProjectRecord,
  moveProjectsToWorkspace,
  navigate,
  projectRouteHash,
  readProject,
  readWorkspaces,
  renameProjectRecord,
  renameWorkspaceRecord,
  storeProjectRecords,
} from "./projectStorage";
import type { ProjectDialog, ProjectSummary, WorkspaceState } from "./types";

function formatStorageSize(bytes: number) {
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes,
    unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1).replace(/\.0$/, "")} ${units[unit]}`;
}
function relativeUpdatedLabel(timestamp: number) {
  const days = Math.floor(Math.max(0, Date.now() - timestamp) / 86_400_000);
  if (days === 0) {
    return "Updated recently";
  }
  if (days === 1) {
    return "1 day ago";
  }
  if (days < 7) {
    return `${days} days ago`;
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  }
  const months = Math.floor(days / 30);
  if (months < 12) {
    return `${months} ${months === 1 ? "month" : "months"} ago`;
  }
  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}
const textEntryTags = new Set(["INPUT", "TEXTAREA", "SELECT"]);
function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object" || !("nodeName" in target) || typeof target.nodeName !== "string") {
    return false;
  }
  if (textEntryTags.has(target.nodeName)) {
    return true;
  }
  return "isContentEditable" in target && target.isContentEditable === true;
}
type ClosestCapable = { closest(selectors: string): Element | null };
function isClosestCapable(target: EventTarget | null): target is EventTarget & ClosestCapable {
  return target !== null && typeof target === "object" && "closest" in target && typeof target.closest === "function";
}
const menuDangerClass =
  "flex w-full items-center gap-2 rounded-[4px] border-0 bg-transparent px-[9px] py-2 text-left font-sans text-[11px] text-danger hover:bg-[#fff2f2] hover:text-[#9f3f3f]";
const selectionButtonClass =
  "inline-flex items-center gap-[6px] rounded-[3px] border border-[#b9dce1] bg-white px-[10px] py-[7px] text-[11px] font-bold text-brand hover:bg-[#dff1f3]";
const selectionDangerClass =
  "inline-flex items-center gap-[6px] rounded-[3px] border border-danger-line bg-white px-[10px] py-[7px] text-[11px] font-bold text-danger hover:bg-[#fff2f2]";
const selectionQuietClass =
  "ml-auto inline-flex items-center gap-[6px] rounded-[3px] border border-transparent bg-transparent px-[10px] py-[7px] text-[11px] font-semibold text-[#64777f] hover:bg-white";
const eyebrowClass = "mb-1 block font-mono text-[10px] uppercase tracking-[1.4px] text-[#5f737a]";
const primaryButtonClass =
  "cursor-pointer rounded-[3px] border border-[#00546d] bg-[#00546d] px-[13px] py-[9px] text-[11px] text-white hover:border-[#006c88] hover:bg-[#006c88] disabled:cursor-not-allowed disabled:opacity-45";
const dangerButtonClass =
  "cursor-pointer rounded-[3px] border border-[#b34d4d] bg-[#b34d4d] px-[13px] py-[9px] text-[11px] text-white hover:border-[#a33a3a] hover:bg-[#a33a3a] disabled:cursor-not-allowed disabled:opacity-45";
const dialogButtonClass =
  "cursor-pointer rounded-[3px] border border-[#d2e0e2] px-[13px] py-[9px] text-[11px] text-[#64777f] hover:bg-[#f5f9f9] disabled:cursor-not-allowed disabled:opacity-45";
const projectCardClass =
  "relative overflow-hidden rounded-[5px] border bg-white shadow-[0_5px_18px_rgb(27_62_72/0.04)] transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgb(27_62_72/0.1)]";
const projectCardIdleClass = "border-[#dce5e7] hover:border-[#9ec8cf]";
const projectCardSelectedClass =
  "border-brand shadow-[0_0_0_2px_#b9dce1,0_10px_24px_rgb(27_62_72/0.1)] hover:border-brand";
const projectSelectClass =
  "absolute top-[9px] left-[9px] z-2 grid size-6 cursor-pointer place-items-center rounded-[3px] border p-0 transition-[opacity,background-color,color] duration-150 hover:opacity-100 hover:bg-[#edf7f8]";
const projectSelectIdleClass = "border-[#b9dce1] bg-white text-brand opacity-80";
const projectSelectSelectedClass = "border-brand bg-brand text-white opacity-100";
const projectPreviewClass =
  "block h-[162px] w-full border-b border-[#e2ebed] bg-[#fbfdfd] bg-[radial-gradient(#d6e6e8_0.8px,transparent_0.8px)] bg-[length:13px_13px] p-5";
const previewFrameClass =
  "relative block size-full rounded-[5px] border border-[#8cbac1] bg-[rgb(232_247_248/0.7)] px-3.5 py-[18px] [&>span]:mb-2.5 [&>span]:block [&>span]:h-4 [&>span]:w-[62%] [&>span]:rounded-[2px] [&>span]:border [&>span]:border-[#b6d9dc] [&>span]:bg-white [&>span:nth-child(2)]:w-[78%] [&>span:nth-child(3)]:w-[42%]";
const projectActionsClass =
  "flex items-center gap-[2px] [&>button]:inline-flex [&>button]:h-7 [&>button]:min-w-7 [&>button]:cursor-pointer [&>button]:items-center [&>button]:justify-center [&>button]:gap-1 [&>button]:rounded-[3px] [&>button]:border [&>button]:border-transparent [&>button]:px-1.5 [&>button]:py-0 [&>button]:text-[10px] [&>button]:text-[#688089] [&>button:hover]:border-[#b9dce1] [&>button:hover]:bg-[#edf7f8] [&>button:hover]:text-brand";
const projectDialogBackdropClass =
  "project-dialog-backdrop fixed inset-0 z-[200] grid place-items-center bg-[rgb(18_39_46/0.36)] p-6";
const projectDialogClass =
  "w-[min(390px,100%)] rounded-[6px] border border-[#d7e3e5] bg-white p-6 shadow-[0_20px_60px_rgb(15_48_58/0.22)] [&_h2]:my-2 [&_h2]:text-[20px] [&_h2]:tracking-[-0.5px] [&_h2]:break-words [&_h2]:text-[#1d3f4c] [&_input]:mt-1.5 [&_input]:mb-5 [&_input]:w-full [&_input]:rounded-[3px] [&_input]:border [&_input]:border-[#a8cdd2] [&_input]:bg-[#fbfdfd] [&_input]:px-[11px] [&_input]:py-2.5 [&_input]:text-[13px] [&_input]:text-[#314e58] [&_input]:outline-none [&_p]:mb-[18px] [&_p]:text-[12px] [&_p]:leading-normal [&_p]:text-[#5f737a]";
const moveOptionClass =
  "flex cursor-pointer items-center gap-2 rounded-[4px] border px-2.5 py-[9px] text-[12px] text-[#314e58] hover:bg-[#f5f9f9] [&_input]:m-0 [&_input]:w-auto [&_input]:accent-brand [&_input]:p-0 [&_svg]:flex-none [&_svg]:text-brand";
const moveOptionIdleClass = "border-[#dce5e7] bg-white";
const moveOptionSelectedClass = "border-[#b9dce1] bg-[#edf7f8]";
export function PremiumAuthScreen({ onStart }: { onStart: () => void }) {
  return (
    <main className="auth-shell grid min-h-screen w-full grid-cols-[minmax(0,1.15fr)_minmax(430px,0.85fr)] bg-[#f8fbfa] max-[1050px]:grid-cols-[minmax(0,1fr)_minmax(380px,0.86fr)] max-[800px]:block">
      <section
        className="auth-showcase relative isolate min-h-screen overflow-hidden bg-[#071b2d] text-[#e5f4f4] max-[800px]:min-h-[54vh] max-[520px]:min-h-[49vh]"
        aria-labelledby="auth-showcase-title"
      >
        <GradientWaves
          className="absolute inset-0 z-0"
          horizonColor="#071b2d"
          waveColor="#0a5968"
          crestColor="#a7e4e5"
          backgroundColor="#071b2d"
          speed={0.24}
          amplitude={2.1}
          waveScale={0.72}
          waveRatio={0.78}
          swell={24}
          turbulence={13}
          tilt={62}
          zoom={1.08}
          fogDepth={18}
          relief={0.92}
          lightAngle={132}
          sheen={0.48}
          brightness={0.96}
          opacity={0.94}
          grain={0.12}
          quality="medium"
          mouseInteraction
          parallaxStrength={0.42}
          mouseStrength={0.48}
          swellOnClick
        />
        <div className="pointer-events-none absolute inset-0 z-1 bg-[linear-gradient(115deg,rgb(4_21_38_/_72%)_0%,rgb(4_30_45_/_30%)_47%,rgb(7_25_41_/_40%)_100%),radial-gradient(circle_at_15%_20%,rgb(131_221_222_/_11%),transparent_30%)]" />
        <div className="relative z-2 flex min-h-screen flex-col justify-between px-[clamp(34px,5vw,76px)] pt-[42px] pb-[34px] max-[1050px]:px-[42px] max-[800px]:min-h-[54vh] max-[800px]:px-[26px] max-[800px]:py-[28px] max-[520px]:min-h-[49vh]">
          <BrandMark variant="white" className="relative z-1" />
          <div className="relative z-1 mt-auto mb-[11vh] w-[min(100%,690px)] max-[800px]:mb-0">
            <div className="flex h-[clamp(230px,25vw,300px)] w-full max-w-[820px] flex-col max-[800px]:h-[180px] max-[520px]:h-[164px]">
              <h1 id="auth-showcase-title" className="sr-only">
                Shape Systems Clearly
              </h1>
              <TechText
                text={"Shape\nSystems Clearly"}
                fontFamily="Google Sans, sans-serif"
                fontWeight={800}
                fontSize={142}
                letterSpacing={-0.065}
                color="#f4ffff"
                accentColor="#9ce5e6"
                align="left"
                reach={190}
                softness={0.72}
                dashLength={4}
                dashGap={3}
                strokeWidth={1.35}
                reveal="letter"
                specks={10}
                selection
                labels={false}
                draggable={false}
                bounce={0.22}
                sweep={false}
                speed={0.7}
                clickKick
                intro="none"
                guides={false}
                className="ml-[-5%] w-[105%] text-[#f4ffff]"
              />
            </div>
            <p className="mt-6 max-w-[465px] text-[clamp(14px,1.25vw,17px)] leading-[1.7] text-[#b5d1d2] max-[800px]:mt-[10px] max-[800px]:text-[13px] max-[520px]:max-w-[340px] max-[520px]:leading-[1.55]">
              Turn complex architecture into a shared visual language for the people building what comes next.
            </p>
          </div>
        </div>
      </section>
      <section
        className="auth-card flex min-h-screen w-full flex-col justify-center bg-[#fbfdfc] p-[clamp(44px,8vw,116px)] max-[1050px]:px-[56px] max-[800px]:min-h-[46vh] max-[800px]:px-[26px] max-[800px]:pt-[50px] max-[800px]:pb-[58px] max-[520px]:min-h-[51vh] max-[520px]:pt-[38px]"
        aria-labelledby="auth-title"
      >
        <div className="hidden">
          <BrandMark variant="white" />
        </div>
        <div className="w-[min(100%,455px)] max-[800px]:mx-auto max-[800px]:w-[min(100%,480px)]">
          <div className="mb-[34px] flex gap-1 max-[800px]:mb-6" aria-hidden="true">
            <span className="block size-[5px] rounded-full bg-[#168093]" />
            <span className="block h-[5px] w-[23px] rounded-full bg-[#168093] opacity-[0.55]" />
            <span className="block size-[5px] rounded-full bg-[#168093] opacity-[0.24]" />
          </div>
          <span className="mb-[18px] block font-sans text-[10px] tracking-[1.5px] text-[#66838a] uppercase">
            Your architecture workspace
          </span>
          <h2
            id="auth-title"
            className="mx-0 mt-0 mb-[22px] text-[clamp(42px,4.3vw,65px)] leading-[0.99] font-bold tracking-[-3.8px] text-[#143640] max-[800px]:text-[clamp(40px,10vw,56px)] max-[520px]:tracking-[-2.6px]"
          >
            Welcome to
            <br />
            <em className="text-[#0d7585] not-italic">Archboard.</em>
          </h2>
          <p className="m-0 max-w-[400px] text-[15px] leading-[1.8] text-[#667e83]">
            Sign in to keep your diagrams close, your thinking clear, and every project backed up.
          </p>
          <div className="mt-9 flex max-w-[520px] max-[520px]:w-full max-[520px]:flex-wrap max-[520px]:gap-2">
            <button
              className="inline-flex min-h-[48px] w-auto items-center justify-center gap-[10px] rounded-control border border-[#cddfe1] bg-[#087184] px-[17px] py-[11px] text-[13px] font-bold text-white shadow-[0_12px_24px_rgb(8_113_132_/_19%),inset_0_1px_rgb(255_255_255_/_18%)] transition-[transform,box-shadow,background,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#075f70] hover:bg-[#075f70] hover:shadow-[0_16px_30px_rgb(8_113_132_/_25%),inset_0_1px_rgb(255_255_255_/_18%)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 max-[520px]:w-full [&:hover_svg]:translate-x-[3px]"
              type="button"
              onClick={onStart}
            >
              <span>Sign in to workspace</span>
              <svg
                className="transition-transform duration-200 motion-reduce:transition-none"
                viewBox="0 0 20 20"
                width="19"
                height="19"
                aria-hidden="true"
              >
                <path
                  d="M3.5 10h11M10.5 5.5 15 10l-4.5 4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.55"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
          <span className="fixed right-[clamp(1rem,3vw,2rem)] bottom-[clamp(1rem,3vw,2rem)] z-4 font-sans text-[0.7rem] tracking-[0.04em] text-[rgb(244_255_255_/_62%)]">
            Version {ARCHBOARD_VERSION}
          </span>
        </div>
      </section>
    </main>
  );
}
export function ProfileScreen({
  userName,
  userEmail,
  profileHash,
  getAccessToken,
  signOut,
  isDev,
}: {
  userName: string;
  userEmail: string;
  profileHash: string;
  getAccessToken: () => Promise<string | null>;
  signOut: () => Promise<void> | void;
  isDev: boolean;
}) {
  const [authToken, setAuthToken] = useState("");
  const [loading, setLoading] = useState(!isDev);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [assistantNotice, setAssistantNotice] = useState("");
  useEffect(() => {
    if (isDev) {
      return;
    }
    let cancelled = false;
    const loadProfile = async () => {
      setError("");
      setLoading(true);
      try {
        const response = await authenticatedProjectRequest(
          getAccessToken,
          `/${profileHash}/profile`,
          z.object({ ok: z.literal(true), profile: z.object({ authToken: z.string().nullable() }) }),
          { headers: { "X-Archboard-Email": userEmail } },
        );
        if (!cancelled) {
          setAuthToken(response.profile.authToken ?? "");
        }
      } catch (error_: unknown) {
        if (!cancelled) {
          setError(error_ instanceof Error ? error_.message : "Could not load your profile.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [getAccessToken, profileHash, userEmail, isDev]);
  const createToken = async () => {
    setCreating(true);
    setError("");
    try {
      const response = await authenticatedProjectRequest(
        getAccessToken,
        `/${profileHash}/profile`,
        z.object({ ok: z.literal(true), authToken: z.string() }),
        { method: "POST", headers: { "X-Archboard-Email": userEmail } },
      );
      setAuthToken(response.authToken);
    } catch (error_: unknown) {
      setError(error_ instanceof Error ? error_.message : "Could not create your auth token.");
    } finally {
      setCreating(false);
    }
  };
  const copyToken = async () => {
    if (!authToken) {
      return;
    }
    try {
      await navigator.clipboard.writeText(authToken);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy the auth token.");
    }
  };
  const deleteToken = async () => {
    if (!authToken || !window.confirm("Revoke your auth token? Integrations using it will stop working.")) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      await authenticatedProjectRequest(
        getAccessToken,
        `/${profileHash}/profile`,
        z.object({ ok: z.literal(true), deleted: z.boolean() }),
        {
          method: "DELETE",
          headers: { "X-Archboard-Email": userEmail },
        },
      );
      setAuthToken("");
      setCopied(false);
    } catch (error_: unknown) {
      setError(error_ instanceof Error ? error_.message : "Could not revoke your auth token.");
    } finally {
      setDeleting(false);
    }
  };
  useEffect(() => {
    const scrollToAssistantSettings = () => {
      if (window.location.hash !== "#assistant-settings") {
        return;
      }
      document.getElementById("assistant-settings")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    const timer = window.setTimeout(scrollToAssistantSettings, 60);
    window.addEventListener("hashchange", scrollToAssistantSettings);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", scrollToAssistantSettings);
    };
  }, []);
  const forgetAssistantHistory = async () => {
    if (
      !window.confirm("Delete saved assistant conversations for every project? API keys and provider settings stay.")
    ) {
      return;
    }
    setAssistantNotice("");
    try {
      const module = await import("../assistant/assistantAgent");
      const removed = await module.forgetAllAssistantHistory();
      setAssistantNotice(
        removed
          ? `Cleared ${removed} saved conversation${removed === 1 ? "" : "s"}.`
          : "No saved assistant conversations were found.",
      );
    } catch (error_) {
      setAssistantNotice(error_ instanceof Error ? error_.message : "Assistant history could not be deleted.");
    }
  };
  const maskedToken = authToken ? `sk_${"*".repeat(32)}` : "";
  return (
    <main className="profile-page min-h-screen w-full overflow-x-hidden overflow-y-auto bg-[#f4f8f7]">
      <header className="flex min-h-[72px] items-center justify-between border-b border-[#dce5e7] bg-white px-[clamp(22px,5vw,72px)] max-[700px]:px-[18px]">
        <BrandMark onClick={() => navigate(profileHash ? `/${profileHash}` : "/")} />
        <div className="flex items-center gap-[10px]">
          <button
            className="inline-flex min-h-[36px] items-center gap-[7px] rounded-[5px] border border-transparent bg-transparent px-[11px] py-2 text-[12px] font-bold text-[#4e6c74] hover:border-[#b9dce1] hover:bg-brand-soft hover:text-brand max-[700px]:text-[0] [&_svg]:max-[700px]:m-0"
            type="button"
            onClick={() => navigate(profileHash ? `/${profileHash}` : "/")}
          >
            <ChevronRight size={15} style={{ transform: "rotate(180deg)" }} /> Workspace
          </button>
          {!isDev && (
            <button
              className="inline-flex min-h-[36px] items-center gap-[7px] rounded-[5px] border border-[#ead4d6] bg-transparent px-[11px] py-2 text-[12px] font-bold text-[#8a454b] hover:bg-[#fff5f5]"
              type="button"
              onClick={() => void signOut()}
            >
              <LogOut size={14} /> Sign out
            </button>
          )}
        </div>
      </header>
      <section className="mx-auto max-w-[1060px] px-[clamp(22px,5vw,54px)] pt-[clamp(46px,8vw,92px)] pb-[80px] max-[700px]:pt-[46px]">
        <div className="max-w-[620px]">
          <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">Account</span>
          <h1 className="mx-0 mt-2 mb-3 text-[clamp(36px,5vw,58px)] tracking-[-2.8px] text-ink">Your profile</h1>
          <p className="m-0 text-[15px] leading-[1.7] text-[#64777f]">
            Manage your Archboard identity and the credentials used by your diagram integrations.
          </p>
        </div>
        <div className="mt-[42px] grid grid-cols-[minmax(220px,0.72fr)_minmax(0,1.28fr)] gap-[18px] max-[700px]:grid-cols-1">
          <section className="flex items-center gap-[14px] self-start rounded-[9px] border border-[#dce5e7] bg-white p-[22px] shadow-[0_10px_28px_rgb(27_62_72_/_5%)]">
            <span className="grid size-12 flex-none place-items-center rounded-full bg-brand text-[18px] font-extrabold text-white">
              {userName.trim().charAt(0).toUpperCase() || "U"}
            </span>
            <div>
              <h2 className="m-0 text-[16px] text-[#244552]">{userName}</h2>
              <p className="mx-0 mt-[5px] mb-0 max-w-[190px] truncate text-[12px] text-[#71858b]">{userEmail}</p>
            </div>
          </section>
          {!isDev && (
            <section
              className="rounded-[9px] border border-[#dce5e7] bg-white p-[clamp(22px,4vw,34px)] shadow-[0_10px_28px_rgb(27_62_72_/_5%)]"
              aria-labelledby="profile-token-heading"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">
                    Developer access
                  </span>
                  <h2 id="profile-token-heading" className="mx-0 mt-[7px] mb-0 text-[24px] tracking-[-0.7px] text-ink">
                    Auth token
                  </h2>
                </div>
                <span className="rounded-full border border-[#b9dce1] bg-brand-soft px-2 py-[5px] font-sans text-[10px] tracking-[0.5px] text-[#1d7180] uppercase">
                  {authToken ? "Active" : "Not created"}
                </span>
              </div>
              <p className="mx-0 mt-5 mb-0 text-[13px] leading-[1.65] text-[#64777f]">
                Use this token with{" "}
                <code className="rounded-[3px] bg-brand-soft px-[5px] py-[2px] font-sans text-[11px] text-brand">
                  /view-archboard-dig
                </code>{" "}
                to upload diagrams into presentation mode.
              </p>
              {authToken ? (
                <div className="mt-[18px] flex items-center gap-3 rounded-control border border-[#cbdfe1] bg-[#f5f9f9] px-[14px] py-[13px]">
                  <code className="min-w-0 overflow-auto font-sans text-[13px] whitespace-nowrap text-[#244552]">
                    {maskedToken}
                  </code>
                  <div className="flex flex-none items-center gap-[7px]">
                    <button
                      className="inline-flex min-h-[32px] w-8 flex-none items-center justify-center gap-[5px] rounded-[5px] border border-[#b9dce1] bg-white px-0 text-[11px] font-bold whitespace-nowrap text-brand hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-[0.45]"
                      type="button"
                      onClick={() => void copyToken()}
                      disabled={deleting}
                      aria-label="Copy auth token"
                      title="Copy auth token"
                    >
                      {copied ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                    <button
                      className="inline-flex min-h-[32px] flex-none items-center justify-center gap-[5px] rounded-[5px] border border-[#ead4d6] bg-white px-2 text-[11px] font-bold whitespace-nowrap text-[#a0444d] hover:border-[#e2bfc2] hover:bg-[#fff5f5] disabled:cursor-not-allowed disabled:opacity-[0.45]"
                      type="button"
                      onClick={() => void deleteToken()}
                      disabled={deleting}
                      aria-label="Revoke auth token"
                    >
                      {deleting ? (
                        "Revoking…"
                      ) : (
                        <>
                          <Trash2 size={14} /> Revoke token
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="mt-[22px] inline-flex w-full items-center justify-center rounded-[5px] border border-brand bg-brand px-4 py-[11px] text-[12px] font-bold text-white transition-[background,border-color,opacity] duration-150 hover:enabled:border-[#0f596a] hover:enabled:bg-[#0f596a] disabled:cursor-not-allowed disabled:opacity-[0.55] max-[700px]:mt-5 max-[700px]:px-3"
                  type="button"
                  onClick={() => void createToken()}
                  disabled={loading || creating}
                >
                  {creating ? "Creating auth token…" : loading ? "Loading…" : "Create auth token"}
                </button>
              )}
              {copied && (
                <span className="mt-2 block font-sans text-[10px] text-[#287a65]" role="status">
                  Copied to clipboard
                </span>
              )}
              {error && (
                <p className="mt-[10px] text-[#a0444d]" role="alert">
                  {error}
                </p>
              )}
              <small className="mt-[14px] block text-[11px] text-[#8a9a9e]">
                Keep this token private. It is unique to your account.
              </small>
            </section>
          )}
        </div>
        <section
          className="mt-[18px] grid scroll-mt-6 grid-cols-1 items-start gap-[14px]"
          id="assistant-settings"
          aria-labelledby="profile-settings-heading"
        >
          <div className="grid w-full max-w-none grid-cols-[minmax(180px,0.42fr)_minmax(0,1fr)] items-start gap-6 pt-[2px] max-[700px]:grid-cols-1 max-[700px]:gap-2">
            <div>
              <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">Settings</span>
              <h2 id="profile-settings-heading" className="mx-0 mt-2 mb-0 text-[30px] tracking-[-1.1px] text-ink">
                Assistant
              </h2>
            </div>
            <div>
              <p className="m-0 text-[13px] leading-[1.65] text-[#64777f]">
                Choose the provider and model your diagrams use, and connect a ChatGPT plan or an API key.
              </p>
              <small className="mt-2 block text-[11px] leading-[1.6] text-[#8a9a9e]">
                Keys stay in this browser and go directly to the provider. Archboard never receives them.
              </small>
            </div>
          </div>
          <AssistantSettings
            className="min-h-0 w-full flex-none overflow-hidden rounded-[9px] border border-[#dce5e7] bg-white shadow-[0_10px_28px_rgb(27_62_72_/_5%)]"
            onForget={forgetAssistantHistory}
            notice={assistantNotice}
          />
        </section>
      </section>
    </main>
  );
}
export function BrandMark({
  onClick,
  variant = "black",
  className = "",
}: {
  onClick?: () => void;
  variant?: "black" | "white";
  className?: string;
}) {
  const content = (
    <img
      src={variant === "white" ? "/archboard_logo-white-text.svg" : "/archboard_logo-black-text.svg"}
      alt="Archboard"
      className="block h-[34px] w-auto shrink-0"
    />
  );
  const brandClass = ["flex items-center gap-[10px] min-w-[215px] max-[1200px]:min-w-[180px]", className]
    .filter(Boolean)
    .join(" ");
  return onClick ? (
    <button
      className={`${brandClass} rounded-none p-0 hover:border-transparent hover:bg-transparent hover:text-inherit`}
      type="button"
      onClick={onClick}
      title="Go to home"
      aria-label="Go to home"
    >
      {content}
    </button>
  ) : (
    <div className={brandClass}>{content}</div>
  );
}
export function HomeScreen({
  projects,
  refresh,
  userName = "Archboard user",
  userEmail = "",
  getAccessToken,
  isDev,
}: {
  projects: Array<ProjectSummary>;
  refresh: () => void;
  userName?: string;
  userEmail?: string;
  remoteError?: string;
  getAccessToken: () => Promise<string | null>;
  isDev: boolean;
}) {
  const [dialog, setDialog] = useState<ProjectDialog | null>(null);
  const [draftName, setDraftName] = useState("");
  const [importNotice, setImportNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const importingRef = useRef(false);
  const moveNewInputRef = useInitialFocus<HTMLInputElement>();
  const dialogInputRef = useInitialFocus<HTMLInputElement>();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [workspaceState, setWorkspaceState] = useState<WorkspaceState>(readWorkspaces);
  const [openWorkspaceId, setOpenWorkspaceId] = useState("");
  const [homeMenu, setHomeMenu] = useState<{ x: number; y: number; projectId?: string; workspaceId?: string } | null>(
    null,
  );
  const [moveDialog, setMoveDialog] = useState<{ projectIds: Array<string> } | null>(null);
  const [moveTarget, setMoveTarget] = useState("");
  const [moveNewName, setMoveNewName] = useState("");
  const [draggingIds, setDraggingIds] = useState<Array<string>>([]);
  const [dragOverWorkspace, setDragOverWorkspace] = useState("");
  const [dragOverRoot, setDragOverRoot] = useState(false);
  const [dragOverOut, setDragOverOut] = useState(false);
  const profileInitial = userName.trim().charAt(0).toUpperCase() || userEmail.trim().charAt(0).toUpperCase() || "U";
  const profileHash = md5(userEmail.trim().toLowerCase());
  const importInput = useRef<HTMLInputElement>(null);
  const sortedProjects = [...projects].sort(
    (a, b) => Math.max(b.updatedAt, b.createdAt) - Math.max(a.updatedAt, a.createdAt),
  );
  const projectsSize = useMemo(() => formatStorageSize(new Blob([JSON.stringify(projects)]).size), [projects]);
  const selectedProjects = useMemo(
    () => projects.filter((project) => selectedIds.has(project.id)),
    [projects, selectedIds],
  );
  const allSelected = projects.length > 0 && selectedProjects.length === projects.length;
  const folderById = useMemo(
    () => new Map(workspaceState.folders.map((folder) => [folder.id, folder])),
    [workspaceState],
  );
  const projectFolder = (id: string) => {
    const folderId = workspaceState.membership[id];
    return folderId === undefined ? undefined : folderById.get(folderId);
  };
  const rootProjects = sortedProjects.filter((project) => !projectFolder(project.id));
  const projectsInFolder = (folderId: string) =>
    sortedProjects.filter((project) => workspaceState.membership[project.id] === folderId);
  const menuProject = homeMenu?.projectId
    ? (projects.find((project) => project.id === homeMenu.projectId) ?? null)
    : null;
  const menuWorkspace = homeMenu?.workspaceId ? (folderById.get(homeMenu.workspaceId) ?? null) : null;
  const openWorkspace = openWorkspaceId ? (folderById.get(openWorkspaceId) ?? null) : null;
  const openWorkspaceProjects = openWorkspace ? projectsInFolder(openWorkspace.id) : [];
  const selectedInOpenWorkspace = openWorkspaceProjects.filter((project) => selectedIds.has(project.id));
  const syncWorkspaces = () => setWorkspaceState(readWorkspaces());
  const draggedProjectIds = (event: React.DragEvent) => {
    try {
      const parsed: unknown = JSON.parse(event.dataTransfer.getData("application/archboard-projects") || "null");
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === "string");
      }
    } catch {
      /* Fall back to the in-memory drag state. */
    }
    return draggingIds;
  };
  const startProjectDrag = (event: React.DragEvent, project: ProjectSummary) => {
    const ids = selectedIds.has(project.id) ? [...selectedIds] : [project.id];
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/archboard-projects", JSON.stringify(ids));
    event.dataTransfer.setData("text/plain", ids.join(","));
    setDraggingIds(ids);
  };
  const finishProjectDrag = () => {
    setDraggingIds([]);
    setDragOverWorkspace("");
    setDragOverRoot(false);
    setDragOverOut(false);
  };
  const syncProjectsToRemote = (ids: Array<string>, workspaceId: string | null) => {
    for (const id of ids) {
      const project = readProject(id);
      if (!project) {
        continue;
      }
      void saveRemoteProject(getAccessToken, {
        ...compressProject(project),
        workspaceId,
      }).catch((error: unknown) =>
        setImportNotice(error instanceof Error ? error.message : "Could not sync workspace membership."),
      );
    }
  };
  const dropProjects = (event: React.DragEvent, folderId: string | null) => {
    event.preventDefault();
    event.stopPropagation();
    const ids = draggedProjectIds(event);
    if (ids.length) {
      moveProjectsToWorkspace(ids, folderId);
      syncProjectsToRemote(ids, folderId);
      syncWorkspaces();
    }
    finishProjectDrag();
  };
  const moveDraggingProjectsToRoot = () => {
    if (!draggingIds.length) {
      return;
    }
    moveProjectsToWorkspace(draggingIds, null);
    syncProjectsToRemote(draggingIds, null);
    syncWorkspaces();
    finishProjectDrag();
  };
  const toggleProjectSelection = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };
  const clearSelection = useCallback(() => setSelectedIds(new Set()), []);
  const selectAllProjects = () => setSelectedIds(new Set(projects.map((project) => project.id)));
  const deleteSelectedProjects = () => {
    if (selectedProjects.length) {
      setDialog({ type: "delete", projects: selectedProjects });
    }
  };
  const openMoveDialog = (projectIds: Array<string>) => {
    if (!projectIds.length) {
      return;
    }
    const current = projectIds.flatMap((id) => {
      const folderId = workspaceState.membership[id];
      return folderId ? [folderId] : [];
    });
    const shared = current.length === projectIds.length && new Set(current).size === 1 ? (current[0] ?? "") : "";
    setMoveTarget(shared);
    setMoveNewName("");
    setMoveDialog({ projectIds });
    setHomeMenu(null);
  };
  const submitMove = () => {
    if (!moveDialog) {
      return;
    }
    let folderId: string | null = moveTarget === "__new__" ? null : moveTarget || null;
    if (moveTarget === "__new__") {
      const name = moveNewName.trim();
      if (!name) {
        return;
      }
      folderId = createWorkspaceRecord(name);
    }
    moveProjectsToWorkspace(moveDialog.projectIds, folderId);
    syncProjectsToRemote(moveDialog.projectIds, folderId);
    syncWorkspaces();
    setMoveDialog(null);
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (dialog || moveDialog) {
        return;
      }
      const target = event.target;
      if (isTextEntryTarget(target)) {
        return;
      }
      if (event.key === "Escape") {
        if (openWorkspaceId) {
          setOpenWorkspaceId("");
          return;
        }
        setHomeMenu(null);
        clearSelection();
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedProjects.length) {
        event.preventDefault();
        setDialog({ type: "delete", projects: selectedProjects });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, moveDialog, openWorkspaceId, selectedProjects, clearSelection]);
  useEffect(() => {
    if (!homeMenu) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (isClosestCapable(event.target) && event.target.closest(".home-context-menu")) {
        return;
      }
      setHomeMenu(null);
    };
    const onScroll = () => setHomeMenu(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHomeMenu(null);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [homeMenu]);
  const createProject = () => {
    if (!isDev && projects.length >= 25) {
      setImportNotice("Free accounts are limited to 25 projects. Delete a project to create another.");
      return;
    }
    const id = createProjectRecord();
    const project = readProject(id);
    if (project) {
      void saveRemoteProject(getAccessToken, {
        ...compressProject(project),
        workspaceId: null,
      }).catch((error: unknown) => setImportNotice(error instanceof Error ? error.message : "Could not save project."));
    }
    refresh();
    navigate(profileHash ? `/${profileHash}/projects/${projectRouteHash(id)}` : `/project/${id}`);
  };
  const renameProject = (project: ProjectSummary) => {
    setDraftName(project.name);
    setDialog({ type: "rename", project });
  };
  const duplicateProject = (project: ProjectSummary) => {
    if (!isDev && projects.length >= 25) {
      setImportNotice("Free accounts are limited to 25 projects. Delete a project to duplicate another.");
      return;
    }
    const copyId = duplicateProjectRecord(project.id);
    if (copyId) {
      const copy = readProject(copyId);
      if (copy) {
        void saveRemoteProject(getAccessToken, {
          ...compressProject(copy),
          workspaceId: readWorkspaces().membership[copy.id] ?? null,
        }).catch((error: unknown) =>
          setImportNotice(error instanceof Error ? error.message : "Could not duplicate project."),
        );
      }
    }
    refresh();
    syncWorkspaces();
  };
  const deleteProject = (project: ProjectSummary) => setDialog({ type: "delete", projects: [project] });
  const importProjects = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (importingRef.current) {
      return;
    }
    const files = Array.from(event.target.files ?? []);
    if (!files.length) {
      return;
    }
    importingRef.current = true;
    setImporting(true);
    try {
      const imported: Array<Project> = [];
      const failures: Array<string> = [];
      const saved: Array<Project> = [];
      for (const [index, file] of files.entries()) {
        try {
          const parsed: unknown = JSON.parse(await file.text());
          if (
            !parsed ||
            typeof parsed !== "object" ||
            !("nodes" in parsed) ||
            !("edges" in parsed) ||
            !Array.isArray(parsed.nodes) ||
            !Array.isArray(parsed.edges)
          ) {
            throw new Error("missing nodes or edges arrays");
          }
          const now = Date.now() + index;
          imported.push({
            id: `project-${now}`,
            name: file.name.replace(/\.json$/i, "") || "Untitled architecture",
            nodes: normalizeDiagramNodes(parsed.nodes),
            edges: normalizeDiagramEdges(parsed.edges),
            createdAt: now,
            updatedAt: now,
          });
        } catch (error) {
          failures.push(`${file.name}: ${error instanceof Error ? error.message : "invalid JSON"}`);
        }
      }
      if (imported.length) {
        for (const project of imported) {
          try {
            await saveRemoteProject(getAccessToken, {
              ...compressProject(project),
              workspaceId: null,
            });
            saved.push(project);
          } catch (error) {
            failures.push(`${project.name}: ${error instanceof Error ? error.message : "Could not save project"}`);
          }
        }
        if (saved.length) {
          storeProjectRecords(saved);
          refresh();
        }
      }
      setImportNotice(
        `${saved.length} project${saved.length === 1 ? "" : "s"} saved${failures.length ? `, ${failures.length} failed` : ""}${failures.length ? ` (${failures.join("; ")})` : "."}`,
      );
    } finally {
      importingRef.current = false;
      setImporting(false);
      event.target.value = "";
    }
  };
  const closeDialog = () => setDialog(null);
  const submitDialog = () => {
    if (!dialog) {
      return;
    }
    if (dialog.type === "rename") {
      const name = draftName.trim();
      if (!name) {
        return;
      }
      renameProjectRecord(dialog.project.id, name);
      const renamed = readProject(dialog.project.id);
      if (renamed) {
        void saveRemoteProject(getAccessToken, {
          ...compressProject(renamed),
          name,
          workspaceId: readWorkspaces().membership[renamed.id] ?? null,
        }).catch((error: unknown) =>
          setImportNotice(error instanceof Error ? error.message : "Could not rename project."),
        );
      }
    } else if (dialog.type === "delete") {
      const deletedIds = new Set(dialog.projects.map((project) => project.id));
      const ids = [...deletedIds];
      deleteProjectRecords(ids);
      void deleteRemoteProjects(getAccessToken, ids).catch((error: unknown) =>
        setImportNotice(error instanceof Error ? error.message : "Could not delete project from storage."),
      );
      setSelectedIds((current) => new Set([...current].filter((id) => !deletedIds.has(id))));
      syncWorkspaces();
    } else if (dialog.type === "workspace-create") {
      const name = draftName.trim();
      if (!name) {
        return;
      }
      createWorkspaceRecord(name);
      syncWorkspaces();
    } else if (dialog.type === "workspace-rename") {
      const name = draftName.trim();
      if (!name) {
        return;
      }
      renameWorkspaceRecord(dialog.folder.id, name);
      syncWorkspaces();
    } else {
      deleteWorkspaceRecord(dialog.folder.id);
      if (openWorkspaceId === dialog.folder.id) {
        setOpenWorkspaceId("");
      }
      syncWorkspaces();
    }
    refresh();
    closeDialog();
  };
  const dialogEyebrow =
    dialog?.type === "rename"
      ? "Project name"
      : dialog?.type === "delete"
        ? "Delete project"
        : dialog?.type === "workspace-create"
          ? "New workspace"
          : dialog?.type === "workspace-rename"
            ? "Workspace name"
            : dialog?.type === "workspace-delete"
              ? "Delete workspace"
              : "";
  const dialogHeading = !dialog
    ? ""
    : dialog.type === "rename"
      ? "Rename project"
      : dialog.type === "delete"
        ? dialog.projects.length === 1 && dialog.projects[0]
          ? `Delete “${dialog.projects[0].name}”?`
          : `Delete ${dialog.projects.length} projects?`
        : dialog.type === "workspace-create"
          ? "New workspace"
          : dialog.type === "workspace-rename"
            ? "Rename workspace"
            : `Delete “${dialog.folder.name}”?`;
  const dialogHasInput =
    dialog?.type === "rename" || dialog?.type === "workspace-create" || dialog?.type === "workspace-rename";
  const dialogConfirm = !dialog
    ? ""
    : dialog.type === "rename"
      ? "Save name"
      : dialog.type === "delete"
        ? dialog.projects.length === 1
          ? "Delete project"
          : `Delete ${dialog.projects.length} projects`
        : dialog.type === "workspace-create"
          ? "Create workspace"
          : dialog.type === "workspace-rename"
            ? "Save name"
            : "Delete workspace";
  const dialogDanger = dialog?.type === "delete" || dialog?.type === "workspace-delete";
  const dialogBody = !dialog
    ? ""
    : dialog.type === "delete"
      ? dialog.projects.length === 1
        ? "This project and its local diagram data will be removed."
        : `These ${dialog.projects.length} projects and their local diagram data will be removed.`
      : dialog.type === "workspace-delete"
        ? "Projects inside will move back to your home screen."
        : dialog.type === "workspace-create"
          ? "Group related projects into a simple folder. You can move projects in and out at any time."
          : "";
  const renderProjectCard = (project: ProjectSummary) => {
    const selected = selectedIds.has(project.id);
    return (
      <article
        className={`${projectCardClass} ${selected ? projectCardSelectedClass : projectCardIdleClass}`}
        key={project.id}
        draggable
        onDragStart={(event) => startProjectDrag(event, project)}
        onDragEnd={finishProjectDrag}
        onDoubleClick={() =>
          navigate(profileHash ? `/${profileHash}/projects/${projectRouteHash(project.id)}` : `/project/${project.id}`)
        }
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setHomeMenu({ x: event.clientX, y: event.clientY, projectId: project.id });
        }}
      >
        <button
          type="button"
          className={`${projectSelectClass} ${selected ? projectSelectSelectedClass : projectSelectIdleClass}`}
          onClick={(event) => {
            event.stopPropagation();
            toggleProjectSelection(project.id);
          }}
          onDoubleClick={(event) => event.stopPropagation()}
          aria-pressed={selected}
          aria-label={selected ? "Deselect project" : "Select project"}
          title={selected ? "Deselect project" : "Select project"}
        >
          {selected && <Check size={13} />}
        </button>
        <button
          type="button"
          className={projectPreviewClass}
          aria-label={`Open ${project.name}`}
          onClick={() =>
            navigate(
              profileHash ? `/${profileHash}/projects/${projectRouteHash(project.id)}` : `/project/${project.id}`,
            )
          }
        >
          <span className={previewFrameClass}>
            <span />
            <span />
            <span />
          </span>
        </button>
        <div className="flex items-center justify-between gap-2.5 px-4 py-[15px]">
          <div className="min-w-0 flex-1">
            <h2 className="mb-[5px] max-w-full truncate text-[13px] text-[#244552]">{project.name}</h2>
            <p className="m-0 font-mono text-[10px] text-[#5f737a]">
              {project.nodeCount} elements · {relativeUpdatedLabel(project.updatedAt)}
            </p>
          </div>
          <div className={projectActionsClass}>
            <button
              type="button"
              title="Open project"
              aria-label={`Open ${project.name}`}
              onClick={() => navigate(`/project/${project.id}`)}
            >
              <FolderOpen size={14} />
            </button>
            <button
              type="button"
              title="Rename project"
              aria-label={`Rename ${project.name}`}
              onClick={() => renameProject(project)}
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              title="Duplicate project"
              aria-label={`Duplicate ${project.name}`}
              onClick={() => duplicateProject(project)}
            >
              <Copy size={14} />
            </button>
            <button
              type="button"
              title="Delete project"
              aria-label={`Delete ${project.name}`}
              onClick={() => deleteProject(project)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      </article>
    );
  };
  return (
    <main
      className="h-screen min-h-0 w-full overflow-x-hidden overflow-y-auto bg-[#f5f7f7]"
      onContextMenu={(event) => {
        if (isClosestCapable(event.target) && event.target.closest(".project-dialog-backdrop, .home-context-menu")) {
          return;
        }
        event.preventDefault();
        setHomeMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <header className="flex h-[72px] items-center justify-between border-b border-[#dce5e7] bg-white px-[42px]">
        <BrandMark />
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-[3px] border border-[#b9dce1] bg-brand-soft px-[14px] py-[10px] text-[12px] font-bold text-brand hover:bg-[#dff1f3] disabled:cursor-wait disabled:opacity-70"
            disabled={importing}
            aria-busy={importing}
            onClick={() => importInput.current?.click()}
          >
            {importing ? <Loader2 className="animate-import-spin" size={16} /> : <Upload size={16} />}{" "}
            {importing ? "Importing…" : "Import"}
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-[3px] border border-[#b9dce1] bg-brand-soft px-[14px] py-[10px] text-[12px] font-bold whitespace-nowrap text-brand hover:bg-[#dff1f3]"
            onClick={() => void downloadSkillFile()}
            title="Download SKILL"
          >
            <FileJson size={16} /> Download SKILL
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-[3px] border border-[#b9dce1] bg-brand-soft px-[14px] py-[10px] text-[12px] font-bold text-brand hover:bg-[#dff1f3]"
            onClick={() => {
              setDraftName("");
              setDialog({ type: "workspace-create" });
            }}
          >
            <FolderPlus size={16} /> New workspace
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-[3px] border border-brand bg-brand px-[14px] py-[10px] text-[12px] font-bold text-white hover:bg-[#0f596a]"
            onClick={createProject}
          >
            <Plus size={16} /> New project
          </button>
          <div className="relative flex-none">
            <button
              type="button"
              className="grid size-[38px] place-items-center rounded-full border-2 border-white bg-brand p-0 text-[14px] font-extrabold text-white shadow-[0_0_0_1px_#b9dce1] hover:bg-[#0f596a]"
              onClick={() => navigate("/profile")}
              title="Open profile"
              aria-label="Open profile"
            >
              {profileInitial}
            </button>
          </div>
          <input
            ref={importInput}
            hidden
            type="file"
            accept=".json,application/json"
            multiple
            onChange={(event) => void importProjects(event)}
          />
        </div>
      </header>
      <section className="mx-auto max-w-[1180px] px-[42px] pt-[54px] pb-[70px]">
        <div className="mb-7 flex items-end justify-between">
          <div>
            <span className="mb-1 block font-sans text-[10px] tracking-[1.4px] text-muted uppercase">Workspace</span>
            <h1 className="mx-0 mt-[7px] mb-2 text-[32px] tracking-[-1.3px] text-ink">Your projects</h1>
            <p className="m-0 text-[13px] text-muted">Persistent architecture diagrams, synced to your workspace.</p>
            {importNotice && (
              <p
                className="mt-[10px] max-w-[720px] font-sans text-[10px] leading-[1.5] text-brand"
                role="status"
                aria-live="polite"
              >
                {importNotice}
              </p>
            )}
          </div>
          <span className="font-sans text-[11px] tracking-[0.5px] whitespace-nowrap text-muted uppercase">
            <strong>
              {projects.length}
              {isDev ? "" : "/25"}
            </strong>{" "}
            projects <span className="text-muted">({projectsSize})</span>
          </span>
        </div>
        {selectedProjects.length > 0 && (
          <div
            className="mb-5 flex items-center gap-2 rounded-[4px] border border-[#b9dce1] bg-brand-soft px-3 py-[10px]"
            role="status"
          >
            <strong className="mr-1 font-sans text-[11px] tracking-[0.4px] text-brand uppercase">
              {selectedProjects.length} selected
            </strong>
            <button
              type="button"
              className={selectionButtonClass}
              onClick={allSelected ? clearSelection : selectAllProjects}
            >
              {allSelected ? "Clear selection" : "Select all"}
            </button>
            <button type="button" className={selectionButtonClass} onClick={() => openMoveDialog([...selectedIds])}>
              <FolderInput size={14} /> Move
            </button>
            <button type="button" className={selectionDangerClass} onClick={deleteSelectedProjects}>
              <Trash2 size={14} /> Delete
            </button>
            <button type="button" className={selectionQuietClass} onClick={clearSelection}>
              Cancel
            </button>
          </div>
        )}
        {workspaceState.folders.length > 0 && (
          <>
            <div className="mb-[10px] font-sans text-[10px] tracking-[0.6px] text-muted uppercase">Workspaces</div>
            <div className="mb-[26px] grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[14px]">
              {workspaceState.folders.map((folder) => {
                const count = projectsInFolder(folder.id).length;
                return (
                  <button
                    type="button"
                    className={`flex items-center gap-[14px] rounded-[5px] border bg-white px-[18px] py-4 text-left shadow-[0_5px_18px_rgb(27_62_72_/_4%)] transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-[#9ec8cf] hover:shadow-[0_10px_24px_rgb(27_62_72_/_10%)] ${dragOverWorkspace === folder.id ? "-translate-y-0.5 border-dashed border-brand bg-brand-soft shadow-[0_0_0_2px_#b9dce1,0_10px_24px_rgb(27_62_72_/_10%)]" : draggingIds.length ? "border-dashed border-[#9ec8cf]" : "border-[#dce5e7]"}`}
                    key={folder.id}
                    onClick={() => setOpenWorkspaceId(folder.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      setHomeMenu({ x: event.clientX, y: event.clientY, workspaceId: folder.id });
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDragOverWorkspace(folder.id);
                    }}
                    onDragLeave={() => setDragOverWorkspace((current) => (current === folder.id ? "" : current))}
                    onDrop={(event) => dropProjects(event, folder.id)}
                    title={`Open ${folder.name}`}
                  >
                    <span
                      className="relative mt-[7px] block h-[42px] w-[58px] flex-none rounded-[3px_7px_7px_7px] border border-[#8cbac1] bg-[linear-gradient(180deg,#e2f4f6,#b3dde3)] before:absolute before:top-[-8px] before:left-[5px] before:h-[10px] before:w-[24px] before:rounded-t-[4px] before:border before:border-b-0 before:border-[#8cbac1] before:bg-[#c3e6ea] before:content-[''] after:absolute after:inset-x-[6px] after:top-[6px] after:h-[3px] after:rounded-[2px] after:bg-[rgb(255_255_255_/_70%)] after:content-['']"
                      aria-hidden="true"
                    />
                    <span className="grid min-w-0 gap-1">
                      <strong className="truncate text-[13px] text-[#244552]">{folder.name}</strong>
                      <small className="font-sans text-[10px] text-muted">
                        {count} {count === 1 ? "project" : "projects"}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {draggingIds.length > 0 && draggingIds.some((id) => workspaceState.membership[id]) && (
          <button
            type="button"
            className={`mb-5 grid place-items-center rounded-[5px] border border-dashed border-[#9ec8cf] ${dragOverRoot ? "border-brand bg-[#dff1f3]" : "bg-brand-soft"} p-4 text-center text-[12px] font-bold text-brand`}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setDragOverRoot(true);
            }}
            onDragLeave={() => setDragOverRoot(false)}
            onDrop={(event) => dropProjects(event, null)}
            onClick={moveDraggingProjectsToRoot}
          >
            Drop here to move {draggingIds.length === 1 ? "this project" : `${draggingIds.length} projects`} out of the
            workspace
          </button>
        )}
        {projects.length === 0 && (
          <div className="grid min-h-[220px] place-items-center rounded-[5px] border border-dashed border-[#c9d9dd] bg-white p-8 text-center text-muted">
            <strong className="text-[15px] text-[#244552]">No projects yet</strong>
            <p className="mx-0 mt-[7px] mb-0 text-[12px]">Create a new project or import a JSON diagram.</p>
          </div>
        )}
        {rootProjects.length > 0 && (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-[18px]">
            {rootProjects.map(renderProjectCard)}
          </div>
        )}
        {projects.length > 0 && rootProjects.length === 0 && workspaceState.folders.length > 0 && (
          <p className="mx-0 mt-0 mb-1 font-sans text-[11px] text-muted">No projects outside workspaces.</p>
        )}
      </section>
      {openWorkspace && (
        <div className="project-dialog-backdrop fixed inset-0 z-200 grid place-items-center items-start bg-[rgb(18_39_46_/_36%)] p-6 pt-[7vh]">
          <div
            className="flex max-h-[82vh] w-[min(940px,100%)] flex-col rounded-[6px] border border-[#d7e3e5] bg-[#f7fafa] px-[22px] pt-5 pb-[22px] shadow-[0_20px_60px_rgb(15_48_58_/_22%)]"
            role="dialog"
            aria-modal="true"
            aria-label={openWorkspace.name}
          >
            <header className="flex items-center gap-[14px] border-b border-[#e2ebed] pb-[14px]">
              <span
                className="relative mt-[5px] block h-[30px] w-10 flex-none rounded-[3px_7px_7px_7px] border border-[#8cbac1] bg-[linear-gradient(180deg,#e2f4f6,#b3dde3)] before:absolute before:top-[-6px] before:left-1 before:h-[7px] before:w-[17px] before:rounded-t-[4px] before:border before:border-b-0 before:border-[#8cbac1] before:bg-[#c3e6ea] before:content-[''] after:absolute after:inset-x-1 after:top-1 after:h-0.5 after:rounded-[2px] after:bg-[rgb(255_255_255_/_70%)] after:content-['']"
                aria-hidden="true"
              />
              <div className="grid min-w-0 gap-1">
                <strong className="truncate text-[18px] tracking-[-0.4px] text-[#1d3f4c]">{openWorkspace.name}</strong>
                <small className="font-sans text-[10px] text-muted">
                  {openWorkspaceProjects.length} {openWorkspaceProjects.length === 1 ? "project" : "projects"}
                </small>
              </div>
              <div className="ml-auto flex items-center gap-[2px] [&_button]:inline-flex [&_button]:size-[30px] [&_button]:items-center [&_button]:justify-center [&_button]:rounded-[3px] [&_button]:border [&_button]:border-transparent [&_button]:bg-transparent [&_button]:p-0 [&_button]:text-[#688089] [&_button:hover]:border-[#b9dce1] [&_button:hover]:bg-brand-soft [&_button:hover]:text-brand [&_button:nth-last-child(2):hover]:border-danger-line [&_button:nth-last-child(2):hover]:bg-[#fff2f2] [&_button:nth-last-child(2):hover]:text-danger [&>button:last-child]:ml-[6px] [&>button:last-child]:text-[#4a646d]">
                <button
                  type="button"
                  title="Rename workspace"
                  aria-label={`Rename ${openWorkspace.name}`}
                  onClick={() => {
                    setDraftName(openWorkspace.name);
                    setDialog({ type: "workspace-rename", folder: openWorkspace });
                  }}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  title="Delete workspace"
                  aria-label={`Delete ${openWorkspace.name}`}
                  onClick={() => setDialog({ type: "workspace-delete", folder: openWorkspace })}
                >
                  <Trash2 size={15} />
                </button>
                <button
                  type="button"
                  title="Close workspace"
                  aria-label="Close workspace"
                  onClick={() => setOpenWorkspaceId("")}
                >
                  <X size={16} />
                </button>
              </div>
            </header>
            {selectedInOpenWorkspace.length > 0 && (
              <div
                className="mt-[14px] mb-0 flex items-center gap-2 rounded-[4px] border border-[#b9dce1] bg-brand-soft px-3 py-[10px]"
                role="status"
              >
                <strong className="mr-1 font-sans text-[11px] tracking-[0.4px] text-brand uppercase">
                  {selectedInOpenWorkspace.length} selected
                </strong>
                <button
                  type="button"
                  className={selectionButtonClass}
                  onClick={() => openMoveDialog(selectedInOpenWorkspace.map((project) => project.id))}
                >
                  <FolderInput size={14} /> Move
                </button>
                <button
                  type="button"
                  className={selectionDangerClass}
                  onClick={() => setDialog({ type: "delete", projects: selectedInOpenWorkspace })}
                >
                  <Trash2 size={14} /> Delete
                </button>
                <button type="button" className={selectionQuietClass} onClick={clearSelection}>
                  Cancel
                </button>
              </div>
            )}
            <div className="mt-[18px] min-h-0 overflow-y-auto">
              {draggingIds.length > 0 && (
                <button
                  type="button"
                  className={`mb-[14px] grid place-items-center rounded-[5px] border border-dashed border-[#9ec8cf] ${dragOverOut ? "border-brand bg-[#dff1f3]" : "bg-brand-soft"} p-4 text-center text-[12px] font-bold text-brand`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverOut(true);
                  }}
                  onDragLeave={() => setDragOverOut(false)}
                  onDrop={(event) => dropProjects(event, null)}
                  onClick={moveDraggingProjectsToRoot}
                >
                  Drop here to move out of this workspace
                </button>
              )}
              {openWorkspaceProjects.length > 0 ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-[18px]">
                  {openWorkspaceProjects.map(renderProjectCard)}
                </div>
              ) : (
                <div className="grid min-h-[88px] place-items-center rounded-[4px] border border-dashed border-[#c9d9dd] bg-[#fbfdfd] p-[22px] text-center text-[12px] text-muted">
                  This workspace is empty. Select projects on the home screen and use Move to add them.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {homeMenu && (
        <div
          className="home-context-menu fixed z-100 grid min-w-[190px] rounded-[7px] border border-[#d7e4e6] bg-white p-[5px] shadow-[0_10px_28px_rgb(37_73_82/0.18)] [&>button]:flex [&>button]:w-full [&>button]:cursor-pointer [&>button]:items-center [&>button]:gap-2 [&>button]:rounded-[4px] [&>button]:border-0 [&>button]:bg-transparent [&>button]:px-[9px] [&>button]:py-2 [&>button]:text-left [&>button]:font-mono [&>button]:text-[11px] [&>button]:text-[#36545d] [&>button:hover]:bg-[#e8f5f7] [&>button:hover]:text-[#075d73]"
          style={{ left: homeMenu.x, top: homeMenu.y }}
        >
          {homeMenu.projectId ? (
            menuProject &&
            (() => {
              const folder = projectFolder(menuProject.id);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(
                        profileHash
                          ? `/${profileHash}/projects/${projectRouteHash(menuProject.id)}`
                          : `/project/${menuProject.id}`,
                      );
                      setHomeMenu(null);
                    }}
                  >
                    <FolderOpen size={14} /> Open
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      renameProject(menuProject);
                      setHomeMenu(null);
                    }}
                  >
                    <Pencil size={14} /> Rename
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      duplicateProject(menuProject);
                      setHomeMenu(null);
                    }}
                  >
                    <Copy size={14} /> Duplicate
                  </button>
                  <button type="button" onClick={() => openMoveDialog([menuProject.id])}>
                    <FolderInput size={14} /> Move to workspace…
                  </button>
                  {folder && (
                    <button
                      type="button"
                      onClick={() => {
                        moveProjectsToWorkspace([menuProject.id], null);
                        syncProjectsToRemote([menuProject.id], null);
                        syncWorkspaces();
                        setHomeMenu(null);
                      }}
                    >
                      <FolderMinus size={14} /> Remove from “{folder.name}”
                    </button>
                  )}
                  <button
                    type="button"
                    className={menuDangerClass}
                    onClick={() => {
                      deleteProject(menuProject);
                      setHomeMenu(null);
                    }}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </>
              );
            })()
          ) : menuWorkspace ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setOpenWorkspaceId(menuWorkspace.id);
                  setHomeMenu(null);
                }}
              >
                <FolderOpen size={14} /> Open workspace
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftName(menuWorkspace.name);
                  setDialog({ type: "workspace-rename", folder: menuWorkspace });
                  setHomeMenu(null);
                }}
              >
                <Pencil size={14} /> Rename workspace
              </button>
              <button
                type="button"
                className={menuDangerClass}
                onClick={() => {
                  setDialog({ type: "workspace-delete", folder: menuWorkspace });
                  setHomeMenu(null);
                }}
              >
                <Trash2 size={14} /> Delete workspace
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  createProject();
                  setHomeMenu(null);
                }}
              >
                <Plus size={14} /> New project
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftName("");
                  setDialog({ type: "workspace-create" });
                  setHomeMenu(null);
                }}
              >
                <FolderPlus size={14} /> New workspace
              </button>
              <button
                type="button"
                onClick={() => {
                  importInput.current?.click();
                  setHomeMenu(null);
                }}
              >
                <Upload size={14} /> Import JSON
              </button>
            </>
          )}
        </div>
      )}
      {moveDialog && (
        <div className={projectDialogBackdropClass}>
          <div className={projectDialogClass} role="dialog" aria-modal="true">
            <span className={eyebrowClass}>Workspace</span>
            <h2>
              {moveDialog.projectIds.length === 1
                ? `Move “${projects.find((project) => project.id === moveDialog.projectIds[0])?.name ?? "project"}”`
                : `Move ${moveDialog.projectIds.length} projects`}
            </h2>
            <div className="my-3 mb-[18px] grid max-h-[260px] gap-1.5 overflow-y-auto">
              <label
                className={`${moveOptionClass} ${moveTarget === "" ? moveOptionSelectedClass : moveOptionIdleClass}`}
              >
                <input type="radio" name="move-target" checked={moveTarget === ""} onChange={() => setMoveTarget("")} />
                <span>No workspace (root)</span>
              </label>
              {workspaceState.folders.map((folder) => (
                <label
                  key={folder.id}
                  className={`${moveOptionClass} ${moveTarget === folder.id ? moveOptionSelectedClass : moveOptionIdleClass}`}
                >
                  <input
                    type="radio"
                    name="move-target"
                    checked={moveTarget === folder.id}
                    onChange={() => setMoveTarget(folder.id)}
                  />
                  <Folder size={14} />
                  <span>{folder.name}</span>
                </label>
              ))}
              <label
                className={`${moveOptionClass} ${moveTarget === "__new__" ? moveOptionSelectedClass : moveOptionIdleClass}`}
              >
                <input
                  type="radio"
                  name="move-target"
                  checked={moveTarget === "__new__"}
                  onChange={() => setMoveTarget("__new__")}
                />
                <FolderPlus size={14} />
                <span>New workspace…</span>
              </label>
              {moveTarget === "__new__" && (
                <input
                  ref={moveNewInputRef}
                  className="mt-0.5 w-full rounded-[3px] border border-[#a8cdd2] bg-[#fbfdfd] px-2.5 py-[9px] text-[12px] text-[#314e58] outline-none"
                  placeholder="Workspace name"
                  value={moveNewName}
                  onChange={(event) => setMoveNewName(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && submitMove()}
                />
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={dialogButtonClass} onClick={() => setMoveDialog(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={primaryButtonClass}
                disabled={moveTarget === "__new__" && !moveNewName.trim()}
                onClick={submitMove}
              >
                Move
              </button>
            </div>
          </div>
        </div>
      )}
      {dialog && (
        <div className={projectDialogBackdropClass}>
          <div className={projectDialogClass} role="dialog" aria-modal="true">
            <span className={eyebrowClass}>{dialogEyebrow}</span>
            <h2>{dialogHeading}</h2>
            {dialogHasInput ? (
              <input
                ref={dialogInputRef}
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && submitDialog()}
              />
            ) : (
              <p>{dialogBody}</p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={dialogButtonClass} onClick={closeDialog}>
                Cancel
              </button>
              <button
                type="button"
                className={dialogDanger ? dangerButtonClass : primaryButtonClass}
                onClick={submitDialog}
              >
                {dialogConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
