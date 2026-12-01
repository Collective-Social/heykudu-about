import type { Metadata, Viewport } from "next";
import { WorkshopPulseView } from "@/components/heltasa/WorkshopPulseView";

export const metadata: Metadata = {
  title: "heykudu | Live Workshop Pulse",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#6d28d9",
};

export default async function GenericPulsePage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug = [] } = await params;
  const code = (slug[0] || "").trim().toUpperCase();
  const second = (slug[1] || "").toLowerCase();

  const isHost = second === "host" || second === "facilitator" || second === "wall";
  const parsedStep = !isHost && second ? parseInt(second, 10) : NaN;
  const initialStepIndex =
    !isNaN(parsedStep) && parsedStep >= 1 && parsedStep <= 10 ? parsedStep - 1 : null;

  return (
    <WorkshopPulseView
      initialCode={code}
      initialStepIndex={initialStepIndex}
      initialIsHost={isHost}
      initialHostKey={isHost ? (code || "heltasa").toLowerCase() : null}
    />
  );
}
