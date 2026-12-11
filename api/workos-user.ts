import { z } from "zod";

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
    const info = z.object({ email: z.unknown() }).parse(await response.json());
    if (typeof info.email !== "string") {
      return null;
    }
    const email = info.email.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}
