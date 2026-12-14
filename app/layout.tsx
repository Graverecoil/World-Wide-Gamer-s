import type { Metadata } from "next";
import { Inter, Orbitron, Rajdhani } from "next/font/google";
import { ForumProvider } from "@/components/forum-provider";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-body" });
const orbitron = Orbitron({ subsets: ["latin"], variable: "--font-display", weight: ["500", "700", "800"] });
const rajdhani = Rajdhani({ subsets: ["latin"], variable: "--font-ui", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: {
    default: "World Wide Gamers Community",
    template: "%s · World Wide Gamers",
  },
  description: "Members forum for World Wide Gamers. Boards, chat, streamers, artwork, clips, and rewards.",
  icons: { icon: "/brand/emblem.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${orbitron.variable} ${rajdhani.variable}`}>
        <ForumProvider>{children}</ForumProvider>
      </body>
    </html>
  );
}
