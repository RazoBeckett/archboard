import { workosApiKey } from "./env.js";

export async function resolveWorkOSUserEmail(baseUrl: string, userId: string) {
  const apiKey = workosApiKey;
  if (!apiKey) {
    return null;
  }
  try {
    const response = await fetch(`${baseUrl}/user_management/users/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      return null;
    }
    const info = (await response.json()) as { email?: unknown };
    if (typeof info.email !== "string") {
      return null;
    }
    const email = info.email.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}
