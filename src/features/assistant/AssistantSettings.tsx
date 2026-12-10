import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { AssistantProvider } from "./assistantAgent";

const loadAssistantAgent = () => import("./assistantAgent");
type AssistantModule = Awaited<ReturnType<typeof loadAssistantAgent>>;
type Selection = { provider: AssistantProvider; model: string };

const providers: Array<AssistantProvider> = ["openai"];
const emptyModels = (): Record<AssistantProvider, Array<string>> => ({ openai: [] });
const emptyKeys = (): Record<AssistantProvider, boolean> => ({ openai: false });
const emptyDrafts = (): Record<AssistantProvider, string> => ({ openai: "" });
const chatGPTCallbackPorts = [1456, 1457, 1458, 1459, 1460];
const chatGPTCallbackStatusPath = "/__archboard/chatgpt-callback";

const fieldLabelClass = "grid gap-1.5 text-[11px] font-bold text-[#536a73]";
const fieldInputClass =
  "min-h-10 w-full rounded-[4px] border border-[#d4e0e3] bg-white px-[9px] py-[7px] text-xs focus:border-brand focus:outline-2 focus:outline-offset-1 focus:outline-[#9cd4dd]";
const ghostButtonClass =
  "min-h-9 cursor-pointer rounded-[4px] border border-[#d4e0e3] bg-white px-[9px] py-[6px] text-[10px] font-bold text-[#42606a] hover:bg-[#f1f6f7]";
const keySaveButtonClass =
  "min-h-9 cursor-pointer rounded-[4px] border border-brand bg-brand px-[9px] py-[6px] text-[10px] font-bold text-white enabled:hover:bg-[#125766] disabled:cursor-not-allowed disabled:border-[#9aafb4] disabled:bg-[#9aafb4] disabled:text-[#f1f5f6]";
const keyRemoveButtonClass =
  "min-h-9 cursor-pointer rounded-[4px] border border-[#efdada] bg-white px-[9px] py-[6px] text-[10px] font-bold text-[#a33a3a] hover:bg-[#fff5f4]";
const keyStatusClass = "inline-flex items-center gap-[5px] text-[10px] font-semibold";
const settingsTitleClass =
  "mb-[2px] flex items-center justify-between text-xs text-ink-2 max-[700px]:items-start max-[700px]:gap-2";
const settingsTitleNoteClass = "text-[10px] font-medium text-[#526b73] max-[700px]:text-right";
const planNoteClass =
  "m-0 text-[10px] leading-[1.5] text-[#526b73] [&_a]:font-bold [&_a]:text-brand [&_a]:underline [&_a]:underline-offset-2 [&_code]:rounded-[3px] [&_code]:bg-[#e9f1f2] [&_code]:px-1 [&_code]:py-px [&_code]:text-[9px] [&_code]:text-ink";

function isLocalHost(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

function originOf(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function stateOf(value: string): string | null {
  try {
    return new URL(value).searchParams.get("state");
  } catch {
    return null;
  }
}

async function callbackHelperAt(url: string) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 900);
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok || !(response.headers.get("content-type") ?? "").includes("application/json")) {
      return "";
    }
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null || !("available" in data) || data.available !== true) {
      return "";
    }
    const redirectUri = "redirectUri" in data ? data.redirectUri : undefined;
    if (typeof redirectUri !== "string") {
      return "";
    }
    const redirect = new URL(redirectUri);
    if (redirect.hostname !== "127.0.0.1" || redirect.pathname !== "/auth/callback") {
      return "";
    }
    return redirectUri;
  } catch {
    return "";
  } finally {
    window.clearTimeout(timeout);
  }
}

async function discoverChatGPTCallbackHelper() {
  const sameOrigin = await callbackHelperAt(chatGPTCallbackStatusPath);
  if (sameOrigin) {
    return sameOrigin;
  }
  if (!isLocalHost(window.location.hostname)) {
    return "";
  }
  const candidates = await Promise.all(
    chatGPTCallbackPorts.map((port) => callbackHelperAt(`http://127.0.0.1:${port}${chatGPTCallbackStatusPath}`)),
  );
  return candidates.find(Boolean) ?? "";
}

export function AssistantSettings({
  activeProvider,
  activeModel,
  onChange,
  onDone,
  onForget,
  notice,
  spend,
  error: externalError,
  className = "",
}: {
  activeProvider?: AssistantProvider;
  activeModel?: string;
  onChange?: (selection: Selection) => void;
  onDone?: () => void;
  onForget?: () => void | Promise<void>;
  notice?: string;
  spend?: () => Promise<number | null>;
  error?: string;
  className?: string;
}) {
  const moduleRef = useRef<AssistantModule | null>(null);
  const [models, setModels] = useState<Record<AssistantProvider, Array<string>>>(emptyModels);
  const [modelByProvider, setModelByProvider] = useState<Record<AssistantProvider, string>>({ openai: "" });
  const [savedKeys, setSavedKeys] = useState<Record<AssistantProvider, boolean>>(emptyKeys);
  const [keyDrafts, setKeyDrafts] = useState<Record<AssistantProvider, string>>(emptyDrafts);
  const [selectedProvider, setSelectedProvider] = useState<AssistantProvider>(activeProvider ?? "openai");
  const [selectedModel, setSelectedModel] = useState(activeModel ?? "");
  const [chatGPTConnected, setChatGPTConnected] = useState(false);
  const [chatGPTEmail, setChatGPTEmail] = useState("");
  const [authMethod, setAuthMethod] = useState<"api_key" | "chatgpt">("api_key");
  const [authUrl, setAuthUrl] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [callbackUrl, setCallbackUrl] = useState("");
  const [flowNotice, setFlowNotice] = useState("");
  const [flowBusy, setFlowBusy] = useState(false);
  const [waitingForBrowser, setWaitingForBrowser] = useState(false);
  const [helperRedirect, setHelperRedirect] = useState("");
  const [callbackServerChecked, setCallbackServerChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [spendValue, setSpendValue] = useState<number | null>(null);
  const [forgetBusy, setForgetBusy] = useState(false);
  const [error, setError] = useState("");
  const selectionRef = useRef({ provider: activeProvider ?? "openai", model: activeModel ?? "" });
  const activeProviderRef = useRef(activeProvider);
  const spendRef = useRef(spend);
  const popupRef = useRef<Window | null>(null);
  const modelByProviderRef = useRef(modelByProvider);
  const helperRedirectRef = useRef("");
  const applyCallbackRef = useRef<(url: string) => void>(() => {});
  const pendingStateRef = useRef("");
  const handledCallbackRef = useRef("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const module = await loadAssistantAgent();
        if (cancelled) {
          return;
        }
        moduleRef.current = module;
        const lists = emptyModels();
        for (const provider of providers) {
          lists[provider] = module.availableAssistantModels(provider);
        }
        const defaults = emptyDrafts();
        for (const provider of providers) {
          const stored = module.savedAssistantModel(provider);
          defaults[provider] = lists[provider].includes(stored) ? stored : module.assistantDefaultModel(provider);
        }
        const connection = module.chatGPTConnection();
        const method = module.openAIAuthMethod();
        let openAIModels = lists.openai;
        let accountError = "";
        if (connection.connected && method === "chatgpt") {
          try {
            const accountModels = await module.availableChatGPTAssistantModels();
            const [firstModel] = accountModels;
            if (firstModel !== undefined) {
              openAIModels = accountModels;
              if (!accountModels.includes(defaults.openai)) {
                defaults.openai = firstModel;
              }
            } else {
              accountError =
                "You're signed in, but none of the models available to this account are in Archboard's tool-capable model list.";
            }
          } catch (error_) {
            accountError =
              error_ instanceof Error ? error_.message : "Couldn't load the models for this ChatGPT account.";
          }
        }
        if (cancelled) {
          return;
        }
        const nextModels = { ...lists, openai: openAIModels };
        const nextSavedKeys = emptyKeys();
        for (const provider of providers) {
          nextSavedKeys[provider] = Boolean(module.savedAssistantKey(provider));
        }
        setModels(nextModels);
        setModelByProvider(defaults);
        setSavedKeys(nextSavedKeys);
        setChatGPTConnected(connection.connected);
        setChatGPTEmail(connection.email);
        setAuthMethod(method);
        if (accountError) {
          setError(accountError);
        }
        const current = selectionRef.current;
        const preferredProvider = activeProviderRef.current ?? module.savedAssistantProvider();
        const preferredModel = current.provider === preferredProvider ? current.model : "";
        const valid = nextModels[preferredProvider];
        setSelectedProvider(preferredProvider);
        setSelectedModel(valid.includes(preferredModel) ? preferredModel : defaults[preferredProvider]);
        if (spendRef.current) {
          const total = await spendRef.current();
          if (!cancelled) {
            setSpendValue(total);
          }
        }
      } catch (error_) {
        if (!cancelled) {
          setError(error_ instanceof Error ? error_.message : "Assistant settings could not be loaded.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const notify = useCallback(
    (selection: Selection) => {
      moduleRef.current?.saveAssistantProvider(selection.provider);
      setSelectedProvider(selection.provider);
      setSelectedModel(selection.model);
      onChange?.(selection);
    },
    [onChange],
  );

  const chooseModel = (provider: AssistantProvider, modelId: string) => {
    if (moduleRef.current && !moduleRef.current.saveAssistantModel(provider, modelId)) {
      setError("The model preference could not be saved in this browser.");
      return;
    }
    setModelByProvider((current) => ({ ...current, [provider]: modelId }));
    setError("");
    notify({ provider, model: modelId });
  };

  const saveProviderKey = (provider: AssistantProvider) => {
    const module = moduleRef.current;
    const saved = module?.saveAssistantKey(provider, keyDrafts[provider]) ?? false;
    if (!saved) {
      setError("The key could not be saved in this browser. Check your browser storage settings.");
      return;
    }
    setSavedKeys((current) => ({ ...current, [provider]: Boolean(keyDrafts[provider].trim()) }));
    setKeyDrafts((current) => ({ ...current, [provider]: "" }));
    setError("");
    if (provider === selectionRef.current.provider) {
      notify({ provider, model: modelByProvider[provider] });
    }
  };

  const removeProviderKey = (provider: AssistantProvider) => {
    if (!moduleRef.current?.saveAssistantKey(provider, "")) {
      setError("The key could not be removed from this browser.");
      return;
    }
    setSavedKeys((current) => ({ ...current, [provider]: false }));
    setKeyDrafts((current) => ({ ...current, [provider]: "" }));
    setError("");
    if (provider === selectionRef.current.provider) {
      notify({ provider, model: modelByProvider[provider] });
    }
  };

  const chooseAuthMethod = (method: "api_key" | "chatgpt") => {
    if (!moduleRef.current?.chooseOpenAIAuthMethod(method)) {
      setError("The OpenAI sign-in preference couldn't be saved in this browser.");
      return;
    }
    setAuthMethod(method);
    setSelectedProvider("openai");
    setError("");
    notify({ provider: "openai", model: modelByProvider.openai });
  };

  useEffect(() => {
    let cancelled = false;
    const discover = async () => {
      const redirect = await discoverChatGPTCallbackHelper();
      if (cancelled) {
        return;
      }
      setCallbackServerChecked(true);
      if (redirect) {
        setHelperRedirect(redirect);
      }
    };
    void discover();
    const timer = window.setInterval(() => {
      if (!helperRedirectRef.current) {
        void discover();
      }
    }, 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  // The identity provider may sever window.opener, so the same tab that the
  // sign-in window posts to is also polled through the local listener.
  useEffect(() => {
    if (!helperRedirect) {
      return;
    }
    let cancelled = false;
    const tick = async () => {
      try {
        const response = await fetch("/__archboard/chatgpt-callback", {
          headers: { accept: "application/json" },
          cache: "no-store",
        });
        if (!response.ok) {
          return;
        }
        const data: unknown = await response.json();
        const callback = typeof data === "object" && data !== null && "callback" in data ? data.callback : undefined;
        const url = typeof callback === "object" && callback !== null && "url" in callback ? callback.url : undefined;
        if (cancelled || typeof url !== "string") {
          return;
        }
        applyCallbackRef.current(url);
      } catch {
        /* transient polling failures are retried on the next tick */
      }
    };
    const timer = window.setInterval(() => {
      void tick();
    }, 900);
    void tick();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [helperRedirect]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const target = helperRedirectRef.current;
      if (!target) {
        return;
      }
      const origin = originOf(target);
      if (origin === null) {
        return;
      }
      if (event.origin !== origin) {
        return;
      }
      const data: unknown = event.data;
      const type = typeof data === "object" && data !== null && "type" in data ? data.type : undefined;
      const url = typeof data === "object" && data !== null && "url" in data ? data.url : undefined;
      if (type !== "archboard-chatgpt-callback" || typeof url !== "string") {
        return;
      }
      applyCallbackRef.current(url);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!waitingForBrowser) {
      return;
    }
    const timer = window.setTimeout(() => {
      setWaitingForBrowser(false);
      setFlowNotice("Still waiting — if the ChatGPT window closed, use the link below.");
    }, 180_000);
    return () => window.clearTimeout(timer);
  }, [waitingForBrowser]);

  const applySignIn = useCallback(
    async (redirectUrl: string) => {
      if (!pendingStateRef.current) {
        return;
      }
      const state = stateOf(redirectUrl);
      if (state === null) {
        return;
      }
      if (state !== pendingStateRef.current || redirectUrl === handledCallbackRef.current) {
        return;
      }
      handledCallbackRef.current = redirectUrl;
      setFlowBusy(true);
      setError("");
      setFlowNotice("Finishing sign-in…");
      setWaitingForBrowser(false);
      try {
        const module = moduleRef.current ?? (await loadAssistantAgent());
        moduleRef.current = module;
        const result = await module.completeChatGPTSignIn(redirectUrl);
        popupRef.current?.close();
        popupRef.current = null;
        setChatGPTConnected(true);
        setChatGPTEmail(result.email);
        setAuthMethod("chatgpt");
        setFlowNotice(result.email ? `ChatGPT connected as ${result.email}.` : "ChatGPT connected.");
        pendingStateRef.current = "";
        setAuthUrl("");
        setRedirectUri("");
        setCallbackUrl("");
        const accountModels = await module.availableChatGPTAssistantModels();
        const [firstModel] = accountModels;
        if (firstModel === undefined) {
          setModels((current) => ({ ...current, openai: [] }));
          setError(
            "You're signed in, but none of the models available to this account are in Archboard's tool-capable model list.",
          );
          return;
        }
        const currentModel = modelByProviderRef.current.openai;
        const selected = accountModels.includes(currentModel) ? currentModel : firstModel;
        setModels((current) => ({ ...current, openai: accountModels }));
        setModelByProvider((current) => ({ ...current, openai: selected }));
        notify({ provider: "openai", model: selected });
      } catch (error_) {
        setFlowNotice("");
        setError(error_ instanceof Error ? error_.message : "ChatGPT sign-in couldn't be completed.");
      } finally {
        setFlowBusy(false);
      }
    },
    [notify],
  );
  useEffect(() => {
    selectionRef.current = { provider: selectedProvider, model: selectedModel };
    activeProviderRef.current = activeProvider;
    spendRef.current = spend;
    modelByProviderRef.current = modelByProvider;
    helperRedirectRef.current = helperRedirect;
    applyCallbackRef.current = (url) => {
      void applySignIn(url);
    };
  }, [activeProvider, applySignIn, helperRedirect, modelByProvider, selectedModel, selectedProvider, spend]);

  const prepareChatGPTSignIn = async () => {
    setFlowBusy(true);
    setError("");
    setFlowNotice("");
    try {
      const module = moduleRef.current ?? (await loadAssistantAgent());
      moduleRef.current = module;
      const discoveredRedirect = helperRedirectRef.current || (await discoverChatGPTCallbackHelper());
      if (discoveredRedirect && !helperRedirectRef.current) {
        setHelperRedirect(discoveredRedirect);
      }
      const redirect = discoveredRedirect || module.defaultChatGPTSignInRedirect;
      const { authorizationUrl, redirectUri: nextRedirectUri } = await module.beginChatGPTSignIn(redirect);
      pendingStateRef.current = new URL(authorizationUrl).searchParams.get("state") ?? "";
      handledCallbackRef.current = "";
      setAuthUrl(authorizationUrl);
      setRedirectUri(nextRedirectUri);
      setCallbackUrl("");
      if (helperRedirectRef.current) {
        const popup = window.open(authorizationUrl, "archboard-chatgpt-signin", "popup=yes,width=520,height=760");
        if (popup) {
          popupRef.current = popup;
          setWaitingForBrowser(true);
          setFlowNotice("Waiting for ChatGPT…");
        } else {
          setFlowNotice("Your browser blocked the sign-in window. Use the link below.");
        }
      }
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "ChatGPT sign-in couldn't start.");
    } finally {
      setFlowBusy(false);
    }
  };

  const pasteCallbackUrl = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setError("The clipboard is empty. Copy the full redirect URL from the sign-in tab first.");
        return;
      }
      setCallbackUrl(text.trim());
      setError("");
    } catch {
      setError("This browser blocked clipboard access. Paste the URL into the field with Ctrl+V (⌘V on Mac).");
    }
  };

  const finishChatGPTSignIn = () => {
    void applySignIn(callbackUrl);
  };

  const disconnectChatGPT = () => {
    if (!moduleRef.current?.disconnectChatGPT()) {
      setError("ChatGPT couldn't be disconnected in this browser.");
      return;
    }
    const fallback = moduleRef.current?.availableAssistantModels("openai")[0] ?? "";
    setChatGPTConnected(false);
    setChatGPTEmail("");
    setAuthMethod("api_key");
    setFlowNotice("");
    setModels((current) => ({
      ...current,
      openai: moduleRef.current?.availableAssistantModels("openai") ?? current.openai,
    }));
    setModelByProvider((current) => ({ ...current, openai: fallback }));
    setAuthUrl("");
    setRedirectUri("");
    setCallbackUrl("");
    setError("");
    if (selectionRef.current.provider === "openai") {
      notify({ provider: "openai", model: fallback });
    }
  };

  const forgetHistory = async () => {
    if (!onForget || forgetBusy) {
      return;
    }
    setForgetBusy(true);
    setError("");
    try {
      await onForget();
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Assistant history could not be deleted.");
    } finally {
      setForgetBusy(false);
    }
  };

  const [previousProvider, setPreviousProvider] = useState(activeProvider);
  if (activeProvider !== previousProvider) {
    setPreviousProvider(activeProvider);
    if (activeProvider) {
      setSelectedProvider(activeProvider);
    }
  }
  const [previousModel, setPreviousModel] = useState(activeModel);
  if (activeModel !== previousModel) {
    setPreviousModel(activeModel);
    if (activeModel) {
      setSelectedModel(activeModel);
    }
  }

  const message = error || externalError || "";
  const usingChatGPT = selectedProvider === "openai" && authMethod === "chatgpt";
  return (
    <section
      className={`flex min-h-0 flex-1 flex-col bg-surface-3 ${className ? ` ${className}` : ""}`}
      aria-label="Assistant settings"
    >
      {onDone && (
        <div className="flex min-h-[58px] items-center justify-between border-b border-[#e6edef] px-4 py-[10px]">
          <div className="grid gap-[3px]">
            <span className="mb-1 block font-[Google_Sans,monospace] text-[10px] tracking-[0.08em] text-[#526b73] uppercase">
              Preferences
            </span>
            <strong className="text-[14px] text-ink-2">Assistant settings</strong>
          </div>
          <button
            type="button"
            className="justify-self-end rounded-[5px] bg-brand px-3 py-[7px] text-[11px] font-bold text-white hover:bg-[#125766]"
            onClick={onDone}
          >
            Done
          </button>
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-[14px] pt-[14px] pb-[18px] max-[700px]:px-[10px] max-[700px]:pt-3 max-[700px]:pb-[18px] [.profile-assistant-settings_&]:grid [.profile-assistant-settings_&]:flex-none [.profile-assistant-settings_&]:gap-4 [.profile-assistant-settings_&]:overflow-visible [.profile-assistant-settings_&]:p-[clamp(20px,3vw,30px)]!">
        <section className="mb-4 grid gap-[10px] [.profile-assistant-settings_&]:mb-0 [.profile-assistant-settings_&]:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] [.profile-assistant-settings_&]:max-[900px]:grid-cols-1 [.profile-assistant-settings_&]:min-[901px]:grid-cols-[repeat(2,minmax(0,1fr))]">
          <div
            className={`${settingsTitleClass} [.profile-assistant-settings_&]:col-span-full [.profile-assistant-settings_&]:max-[900px]:col-auto`}
          >
            <div className="grid gap-[3px]">
              <strong>Provider and model</strong>
              <span className={settingsTitleNoteClass}>{loading ? "Loading…" : "Choose which model to use"}</span>
            </div>
            <span className="font-[Google_Sans,monospace] text-[10px] tracking-[0.04em] text-[#8a9ca1] uppercase [.profile-assistant-settings_&]:text-[#5b7077]">
              {providers.length} providers
            </span>
          </div>
          {providers.map((provider) => {
            const name = "OpenAI";
            const active = selectedProvider === provider;
            return (
              <div
                className={`grid gap-3 rounded-control border p-[14px] max-[700px]:p-3 [.profile-assistant-settings_&]:min-w-0 [.profile-assistant-settings_&]:p-[14px]! ${
                  active
                    ? "border-[#8dc4cd] bg-[linear-gradient(180deg,#fff,#fbfefe)] shadow-[0_0_0_1px_rgb(23_107_125/0.08)]"
                    : "border-[#e1e9eb] bg-white shadow-[0_2px_8px_rgb(27_62_72/0.03)]"
                }`}
                key={provider}
              >
                <div className="flex items-center justify-between text-xs text-ink-2">
                  <div className="grid min-w-0 gap-[3px]">
                    <strong>{name}</strong>
                    <span className="text-[10px] font-medium text-[#526b73]">
                      {active ? "Active provider" : "Available provider"}
                    </span>
                  </div>
                  <span
                    className={`${keyStatusClass} ${
                      savedKeys[provider] ? "text-[#38755a] [&_i]:bg-[#4c9b70]" : "text-[#8a6a39] [&_i]:bg-[#c39342]"
                    }`}
                  >
                    <i className="size-[7px] rounded-full" />
                    {savedKeys[provider] ? "Key saved" : "No key"}
                  </span>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 max-[420px]:grid-cols-1">
                  <label className={fieldLabelClass}>
                    Model
                    <select
                      className={fieldInputClass}
                      aria-label={`${name} model`}
                      value={modelByProvider[provider]}
                      disabled={loading || !models[provider].length}
                      onChange={(event) => chooseModel(provider, event.target.value)}
                    >
                      {models[provider].map((model) => (
                        <option key={model} value={model}>
                          {model}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!active && (
                    <button
                      type="button"
                      className={`${ghostButtonClass} min-h-9 max-[420px]:w-full`}
                      onClick={() => chooseModel(provider, modelByProvider[provider])}
                    >
                      Use {name}
                    </button>
                  )}
                </div>
                {provider === "openai" && (
                  <div className="grid gap-[11px] rounded-[5px] border border-[#cfe2e5] bg-[#f5fafb] p-3 shadow-[inset_3px_0_#9bcbd2]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="grid min-w-0 gap-[3px] text-[11px] text-ink-2">
                        <strong className="text-xs">ChatGPT account</strong>
                        <span className="text-[10px] font-normal wrap-anywhere text-[#526b73]">
                          {chatGPTConnected
                            ? `Connected${chatGPTEmail ? ` as ${chatGPTEmail}` : ""}`
                            : "Use your ChatGPT plan without an API key"}
                        </span>
                      </div>
                      <span
                        className={`${keyStatusClass} ${
                          chatGPTConnected ? "text-[#38755a] [&_i]:bg-[#4c9b70]" : "text-[#8a6a39] [&_i]:bg-[#c39342]"
                        }`}
                      >
                        <i className="size-[7px] rounded-full" />
                        {chatGPTConnected ? "Connected" : "Not connected"}
                      </span>
                    </div>
                    {chatGPTConnected ? (
                      <div className="flex flex-wrap items-center gap-[7px]">
                        <button
                          type="button"
                          className={
                            authMethod === "chatgpt"
                              ? "min-h-9 cursor-pointer rounded-[4px] border border-[#b9d9dd] bg-[#eaf5f6] px-[9px] py-[6px] text-[10px] font-bold text-brand"
                              : ghostButtonClass
                          }
                          onClick={() => chooseAuthMethod("chatgpt")}
                        >
                          {authMethod === "chatgpt" ? "Using ChatGPT plan" : "Use ChatGPT plan"}
                        </button>
                        {authMethod === "chatgpt" && (
                          <span className="ml-auto text-[10px] font-bold text-brand max-[420px]:ml-0 max-[420px]:w-full">
                            In use
                          </span>
                        )}
                        <button type="button" className={keyRemoveButtonClass} onClick={disconnectChatGPT}>
                          Disconnect
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="min-h-9 w-full cursor-pointer justify-self-start rounded-[4px] border border-brand bg-brand px-[10px] py-[7px] text-[10px] font-bold text-white hover:enabled:bg-[#125766] disabled:cursor-wait disabled:opacity-65"
                        disabled={flowBusy}
                        onClick={() => void prepareChatGPTSignIn()}
                      >
                        {flowBusy ? "Opening ChatGPT…" : "Sign in with ChatGPT"}
                      </button>
                    )}
                    {flowNotice && (
                      <p className="m-0 text-[10px] leading-[1.5] font-semibold text-[#687d85]" role="status">
                        {flowNotice}
                      </p>
                    )}
                    {waitingForBrowser && (
                      <div role="status">
                        <span aria-hidden="true" />
                        <span>Approve access in the ChatGPT window.</span>
                        <button
                          type="button"
                          onClick={() => {
                            popupRef.current?.close();
                            popupRef.current = null;
                            setWaitingForBrowser(false);
                            setFlowNotice("");
                          }}
                        >
                          Use the redirect URL instead
                        </button>
                      </div>
                    )}
                    {!chatGPTConnected &&
                      !authUrl &&
                      callbackServerChecked &&
                      (helperRedirect ? (
                        <p className={planNoteClass}>
                          ChatGPT opens in a small window and connects automatically. No copy and paste.
                        </p>
                      ) : (
                        <p className={planNoteClass}>
                          OpenAI only returns the sign-in to <code>127.0.0.1</code>. Start Archboard with{" "}
                          <code>npm run dev</code> for automatic sign-in, or open the link below and paste the redirect
                          URL.
                        </p>
                      ))}
                    {authUrl && !waitingForBrowser && (
                      <div className="grid gap-2 border-t border-[#e1e9eb] pt-2">
                        <a
                          className="inline-flex min-h-8 cursor-pointer items-center justify-self-start rounded-[4px] bg-ink px-[10px] py-[7px] text-[10px] font-bold text-white no-underline hover:bg-ink-2"
                          href={authUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Continue with ChatGPT ↗
                        </a>
                        <p className="m-0 text-[10px] leading-[1.5] text-[#526b73]">
                          {helperRedirect ? (
                            "If the sign-in window was blocked, approve access and use the redirect URL below as a fallback."
                          ) : (
                            <>
                              After approving access the sign-in tab lands on a <code>127.0.0.1</code> page that
                              can&apos;t load. That&apos;s expected — copy the full URL from its address bar, then paste
                              it below.
                            </>
                          )}
                        </p>
                        <label className={fieldLabelClass}>
                          Redirect URL
                          <input
                            className={`${fieldInputClass} text-[10px]`}
                            type="url"
                            autoComplete="off"
                            value={callbackUrl}
                            onChange={(event) => setCallbackUrl(event.target.value)}
                            placeholder={`${redirectUri}?code=…&state=…`}
                          />
                        </label>
                        <div className="flex flex-wrap gap-[7px] max-[420px]:grid max-[420px]:grid-cols-1">
                          <button
                            type="button"
                            className={`${keySaveButtonClass} flex-[1_1_auto] max-[420px]:w-full`}
                            onClick={() => void pasteCallbackUrl()}
                          >
                            Paste from clipboard
                          </button>
                          <button
                            type="button"
                            className={`${keySaveButtonClass} flex-[1_1_auto] max-[420px]:w-full`}
                            disabled={flowBusy || !callbackUrl.trim()}
                            onClick={() => void finishChatGPTSignIn()}
                          >
                            {flowBusy ? "Checking sign-in…" : "Finish sign-in"}
                          </button>
                        </div>
                      </div>
                    )}
                    {chatGPTConnected && authMethod !== "api_key" && (
                      <p className={planNoteClass}>
                        OpenAI plan usage is included with your ChatGPT account.{" "}
                        <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">
                          View usage
                        </a>
                      </p>
                    )}
                  </div>
                )}
                <div className="grid gap-2 border-t border-[#edf2f3] pt-[11px]">
                  <label className={fieldLabelClass}>
                    API key
                    <input
                      className={fieldInputClass}
                      aria-label={`${name} API key`}
                      type="password"
                      autoComplete="new-password"
                      value={keyDrafts[provider]}
                      onChange={(event) => setKeyDrafts((drafts) => ({ ...drafts, [provider]: event.target.value }))}
                      placeholder={savedKeys[provider] ? "Enter a new key to replace" : "Paste API key"}
                    />
                  </label>
                  <div className="flex min-h-[30px] flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={`${keySaveButtonClass} max-[420px]:flex-[1_1_auto]`}
                      disabled={!keyDrafts[provider].trim()}
                      onClick={() => saveProviderKey(provider)}
                    >
                      {savedKeys[provider] ? "Replace key" : "Save key"}
                    </button>
                    {savedKeys[provider] && (
                      <button
                        type="button"
                        className={`${keyRemoveButtonClass} max-[420px]:flex-[1_1_auto]`}
                        onClick={() => removeProviderKey(provider)}
                      >
                        Remove key
                      </button>
                    )}
                    {provider === "openai" && authMethod === "chatgpt" && savedKeys.openai && (
                      <button
                        type="button"
                        className={`${ghostButtonClass} max-[420px]:flex-[1_1_auto]`}
                        onClick={() => chooseAuthMethod("api_key")}
                      >
                        Use API key
                      </button>
                    )}
                    {active && (
                      <span className="ml-auto text-[10px] font-bold text-brand max-[420px]:ml-0 max-[420px]:w-full">
                        In use
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <p className="px-[2px] pt-[2px] text-[10px] leading-[1.5] text-[#526b73] [.profile-assistant-settings_&]:col-span-full [.profile-assistant-settings_&]:text-[11px] [.profile-assistant-settings_&]:max-[900px]:col-auto">
            API keys and ChatGPT sign-in credentials stay in this browser and go directly to the provider. Archboard
            does not receive them.
          </p>
        </section>
        {spend && (
          <section className="mb-4 grid grid-cols-[1fr_auto] items-center gap-[10px] rounded-control border border-[#e1e9eb] bg-white p-3 [.profile-assistant-settings_&]:col-span-full [.profile-assistant-settings_&]:mb-0">
            <div className="grid gap-[3px] text-xs text-ink-2 [&_span]:text-[10px] [&_span]:text-[#526b73]">
              <strong>{usingChatGPT ? "ChatGPT plan" : "Spend to date"}</strong>
              <span>{usingChatGPT ? "Usage is covered by your plan" : "Tracked assistant usage"}</span>
            </div>
            <strong className="text-[20px] tracking-[-0.03em] text-brand">
              {usingChatGPT ? "Included" : loading || spendValue === null ? "—" : `$${spendValue.toFixed(2)}`}
            </strong>
            <small className="col-span-full text-[10px] text-[#526b73] [&_a]:font-bold [&_a]:text-brand [&_a]:underline [&_a]:underline-offset-2">
              {usingChatGPT ? (
                <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">
                  View plan usage in ChatGPT ↗
                </a>
              ) : (
                "Estimated from model pricing data. Actual provider charges may differ."
              )}
            </small>
          </section>
        )}
        {onForget ? (
          <section className="mb-4 grid gap-[10px] [.profile-assistant-settings_&]:col-span-full [.profile-assistant-settings_&]:mb-0">
            <div className={settingsTitleClass}>
              <strong>Conversation</strong>
              <span className={settingsTitleNoteClass}>Manage saved assistant data</span>
            </div>
            <button
              type="button"
              className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 rounded-[5px] border border-[#e1e9eb] bg-white px-[10px] py-[9px] text-left text-[11px] font-bold text-ink-2 hover:border-[#c8dadd] hover:bg-[#f3f8f9] [&.danger]:text-[#a33a3a] [&.danger:hover]:border-[#efdada] [&.danger:hover]:bg-[#fff5f4] [&.danger>span]:text-[#896c6c] [&>span]:w-full [&>span]:text-[10px] [&>span]:font-normal [&>span]:text-[#526b73]"
              disabled={forgetBusy}
              onClick={() => void forgetHistory()}
            >
              <Trash2 size={14} /> {forgetBusy ? "Deleting conversations…" : "Forget assistant history"}
              <span>Delete saved conversations for every project, but keep API keys and provider settings</span>
            </button>
            {notice && (
              <p className="m-0 text-[10px] leading-[1.5] text-[#687d85]" role="status">
                {notice}
              </p>
            )}
          </section>
        ) : null}
      </div>
      {message && (
        <p
          className="flex-none border-t border-[#f0d9d5] bg-[#fff3f1] px-4 py-2 text-[10px] leading-[1.5] text-[#687d85] [.profile-assistant-settings_&]:rounded-b-[9px]"
          role="alert"
        >
          {message}
        </p>
      )}
    </section>
  );
}
