import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "heykudu | HELTASA Live Workshop",
  description: "Live interactive workshop pulse powered by HeyKudu.",
  robots: {
    index: false,
    follow: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#6d28d9",
};

export default function HeltasaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
