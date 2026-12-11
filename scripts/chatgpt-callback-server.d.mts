export type ChatGPTCallbackStatus = {
  available: boolean;
  redirectUri: string | null;
  callback: { url: string; at: number } | null;
};

export const CHATGPT_CALLBACK_PATH: string;
export const CHATGPT_CALLBACK_HOST: string;
export const CHATGPT_CALLBACK_PORTS: Array<number>;
export const CHATGPT_STATUS_PATH: string;

export function startChatGPTCallbackServer(options?: { ports?: Array<number> }): Promise<{
  port: number;
  redirectUri: string;
  readStatus: () => ChatGPTCallbackStatus;
  close: () => Promise<void>;
} | null>;
