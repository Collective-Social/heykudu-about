import { NextResponse } from "next/server";

function getServerGeminiKeys(): string[] {
  const raw = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_FALLBACK_API_KEY,
    process.env.NEXT_PUBLIC_GEMINI_API_KEY,
    process.env.VITE_GEMINI_API_KEY,
    process.env.VITE_GEMINI_FALLBACK_API_KEY,
  ].filter(Boolean) as string[];

  return Array.from(
    new Set(
      raw
        .flatMap((k) => k.split(","))
        .map((k) => k.trim())
        .filter(Boolean)
    )
  );
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const questionPrompt = String(body?.questionPrompt || "").trim();
    const rawResponses: string[] = Array.isArray(body?.responses) ? body.responses : [];
    const texts = rawResponses
      .map((t) => String(t || "").trim())
      .filter(Boolean)
      .slice(0, 60);

    if (!questionPrompt || texts.length < 2) {
      return NextResponse.json({ summary: null }, { status: 200 });
    }

    const apiKeys = getServerGeminiKeys();
    if (apiKeys.length === 0) {
      return NextResponse.json({ summary: null }, { status: 200 });
    }

    const numbered = texts.map((t, idx) => `[${idx + 1}] ${t}`).join("\n");
    const systemPrompt = `Synthesize live anonymous university workshop responses into a concise collective insight banner that amplifies both shared patterns and quieter distinctive voices.
Return STRICT JSON ONLY:
{
  "headline": "Crisp 1-sentence synthesis of what the room is surfacing",
  "themes": [
    { "title": "2-4 word theme", "insight": "1 short sentence grounded in responses", "share": "e.g. 60%" },
    { "title": "2-4 word theme", "insight": "1 short sentence grounded in responses", "share": "e.g. 40%" }
  ],
  "distinctiveVoice": "1 short sentence capturing a nuanced or quieter outlier perspective from the responses"
}`;

    const modelsToTry = ["gemini-4-hydrogen", "gemini-3.8-flash"];

    for (const key of apiKeys) {
      for (const modelName of modelsToTry) {
        try {
          const isGemini4 = modelName.includes("gemini-4");
          const generationConfig: Record<string, any> = {
            temperature: 0.25,
            responseMimeType: "application/json",
            maxOutputTokens: isGemini4 ? 3072 : 900,
          };
          if (isGemini4) {
            generationConfig.thinkingConfig = { thinkingLevel: "low" };
          } else if (modelName.includes("2.5") || modelName.includes("3.")) {
            generationConfig.thinkingConfig = { thinkingBudget: 0 };
          }

          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [
                  {
                    role: "user",
                    parts: [{ text: `Question: "${questionPrompt}"\n\nResponses:\n${numbered}` }],
                  },
                ],
                generationConfig,
              }),
            }
          );

          if (!res.ok) {
            if (res.status === 402 || res.status === 429) break;
            continue;
          }

          const data = await res.json();
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const textPart =
            parts.find((p: any) => typeof p?.text === "string" && !p?.thought) || parts[0];
          const rawJson = String(textPart?.text || "")
            .replace(/^```json\s*/i, "")
            .replace(/```\s*$/i, "")
            .trim();
          if (!rawJson) continue;

          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed?.themes) && parsed.themes.length > 0) {
            return NextResponse.json(
              {
                summary: {
                  headline: String(parsed.headline || ""),
                  themes: parsed.themes.slice(0, 2).map((t: any) => ({
                    title: String(t.title || "Theme"),
                    insight: String(t.insight || ""),
                    share: t.share ? String(t.share) : undefined,
                  })),
                  distinctiveVoice: parsed.distinctiveVoice
                    ? String(parsed.distinctiveVoice)
                    : undefined,
                  responseCount: texts.length,
                  generatedAt: new Date().toISOString(),
                },
              },
              { status: 200 }
            );
          }
        } catch {}
      }
    }

    return NextResponse.json({ summary: null }, { status: 200 });
  } catch {
    return NextResponse.json({ summary: null }, { status: 200 });
  }
}
