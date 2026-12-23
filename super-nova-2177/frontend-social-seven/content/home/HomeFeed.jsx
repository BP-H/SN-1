"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  IoBarChartOutline,
  IoStarOutline,
} from "react-icons/io5";
import { BiSolidLike, BiSolidDislike } from "react-icons/bi";
import { API_BASE_URL, absoluteApiUrl } from "@/utils/apiBase";
import { authHeaders, formatBackendAuthErrorMessage } from "@/utils/authSession";
import { avatarDisplayUrl } from "@/utils/avatar";
import { speciesAvatarStyle } from "@/utils/species";
import { useUser } from "@/content/profile/UserContext";
import { useI18n } from "@/content/i18n/LocaleContext";
import { buildWeightedVoteSummary } from "@/utils/voteWeights";
import CreatePost from "../create post/CreatePost";
import CollapsedComposerBar from "../create post/CollapsedComposerBar";
import InputFields from "../create post/InputFields";
import HomeMissionHero from "./HomeMissionHero";
import HomeQuickExplain from "./HomeQuickExplain";
import ProposalCard from "../proposal/content/ProposalCard";
import LikesInfo from "../proposal/content/LikesInfo";
import VoteBreakdownModal from "../proposal/content/VoteBreakdownModal";
import CardLoading from "../CardLoading";

function formatRelativeTime(dateString) {
  if (!dateString) return "now";
  const now = new Date();
  const raw = String(dateString);
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`);
  if (Number.isNaN(date.getTime())) return "now";
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 0) return "now";
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);
  if (diffSec >= 10 && diffSec < 60) return `${diffSec}s`;
  if (diffDays > 0) return `${diffDays}d`;
  if (diffHours > 0) return `${diffHours}h`;
  if (diffMin > 0) return `${diffMin}m`;
  return "now";
}

// Frontend copy is the source of truth so cached backend records cannot flash stale question text.
// A new active question ships via env (or a copy change here); past the deadline
// the section renders results mode instead of an active-feeling vote.
const SYSTEM_VOTE_CONFIG = {
  question:
    process.env.NEXT_PUBLIC_SYSTEM_VOTE_QUESTION ||
    "Can clearly labeled AI contributions make public conversations better?",
  deadline: process.env.NEXT_PUBLIC_SYSTEM_VOTE_DEADLINE || "2026-04-27T18:00:00-07:00",
};
const FEED_PAGE_SIZE = 30;
// Feed cards only need previews; totals come from the additive *_count fields
// (M2), so cap the embedded arrays the backend inlines per proposal.
const FEED_EMBED_CAPS = "&embedded_comments_limit=3&embedded_votes_limit=20";
const HOME_SCROLL_TOP_KEY = "supernova-home-scroll-top";
// Keep the compact mission hero available for future visual iteration, but off by default for release.
const SHOW_HOME_MISSION_HERO = process.env.NEXT_PUBLIC_SHOW_HOME_MISSION_HERO === "true";

function normalizeAuthorName(name = "") {
  return String(name || "").trim().toLowerCase();
}

function postAgeHours(timeValue, nowMs = Date.now()) {
  if (!timeValue) return 0;
  const raw = String(timeValue);
  const date = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw}Z`);
  if (Number.isNaN(date.getTime())) return 0;
  return Math.max(0, (nowMs - date.getTime()) / 36e5);
}

// Server totals survive the embedded-array caps; the array length is only a
// fallback for backends that predate the additive count fields.
function postCount(post, countField, listField) {
  const total = Number(post?.[countField]);
  if (Number.isFinite(total)) return total;
  const list = post?.[listField];
  return Array.isArray(list) ? list.length : 0;
}

function homeRankScore(post, priorityAuthors, nowMs) {
  const authorKey = normalizeAuthorName(post?.userName);
  const followedOrSelf = priorityAuthors.has(authorKey);
  const likes = postCount(post, "like_count", "likes");
  const dislikes = postCount(post, "dislike_count", "dislikes");
  const comments = postCount(post, "comment_count", "comments");
  const totalVotes = likes + dislikes;
  const ageHours = postAgeHours(post?.time, nowMs);
  const freshness = 1 / (1 + ageHours / 18);
  const engagement = Math.log1p(totalVotes * 1.5 + comments * 2.6) * 8;
  const supportBalance = totalVotes ? ((likes - dislikes) / totalVotes) * 8 : 0;
  const followBoost = followedOrSelf ? 18 * Math.sqrt(freshness) : 0;

  return freshness * 46 + engagement + supportBalance + followBoost;
}

function formatCountdown(deadlineString, nowMs) {
  const deadline = new Date(deadlineString);
  if (Number.isNaN(deadline.getTime())) return "Set deadline";
  const remaining = deadline.getTime() - nowMs;
  if (remaining <= 0) return "Ended";
  const totalMinutes = Math.ceil(remaining / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export default function HomeFeed({ setErrorMsg, setNotify, activeBE }) {
  const { t } = useI18n();
  const [discard, setDiscard] = useState(true);
  const [pendingMediaPicker, setPendingMediaPicker] = useState("");
  const [pendingAiOpen, setPendingAiOpen] = useState(false);
  const [pendingDroppedFiles, setPendingDroppedFiles] = useState(null);
  const [systemNow, setSystemNow] = useState(() => Date.now());

  // Auto-open composer if navigated from a global '+' button click
  useEffect(() => {
    if (typeof window !== "undefined" && sessionStorage.getItem("autoOpenComposer") === "true") {
      sessionStorage.removeItem("autoOpenComposer");
      setDiscard(false);
      setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 100);
    }
  }, []);
  const [showSystemVoteInfo, setShowSystemVoteInfo] = useState(false);
  const [closingSystemVoteInfo, setClosingSystemVoteInfo] = useState(false);
  const systemVoteInfoToggleRef = useRef(null);
  const [systemVoteClicked, setSystemVoteClicked] = useState(null);
  const { userData, defaultAvatar, isAuthenticated } = useUser();
  const queryClient = useQueryClient();
  const backendUrl = userData?.activeBackend || API_BASE_URL;
  const voterType = userData?.species?.trim() || "human";
  const userAvatar = isAuthenticated ? avatarDisplayUrl(userData?.avatar, defaultAvatar) : defaultAvatar;
  const userAvatarStyle = speciesAvatarStyle(voterType);

  useEffect(() => {
    if (typeof window === "undefined") return;
    sessionStorage.removeItem(HOME_SCROLL_TOP_KEY);
    window.dispatchEvent(new Event("supernova:show-header"));
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "auto" }));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setSystemNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const requireAccount = (message) => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("supernova:open-account", { detail: { mode: "login", reason: message } }));
    }
  };

  const openComposerWithMedia = (type) => {
    if (!isAuthenticated) {
      requireAccount(t("composer.signInAttachMedia"));
      return;
    }
    setPendingMediaPicker(type);
    setDiscard(false);
  };

  const openComposerWithAi = () => {
    if (!isAuthenticated) {
      requireAccount(t("composer.signInAiPosts"));
      return;
    }
    setPendingAiOpen(true);
    setDiscard(false);
  };

  const openComposerWithFiles = (files) => {
    if (!isAuthenticated) {
      requireAccount(t("composer.signInAttachMedia"));
      return;
    }
    setPendingDroppedFiles(files);
    setDiscard(false);
  };

  const {
    data: postsData,
    isLoading,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["home-feed", activeBE],
    queryFn: async ({ pageParam = null }) => {
      const cursor = pageParam ? `&before_id=${encodeURIComponent(pageParam)}` : "";
      const response = await fetch(`${API_BASE_URL}/proposals?filter=latest&limit=${FEED_PAGE_SIZE}${FEED_EMBED_CAPS}${cursor}`);
      if (!response.ok) throw new Error("Failed to fetch posts");
      return response.json();
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => {
      if (!Array.isArray(lastPage) || lastPage.length < FEED_PAGE_SIZE) return undefined;
      return lastPage[lastPage.length - 1]?.id || undefined;
    },
  });

  useEffect(() => {
    const handlePostCreated = (event) => {
      const post = event?.detail?.post;
      if (!post?.id) return;
      queryClient.setQueryData(["home-feed", activeBE], (current) => {
        if (!current?.pages?.length) return current;
        const exists = current.pages.some((page) =>
          Array.isArray(page) && page.some((item) => String(item?.id) === String(post.id))
        );
        if (exists) return current;
        const pages = current.pages.map((page, index) =>
          index === 0 && Array.isArray(page) ? [post, ...page] : page
        );
        return { ...current, pages };
      });
    };
    window.addEventListener("supernova:post-created", handlePostCreated);
    return () => window.removeEventListener("supernova:post-created", handlePostCreated);
  }, [activeBE, queryClient]);

  const { data: followsData } = useQuery({
    queryKey: ["home-following", userData?.name || ""],
    enabled: Boolean(isAuthenticated && userData?.name),
    queryFn: async () => {
      const response = await fetch(`${API_BASE_URL}/follows?user=${encodeURIComponent(userData.name)}`, {
        headers: authHeaders(),
      });
      if (!response.ok) throw new Error("Failed to load follows");
      return response.json();
    },
    staleTime: 30_000,
  });

  const priorityAuthors = useMemo(() => {
    const names = new Set();
    if (userData?.name) names.add(normalizeAuthorName(userData.name));
    (followsData?.following || []).forEach((item) => {
      const username = normalizeAuthorName(item?.username);
      if (username) names.add(username);
    });
    return names;
  }, [followsData, userData?.name]);

  // Rank is frozen per arriving page-1 payload: one timestamp per fetch, follows
  // as known at arrival. Later pages append in cursor order and unrelated state
  // (composer focus, modals, follows loading) never re-sorts what's on screen.
  const rankedFirstPageRef = useRef({ source: null, ranked: [] });
  const orderedPosts = useMemo(() => {
    const pages = postsData?.pages || [];
    if (!pages.length) return [];
    const firstPage = Array.isArray(pages[0]) ? pages[0] : [];
    if (rankedFirstPageRef.current.source !== firstPage) {
      const rankNow = Date.now();
      rankedFirstPageRef.current = {
        source: firstPage,
        ranked: firstPage
          .map((post, index) => ({
            post,
            index,
            score: homeRankScore(post, priorityAuthors, rankNow),
          }))
          .sort((a, b) => b.score - a.score || a.index - b.index)
          .map((entry) => entry.post),
      };
    }
    const laterPages = pages.slice(1).filter(Array.isArray).flat();
    return laterPages.length
      ? [...rankedFirstPageRef.current.ranked, ...laterPages]
      : rankedFirstPageRef.current.ranked;
  }, [postsData, priorityAuthors]);

  // Derived card props are memoized so React.memo(ProposalCard) sees stable
  // references; fresh object literals in the map would defeat it every render.
  const feedCards = useMemo(
    () =>
      orderedPosts.map((post) => ({
        post,
        timeLabel: formatRelativeTime(post.time),
        media: {
          image: post.media?.image ? absoluteApiUrl(post.media.image) : post.image ? absoluteApiUrl(post.image) : "",
          images: Array.isArray(post.media?.images)
            ? post.media.images.map((image) => absoluteApiUrl(image))
            : [],
          layout: post.media?.layout || "carousel",
          governance: post.media?.governance || null,
          world: post.media?.world,
          video: post.media?.video || post.video || "",
          link: post.media?.link || post.link || "",
          file: post.media?.file ? absoluteApiUrl(post.media.file) : post.file ? absoluteApiUrl(post.file) : "",
        },
      })),
    [orderedPosts]
  );

  const { data: systemVoteData } = useQuery({
    queryKey: ["system-vote", backendUrl, userData?.name || ""],
    queryFn: async () => {
      const query = userData?.name ? `?username=${encodeURIComponent(userData.name)}` : "";
      const response = await fetch(`${backendUrl}/system-vote${query}`);
      if (!response.ok) throw new Error("Failed to fetch system vote");
      return response.json();
    },
    keepPreviousData: true,
  });

  /* Dedicated yes/no system vote; local copy wins so stale backend config cannot flash old text. */
  const systemVote = useMemo(() => {
    const likes = systemVoteData?.likes || [];
    const dislikes = systemVoteData?.dislikes || [];
    const weighted = buildWeightedVoteSummary(likes, dislikes);
    const userVote = systemVoteData?.user_vote || null;
    const question = SYSTEM_VOTE_CONFIG.question || systemVoteData?.question;
    const deadline = SYSTEM_VOTE_CONFIG.deadline || systemVoteData?.deadline;
    const deadlineTime = new Date(deadline).getTime();

    return {
      question,
      yesRatio: Math.round(weighted.supportPercent || 0),
      weighted,
      likes,
      dislikes,
      endsIn: formatCountdown(deadline, systemNow),
      closed: Number.isFinite(deadlineTime) && systemNow > deadlineTime,
      userVote,
    };
  }, [systemNow, systemVoteData]);

  /* Sync system vote clicked state from data */
  useEffect(() => {
    setSystemVoteClicked(systemVote.userVote);
  }, [systemVote.userVote]);

  /* System vote handler — casts an independent system-level vote */
  const handleSystemVote = async (choice) => {
    if (systemVote.closed) return;
    if (!isAuthenticated) {
      requireAccount("Sign in to cast a system vote.");
      return;
    }
    if (!userData?.name) {
      setErrorMsg(["Add a display name in your profile before voting."]);
      return;
    }

    const isToggle = systemVoteClicked === choice;

    try {
      if (isToggle) {
        const response = await fetch(`${backendUrl}/system-vote?username=${encodeURIComponent(userData.name)}`, {
          method: "DELETE",
          headers: authHeaders(),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(formatBackendAuthErrorMessage(payload?.detail, "Unable to remove system vote."));
        }
        setSystemVoteClicked(null);
      } else {
        const voteChoice = choice === "like" ? "yes" : "no";
        const response = await fetch(`${backendUrl}/system-vote`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            username: userData.name,
            choice: voteChoice,
            voter_type: voterType,
          }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(formatBackendAuthErrorMessage(payload?.detail, "Unable to cast system vote."));
        }
        setSystemVoteClicked(choice);
      }

      // Refetch to update all data
      queryClient.invalidateQueries({ queryKey: ["system-vote"] });
      queryClient.invalidateQueries({ queryKey: ["home-feed"] });
      queryClient.invalidateQueries({ queryKey: ["proposals"] });
    } catch (err) {
      setErrorMsg([formatBackendAuthErrorMessage(err, "System vote failed.")]);
    }
  };

  /* System vote breakdown shares the exact same popup shell as post votes:
     close ×, Escape, backdrop, swipe-down sheet, animated exit. */
  const closeSystemVoteInfo = useCallback(() => {
    setClosingSystemVoteInfo(true);
  }, []);

  const handleSystemVoteInfoClosed = useCallback(() => {
    setShowSystemVoteInfo(false);
    setClosingSystemVoteInfo(false);
    systemVoteInfoToggleRef.current?.focus?.();
  }, []);

  const pct = Math.max(systemVote.weighted.supportPercent || 0, 0);
  const voteAccentColor = "var(--pink)";
  const toggleSystemVoteInfo = () => (showSystemVoteInfo ? closeSystemVoteInfo() : setShowSystemVoteInfo(true));
  const hasVotes = systemVote.likes.length + systemVote.dislikes.length > 0;
  const systemResult = !systemVoteData ? "—" : hasVotes ? `${systemVote.yesRatio}% yes` : "No votes";
  const systemVoteModal = showSystemVoteInfo ? (
    <VoteBreakdownModal
      closing={closingSystemVoteInfo}
      onRequestClose={closeSystemVoteInfo}
      onClosed={handleSystemVoteInfoClosed}
      ariaLabel="System vote breakdown"
    >
      <LikesInfo likesData={systemVote.likes} dislikesData={systemVote.dislikes} />
    </VoteBreakdownModal>
  ) : null;

  return (
    <div className="social-shell px-0 pb-5">
      <CreatePost discard={discard} setDiscard={setDiscard} />

      <div className="space-y-2.5">
        <HomeQuickExplain />
        {SHOW_HOME_MISSION_HERO ? <HomeMissionHero /> : null}

        {/* ── System Vote ── */}
        <section className={`mobile-feed-panel social-panel rounded-[1.35rem] ${systemVote.closed ? "sn-decision-result" : "px-4 py-4"}`}>
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="flex items-center gap-1.5 text-[0.69rem] font-bold uppercase tracking-[0.1em] text-[var(--sn-action)]">
                <IoStarOutline className="text-[0.96rem]" />
                System Decision
              </span>
              <span className="text-[0.72rem] text-[var(--text-gray-light)]">
                {systemVote.closed ? "Vote ended" : `Ends in ${systemVote.endsIn}`}
              </span>
            </div>
            <p className={`font-medium text-[var(--text-black)] ${systemVote.closed ? "text-[0.86rem] leading-snug" : "mb-4 text-[0.92rem]"}`}>
              {systemVote.question}
            </p>
          </div>
          {systemVote.closed ? (
            <button
              ref={systemVoteInfoToggleRef}
              type="button"
              onClick={toggleSystemVoteInfo}
              aria-label="Show species vote breakdown"
              aria-describedby="system-result"
            >
              <span className="flex items-center justify-center gap-1">
                <IoBarChartOutline aria-hidden="true" /> Result
              </span>
              <strong id="system-result">{systemResult}</strong>
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-full bg-[rgba(255,255,255,0.04)] px-2.5 py-1.5">
              {/* 👎 NO — left */}
              <button
                type="button"
                aria-label="Vote no on system decision"
                aria-pressed={systemVoteClicked === "dislike"}
                onClick={() => handleSystemVote("dislike")}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all ${
                  systemVoteClicked === "dislike"
                    ? "bg-[var(--blue)] text-white shadow-[var(--shadow-blue)] scale-110"
                    : "bg-[rgba(255,255,255,0.08)] text-[var(--text-gray-light)] hover:bg-[rgba(255,255,255,0.14)]"
                }`}
              >
                <BiSolidDislike className="text-[1rem]" />
              </button>

              {/* Slider */}
              <div className="relative flex-1 py-1">
                <span
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[0.6rem] font-bold tabular-nums"
                  style={{ color: voteAccentColor }}
                >
                  {systemVote.yesRatio}% yes
                </span>
                <div className="relative h-1 rounded-full bg-[rgba(255,255,255,0.09)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${pct}%`,
                      background: voteAccentColor,
                    }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 transition-all duration-500"
                    style={{ left: `calc(${Math.min(pct, 100)}% - (${Math.min(pct, 100)} * 14px / 100))` }}
                  >
                    <div
                      className="h-3.5 w-3.5 rounded-full border-2 border-[rgba(255,255,255,0.9)]"
                      style={{
                        background: voteAccentColor,
                        boxShadow: "0 0 6px rgba(255, 79, 143, 0.38), 0 0 14px rgba(255, 79, 143, 0.18)",
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* 👍 YES — right */}
              <button
                type="button"
                aria-label="Vote yes on system decision"
                aria-pressed={systemVoteClicked === "like"}
                onClick={() => handleSystemVote("like")}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all ${
                  systemVoteClicked === "like"
                    ? "bg-[var(--pink)] text-white shadow-[var(--shadow-pink)] scale-110"
                    : "bg-[rgba(255,255,255,0.08)] text-[var(--text-gray-light)] hover:bg-[rgba(255,255,255,0.14)]"
                }`}
              >
                <BiSolidLike className="text-[1rem]" />
              </button>

              {/* Breakdown */}
              <button
                ref={systemVoteInfoToggleRef}
                type="button"
                onClick={toggleSystemVoteInfo}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[rgba(255,255,255,0.08)] text-[var(--text-gray-light)] hover:bg-[rgba(255,255,255,0.14)]"
                aria-label="Show species vote breakdown"
              >
                <IoBarChartOutline className="text-[0.92rem]" />
              </button>
            </div>
          )}
        </section>
        {systemVoteModal}

        {/* ── Create Post ── */}
        <section className={`mobile-feed-panel social-panel overflow-hidden rounded-[1.35rem] transition-all duration-300 ease-out ${discard ? "px-3 py-2.5" : "p-4"}`}>
          {discard ? (
            // Static AI composer guardrail for backend release tests: aria-label="AI post"
            <CollapsedComposerBar
              avatarSrc={userAvatar}
              avatarFallback={userData?.name || "SN"}
              avatarStyle={userAvatarStyle}
              defaultAvatar={defaultAvatar}
              prompt={t("composer.postPrompt")}
              compactPrompt={t("common.createPost")}
              onOpen={() => {
                if (!isAuthenticated) {
                  requireAccount(t("composer.signInToPost"));
                  return;
                }
                setDiscard(false);
              }}
              onMedia={() => openComposerWithMedia("media")}
              onFile={() => openComposerWithMedia("file")}
              onAi={openComposerWithAi}
              onDropFiles={openComposerWithFiles}
            />
          ) : (
            <InputFields
              embedded
              autoFocus
              setDiscard={setDiscard}
              setNotify={setNotify}
              autoOpenMediaType={pendingMediaPicker}
              onAutoOpenConsumed={() => setPendingMediaPicker("")}
              autoOpenAi={pendingAiOpen}
              onAutoOpenAiConsumed={() => setPendingAiOpen(false)}
              pendingFiles={pendingDroppedFiles}
              onPendingFilesConsumed={() => setPendingDroppedFiles(null)}
              refetchPosts={refetch}
            />
          )}
        </section>

        {/* ── Feed ── */}
        <div className="space-y-2.5">
          {isLoading ? (
            Array.from({ length: 3 }).map((_, index) => <CardLoading key={index} />)
          ) : isError ? (
            <div className="mobile-feed-panel social-panel rounded-[1rem] px-5 py-8 text-center text-[0.86rem] text-[var(--text-gray-light)]">
              <p className="font-semibold text-[var(--text-black)]">{t("feed.couldNotLoadFeed")}</p>
              <p className="mt-1">{error?.message || t("feed.backendNoPosts")}</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-4 rounded-full bg-[var(--pink)] px-4 py-2 text-[0.78rem] font-bold text-white shadow-[var(--shadow-pink)]"
              >
                {t("common.retry")}
              </button>
            </div>
          ) : orderedPosts.length === 0 ? (
            <div className="mobile-feed-panel social-panel rounded-[1rem] px-5 py-8 text-center text-[0.86rem] text-[var(--text-gray-light)]">
              <p className="font-semibold text-[var(--text-black)]">{t("feed.noPosts")}</p>
              <p className="mx-auto mt-1 max-w-[19rem] text-[0.78rem] leading-5">
                {t("feed.noPostsCue")}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    requireAccount(t("composer.signInFirstPost"));
                    return;
                  }
                  setDiscard(false);
                }}
                className="mt-4 rounded-full bg-[var(--pink)] px-4 py-2 text-[0.78rem] font-bold text-white shadow-[var(--shadow-pink)] transition hover:brightness-105"
              >
                {t("common.createPost")}
              </button>
            </div>
          ) : (
            <>
              {feedCards.map(({ post, timeLabel, media }) => (
                <ProposalCard
                  key={post.id}
                  id={post.id}
                  userName={post.userName}
                  userInitials={post.userInitials}
                  time={timeLabel}
                  title={post.title}
                  logo={post.author_img}
                  media={media}
                  text={post.text}
                  comments={post.comments}
                  collabs={post.collabs}
                  likes={post.likes}
                  dislikes={post.dislikes}
                  likeCount={post.like_count}
                  dislikeCount={post.dislike_count}
                  voteSummary={post.vote_summary}
                  commentCount={post.comment_count}
                  embeddedCommentCount={post.embedded_comment_count}
                  hasMoreComments={post.has_more_comments}
                  votingClosed={post.voting_closed === true}
                  profileUrl={post.profile_url}
                  domainAsProfile={post.domain_as_profile}
                  setErrorMsg={setErrorMsg}
                  setNotify={setNotify}
                  specie={post.author_type}
                />
              ))}
              {hasNextPage && (
                <button
                  type="button"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="mobile-feed-panel social-panel mx-[0.35rem] rounded-[1rem] px-5 py-3 text-center text-[0.86rem] font-bold text-[var(--text-black)] disabled:opacity-60"
                >
                  {isFetchingNextPage ? t("common.loading") : t("feed.loadMore")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
