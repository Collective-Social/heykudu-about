import { WorkshopPulseView } from "@/components/heltasa/WorkshopPulseView";

export default async function HeltasaSubRoutePage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug = [] } = await params;
  const first = (slug[0] || "").toLowerCase();

  if (first === "host" || first === "facilitator" || first === "wall") {
    return (
      <WorkshopPulseView
        initialCode="HELTASA"
        initialStepIndex={null}
        initialIsHost={true}
        initialHostKey="heltasa"
      />
    );
  }

  const parsedStep = parseInt(first, 10);
  const initialStepIndex =
    !isNaN(parsedStep) && parsedStep >= 1 && parsedStep <= 10 ? parsedStep - 1 : null;

  return (
    <WorkshopPulseView
      initialCode="HELTASA"
      initialStepIndex={initialStepIndex}
      initialIsHost={false}
    />
  );
}
