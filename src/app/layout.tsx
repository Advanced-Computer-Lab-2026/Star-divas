import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import TopNav from "@/components/navigation/topNav";
import ScrollToTop from "@/components/navigation/scrollToTop";
import "./globals.css";

// Body/UI font and title font from docs/DESIGN-TEMPLATE.md; self-hosted by next/font at build time.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "University Schedule Management System",
    template: "%s | University Schedule Management System",
  },
  description: "Centralized GUC academic advising and schedule management portal.",
  openGraph: {
    title: "GUC Advising",
    description: "Academic advising, course schedules and student requests in one place.",
    type: "website",
  },
};

// Every page belongs to a signed-in user, so none is prerendered or stored by
// the browser: pressing Back after signing out asks the server again and the
// guard in src/proxy.ts answers with the login page.
export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans bg-page-canvas text-body">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <ScrollToTop />
        <TopNav />
        <div className="min-w-0 flex-1">{children}</div>
      </body>
    </html>
  );
}
