"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Header from "@/content/header/Header";
import HeaderMobile from "@/content/header/HeaderMobile";
import DesktopNav from "@/content/header/DesktopNav";
import DesktopRightRail from "@/content/header/DesktopRightRail";
import Settings from "@/content/header/content/Settings";
import AccountModal, { ProfileSetupModal } from "@/content/profile/AccountModal";
import { useUser } from "@/content/profile/UserContext";

export default function HeaderWrapper({
  setErrorMsg,
  errorMsg,
  setNotify,
  showSettings,
  setShowSettings,
}) {
  const pathname = usePathname();
  const [authIntent, setAuthIntent] = useState(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const { authLoading, isAuthenticated, needsProfileSetup } = useUser();
  const universeMode = pathname?.startsWith("/universe");

  useEffect(() => {
    const openAccount = (event) => {
      const requestedMode = event?.detail?.mode === "create" ? "create" : "login";
      setAuthIntent({
        mode: requestedMode,
        nonce: Date.now(),
      });
      setErrorMsg([]);
      setShowSettings(false);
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
  }, [setErrorMsg, setShowSettings]);

  useEffect(() => {
    if (!showSettings || authLoading || isAuthenticated) return;
    setAuthIntent({ mode: "login", nonce: Date.now() });
    setShowSettings(false);
    setAccountModalOpen(true);
  }, [authLoading, isAuthenticated, setShowSettings, showSettings]);

  /* Escape closes the settings modal. */
  useEffect(() => {
    if (!showSettings) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setShowSettings(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showSettings, setShowSettings]);

  return (
    <>
      <Header
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        setNotify={setNotify}
        errorMsg={errorMsg}
        setErrorMsg={setErrorMsg}
      />
      <span id="createPost"></span>
      {showSettings && isAuthenticated && (
        <div
          className="profile-auth-portal profile-settings-portal fixed inset-0 z-[2147482900] flex items-center justify-center bg-black/65 px-4 py-[max(1.25rem,env(safe-area-inset-top,0px))] backdrop-blur-sm"
          onMouseDown={() => setShowSettings(false)}
        >
          <div
            className="profile-settings-modal-shell w-full max-w-[23rem]"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
          >
            <Settings
              authIntent={authIntent}
              setNotify={setNotify}
              errorMsg={errorMsg}
              setErrorMsg={setErrorMsg}
              onClose={() => setShowSettings(false)}
            />
          </div>
        </div>
      )}
      <HeaderMobile
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        setNotify={setNotify}
        errorMsg={errorMsg}
        setErrorMsg={setErrorMsg}
      />
      {!universeMode && <DesktopNav showSettings={showSettings} setShowSettings={setShowSettings} />}
      {!universeMode && <DesktopRightRail />}
      <AccountModal
        open={accountModalOpen && !isAuthenticated}
        initialMode={authIntent?.mode || "login"}
        onClose={() => setAccountModalOpen(false)}
      />
      <ProfileSetupModal open={needsProfileSetup} />
    </>
  );
}
