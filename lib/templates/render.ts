import { normalizeSocialUrl } from "@/lib/social/normalize";
import { detectPlatform } from "@/lib/social/platform";
import { PLATFORM_LABELS, getTemplateById } from "@/lib/templates/config";
import type { RenderTemplateRequest, TemplateVariables } from "@/lib/types";

export function renderTemplate({ templateId, profile, creditType, reactionUrls }: RenderTemplateRequest): string {
  const template = getTemplateById(templateId);
  const platformCopy = PLATFORM_LABELS[profile.platform];
  const userIdWithAt = profile.platform === "youtube" ? profile.userId.trim() : ensureAtPrefix(profile.userId);
  const authorLabel = resolveAuthorLabel(profile.userName, userIdWithAt);
  const engagementCount = resolveCountValue(profile.viewCount);
  const likesCount = resolveCountValue(profile.likeCount);
  const reactionShortcodes = Array.from({ length: 6 }, (_, index) =>
    buildEmbedShortcodeFromInput(reactionUrls[index] ?? "", profile.platform),
  );
  const reactionPlatforms = Array.from({ length: 6 }, (_, index) => detectReactionPlatform(reactionUrls[index] ?? ""));

  const variables: TemplateVariables = {
    platform: platformCopy.mediaLabel,
    platform_label: platformCopy.label,
    intro_platform_post_label: platformCopy.introPostLabel,
    platform_post_label: platformCopy.postLabel,
    service_name: platformCopy.label,
    author_label: authorLabel,
    engagement_count: engagementCount,
    engagement_label: profile.platform === "tiktok" || profile.platform === "youtube" ? "再生" : "表示",
    likes_count: likesCount,
    like_label: profile.platform === "youtube" ? "高評価" : "いいね",
    post_url: profile.normalizedUrl,
    embed_shortcode: buildEmbedShortcode(profile.platform, profile.normalizedUrl),
    embed_shortcode_1: reactionShortcodes[0],
    embed_shortcode_2: reactionShortcodes[1],
    embed_shortcode_3: reactionShortcodes[2],
    embed_shortcode_4: reactionShortcodes[3],
    embed_shortcode_5: reactionShortcodes[4],
    embed_shortcode_6: reactionShortcodes[5],
    display_name: authorLabel,
    display_name_link: buildDisplayNameLink(authorLabel, profile.profileUrl),
    normalized_url: profile.normalizedUrl,
    user_id: profile.userId,
    user_id_with_at: userIdWithAt,
    user_name: authorLabel,
    profile_url: profile.profileUrl,
    user_id_link: buildUserIdLink(userIdWithAt, profile.profileUrl),
    credit_text: buildCreditText(creditType, platformCopy.label, authorLabel, userIdWithAt, profile.profileUrl, profile.platform === "youtube"),
    x_reactions_notice_1: buildXReactionsNoticeBlock(reactionPlatforms.slice(0, 3), profile.platform),
    x_reactions_notice_2: buildXReactionsNoticeBlock(reactionPlatforms.slice(3, 6), profile.platform),
  };

  const content = profile.platform === "youtube" ? convertYouTubeEmbeds(template.content, variables) : template.content;
  return content
    .replace(/\{\{(\w+)\}\}/g, (_, key: keyof TemplateVariables) => {
      return variables[key] ?? "";
    })
    .replace(/<!-- wp:shortcode -->\n\s*\n<!-- \/wp:shortcode -->\n\n/g, "");
}

function convertYouTubeEmbeds(content: string, variables: TemplateVariables): string {
  return content.replace(
    /<!-- wp:shortcode -->\n\{\{(embed_shortcode(?:_[1-6])?)\}\}\n<!-- \/wp:shortcode -->/g,
    (_, key: keyof TemplateVariables) => buildYouTubeEmbedBlock(variables[key]),
  )
    .replaceAll("投稿したのは、{{platform_post_label}}ユーザーの", "動画を公開したのは、YouTubeクリエイターの")
    .replaceAll("この投稿に対し、{{platform_post_label}}では", "この動画に対し、YouTubeでは")
    .replaceAll("話題の投稿", "話題の動画")
    .replaceAll("※メインの投稿", "※メインの動画");
}

function buildYouTubeEmbedBlock(url: string): string {
  if (!url) {
    return "";
  }

  return [
    `<!-- wp:embed {"url":${JSON.stringify(url)},"type":"video","providerNameSlug":"youtube","responsive":true,"className":"wp-embed-aspect-16-9 wp-has-aspect-ratio"} -->`,
    '<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube wp-embed-aspect-16-9 wp-has-aspect-ratio"><div class="wp-block-embed__wrapper">',
    url,
    '</div></figure>',
    '<!-- /wp:embed -->',
  ].join("\r\n");
}

const X_TERMS_NOTICE =
  "※当記事では、X社が定める「ユーザーの権利およびコンテンツに対する権利の許諾」に基づいてポストを利用しています";

// Xの反応まとめ（埋め込み3件ごと）の直下に入れる許諾表記ブロック。
// 入力済みURLにXのポストが含まれる場合に挿入する。URLが未入力の場合は、メイン投稿がXなら
// 後からXのポストを貼る前提で挿入しておく（表記漏れ防止）。
function buildXReactionsNoticeBlock(
  platforms: Array<RenderTemplateRequest["profile"]["platform"] | null>,
  mainPlatform: RenderTemplateRequest["profile"]["platform"],
): string {
  const entered = platforms.filter((platform) => platform !== null);
  const hasXPost = entered.length > 0 ? entered.includes("x") : mainPlatform === "x";

  if (!hasXPost) {
    return "";
  }

  return [
    '<!-- wp:paragraph {"fontSize":"small"} -->',
    `<p class="has-small-font-size">${X_TERMS_NOTICE}</p>`,
    "<!-- /wp:paragraph -->",
    "",
    "",
  ].join("\n");
}

function detectReactionPlatform(inputUrl: string): RenderTemplateRequest["profile"]["platform"] | null {
  const trimmed = inputUrl.trim();
  return trimmed ? detectPlatform(trimmed) : null;
}

function buildUserIdLink(userIdWithAt: string, profileUrl: string): string {
  if (!userIdWithAt) {
    return "";
  }

  return `<a href="${escapeAttribute(profileUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(userIdWithAt)}</a>`;
}

function buildDisplayNameLink(displayName: string, profileUrl: string): string {
  return `<a href="${escapeAttribute(profileUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayName)}</a>`;
}

function buildQuoteCreditText(
  serviceName: string,
  displayName: string,
  userIdWithAt: string,
  profileUrl: string,
  isVideo: boolean,
): string {
  return `${isVideo ? "動画" : "画像"}は${escapeHtml(serviceName)}アカウント「${escapeHtml(displayName)}」（${buildUserIdLink(userIdWithAt, profileUrl)}）より引用`;
}

function buildPermissionCreditText(
  displayName: string,
  userIdWithAt: string,
  profileUrl: string,
  isVideo: boolean,
): string {
  return `${isVideo ? "動画" : "画像"}提供：${escapeHtml(displayName)}（${buildUserIdLink(userIdWithAt, profileUrl)}）さん`;
}

function buildCreditText(
  creditType: RenderTemplateRequest["creditType"],
  serviceName: string,
  displayName: string,
  userIdWithAt: string,
  profileUrl: string,
  isVideo: boolean,
): string {
  return creditType === "permission"
    ? buildPermissionCreditText(displayName, userIdWithAt, profileUrl, isVideo)
    : buildQuoteCreditText(serviceName, displayName, userIdWithAt, profileUrl, isVideo);
}

function ensureAtPrefix(userId: string): string {
  const cleanedUserId = userId.trim();

  if (!cleanedUserId) {
    return "";
  }

  return cleanedUserId.startsWith("@") ? cleanedUserId : `@${cleanedUserId}`;
}

function resolveAuthorLabel(userName: string, userIdWithAt: string): string {
  const cleanedUserName = userName.trim();
  return cleanedUserName || userIdWithAt;
}

function resolveCountValue(value: string): string {
  const cleaned = value.trim();
  return cleaned || "____";
}

function buildEmbedShortcode(platform: RenderTemplateRequest["profile"]["platform"], normalizedUrl: string): string {
  switch (platform) {
    case "instagram":
      return `[insta_embed ${normalizedUrl}]`;
    case "threads":
      return `[threads_embed ${normalizedUrl}]`;
    case "tiktok":
      return `[tiktok_embed ${normalizedUrl}]`;
    case "youtube":
      return normalizedUrl;
    case "x":
    default:
      return `[twitter_embed ${normalizedUrl}]`;
  }
}

function buildEmbedShortcodeFromInput(inputUrl: string, mainPlatform: RenderTemplateRequest["profile"]["platform"]): string {
  const trimmed = inputUrl.trim();

  if (!trimmed) {
    return "";
  }

  const platform = detectPlatform(trimmed);
  if (mainPlatform === "youtube" && platform !== "youtube") {
    throw new Error("YouTube の他投稿欄には YouTube の動画 URL を入力してください。");
  }
  if (mainPlatform !== "youtube" && platform === "youtube") {
    throw new Error("YouTube の動画 URL を使う場合は、メイン URL も YouTube にしてください。");
  }
  const normalizedUrl = normalizeSocialUrl(trimmed, platform);
  if (platform === "youtube") {
    return normalizedUrl;
  }
  return buildEmbedShortcode(platform, normalizedUrl);
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
