import { createHash } from "node:crypto";

const TIMEOUT_MS = 3000;
const MAX_BYTES = 1_000_000;

let defaultAvatarHash = null;

async function fetchImageHash(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return null;
  const type = res.headers.get("content-type") || "";
  if (!type.startsWith("image/")) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return null;
  return createHash("sha256").update(bytes).digest("hex");
}

function isMoodlePlaceholder(url) {
  return /\/u\/f\d(\.|\?|$)/.test(url);
}

export async function resolveUserPicture({ moodleUrl, userId, claimPicture }) {
  try {
    if (claimPicture && /^https?:\/\//.test(claimPicture) && !isMoodlePlaceholder(claimPicture)) {
      return claimPicture;
    }

    if (!moodleUrl || !/^\d+$/.test(String(userId ?? ""))) return undefined;

    const base = moodleUrl.replace(/\/+$/, "");
    const userUrl = `${base}/user/pix.php/${userId}/f1.jpg`;

    if (!defaultAvatarHash) {
      defaultAvatarHash = await fetchImageHash(`${base}/user/pix.php/0/f1.jpg`);
      if (!defaultAvatarHash) return undefined;
    }

    const userHash = await fetchImageHash(userUrl);
    if (!userHash || userHash === defaultAvatarHash) return undefined;

    return userUrl;
  } catch {
    return undefined;
  }
}
