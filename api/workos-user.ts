import { workosApiKey } from "./env.js";
import { optionalStringField } from "./http.js";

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
    const info: unknown = await response.json();
    const email = optionalStringField(info, "email")?.trim().toLowerCase();
    if (!email) {
      return null;
    }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}
