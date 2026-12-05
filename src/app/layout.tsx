import type { Metadata, Viewport } from "next";
import { Chakra_Petch, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { site } from "@/lib/site";
import { sheetBootScript } from "@/components/shell/sheet";
import "./globals.css";

const chakra = Chakra_Petch({ weight: ["600"], subsets: ["latin"], variable: "--ff-chakra", display: "swap" });
const plexSans = IBM_Plex_Sans({ weight: ["400", "500"], subsets: ["latin"], variable: "--ff-plex-sans", display: "swap" });
const plexMono = IBM_Plex_Mono({ weight: ["500"], subsets: ["latin"], variable: "--ff-plex-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${site.name}: ${site.tagline}`, template: `%s | ${site.name}` },
  description: site.description,
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${chakra.variable} ${plexSans.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        {/* Applies the saved sheet before first paint so the page never flashes the other ground. */}
        <script dangerouslySetInnerHTML={{ __html: sheetBootScript }} />
        {children}
      </body>
    </html>
  );
}
