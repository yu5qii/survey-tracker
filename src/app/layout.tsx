import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SurveyOps · Insurance & Vehicle Survey Report Tracker",
  description:
    "Enterprise motor insurance survey management, SLA/TAT analytics, calendar scheduling, and audit-compliant reporting.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#F8FAFC] text-[#0F172A] flex flex-col">
        {children}
      </body>
    </html>
  );
}
