import type { Metadata } from "next";
import { Big_Shoulders, Geologica, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// All three fonts include the ₦ sign (many fonts don't), so amounts never fall back to another font
const display = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin", "latin-ext"],
  weight: "800",
  adjustFontFallback: false, // Next.js has no fallback measurements for this font; skip that step
});
const sans = Geologica({ variable: "--font-geologica", subsets: ["latin", "latin-ext"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin", "latin-ext"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "CashWrapped",
  description: "Your year in money, from your bank statements.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below may add "dark" before React loads
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}>
      <head>
        {/* Before the page paints: dark only if they chose it (light is the default). No flash of the wrong theme. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `if (localStorage.theme === "dark") document.documentElement.classList.add("dark")`,
          }}
        />
      </head>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
