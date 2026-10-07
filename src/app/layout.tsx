import type { Metadata } from "next";
import TopNav from "@/components/navigation/topNav";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "University Schedule Management System",
    template: "%s | University Schedule Management System",
  },
  description: "Centralized GUC academic advising and schedule management portal.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans bg-canvas text-body">
        <TopNav />
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
