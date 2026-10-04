import type { ResolvedSocialProfile } from "@/lib/types";
import {
  appendWarning,
  cleanupDisplayName,
  DISPLAY_NAME_MANUAL_EDIT_WARNING,
} from "@/lib/social/display-name-shared";
import { resolveSocialProfileBase } from "@/lib/social/resolve-profile";
import { getYouTubeVideoId } from "@/lib/social/normalize";

const MANUAL_DISPLAY_NAME_PLATFORMS = new Set(["threads", "instagram", "tiktok"]);

export async function resolveSocialProfileClient(inputUrl: string, youtubeApiKey = ""): Promise<ResolvedSocialProfile> {
  const resolvedProfile = resolveSocialProfileBase(inputUrl);

  if (resolvedProfile.platform === "youtube") {
    return resolveYouTubeMetadata(resolvedProfile, youtubeApiKey.trim());
  }

  if (resolvedProfile.platform === "x") {
    const xDisplayName = await fetchXDisplayName(resolvedProfile.normalizedUrl);

    if (xDisplayName) {
      return {
        ...resolvedProfile,
        userName: xDisplayName,
      };
    }
  }

  if (MANUAL_DISPLAY_NAME_PLATFORMS.has(resolvedProfile.platform)) {
    return appendWarning(resolvedProfile, DISPLAY_NAME_MANUAL_EDIT_WARNING);
  }

  return resolvedProfile;
}

type YouTubeOEmbed = { author_name?: string; author_url?: string };
type YouTubeVideoResponse = {
  items?: Array<{
    snippet?: { channelId?: string; channelTitle?: string };
    statistics?: { viewCount?: string; likeCount?: string };
  }>;
};

async function resolveYouTubeMetadata(profile: ResolvedSocialProfile, apiKey: string): Promise<ResolvedSocialProfile> {
  const [oembed, video] = await Promise.all([
    fetchYouTubeOEmbed(profile.normalizedUrl),
    apiKey ? fetchYouTubeVideo(getYouTubeVideoId(profile.normalizedUrl), apiKey) : Promise.resolve(null),
  ]);
  const authorUrl = oembed?.author_url ? parseYouTubeAuthorUrl(oembed.author_url) : null;
  const channelId = video?.items?.[0]?.snippet?.channelId;
  const statistics = video?.items?.[0]?.statistics;
  const warnings: string[] = [];

  if (!oembed && !video?.items?.[0]) {
    warnings.push("クリエイター情報を取得できませんでした。ユーザーIDとクリエイター名を確認してください。");
  } else if (!authorUrl && !channelId) {
    warnings.push("チャンネル URL とユーザーIDを取得できませんでした。手動で確認してください。");
  }
  if (!apiKey) {
    warnings.push("再生数と高評価数の自動取得には YouTube Data API キーが必要です。未入力の場合は手動で補完してください。");
  } else if (!statistics) {
    warnings.push("YouTube Data API から再生数と高評価数を取得できませんでした。API キーまたは動画の公開状態を確認してください。");
  } else if (statistics.likeCount === undefined) {
    warnings.push("高評価数を取得できませんでした。必要なら手動で補完してください。");
  }

  return {
    ...profile,
    userId: authorUrl?.userId ?? channelId ?? "",
    userName: cleanupDisplayName(oembed?.author_name ?? video?.items?.[0]?.snippet?.channelTitle ?? ""),
    profileUrl: authorUrl?.profileUrl ?? (channelId ? `https://www.youtube.com/channel/${channelId}` : profile.profileUrl),
    viewCount: formatYouTubeCount(statistics?.viewCount),
    likeCount: formatYouTubeCount(statistics?.likeCount),
    warnings,
  };
}

async function fetchYouTubeOEmbed(videoUrl: string): Promise<YouTubeOEmbed | null> {
  try {
    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("url", videoUrl);
    endpoint.searchParams.set("format", "json");
    const response = await fetch(endpoint.toString(), { signal: AbortSignal.timeout(8000), cache: "no-store" });
    return response.ok ? (await response.json()) as YouTubeOEmbed : null;
  } catch {
    return null;
  }
}

async function fetchYouTubeVideo(videoId: string, apiKey: string): Promise<YouTubeVideoResponse | null> {
  try {
    const endpoint = new URL("https://www.googleapis.com/youtube/v3/videos");
    endpoint.searchParams.set("part", "snippet,statistics");
    endpoint.searchParams.set("id", videoId);
    endpoint.searchParams.set("key", apiKey);
    const response = await fetch(endpoint.toString(), { signal: AbortSignal.timeout(8000), cache: "no-store" });
    return response.ok ? (await response.json()) as YouTubeVideoResponse : null;
  } catch {
    return null;
  }
}

function parseYouTubeAuthorUrl(inputUrl: string): { userId: string; profileUrl: string } | null {
  try {
    const url = new URL(inputUrl);
    if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname.toLowerCase())) {
      return null;
    }
    const segments = url.pathname.split("/").filter(Boolean);
    const first = decodeURIComponent(segments[0] ?? "");
    if (/^@[\p{L}\p{N}_.-]+$/u.test(first)) {
      return { userId: first, profileUrl: `https://www.youtube.com/${encodeURI(first)}` };
    }
    if (first === "channel" && /^UC[\w-]+$/.test(segments[1] ?? "")) {
      return { userId: segments[1], profileUrl: `https://www.youtube.com/channel/${segments[1]}` };
    }
    if (["user", "c"].includes(first) && /^[\w.-]+$/.test(segments[1] ?? "")) {
      return { userId: segments[1], profileUrl: `https://www.youtube.com/${first}/${segments[1]}` };
    }
    return null;
  } catch {
    return null;
  }
}

function formatYouTubeCount(value?: string): string {
  return value && /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "";
}

async function fetchXDisplayName(targetUrl: string): Promise<string | null> {
  try {
    const endpoint = new URL("https://publish.twitter.com/oembed");
    endpoint.searchParams.set("url", targetUrl);
    endpoint.searchParams.set("omit_script", "1");

    const response = await fetch(endpoint.toString(), {
      headers: {
        accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { author_name?: string };
    const authorName = cleanupDisplayName(data.author_name ?? "");
    return authorName || null;
  } catch {
    return null;
  }
}
