import type { SupportedPlatform } from "@/lib/types";

export function normalizeSocialUrl(inputUrl: string, platform: SupportedPlatform): string {
  const url = new URL(inputUrl);
  if (platform === "youtube") {
    return normalizeYouTubeUrl(url);
  }
  url.hash = "";
  url.search = "";

  if (platform === "x") {
    url.hostname = "twitter.com";
  }

  if (platform === "threads") {
    url.hostname = "www.threads.net";
  }

  if (platform === "instagram") {
    url.hostname = "www.instagram.com";
    url.pathname = normalizeInstagramPath(url.pathname);
  }

  url.pathname = cleanupPath(url.pathname);

  return url.toString();
}

export function getYouTubeVideoId(inputUrl: string): string {
  const url = new URL(inputUrl);
  const host = url.hostname.toLowerCase();
  let candidate = "";

  if (host === "youtu.be" || host === "www.youtu.be") {
    candidate = url.pathname.split("/").filter(Boolean)[0] ?? "";
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments[0] === "watch") {
      candidate = url.searchParams.get("v") ?? "";
    } else if (["shorts", "live", "embed", "v"].includes(segments[0])) {
      candidate = segments[1] ?? "";
    }
  }

  if (!/^[A-Za-z0-9_-]{11}$/.test(candidate)) {
    throw new Error("YouTube の動画 ID を URL から確認できませんでした。動画の共有 URL を入力してください。");
  }

  return candidate;
}

function normalizeYouTubeUrl(url: URL): string {
  return `https://www.youtube.com/watch?v=${getYouTubeVideoId(url.toString())}`;
}

function normalizeInstagramPath(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);

  if (isCanonicalInstagramPostPath(segments)) {
    return pathname;
  }

  const postTypeIndex = segments.findIndex((segment) =>
    ["p", "reel", "reels"].includes(segment.toLowerCase()),
  );

  if (postTypeIndex === -1) {
    return pathname;
  }

  const shortcode = segments[postTypeIndex + 1];
  return shortcode ? `/p/${shortcode}` : pathname;
}

function isCanonicalInstagramPostPath(segments: string[]): boolean {
  return segments.length === 2 && segments[0].toLowerCase() === "p" && Boolean(segments[1]);
}

function cleanupPath(pathname: string): string {
  const cleaned = pathname.replace(/\/{2,}/g, "/").replace(/\/$/, "");
  return cleaned === "" ? "/" : cleaned;
}
