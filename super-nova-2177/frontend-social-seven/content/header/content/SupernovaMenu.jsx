"use client";

import { activeRoute, destinations, myShop, visit } from "../Destinations";
import { leaveCreatorDomain } from "@/utils/profileAddresses.mjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  IoBookmarkOutline,
  IoBriefcaseOutline,
  IoChevronForward,
  IoClose,
  IoCompassOutline,
  IoHomeOutline,
  IoLanguageOutline,
  IoLogInOutline,
  IoLogOutOutline,
  IoMoonOutline,
  IoChatbubbleOutline,
  IoInformationCircleOutline,
  IoPersonCircleOutline,
  IoPersonOutline,
  IoSettingsOutline,
  IoSparklesOutline,
  IoSunnyOutline,
} from "react-icons/io5";
import { API_BASE_URL } from "@/utils/apiBase";
import { avatarDisplayUrl } from "@/utils/avatar";
import { useI18n } from "@/content/i18n/LocaleContext";
import { useUser } from "@/content/profile/UserContext";

const HOME_SCROLL_TOP_KEY = "supernova-home-scroll-top";

function uniqueNodes(items = []) {
  const seen = new Set();
  return items.filter((item) => {
    const key = item?.name || item?.label;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export default function SupernovaMenu({ open, onClose }) {
  const router = useRouter();
  const { userData, defaultAvatar, isAuthenticated, signOut } = useUser();
  const { localeLabel, preference, setPreference, supportedLocales, t } = useI18n();
  const backdropPressRef = useRef(false);

  const drawer = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const root = drawer.current;
    root.querySelector("button")?.focus({ preventScroll: true });
    const handleKeyDown = (event) => {
      if (event.key === "Escape") close.current?.();
      if (event.key !== "Tab") return;
      const controls = root.querySelectorAll("button:not(:disabled),a[href]");
      const first = controls[0], last = controls[controls.length - 1];
      if (!root.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = overflow;
      if (!document.activeElement || document.activeElement === document.body || root.contains(document.activeElement)) {
        previous?.focus?.({ preventScroll: true });
      }
    };
  }, [open]);
  const [theme, setTheme] = useState("light");
  const [languageOpen, setLanguageOpen] = useState(false);
  const avatar = isAuthenticated ? avatarDisplayUrl(userData?.avatar, defaultAvatar) : defaultAvatar;

  const { data, isLoading } = useQuery({
    queryKey: ["supernova-menu", userData?.name],
    enabled: open,
    queryFn: async () => {
      const params = userData?.name ? `?username=${encodeURIComponent(userData.name)}` : "";
      const response = await fetch(`${API_BASE_URL}/supernova-menu${params}`);
      if (!response.ok) throw new Error("Failed to load SuperNova menu");
      return response.json();
    },
    staleTime: 30_000,
  });

  const orgs = useMemo(() => uniqueNodes(data?.orgs || []).slice(0, 3), [data]);
  const agents = useMemo(() => uniqueNodes(data?.agents || []).slice(0, 3), [data]);
  const metrics = data?.status?.metrics || {};
  const network = data?.network || {};

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    setTheme(localStorage.getItem("supernova-theme") || "light");
    setLanguageOpen(false);
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const go = (path, event) => {
    onClose?.();
    visit(router, path, event);
  };

  const goHome = () => {
    if (leaveCreatorDomain()) return;
    onClose?.();
    window.dispatchEvent(new Event("supernova:show-header"));
    if (window.location.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    sessionStorage.setItem(HOME_SCROLL_TOP_KEY, "1");
    router.push("/");
  };

  const openAccount = (mode = "login") => {
    onClose?.();
    window.dispatchEvent(new CustomEvent("supernova:open-account", { detail: { mode } }));
  };

  const goOwnProfile = () => {
    if (!isAuthenticated) {
      openAccount("login");
      return;
    }
    const username = userData?.name?.trim();
    go(username ? `/users/${encodeURIComponent(username)}` : "/profile");
  };

  const applyTheme = (nextTheme) => {
    setTheme(nextTheme);
    localStorage.setItem("supernova-theme", nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  };

  const handleSignOut = async () => {
    onClose?.();
    try {
      await signOut();
    } catch (error) {
      console.warn("SuperNova menu sign out cleared local state but provider sign-out reported an error.", error);
    }
  };

  const languageOptions = [
    {
      key: "auto",
      label: t("language.autoWithLocale", { locale: localeLabel }),
    },
    ...supportedLocales.map((item) => ({
      key: item.code,
      label: item.nativeLabel || item.label,
    })),
  ];
  const selectedLanguageLabel =
    languageOptions.find((item) => item.key === preference)?.label || t("language.autoWithLocale", { locale: localeLabel });

  return createPortal(
    <div
      className="supernova-menu-backdrop fixed inset-0 z-[2147483600] bg-black/60 backdrop-blur-[10px]"
      onPointerDown={(event) => {
        backdropPressRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && backdropPressRef.current) onClose?.();
      }}
    >
      <aside
        ref={drawer}
        role="dialog"
        aria-modal="true"
        aria-label={t("common.menu")}
        className="supernova-menu-drawer h-full w-[min(86vw,23rem)] overflow-y-auto bg-[#0b1015] text-[var(--text-black)] shadow-[18px_0_48px_rgba(0,0,0,0.55)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 pb-3 pt-[max(1rem,env(safe-area-inset-top,0px))]">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={avatar}
              alt=""
              onError={(event) => {
                event.currentTarget.src = defaultAvatar;
              }}
              className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-white/10"
            />
            <h2 className="truncate text-[1.03rem] font-black">
              {isAuthenticated ? userData?.name : "SuperNova 2177"}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t("common.closeMenu")}
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[var(--text-gray-light)] transition-colors hover:bg-white/[0.12] hover:text-[var(--text-black)] active:scale-95"
          >
            <IoClose />
          </button>
        </div>

        <nav className="sn-menu-nav mx-3 mb-3" aria-label={t("common.menu")}>
          {[
            { key: "home", icon: IoHomeOutline, action: goHome },
            { key: "discover", icon: IoCompassOutline, path: "/proposals" },
            ...destinations,
            { key: "messages", icon: IoChatbubbleOutline, action: () => isAuthenticated ? go("/messages") : openAccount() },
            { key: "savedPosts", icon: IoBookmarkOutline, path: "/bookmarks" },
          ].map(({ key, icon: Icon, action, path }) => (
            <button key={key} type="button" onClick={action || (event => go(path, event))}
              className="supernova-menu-row" aria-current={activeRoute(window.location.pathname) === key ? "page" : undefined}>
              <span className="supernova-menu-row-icon"><Icon /></span>
              {t("nav." + key)}
            </button>
          ))}
        </nav>

        <section className="supernova-menu-section mx-3 mb-4 rounded-[1rem] px-3 py-3">
          <p className="px-1 text-[0.68rem] font-black uppercase tracking-[0.16em] text-[var(--pink)]">{t("account.account")}</p>
          <div className="mt-2 grid gap-1">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={goOwnProfile}
                  className="supernova-menu-row"
                >
                  <span className="supernova-menu-row-icon"><IoPersonOutline /></span>
                  <span className="min-w-0 flex-1 truncate">{t("account.viewProfile")}</span>
                  <IoChevronForward className="text-[var(--text-gray-light)]" />
                </button>
                <button
                  type="button"
                  onClick={() => go("/profile")}
                  className="supernova-menu-row"
                >
                  <span className="supernova-menu-row-icon"><IoSettingsOutline /></span>
                  <span className="min-w-0 flex-1 truncate">{t("account.profileSettings")}</span>
                  <IoChevronForward className="text-[var(--text-gray-light)]" />
                </button>
                <button type="button" onClick={() => go(myShop.path)} className="supernova-menu-row">
                  <span className="supernova-menu-row-icon"><myShop.icon /></span>
                  <span className="min-w-0 flex-1 truncate">{t("nav.myShop")}</span>
                  <IoChevronForward className="text-[var(--text-gray-light)]" />
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="supernova-menu-row"
                >
                  <span className="supernova-menu-row-icon"><IoLogOutOutline /></span>
                  <span className="min-w-0 flex-1 truncate">{t("account.signOut")}</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => openAccount("login")} className="supernova-menu-row">
                  <span className="supernova-menu-row-icon"><IoLogInOutline /></span>
                  <span className="min-w-0 flex-1 truncate">{t("account.signIn")}</span>
                </button>
                <button type="button" onClick={() => openAccount("create")} className="supernova-menu-row">
                  <span className="supernova-menu-row-icon"><IoPersonOutline /></span>
                  <span className="min-w-0 flex-1 truncate">{t("account.createAccount")}</span>
                </button>
              </>
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { key: "light", label: t("theme.light"), icon: IoSunnyOutline },
              { key: "dark", label: t("theme.dark"), icon: IoMoonOutline },
            ].map((item) => {
              const Icon = item.icon;
              const active = theme === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => applyTheme(item.key)}
                  className={`supernova-menu-theme-button ${active ? "active" : ""}`}
                  aria-pressed={active}
                >
                  <Icon />
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="supernova-menu-section mx-3 mb-4 rounded-[1rem] px-3 py-3">
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => setLanguageOpen((value) => !value)}
              className="supernova-menu-row"
              aria-expanded={languageOpen}
            >
              <span className="supernova-menu-row-icon"><IoLanguageOutline /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{t("language.language")}</span>
                <span className="mt-0.5 block truncate text-[0.72rem] font-semibold text-[var(--text-gray-light)]">
                  {selectedLanguageLabel}
                </span>
              </span>
              <IoChevronForward
                className={`shrink-0 text-[var(--text-gray-light)] transition-transform ${languageOpen ? "rotate-90" : ""}`}
              />
            </button>

            {languageOpen && (
              <div className="supernova-language-options grid gap-1 rounded-[0.95rem] p-1">
                {languageOptions.map((item) => {
                  const active = preference === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setPreference(item.key)}
                      className={`supernova-language-option ${active ? "active" : ""}`}
                      aria-pressed={active}
                    >
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {active && <span className="h-2 w-2 rounded-full bg-[var(--pink)] shadow-[var(--shadow-pink)]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <div className="px-3 pb-4">
          <button className="supernova-menu-row" type="button" onClick={() => go("/about")}>
            <span className="supernova-menu-row-icon"><IoInformationCircleOutline /></span>About SuperNova
          </button>
          <button className="supernova-menu-row" type="button" onClick={() => go("/for-ai")}>
            <span className="supernova-menu-row-icon"><IoSparklesOutline /></span>{t("nav.forAiReaders")}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 px-5 pb-5">
          <div className="rounded-[0.9rem] bg-white/[0.045] px-3 py-3">
            <p className="text-[0.68rem] uppercase tracking-[0.16em] text-[var(--text-gray-light)]">{t("common.network")}</p>
            <p className="mt-1 text-[1.1rem] font-black">{network.node_count ?? metrics.total_vibenodes ?? 0}</p>
          </div>
          <div className="rounded-[0.9rem] bg-white/[0.045] px-3 py-3">
            <p className="text-[0.68rem] uppercase tracking-[0.16em] text-[var(--text-gray-light)]">{t("common.resonance")}</p>
            <p className="mt-1 text-[1.1rem] font-black">{metrics.community_wellspring ?? 0}</p>
          </div>
        </div>

        {(isLoading || orgs.length > 0) && <section className="px-5 py-4">
          <p className="mb-3 text-[0.72rem] uppercase tracking-[0.18em] text-[var(--pink)]">Related ORGs</p>
          <div className="space-y-2">
            {isLoading ? (
              <div className="load h-16 rounded-[0.9rem]" />
            ) : (
              orgs.map((org) => (
                <button
                  key={org.name}
                  type="button"
                  onClick={() => go("/proposals?filter=company")}
                  className="flex w-full items-center gap-3 rounded-[0.9rem] bg-white/[0.035] p-3 text-left"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--blue)] text-white">
                    <IoBriefcaseOutline />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.88rem] font-semibold">{org.name}</span>
                    <span className="text-[0.72rem] text-[var(--text-gray-light)]">{org.posts || 0} protocol posts</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </section>}

        {(isLoading || agents.length > 0) && <section className="px-5 py-4">
          <p className="mb-3 text-[0.72rem] uppercase tracking-[0.18em] text-[var(--pink)]">Callable Agents</p>
          <div className="space-y-2">
            {isLoading ? (
              <div className="load h-16 rounded-[0.9rem]" />
            ) : (
              agents.map((agent) => (
                <button
                  key={agent.name}
                  type="button"
                  onClick={() => go("/proposals?filter=ai")}
                  className="flex w-full items-center gap-3 rounded-[0.9rem] bg-white/[0.035] p-3 text-left"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8b6dff] text-white">
                    <IoSparklesOutline />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.88rem] font-semibold">{agent.name}</span>
                    <span className="text-[0.72rem] text-[var(--text-gray-light)]">Ready for feed analysis</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </section>}

        {!!data?.capabilities?.length && <section className="px-5 pb-8 pt-4">
          <p className="mb-3 text-[0.72rem] uppercase tracking-[0.18em] text-[var(--pink)]">Protocol</p>
          <div className="space-y-2">
            {(data?.capabilities || []).map((capability) => (
              <div key={capability.key} className="flex items-center gap-3 rounded-[0.9rem] bg-white/[0.03] px-3 py-2.5">
                <IoPersonCircleOutline className={capability.available ? "text-[var(--pink)]" : "text-[var(--text-gray-light)]"} />
                <span className="min-w-0 flex-1 truncate text-[0.82rem]">{capability.label}</span>
                <span className={`h-2 w-2 rounded-full ${capability.available ? "bg-[var(--pink)] shadow-[var(--shadow-pink)]" : "bg-white/20"}`} />
              </div>
            ))}
          </div>
        </section>}
      </aside>
    </div>,
    document.body
  );
}
