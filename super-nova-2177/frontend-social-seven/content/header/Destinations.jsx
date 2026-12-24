"use client";

import { rememberMapEntry } from "@/content/universe/passage.mjs";
import { normalizeSpeciesKey, speciesAccentColor } from "@/utils/species";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IoBagHandleOutline, IoPlanetOutline, IoSparklesOutline, IoSettingsOutline, IoStorefrontOutline } from "react-icons/io5";
import { useI18n } from "@/content/i18n/LocaleContext";
import { creatorLink, onCreatorDomain } from "@/utils/profileAddresses.mjs";

export const destinations = [
  { key: "genesis", path: "/settings/ai-delegates", icon: IoSparklesOutline },
  { key: "worlds", path: "/universe", icon: IoPlanetOutline },
  { key: "shop", path: "/shop", icon: IoBagHandleOutline },
];
export const myShop = { key: "myShop", path: "/settings/shop", icon: IoStorefrontOutline };

export function activeRoute(path) {
  if (path === "/") return onCreatorDomain() ? "profile" : "home";
  if (/^\/(?:@|%40|id\/|users\/|profile(?:\/|$))/.test(path)) return "profile";
  if (/^\/(?:shop|shops|pieces)(?:\/|$)/.test(path)) return "shop";
  if (path.startsWith("/proposals")) return "discover";
  if (path === "/bookmarks") return "savedPosts";
  if (path.startsWith("/messages")) return "messages";
  return [...destinations, myShop].find(item => path === item.path)?.key;
}

export function visit(router, path, event) {
  if (path === "/universe" && event) rememberMapEntry(event);
  if (onCreatorDomain() && path !== "/universe" && !path.startsWith("/proposals")) {
    window.location.assign(creatorLink(null, path));
    return;
  }
  router.push(path);
}

export function AccountType({ species }) {
  const { t } = useI18n();
  const key = normalizeSpeciesKey(species);
  const name = key === "ai" ? "AI" : t(key === "company" ? "account.org" : "account.human");
  return <span className="sn-account-type" style={{ "--type-color": speciesAccentColor(key) }}>{name}</span>;
}

export function FeedShortcuts() {
  const { t } = useI18n();
  return (
    <nav className="sn-shortcuts" aria-label={t("common.menu")}>
      {destinations.filter(item => item.key !== "shop").map(({ key, icon: Icon, path }) => (
        <Link key={key} href={path} prefetch={false} onClick={key === "worlds" ? rememberMapEntry : undefined}>
          <Icon aria-hidden="true" />{t("nav." + key)}
        </Link>
      ))}
    </nav>
  );
}

export function CreatorTools() {
  const { t } = useI18n();
  const here = usePathname();
  const links = [{ key: "profile", path: "/profile", icon: IoSettingsOutline }, destinations[0], myShop];
  return (
    <nav className="sn-shortcuts sn-creator-tools" aria-label={t("account.account")}>
      {links.map(({ key, path, icon: Icon }) => (
        <Link key={key} href={path} prefetch={false} aria-current={here === path ? "page" : undefined}>
          <Icon aria-hidden="true" />{t("nav." + key)}
        </Link>
      ))}
    </nav>
  );
}
