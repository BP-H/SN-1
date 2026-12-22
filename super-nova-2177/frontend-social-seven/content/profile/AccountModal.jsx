"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { createPortal } from "react-dom";
import { FaBriefcase, FaGithub, FaUser } from "react-icons/fa";
import { FaFacebookF, FaGoogle } from "react-icons/fa6";
import {
  IoClose,
  IoEyeOffOutline,
  IoEyeOutline,
  IoMailOutline,
  IoShieldCheckmarkOutline,
} from "react-icons/io5";
import { useUser } from "./UserContext";
import { onCreatorDomain, mainOrigin, segment } from "@/utils/profileAddresses.mjs";
import { avatarDisplayUrl } from "@/utils/avatar";
import { formatBackendAuthErrorMessage } from "@/utils/authSession";
import { useI18n } from "@/content/i18n/LocaleContext";
import { speciesAccentBgClass, speciesAvatarStyle } from "@/utils/species";

const SPECIES = [
  { key: "human", labelKey: "account.human", icon: <FaUser /> },
  { key: "company", labelKey: "account.org", icon: <FaBriefcase /> },
];

const PROVIDERS = [
  { key: "google", label: "Google", icon: <FaGoogle />, color: "#DB4437", visible: true },
  { key: "facebook", label: "Facebook", icon: <FaFacebookF />, color: "#4267B2", visible: false },
  { key: "github", label: "GitHub", icon: <FaGithub />, color: "#d4d1e1", visible: false },
];

// Static species guardrail for backend release tests: AI remains a protocol species.

export default function AccountModal({ open, initialMode = "login", onClose = () => {} }) {
  const { t } = useI18n();
  const {
    authConfigured,
    defaultAvatar,
    isAuthenticated,
    loginWithProvider,
    loginWithPassword,
    registerWithPassword,
    requestPasswordReset,
  } = useUser();
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState(initialMode === "login" ? "login" : "create");
  const creator = useParams()?.username;
  const [connect, setConnect] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [species, setSpecies] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const usernameInputRef = useRef(null);
  const backdropPressRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  /* Start typing immediately: focus the first field when the panel opens. */
  useEffect(() => {
    if (open) usernameInputRef.current?.focus?.();
  }, [open]);

  /* Escape closes the panel. */
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode === "login" ? "login" : "create");
    setConnect(false);
    setError("");
    setNotice("");
  }, [initialMode, open]);

  useEffect(() => {
    if (isAuthenticated && open) onClose();
  }, [isAuthenticated, onClose, open]);

  if (!mounted || !open) return null;
  if (onCreatorDomain()) {
    const destination = creator ? "/users/" + creator : "/";
    return createPortal(
      <div className="fixed inset-0 z-[2147483000] grid place-items-center bg-black/65 p-5">
        <div className="profile-auth-card max-w-sm rounded-2xl p-6" role="dialog" aria-label="Continue on SuperNova">
          <p className="font-bold">This is a public profile.</p>
          <p className="my-3 text-sm">Sign in or create your account on SuperNova to interact.</p>
          <a className="font-bold text-[var(--pink)]" href={mainOrigin + destination + "?account=" + mode}>
            Continue on SuperNova ↗
          </a>
          <button className="ml-4 text-sm" type="button" onClick={onClose}>Cancel</button>
        </div>
      </div>, document.body
    );
  }
  const avatarStyle = speciesAvatarStyle(species || "human");
  const alternateMode = mode === "create" ? "login" : "create";
  const switchPrompt = mode === "create" ? t("account.alreadyHaveAccount") : "Don't have an account?";
  const switchLabel = mode === "create" ? t("account.signIn") : t("account.createAccount");

  const submit = async (event) => {
    event.preventDefault();
    const nextUsername = username.trim();
    const nextEmail = email.trim();
    const nextPassword = password;
    if (mode === "reset") {
      if (!nextUsername) {
        setError("Enter your email or username.");
        return;
      }
      setBusy("reset");
      setError("");
      setNotice("");
      try {
        const payload = await requestPasswordReset({ identifier: nextUsername });
        if (payload?.email_configured) {
          setNotice("If that account exists, reset instructions will be sent to its email.");
        } else {
          setError("Password reset email is not configured yet. Ask the site owner to add SMTP reset settings.");
        }
      } catch (err) {
        setError(formatBackendAuthErrorMessage(err, "Unable to request password reset."));
      } finally {
        setBusy("");
      }
      return;
    }

    if (!nextUsername) {
      setError(t("account.chooseUsername"));
      return;
    }
    if (mode === "create" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      setError(t("account.enterValidEmail"));
      return;
    }
    if (!nextPassword || (mode === "create" && nextPassword.length < 6)) {
      setError(mode === "create" ? t("account.passwordTooShort") : t("account.enterPassword"));
      return;
    }
    if (mode === "create" && !species) {
      setError(t("account.chooseHumanOrOrg"));
      return;
    }

    setBusy(mode);
    setError("");
    setNotice("");
    try {
      if (mode === "create") {
        await registerWithPassword({
          username: nextUsername,
          email: nextEmail,
          password: nextPassword,
          species,
        });
        if (connect && segment(nextUsername)) {
          window.location.assign("/users/" + segment(nextUsername) + "?connect=domain#profile-addresses");
        }
      } else {
        await loginWithPassword({ username: nextUsername, password: nextPassword });
      }
      setPassword("");
      onClose();
    } catch (err) {
      setError(formatBackendAuthErrorMessage(err, t("account.accountActionFailed")));
    } finally {
      setBusy("");
    }
  };

  const providerLogin = async (provider) => {
    setBusy(provider);
    setError("");
    try {
      await loginWithProvider(provider);
    } catch (err) {
      setError(formatBackendAuthErrorMessage(err, t("account.unableProviderLogin", { provider })));
      setBusy("");
    }
  };

  return createPortal(
    <div
      className="profile-auth-portal fixed inset-0 z-[2147483000] flex items-center justify-center bg-black/65 px-4 py-[max(1.25rem,env(safe-area-inset-top,0px))] backdrop-blur-sm"
      onPointerDown={(event) => {
        backdropPressRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        /* Close only when the press started AND ended on the backdrop, so
           drag-selecting text in a field never throws away typed input. */
        if (event.target === event.currentTarget && backdropPressRef.current) onClose();
      }}
    >
      <form
        onSubmit={submit}
        className="profile-auth-card hide-scrollbar w-full max-w-[24rem] overflow-y-auto rounded-[1.35rem] p-4 shadow-[0_18px_60px_rgba(0,0,0,0.48)]"
        style={{ maxHeight: "calc(100dvh - 2.5rem)" }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img src={defaultAvatar} alt="" className="h-12 w-12 shrink-0 rounded-full border object-cover" style={avatarStyle} />
            <div className="min-w-0">
              <p className="truncate text-[1rem] font-black">{t("account.supernovaAccount")}</p>
              <p className="auth-muted mt-0.5 text-[0.7rem]">
                {mode === "create"
                  ? t("account.chooseUsernameAndPrincipal")
                  : mode === "reset"
                    ? "Get a secure reset link by email."
                    : t("account.signInToSync")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="auth-icon-button flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            aria-label={t("account.closeAccountPanel")}
          >
            <IoClose />
          </button>
        </div>
        <p className="auth-muted mb-3 rounded-[1rem] px-3 py-2 text-[0.72rem] leading-5">
          {mode === "reset"
            ? "Enter the email or username for your account. If reset email delivery is enabled, SuperNova will send a reset link."
            : "SuperNova is nonprofit public-interest infrastructure for contribution records. Create your profile, then review, vote, discuss, ratify, and collaborate. No tokens, equity, payouts, compensation promises, or financial reward guarantees."}
        </p>

        {mode !== "reset" && (
          <div className="grid gap-2">
            {PROVIDERS.filter((provider) => provider.visible).map((provider) => (
              <button
                key={provider.key}
                type="button"
                onClick={() => providerLogin(provider.key)}
                disabled={Boolean(busy) || !authConfigured}
                className="auth-provider-button flex h-11 items-center justify-center gap-2 rounded-full px-4 text-[0.82rem] font-bold disabled:opacity-45"
                title={authConfigured ? t("account.continueWith", { provider: provider.label }) : t("account.providerDisabledTitle")}
              >
                <span className="text-[1rem]" style={{ color: provider.color }}>{provider.icon}</span>
                {t("account.continueWith", { provider: provider.label })}
              </button>
            ))}
          </div>
        )}

        <div className="auth-divider my-3 flex items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.18em]">
          <span className="h-px flex-1" />
          <span>{mode === "reset" ? "Reset" : t("account.account")}</span>
          <span className="h-px flex-1" />
        </div>

        <div className="grid gap-2">
          <input
            ref={usernameInputRef}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="auth-input h-11 rounded-[0.95rem] px-3 text-[0.86rem] outline-none"
            placeholder={mode === "reset" ? "Email or username" : t("account.username")}
            autoComplete="username"
          />
          {mode === "create" && (
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="auth-input h-11 rounded-[0.95rem] px-3 text-[0.86rem] outline-none"
              placeholder={t("account.email")}
              type="email"
              autoComplete="email"
            />
          )}
          {mode !== "reset" && (
            <div className="relative">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="auth-input h-11 w-full rounded-[0.95rem] py-0 pl-3 pr-11 text-[0.86rem] outline-none"
                placeholder={t("account.password")}
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "create" ? "new-password" : "current-password"}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="auth-icon-button absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[0.95rem]"
              >
                {showPassword ? <IoEyeOffOutline /> : <IoEyeOutline />}
              </button>
            </div>
          )}
        </div>

        {mode === "login" && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setMode("reset");
              setPassword("");
            }}
            className="mt-2 text-[0.72rem] font-bold text-[var(--pink)]"
            disabled={Boolean(busy)}
          >
            Forgot password?
          </button>
        )}

        {mode === "create" && (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {SPECIES.map((item) => {
                const selected = species === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSpecies(item.key)}
                    className={`flex h-10 items-center justify-center gap-1.5 rounded-full text-[0.72rem] font-semibold ${
                      selected ? `${speciesAccentBgClass(item.key)} text-white` : "auth-pill-inactive"
                    }`}
                  >
                    {item.icon}
                    {t(item.labelKey)}
                  </button>
                );
              })}
            </div>
            <p className="auth-muted mt-2 rounded-[0.85rem] px-3 py-2 text-[0.7rem] leading-5">
              {t("account.speciesAiNote")}
            </p>
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-[0.79rem] font-semibold">
              <input type="checkbox" className="h-4 w-4 accent-[var(--pink)]"
                checked={connect} onChange={(event) => setConnect(event.target.checked)} />
              Connect my own domain after signup
            </label>
          </>
        )}

        {error && <p className="auth-error mt-3 rounded-[0.85rem] px-3 py-2 text-[0.76rem]">{error}</p>}
        {notice && <p className="auth-muted mt-3 rounded-[0.85rem] px-3 py-2 text-[0.76rem]">{notice}</p>}

        <button
          type="submit"
          disabled={Boolean(busy)}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--pink)] text-[0.82rem] font-black text-white shadow-[var(--shadow-pink)] disabled:opacity-55"
        >
          {mode === "create" || mode === "reset" ? <IoMailOutline /> : <IoShieldCheckmarkOutline />}
          {busy === mode
            ? t("account.working")
            : mode === "create"
              ? t("account.createAccount")
              : mode === "reset"
                ? "Send reset link"
                : t("account.signIn")}
        </button>
        <p className="auth-muted mt-3 text-center text-[0.72rem] font-semibold">
          {mode === "reset" ? "Remembered your password?" : switchPrompt}{" "}
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setMode(mode === "reset" ? "login" : alternateMode);
            }}
            className="font-black text-[var(--pink)]"
            disabled={Boolean(busy)}
          >
            {mode === "reset" ? t("account.signIn") : switchLabel}
          </button>
        </p>
        {mode !== "reset" && !authConfigured && (
          <p className="auth-muted mt-2 text-center text-[0.66rem] leading-4">
            {t("account.providerEnvNote")}
          </p>
        )}
      </form>
    </div>,
    document.body
  );
}

export function ProfileSetupModal({ open }) {
  const { t } = useI18n();
  const {
    defaultAvatar,
    userData,
    syncSocialProfile,
    signOut,
  } = useUser();
  const [mounted, setMounted] = useState(false);
  const [username, setUsername] = useState("");
  const [species, setSpecies] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const fallbackName = (userData?.email || "").split("@")[0] || userData?.name || "";
    setUsername((current) => current || fallbackName.replace(/[^\w.-]+/g, "").slice(0, 40));
    setSpecies((current) => current || "");
    setError("");
  }, [open, userData?.email, userData?.name]);

  if (!mounted || !open) return null;
  const avatarStyle = speciesAvatarStyle(species || userData?.species || "human");

  const submit = async (event) => {
    event.preventDefault();
    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setError(t("account.chooseUsername"));
      return;
    }
    if (!species) {
      setError(t("account.chooseHumanOrOrg"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await syncSocialProfile({
        username: cleanUsername,
        species,
        avatar: userData?.avatar || "",
      });
    } catch (err) {
      setError(formatBackendAuthErrorMessage(err, t("account.finishSetupFailed")));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="profile-auth-portal fixed inset-0 z-[2147483000] flex items-center justify-center bg-black/65 px-4 py-[max(1.25rem,env(safe-area-inset-top,0px))] backdrop-blur-sm">
      <form
        onSubmit={submit}
        className="profile-auth-card hide-scrollbar w-full max-w-[24rem] overflow-y-auto rounded-[1.35rem] p-4 shadow-[0_18px_60px_rgba(0,0,0,0.48)]"
        style={{ maxHeight: "calc(100dvh - 2.5rem)" }}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={userData?.avatar ? avatarDisplayUrl(userData.avatar, defaultAvatar) : defaultAvatar}
              alt=""
              className="h-12 w-12 shrink-0 rounded-full border object-cover"
              style={avatarStyle}
            />
            <div className="min-w-0">
              <p className="truncate text-[1rem] font-black">{t("account.chooseIdentity")}</p>
              <p className="auth-muted mt-0.5 text-[0.7rem]">{t("account.choosePrincipal")}</p>
            </div>
          </div>
        </div>

        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          className="auth-input h-11 w-full rounded-[0.95rem] px-3 text-[0.86rem] outline-none"
          placeholder={t("account.username")}
          autoComplete="username"
        />

        <div className="mt-3 grid grid-cols-2 gap-2">
          {SPECIES.map((item) => {
            const selected = species === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSpecies(item.key)}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-full text-[0.72rem] font-semibold ${
                  selected ? `${speciesAccentBgClass(item.key)} text-white` : "auth-pill-inactive"
                }`}
              >
                {item.icon}
                {t(item.labelKey)}
              </button>
            );
          })}
        </div>
        <p className="auth-muted mt-2 rounded-[0.85rem] px-3 py-2 text-[0.7rem] leading-5">
          {t("account.socialAiNote")}
        </p>

        {error && <p className="auth-error mt-3 rounded-[0.85rem] px-3 py-2 text-[0.76rem]">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--pink)] text-[0.82rem] font-black text-white shadow-[var(--shadow-pink)] disabled:opacity-55"
        >
          <IoShieldCheckmarkOutline />
          {busy ? t("account.saving") : t("account.continue")}
        </button>
        <button
          type="button"
          onClick={signOut}
          className="auth-muted mt-3 w-full text-center text-[0.72rem] font-semibold"
        >
          {t("account.signOutInstead")}
        </button>
      </form>
    </div>,
    document.body
  );
}
