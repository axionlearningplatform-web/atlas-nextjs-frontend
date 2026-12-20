import { IBM_Plex_Mono, Inter, Outfit } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/authProvider";
import { ThemeProvider } from "@/components/themeProvider";
import BaseLayout from "@/components/layout/BaseLayout";
import { Suspense } from "react";

// One sans-serif for everything you read and click, a mono kept for codes, and Outfit for the wordmark.

const sans = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Only for the "Atlas" wordmark next to the logo.
const brand = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["300"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata = {
  title: "Atlas",
  description: "Syllabus-mapped practice, careful marking and a clear record of what you know.",
};

export default function RootLayout({ children }) {
  return (
    <html
      suppressHydrationWarning
      lang="en"
      className={`${sans.variable} ${brand.variable} ${mono.variable} dark h-full antialiased`}
    >
      <head>
      </head>
      <body className="min-h-screen bg-[#1B1A16] font-sans text-[#ECE8DF] antialiased">
        <Suspense fallback={<div className="min-h-screen bg-[#1B1A16]" />}>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <AuthProvider>
            <BaseLayout>
              {children}
            </BaseLayout>
          </AuthProvider>
        </ThemeProvider>
        </Suspense>
      </body>
    </html>
  );
}
