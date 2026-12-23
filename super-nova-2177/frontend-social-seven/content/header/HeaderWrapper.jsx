"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Header from "@/content/header/Header";
import HeaderMobile from "@/content/header/HeaderMobile";
import DesktopNav from "@/content/header/DesktopNav";
import DesktopRightRail from "@/content/header/DesktopRightRail";
import AccountModal, { ProfileSetupModal } from "@/content/profile/AccountModal";
import { useUser } from "@/content/profile/UserContext";

export default function HeaderWrapper({ wide }) {
  const pathname = usePathname();
  const [authIntent, setAuthIntent] = useState(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const { isAuthenticated, needsProfileSetup } = useUser();
  const universeMode = pathname?.startsWith("/universe");

  useEffect(() => {
    const openAccount = (event) => {
      const requestedMode = event?.detail?.mode === "create" ? "create" : "login";
      setAuthIntent({
        mode: requestedMode,
        nonce: Date.now(),
      });
      setAccountModalOpen(true);
    };
    window.addEventListener("supernova:open-account", openAccount);
    const url = new URL(window.location.href);
    const intent = url.searchParams.get("account");
    if (url.pathname.startsWith("/users/") && ["login", "create"].includes(intent)) {
      url.searchParams.delete("account");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      openAccount({ detail: { mode: intent } });
    }
    return () => window.removeEventListener("supernova:open-account", openAccount);
  }, []);

  useEffect(() => {
    if (isAuthenticated) setAccountModalOpen(false);
  }, [isAuthenticated]);

  return (
    <>
      <Header />
      <span id="createPost"></span>
      <HeaderMobile />
      {!universeMode && <DesktopNav />}
      {!universeMode && !wide && <DesktopRightRail />}
      <AccountModal
        open={accountModalOpen && !isAuthenticated}
        initialMode={authIntent?.mode || "login"}
        onClose={() => setAccountModalOpen(false)}
      />
      <ProfileSetupModal open={needsProfileSetup} />
    </>
  );
}
