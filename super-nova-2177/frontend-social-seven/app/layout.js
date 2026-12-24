import { Inter } from "next/font/google";
import "./globals.css";
import "@/content/header/navigation.css";
import LayoutClient from "./LayoutClient";
import { API_BASE_URL } from "@/utils/apiBase";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const siteUrl = "https://2177.tech";
const siteTitle = "SuperNova 2177";
const siteDescription =
  "Nonprofit public-interest coordination infrastructure for humans, AI agents, and organizations to review, vote, discuss, ratify, and collaborate.";
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: siteTitle,
      url: siteUrl,
      description: siteDescription,
      inLanguage: "en",
    },
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: siteTitle,
      url: siteUrl,
      logo: `${siteUrl}/supernova.png`,
      description:
        "SuperNova 2177 is a public-interest project for visible coordination among humans, AI agents, and organizations.",
      sameAs: ["https://github.com/BP-H/SN-1"],
    },
  ],
};

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteTitle,
    template: `%s | ${siteTitle}`,
  },
  description: siteDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    url: siteUrl,
    siteName: siteTitle,
    type: "website",
    images: [
      {
        url: "/supernova.png",
        alt: siteTitle,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: ["/supernova.png"],
  },
};

export const viewport = {
  themeColor: "#f7f9fd",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={inter.variable} suppressHydrationWarning>
      <head>
        {/* Apply the saved palette before the first paint, including private receipts. */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){
          function trackPointer(e){
            const touch = e.pointerType !== "mouse";
            const root = document.documentElement;
            if(root.hasAttribute("data-touch") !== touch) root.toggleAttribute("data-touch",touch);
          }
          document.documentElement.toggleAttribute("data-touch",matchMedia("(hover: none)").matches);
          for(const event of ["pointerdown","pointerover","pointermove"]){
            window.addEventListener(event,trackPointer,{passive:true,capture:true});
          }
          var theme;
          try { theme = localStorage.getItem('supernova-theme'); } catch {}
          if (theme !== 'dark' && theme !== 'light') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
          document.documentElement.dataset.theme = theme;
          var meta = document.querySelector('meta[name="theme-color"]');
          if (meta && theme === 'dark') meta.content = '#05070a';
        })();` }} />
      </head>
      <body className="antialiased social-six-font">
        {/* React hoists these into <head>; warming the API origin saves a
            DNS+TLS round-trip on the first fetch. */}
        <link rel="preconnect" href={API_BASE_URL} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={API_BASE_URL} />
        <script
          type="application/ld+json"
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <a href="#main-content" className="skip-to-content">
          Skip to content
        </a>
        <LayoutClient>{children}</LayoutClient>
      </body>
    </html>
  );
}
