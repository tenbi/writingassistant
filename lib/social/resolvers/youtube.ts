import type { ResolvedSocialProfile } from "@/lib/types";
import { normalizeSocialUrl } from "@/lib/social/normalize";

export function resolveYouTubeProfile(inputUrl: string): ResolvedSocialProfile {
  return {
    platform: "youtube",
    originalUrl: inputUrl,
    normalizedUrl: normalizeSocialUrl(inputUrl, "youtube"),
    userId: "",
    userName: "",
    profileUrl: "https://www.youtube.com/",
    viewCount: "",
    likeCount: "",
    warnings: [],
  };
}
