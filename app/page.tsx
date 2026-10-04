"use client";

import { useEffect, useState } from "react";
import {
  buildResolvedStatusMessage,
  COPIED_STATUS_MESSAGE,
  createEmptyReactionUrls,
  createInitialProfile,
  DEFAULT_STATUS_MESSAGE,
  getProfileWarnings,
  getReactionUrlsLabel,
  getSelectedTemplate,
  needsDisplayNameAttention,
  RESOLVING_STATUS_MESSAGE,
  SAMPLE_URL_STATUS_MESSAGE,
  SAMPLE_URLS,
} from "@/app/page-helpers";
import { resolveSocialProfileClient } from "@/lib/social/client";
import { TEMPLATE_DEFINITIONS } from "@/lib/templates/config";
import { renderTemplate } from "@/lib/templates/render";
import type { CreditType, ResolvedSocialProfile, SupportedPlatform } from "@/lib/types";

export default function Page() {
  const [templateId, setTemplateId] = useState(TEMPLATE_DEFINITIONS[0].id);
  const [inputUrl, setInputUrl] = useState("");
  const [profile, setProfile] = useState<ResolvedSocialProfile>(() => createInitialProfile());
  const [reactionUrls, setReactionUrls] = useState<string[]>(() => createEmptyReactionUrls());
  const [creditType, setCreditType] = useState<CreditType>("permission");
  const [youtubeApiKey, setYoutubeApiKey] = useState("");
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState(DEFAULT_STATUS_MESSAGE);
  const [renderError, setRenderError] = useState("");
  const [isResolving, setIsResolving] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [copyToastVisible, setCopyToastVisible] = useState(false);
  const selectedTemplate = getSelectedTemplate(templateId);
  const displayNameNeedsAttention = needsDisplayNameAttention(profile);
  const profileWarnings = getProfileWarnings(profile);
  const showYouTubeApiKey = profile.platform === "youtube" || /(?:youtube\.com|youtu\.be)/i.test(inputUrl);

  useEffect(() => {
    void generateOutput();
  }, [templateId, profile, creditType, reactionUrls]);

  useEffect(() => {
    if (!copyToastVisible) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setCopyToastVisible(false);
    }, 600);

    return () => window.clearTimeout(timeoutId);
  }, [copyToastVisible]);

  async function handleResolve() {
    setIsResolving(true);
    setStatus(RESOLVING_STATUS_MESSAGE);

    try {
      const data = await resolveSocialProfileClient(inputUrl, youtubeApiKey);
      setProfile(data);
      if (data.platform === "youtube" && templateId === "reactions-summary") {
        setTemplateId("author-posts-summary");
      }
      setStatus(buildResolvedStatusMessage(data));
    } catch (error) {
      const message = error instanceof Error ? error.message : "URL の解析に失敗しました。";
      setStatus(message);
    } finally {
      setIsResolving(false);
    }
  }

  async function generateOutput() {
    if (!profile.normalizedUrl || !profile.profileUrl) {
      setOutput("");
      setRenderError("");
      return;
    }

    setIsRendering(true);

    try {
      const rendered = renderTemplate({
        templateId,
        profile,
        creditType,
        reactionUrls,
      });

      setOutput(rendered);
      setRenderError("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "テンプレートの生成に失敗しました。";
      setStatus(message);
      setRenderError(message);
    } finally {
      setIsRendering(false);
    }
  }

  async function handleCopy() {
    if (!output) {
      return;
    }

    await navigator.clipboard.writeText(output);
    setStatus(COPIED_STATUS_MESSAGE);
    setCopyToastVisible(true);
  }

  function updateProfile<K extends keyof ResolvedSocialProfile>(key: K, value: ResolvedSocialProfile[K]) {
    setProfile((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function applySampleUrl(sampleUrl: string) {
    setInputUrl(sampleUrl);
    setStatus(SAMPLE_URL_STATUS_MESSAGE);
  }

  function updateReactionUrl(index: number, value: string) {
    setReactionUrls((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
  }

  return (
    <main className="page">
      <section className="hero">
        <h1>SNS URL Template Generator</h1>
        <p>
          X / Threads / Instagram / TikTok / YouTube の投稿 URL から、媒体掲載向けの WordPress
          ブロックエディタ用テキストを生成します。URL 解析後の値はそのまま手動調整できます。
        </p>
      </section>

      <section className="grid">
        <div className="panel stack">
          <div className="field">
            <label>テンプレート</label>
            <div className="choiceGrid">
              {TEMPLATE_DEFINITIONS.map((template) => (
                <label key={template.id} className={`choiceCard${templateId === template.id ? " active" : ""}`}>
                  <input
                    type="radio"
                    name="templateId"
                    value={template.id}
                    checked={templateId === template.id}
                    onChange={() => setTemplateId(template.id)}
                  />
                  <span className="choiceTitle">{template.name}</span>
                  <span className="choiceDescription">{template.description}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="field">
            <label>クレジット種別</label>
            <div className="choiceGrid compact">
              <label className={`choiceCard compact${creditType === "permission" ? " active" : ""}`}>
                <input
                  type="radio"
                  name="creditType"
                  value="permission"
                  checked={creditType === "permission"}
                  onChange={() => setCreditType("permission")}
                />
                <span className="choiceTitle">許諾あり</span>
              </label>
              <label className={`choiceCard compact${creditType === "quote" ? " active" : ""}`}>
                <input
                  type="radio"
                  name="creditType"
                  value="quote"
                  checked={creditType === "quote"}
                  onChange={() => setCreditType("quote")}
                />
                <span className="choiceTitle">引用</span>
              </label>
            </div>
          </div>

          <div className="field">
            <label htmlFor="inputUrl">SNS投稿URL</label>
            <input
              id="inputUrl"
              className="input"
              type="url"
              placeholder="https://x.com/username/status/1234567890"
              value={inputUrl}
              onChange={(event) => setInputUrl(event.target.value)}
            />
            <span>投稿 URL でも解析します。取得しきれない値は下で手動編集できます。</span>
          </div>

          {showYouTubeApiKey ? (
            <div className="field">
              <label htmlFor="youtubeApiKey">YouTube Data API キー（任意）</label>
              <input
                id="youtubeApiKey"
                className="input"
                type="password"
                autoComplete="off"
                value={youtubeApiKey}
                onChange={(event) => setYoutubeApiKey(event.target.value)}
              />
              <span>入力すると再生数と高評価数を取得します。キーは保存されません。公開サイトで使うキーは HTTP リファラーで利用先を制限してください。</span>
            </div>
          ) : null}

          <div className="field">
            <label>サンプルURL</label>
            <div className="chips">
              {SAMPLE_URLS.map((sample) => (
                <button
                  key={sample.label}
                  className="chip"
                  type="button"
                  onClick={() => applySampleUrl(sample.url)}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          {selectedTemplate.usesReactionUrls !== false ? (
            <div className="field">
              <label>
                {getReactionUrlsLabel(selectedTemplate.id)}
              </label>
              <div className="stack">
                {reactionUrls.map((reactionUrl, index) => (
                  <input
                    key={`reaction-url-${index + 1}`}
                    id={`reactionUrl${index + 1}`}
                    className="input"
                    type="url"
                    placeholder={profile.platform === "youtube" ? "https://youtu.be/jfKfPfyJRdk" : `https://example.com/post/${index + 1}`}
                    value={reactionUrl}
                    onChange={(event) => updateReactionUrl(index, event.target.value)}
                  />
                ))}
              </div>
              <span>{profile.platform === "youtube" ? "YouTube の共有 URL は watch?v= 形式に直し、YouTube 埋め込みブロックとして挿入します。空欄は挿入しません。" : "空欄は未挿入になります。入力したURLは既存ルールで正規化して shortcode-preview に差し込みます。"}</span>
            </div>
          ) : null}

          <button className="button" type="button" onClick={handleResolve} disabled={isResolving}>
            {isResolving ? "解析中..." : "テンプレートを出力"}
          </button>
          <p className="status" role="status">{status}</p>

          <div className="profileSection">
            <h2 className="sectionTitle">編集可能なプロフィール情報</h2>

            <div className="field">
              <label htmlFor="platform">プラットフォーム</label>
              <select
                id="platform"
                className="select"
                value={profile.platform}
                onChange={(event) => updateProfile("platform", event.target.value as SupportedPlatform)}
              >
                <option value="x">X</option>
                <option value="threads">Threads</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube</option>
              </select>
            </div>

            <div className="inline profileInline">
              <div className="field">
                <label htmlFor="userId">ユーザーID</label>
                <input
                  id="userId"
                  className="input"
                  value={profile.userId}
                  onChange={(event) => updateProfile("userId", event.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="userName">{profile.platform === "youtube" ? "クリエイター名" : "表示名"}</label>
                <input
                  id="userName"
                  className={`input${displayNameNeedsAttention ? " inputAlert" : ""}`}
                  value={profile.userName}
                  onChange={(event) => updateProfile("userName", event.target.value)}
                />
              </div>
            </div>

            <div className="inline profileInline">
              <div className="field">
                <label htmlFor="viewCount">{profile.platform === "tiktok" || profile.platform === "youtube" ? "再生数" : "表示数"}</label>
                <input
                  id="viewCount"
                  className="input"
                  value={profile.viewCount}
                  onChange={(event) => updateProfile("viewCount", event.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="likeCount">{profile.platform === "youtube" ? "高評価数" : "いいね数"}</label>
                <input
                  id="likeCount"
                  className="input"
                  value={profile.likeCount}
                  onChange={(event) => updateProfile("likeCount", event.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="profileUrl">プロフィールURL</label>
              <input
                id="profileUrl"
                className="input"
                type="url"
                value={profile.profileUrl}
                onChange={(event) => updateProfile("profileUrl", event.target.value)}
              />
              {profile.profileUrl ? (
                <a
                  className="textLink"
                  href={profile.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  プロフィールを開く
                </a>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="normalizedUrl">正規化URL</label>
              <input
                id="normalizedUrl"
                className="input"
                type="url"
                value={profile.normalizedUrl}
                onChange={(event) => updateProfile("normalizedUrl", event.target.value)}
              />
            </div>

            {profileWarnings.length ? (
              <div className="field warningBox">
                <label>確認ポイント</label>
                <span>{profileWarnings.join(" ")}</span>
              </div>
            ) : null}
          </div>

          {renderError ? <p className="status">{renderError}</p> : null}
        </div>

        <div className="panel">
          <div className="outputHeader">
            <div>
              <h2>生成結果</h2>
            </div>
            <div className="outputActions">
              <span className={`badge badge-${profile.platform}`}>{profile.platform.toUpperCase()}</span>
              <button className="button secondary" type="button" onClick={handleCopy} disabled={!output}>
                コピー
              </button>
            </div>
          </div>

          <pre className="code">{output || "ここに Gutenberg 用のテンプレートテキストが表示されます。"}</pre>
        </div>
      </section>

      <div className={`dialogOverlay${copyToastVisible ? " visible" : ""}`} aria-hidden={!copyToastVisible}>
        <div className="dialogToast" role="status" aria-live="polite">
          <div className="dialogToastTitle">コピーしました</div>
          <div className="dialogToastBody">生成結果をクリップボードへ保存しました。</div>
        </div>
      </div>
    </main>
  );
}
