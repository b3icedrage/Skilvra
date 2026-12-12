import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "SKILVRA — One intelligent workspace", description: "Discover services, build businesses, create, automate, analyze and learn in one intelligent workspace." };
export const viewport: Viewport = { themeColor: "#08080c", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
