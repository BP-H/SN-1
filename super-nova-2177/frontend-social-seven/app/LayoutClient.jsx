"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";
import { CreatorTools } from "@/content/header/Destinations";
import HeaderWrapper from "@/content/header/HeaderWrapper";
import { ActiveBEProvider } from "@/content/ActiveBEContext";
import { LocaleProvider } from "@/content/i18n/LocaleContext";
import { UserProvider } from "@/content/profile/UserContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, createContext, useCallback, useRef, useState } from "react";

export const SearchInputContext = createContext({
  inputRef: { current: null },
  focusSearchInput: () => {},
});

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export default function LayoutClient({ children }) {
  const path = usePathname() || "";
  // Keep streamed route content in its own boundary. The surrounding
  // navigation and workspace can hydrate before the route is available.
  const page = <Suspense fallback={<div role="status" className="sn-page-loading">Loading…</div>}>{children}</Suspense>;
  // The receipt URL is private. Keep it free of analytics and global activity requests.
  if (path.startsWith("/shop/receipt/")) return <main id="main-content">{page}</main>;
  const settings = ["/profile", "/settings/shop", "/settings/ai-delegates"].includes(path);
  const wide = settings || /^\/(?:shop|shops|pieces)(?:\/|$)/.test(path);
  return (
    <>
      <SocialLayout wide={wide}>
        {settings ? <div className="sn-workspace"><CreatorTools />{page}</div> : page}
      </SocialLayout>
      <Analytics />
    </>
  );
}

function SocialLayout({ children, wide }) {
  const [queryClient] = useState(() => createQueryClient());
  const inputRef = useRef(null);
  const focusSearchInput = useCallback(() => {
    if (inputRef.current) inputRef.current.focus();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <SearchInputContext.Provider value={{ inputRef, focusSearchInput }}>
          <UserProvider>
            <ActiveBEProvider>
              <HeaderWrapper wide={wide} />
              <main id="main-content" className={wide ? "app-shell sn-wide" : "app-shell w-full"}>{children}</main>
            </ActiveBEProvider>
          </UserProvider>
        </SearchInputContext.Provider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
