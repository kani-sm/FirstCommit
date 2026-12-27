import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FirstCommit — Find your first open-source contribution",
  description: "Discover fresh, unclaimed beginner-friendly GitHub issues and find projects that match your skills."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
