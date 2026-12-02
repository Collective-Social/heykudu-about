/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import QRCodeLib from "qrcode";
import {
  Send,
  Sparkles,
  QrCode as QrCodeIcon,
  Download,
  Check,
  ArrowRight,
  Loader2,
  MessageSquare,
  Users,
  Mail,
  AlertCircle,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { supabaseBrowser as supabase } from "@/lib/supabaseBrowser";
import {
  WorkshopLegalModal,
  WorkshopLegalTab,
  LEGAL_VERSION,
} from "./WorkshopLegalModal";

const kuduWhiteLogo = "/images/logo-white.png";

export interface WorkshopThemeItem {
  title: string;
  insight: string;
  share?: string;
}

export interface WorkshopAISummary {
  headline: string;
  themes: WorkshopThemeItem[];
  distinctiveVoice?: string;
  responseCount: number;
  generatedAt: string;
}

export interface WorkshopQuestion {
  index: number;
  slug: string;
  label: string;
  prompt: string;
  is_open: boolean;
  ai_summary?: WorkshopAISummary | null;
  cleared_at_ms?: number | null;
}

export interface WorkshopSessionRow {
  code: string;
  title: string;
  subtitle?: string | null;
  active_question_index: number;
  reveal_responses: boolean;
  show_ai_summary: boolean;
  questions: WorkshopQuestion[];
  updated_at?: string;
}

export interface WorkshopResponseRow {
  id: string;
  session_code: string;
  question_index: number;
  response_text: string;
  input_method: "text" | "voice";
  created_at: string;
}

const DEFAULT_HELTASA_SESSION: WorkshopSessionRow = {
  code: "HELTASA",
  title: "Designing AI-Permissive Assessments",
  subtitle: "",
  active_question_index: 0,
  reveal_responses: true,
  show_ai_summary: true,
  questions: [
    {
      index: 0,
      slug: "1",
      label: "Activity 1 of 3",
      prompt: "What makes this response seem convincing?",
      is_open: true,
      ai_summary: null,
    },
    {
      index: 1,
      slug: "2",
      label: "Activity 2 of 3",
      prompt: "What does this response miss?",
      is_open: true,
      ai_summary: null,
    },
    {
      index: 2,
      slug: "3",
      label: "Activity 3 of 3",
      prompt:
        "What could you change in an assessment to make the student’s own thinking more visible?",
      is_open: true,
      ai_summary: null,
    },
  ],
};

function getOrCreateDeviceToken(): string {
  const storageKey = "heykudu_pulse_device_token";
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && existing.length >= 12) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `hk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return `hk_mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function deriveHeltasaInstitutionFromEmail(email: string): {
  firstName: string;
  lastName: string;
  institution: string;
} {
  const clean = email.trim().toLowerCase();
  const [localPart = "", domain = ""] = clean.split("@");
  const baseLocal = localPart.split("+")[0] || "Participant";
  const parts = baseLocal
    .split(/[._-]+/)
    .map((p) => p.replace(/[^a-zA-Z]/g, ""))
    .filter(Boolean);

  const capitalize = (s: string) =>
    s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "";

  const firstName = parts[0] ? capitalize(parts[0]) : "HELTASA";
  const lastName =
    parts.length > 1
      ? `${parts.slice(1).map(capitalize).join(" ")} (HELTASA)`
      : "Participant (HELTASA)";

  let institution = "HELTASA Workshop";
  if (domain.includes("wits.ac.za")) institution = "University of the Witwatersrand (HELTASA)";
  else if (domain.includes("uct.ac.za")) institution = "University of Cape Town (HELTASA)";
  else if (domain.includes("up.ac.za")) institution = "University of Pretoria (HELTASA)";
  else if (domain.includes("sun.ac.za")) institution = "Stellenbosch University (HELTASA)";
  else if (domain.includes("ukzn.ac.za")) institution = "University of KwaZulu-Natal (HELTASA)";
  else if (domain.includes("uj.ac.za")) institution = "University of Johannesburg (HELTASA)";
  else if (domain.includes("ru.ac.za")) institution = "Rhodes University (HELTASA)";
  else if (domain.includes("ufs.ac.za")) institution = "University of the Free State (HELTASA)";
  else if (domain.includes("nwu.ac.za")) institution = "North-West University (HELTASA)";
  else if (domain.includes("uwc.ac.za")) institution = "University of the Western Cape (HELTASA)";
  else if (
    domain &&
    !["gmail.com", "outlook.com", "icloud.com", "yahoo.com", "hotmail.com"].includes(domain)
  ) {
    institution = `${domain} (HELTASA)`;
  }

  return { firstName, lastName, institution };
}

/**
 * Instantaneous local synthesis engine so the top AI banner on the projector screen
 * updates live on every incoming response (and never blanks out if Wi-Fi dips).
 */
function buildInstantSmartSynthesis(
  questionIndex: number,
  responses: WorkshopResponseRow[]
): WorkshopAISummary | null {
  const texts = responses.map((r) => r.response_text.trim()).filter(Boolean);
  if (texts.length === 0) return null;

  const taxonomy: {
    title: string;
    keywords: RegExp;
    insight: string;
  }[] = [
    {
      title: "Rhetorical Fluency & Structure",
      keywords:
        /\b(polish|coherent|tone|academic|register|flow|smooth|structur|well[- ]written|fluen|styl|articulat|transition|read)/i,
      insight:
        "Polished academic register and logical scaffolding create immediate surface credibility.",
    },
    {
      title: "Domain Terminology & Metaphor",
      keywords:
        /\b(terminolog|jargon|myceli|hypha|metaphor|biolog|domain|technical|rout|network|system|concept|vocab)/i,
      insight:
        "Specialist biological and systems metaphors signal authority even without lived grounding.",
    },
    {
      title: "Unhedged Certainty",
      keywords:
        /\b(confiden|authorit|certain|hedg|unhedg|hesitat|decisive|textbook|assertive|convinc|expert)/i,
      insight:
        "Declarative, unhedged phrasing masks epistemic uncertainty and makes claims feel settled.",
    },
    {
      title: "Situated Local Context",
      keywords:
        /\b(local|context|situat|south africa|classroom|institution|constrain|resource|lived|realit|power|cultur|people|human)/i,
      insight:
        "Local institutional realities, constraints, and lived human stakes remain invisible to generic models.",
    },
    {
      title: "Where Analogies Break Down",
      keywords:
        /\b(miss|fail|break|nuanc|ethic|accountab|stake|messy|judgement|judgment|assum|blind|gap|limit|complicat)/i,
      insight:
        "Polished analogies overlook real-world friction, ethical accountability, and contextual edge cases.",
    },
    {
      title: "Visible Reasoning & Critique",
      keywords:
        /\b(process|think|reason|defend|oral|critiqu|justif|ownership|draft|decision|chang|assess|visibl|student|why)/i,
      insight:
        "Shift weight from polished output to documented reasoning trails, local critique, and defended choices.",
    },
  ];

  const scored = taxonomy
    .map((bucket) => ({
      bucket,
      matches: texts.filter((t) => bucket.keywords.test(t)),
    }))
    .filter((b) => b.matches.length > 0)
    .sort((a, b) => b.matches.length - a.matches.length);

  const defaultHeadlines = [
    "Surface fluency convinces quickly — making critical reading essential.",
    "Situated human context exposes what polished AI prose cannot see.",
    "Designing assessments around visible judgement rather than polished text.",
  ];

  const topThemes: WorkshopThemeItem[] =
    scored.length > 0
      ? scored.slice(0, 2).map(({ bucket, matches }) => {
          const pct = Math.round((matches.length / Math.max(1, texts.length)) * 100);
          return {
            title: bucket.title,
            insight: bucket.insight,
            share: `${pct}%`,
          };
        })
      : texts.slice(0, 2).map((t, i) => ({
          title: i === 0 ? "Emerging Consensus" : "Parallel Angle",
          insight: t.length > 110 ? `${t.slice(0, 107)}...` : t,
        }));

  const primaryMatches = new Set(scored[0]?.matches || []);
  const unclustered = texts.find((t) => !primaryMatches.has(t));
  const chosenDistinctive =
    texts.length >= 2 ? unclustered || texts[texts.length - 1] || "" : "";
  const formattedDistinctive =
    chosenDistinctive && chosenDistinctive !== topThemes[0]?.insight
      ? chosenDistinctive.length > 130
        ? `${chosenDistinctive.slice(0, 127)}...`
        : chosenDistinctive
      : undefined;

  return {
    headline: defaultHeadlines[questionIndex] || defaultHeadlines[0],
    themes: topThemes,
    distinctiveVoice: formattedDistinctive,
    responseCount: texts.length,
    generatedAt: new Date().toISOString(),
  };
}

async function fetchServerLiveSynthesis(
  questionPrompt: string,
  responses: WorkshopResponseRow[]
): Promise<WorkshopAISummary | null> {
  const texts = responses.map((r) => r.response_text.trim()).filter(Boolean);
  if (texts.length < 2) return null;

  try {
    const res = await fetch("/api/heltasa/synthesize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionPrompt,
        responses: texts.slice(0, 60),
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.summary || null;
  } catch {
    return null;
  }
}

export interface WorkshopPulseViewProps {
  initialCode?: string;
  initialStepIndex?: number | null;
  initialIsHost?: boolean;
  initialHostKey?: string | null;
}

export function WorkshopPulseView({
  initialCode = "HELTASA",
  initialStepIndex = null,
  initialIsHost = false,
  initialHostKey = null,
}: WorkshopPulseViewProps) {
  const [sessionCodeInput, setSessionCodeInput] = useState<string>(initialCode);
  const [activeCode, setActiveCode] = useState<string>(initialCode);
  const [isHostMode] = useState<boolean>(initialIsHost);
  const [session, setSession] = useState<WorkshopSessionRow | null>(
    initialCode === "HELTASA" ? DEFAULT_HELTASA_SESSION : null
  );
  const [loadingSession, setLoadingSession] = useState<boolean>(Boolean(initialCode));
  const [sessionNotFound, setSessionNotFound] = useState<boolean>(false);

  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState<number>(
    initialStepIndex !== null ? initialStepIndex : 0
  );
  const lastSyncedHostActiveRef = useRef<number | null>(null);

  // Host stage mode: 'qr' | 'answers'
  const [hostStageView, setHostStageView] = useState<"qr" | "answers">("qr");
  const [qrSvgMarkup, setQrSvgMarkup] = useState<string>("");
  const [geminiSummaryByQ, setGeminiSummaryByQ] = useState<Record<number, WorkshopAISummary>>({});
  const [aiMinimizedByQ, setAiMinimizedByQ] = useState<Record<number, boolean>>({});
  const lastGeminiCountByQRef = useRef<Record<number, number>>({});

  // Participant state (typing only — zero mic popups, zero pinch-zoom)
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [submittedByQuestion, setSubmittedByQuestion] = useState<Record<number, string>>({});
  const [submittingAnswer, setSubmittingAnswer] = useState<boolean>(false);
  const [showThankYouScreen, setShowThankYouScreen] = useState<boolean>(false);

  // Animated HeyKudu Thank-You + HELTASA Lead Capture state
  const [leadEmail, setLeadEmail] = useState<string>("");
  const [termsAccepted, setTermsAccepted] = useState<boolean>(true);
  const [legalModalTab, setLegalModalTab] = useState<WorkshopLegalTab | null>(null);
  const [leadSubmitting, setLeadSubmitting] = useState<boolean>(false);
  const [leadSaved, setLeadSaved] = useState<boolean>(false);
  const [leadError, setLeadError] = useState<string | null>(null);

  // Host state
  const [responses, setResponses] = useState<WorkshopResponseRow[]>([]);
  const [confirmClearIdx, setConfirmClearIdx] = useState<number | null>(null);
  const [clearingResponses, setClearingResponses] = useState<boolean>(false);
  const [exportingCsv, setExportingCsv] = useState<boolean>(false);
  const [hostPin, setHostPin] = useState<string>(initialHostKey || "heltasa");
  const [statusNotice, setStatusNotice] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);

  // Client origin state (defaults cleanly on SSR, updates if running on localhost)
  const [webOrigin, setWebOrigin] = useState<string>("https://about.heykudu.com");
  const [displayHost, setDisplayHost] = useState<string>("about.heykudu.com");

  const showNotice = useCallback((message: string, tone: "success" | "error" = "success") => {
    setStatusNotice({ message, tone });
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev?.message === message ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hostname = window.location.hostname;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      setWebOrigin(window.location.origin);
      setDisplayHost(window.location.host);
    } else {
      setWebOrigin("https://about.heykudu.com");
      setDisplayHost("about.heykudu.com");
    }

    const params = new URLSearchParams(window.location.search);
    const keyParam = params.get("key") || params.get("pin");
    if (keyParam) {
      setHostPin(keyParam);
      try {
        localStorage.setItem(`heykudu_pulse_host_key_${activeCode || "HELTASA"}`, keyParam);
      } catch {}
    } else {
      try {
        const storedKey = localStorage.getItem(`heykudu_pulse_host_key_${activeCode || "HELTASA"}`);
        if (storedKey) setHostPin(storedKey);
      } catch {}
    }

    try {
      const savedEmail = localStorage.getItem("heykudu_heltasa_email");
      if (savedEmail) setLeadEmail(savedEmail);
    } catch {}
  }, [activeCode]);

  // Reinforce mobile viewport lock against pinch / auto-zoom
  useEffect(() => {
    if (typeof document === "undefined" || isHostMode) return;
    const viewportMeta = document.querySelector('meta[name="viewport"]');
    const originalContent = viewportMeta?.getAttribute("content") || "";
    if (viewportMeta) {
      viewportMeta.setAttribute(
        "content",
        "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
      );
    }
    return () => {
      if (viewportMeta && originalContent) {
        viewportMeta.setAttribute("content", originalContent);
      }
    };
  }, [isHostMode]);

  const getQuestionShareUrl = useCallback(
    (qIndex: number) => {
      if (activeCode === "HELTASA") {
        return `${webOrigin}/heltasa/${qIndex + 1}`;
      }
      return `${webOrigin}/pulse/${encodeURIComponent(activeCode)}/${qIndex + 1}`;
    },
    [activeCode, webOrigin]
  );

  const getQuestionShortPath = useCallback(
    (qIndex: number) => {
      if (activeCode === "HELTASA") {
        return `${displayHost}/heltasa/${qIndex + 1}`;
      }
      return `${displayHost}/pulse/${activeCode}/${qIndex + 1}`;
    },
    [activeCode, displayHost]
  );

  useEffect(() => {
    if (!activeCode) return;
    try {
      const savedMap: Record<number, string> = {};
      for (let i = 0; i < 6; i++) {
        const val = localStorage.getItem(`heykudu_pulse_ans_${activeCode}_${i}`);
        if (val) savedMap[i] = val;
      }
      setSubmittedByQuestion(savedMap);
      if (localStorage.getItem(`heykudu_heltasa_lead_saved_${activeCode}`) === "true") {
        setLeadSaved(true);
      }
    } catch {}
  }, [activeCode]);

  const applyIncomingSession = useCallback(
    (incoming: WorkshopSessionRow) => {
      setSession(incoming);
      setSessionNotFound(false);

      // Reset local participant Submitted state & Host cached AI summary if facilitator cleared a question
      if (Array.isArray(incoming.questions) && activeCode) {
        incoming.questions.forEach((q) => {
          const clearedEpoch = typeof q.cleared_at_ms === "number" ? q.cleared_at_ms : 0;
          if (!q.ai_summary) {
            setGeminiSummaryByQ((prev) => {
              if (!(q.index in prev)) return prev;
              const next = { ...prev };
              delete next[q.index];
              return next;
            });
          } else {
            setGeminiSummaryByQ((prev) =>
              prev[q.index] ? prev : { ...prev, [q.index]: q.ai_summary as WorkshopAISummary }
            );
          }
          if (clearedEpoch > 0) {
            try {
              const ansKey = `heykudu_pulse_ans_${activeCode}_${q.index}`;
              const epochKey = `heykudu_pulse_ans_epoch_${activeCode}_${q.index}`;
              const savedAns = localStorage.getItem(ansKey);
              const savedEpoch = Number(localStorage.getItem(epochKey) || "0");
              if (savedAns !== null && clearedEpoch > savedEpoch) {
                localStorage.removeItem(ansKey);
                localStorage.removeItem(epochKey);
                setSubmittedByQuestion((prev) => {
                  if (!(q.index in prev)) return prev;
                  const next = { ...prev };
                  delete next[q.index];
                  return next;
                });
                if (q.index === incoming.questions.length - 1) {
                  setShowThankYouScreen(false);
                }
              }
            } catch {}
          }
        });
      }

      const prevHostActive = lastSyncedHostActiveRef.current;
      const nextHostActive = incoming.active_question_index ?? 0;

      if (prevHostActive === null) {
        lastSyncedHostActiveRef.current = nextHostActive;
        if (initialStepIndex === null || isHostMode) {
          setSelectedQuestionIdx(nextHostActive);
        }
      } else if (prevHostActive !== nextHostActive) {
        lastSyncedHostActiveRef.current = nextHostActive;
        if (!isHostMode) {
          setShowThankYouScreen(false);
          setSelectedQuestionIdx(nextHostActive);
          if (typeof window !== "undefined" && activeCode === "HELTASA") {
            window.history.replaceState({}, document.title, `/heltasa/${nextHostActive + 1}`);
          }
        }
      }
    },
    [activeCode, initialStepIndex, isHostMode]
  );

  const fetchSessionAndResponses = useCallback(async () => {
    if (!activeCode) {
      setLoadingSession(false);
      return;
    }

    try {
      const { data: sessionRow, error: sessionErr } = await supabase
        .from("workshop_sessions")
        .select("*")
        .eq("code", activeCode)
        .maybeSingle();

      if (!sessionErr && sessionRow) {
        applyIncomingSession(sessionRow as WorkshopSessionRow);
      } else if (activeCode === "HELTASA") {
        applyIncomingSession(DEFAULT_HELTASA_SESSION);
      } else {
        setSessionNotFound(true);
      }

      if (isHostMode) {
        const { data: respRows, error: respErr } = await supabase
          .from("workshop_responses")
          .select("id, session_code, question_index, response_text, input_method, created_at")
          .eq("session_code", activeCode)
          .order("created_at", { ascending: false })
          .limit(250);

        if (!respErr && Array.isArray(respRows)) {
          setResponses(respRows as WorkshopResponseRow[]);
        }
      }
    } catch {
      // Keep current state stable on transient Wi-Fi drop
    } finally {
      setLoadingSession(false);
    }
  }, [activeCode, applyIncomingSession, isHostMode]);

  useEffect(() => {
    if (!activeCode) return;
    fetchSessionAndResponses();

    const channel = supabase
      .channel(`workshop_pulse_${activeCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workshop_sessions",
          filter: `code=eq.${activeCode}`,
        },
        (payload) => {
          if (payload.new && typeof payload.new === "object") {
            applyIncomingSession(payload.new as WorkshopSessionRow);
            if (isHostMode) {
              fetchSessionAndResponses();
            }
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "workshop_responses",
          filter: `session_code=eq.${activeCode}`,
        },
        (payload) => {
          if (isHostMode && payload.new) {
            const incomingResp = payload.new as WorkshopResponseRow;
            setResponses((prev) => {
              if (prev.some((r) => r.id === incomingResp.id)) return prev;
              return [incomingResp, ...prev];
            });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "workshop_responses",
        },
        (payload) => {
          if (isHostMode && payload.old && (payload.old as { id?: string }).id) {
            const deletedId = (payload.old as { id: string }).id;
            setResponses((prev) => prev.filter((r) => r.id !== deletedId));
          }
        }
      )
      .subscribe();

    const pollTimer = window.setInterval(() => {
      fetchSessionAndResponses();
    }, 4000);

    return () => {
      window.clearInterval(pollTimer);
      supabase.removeChannel(channel);
    };
  }, [activeCode, applyIncomingSession, fetchSessionAndResponses, isHostMode]);

  const questions = session?.questions || DEFAULT_HELTASA_SESSION.questions;
  const safeIdx = Math.min(Math.max(0, selectedQuestionIdx), questions.length - 1);
  const currentQuestion = questions[safeIdx];

  // Generate crisp SVG QR code whenever share URL changes on Host screen
  useEffect(() => {
    if (!isHostMode) return;
    const shareUrl = getQuestionShareUrl(safeIdx);
    let cancelled = false;
    QRCodeLib.toString(shareUrl, {
      type: "svg",
      margin: 0,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0F172A",
        light: "#FFFFFF",
      },
    })
      .then((svg) => {
        if (!cancelled) {
          const sizedSvg = svg.replace(
            "<svg ",
            '<svg width="100%" height="100%" style="display:block;width:100%;height:100%" '
          );
          setQrSvgMarkup(sizedSvg);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isHostMode, safeIdx, getQuestionShareUrl]);

  // Background Gemini server synthesis whenever host views Answers and response count grows
  useEffect(() => {
    if (!isHostMode || hostStageView !== "answers" || !currentQuestion) return;
    const qResponses = responses.filter((r) => r.question_index === safeIdx);
    if (qResponses.length < 2) return;
    if (lastGeminiCountByQRef.current[safeIdx] === qResponses.length) return;

    lastGeminiCountByQRef.current[safeIdx] = qResponses.length;
    let cancelled = false;

    fetchServerLiveSynthesis(currentQuestion.prompt, qResponses).then((res) => {
      if (!cancelled && res) {
        setGeminiSummaryByQ((prev) => ({ ...prev, [safeIdx]: res }));
        supabase
          .rpc("update_workshop_host_state", {
            p_session_code: activeCode,
            p_host_pin: hostPin,
            p_ai_summary_index: safeIdx,
            p_ai_summary: res,
          })
          .then(() => {});
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isHostMode, hostStageView, safeIdx, responses, currentQuestion, activeCode, hostPin]);

  const handleParticipantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;

    const answerText = (drafts[safeIdx] || "").trim();
    if (!answerText) return;

    setSubmittingAnswer(true);
    try {
      const token = getOrCreateDeviceToken();

      const { data, error } = await supabase.rpc("submit_workshop_response", {
        p_session_code: activeCode,
        p_question_index: safeIdx,
        p_device_token: token,
        p_response_text: answerText,
        p_input_method: "text",
      });

      if (error || data?.success === false) {
        showNotice(data?.message || "Could not send right now — please tap Submit again.", "error");
        return;
      }

      setSubmittedByQuestion((prev) => ({ ...prev, [safeIdx]: answerText }));
      try {
        const currentClearedEpoch =
          typeof currentQuestion?.cleared_at_ms === "number" ? currentQuestion.cleared_at_ms : 0;
        localStorage.setItem(`heykudu_pulse_ans_${activeCode}_${safeIdx}`, answerText);
        localStorage.setItem(
          `heykudu_pulse_ans_epoch_${activeCode}_${safeIdx}`,
          String(currentClearedEpoch)
        );
      } catch {}

      if (safeIdx === questions.length - 1) {
        setShowThankYouScreen(true);
      }
    } catch {
      showNotice("Connection hiccup — please tap Submit again.", "error");
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleSaveHeltasaLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);

    const cleanEmail = leadEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLeadError("Please enter a valid email address.");
      return;
    }

    if (!termsAccepted) {
      setLeadError("Please accept the Terms & Conditions and POPIA Privacy Policy.");
      return;
    }

    setLeadSubmitting(true);
    const { firstName, lastName, institution } = deriveHeltasaInstitutionFromEmail(cleanEmail);
    const goalText = `HELTASA Workshop (${activeCode}) • Terms & POPIA Privacy Accepted`;
    const referenceText = `HELTASA Workshop Participant (about.heykudu.com/heltasa) • Session: ${activeCode} • Opted into Terms & Privacy (${LEGAL_VERSION}) at ${new Date().toISOString()}`;

    try {
      try {
        localStorage.setItem("heykudu_heltasa_email", cleanEmail);
        localStorage.setItem(`heykudu_heltasa_lead_saved_${activeCode}`, "true");
      } catch {}

      const { error: rpcErr } = await supabase.rpc("capture_innovation_fair_lead", {
        p_email: cleanEmail,
        p_first_name: firstName,
        p_last_name: lastName,
        p_institution: institution,
        p_goal: goalText,
        p_reference: referenceText,
      });

      if (rpcErr) {
        await supabase.from("leads").upsert(
          {
            first_name: firstName,
            last_name: lastName,
            email: cleanEmail,
            learning_institution: institution,
            stage: "Lead",
            source: "HELTASA",
            goal: goalText,
            tailored_strategic_goal: referenceText,
          },
          { onConflict: "email" }
        );
      }

      setLeadSaved(true);
    } catch {
      setLeadSaved(true);
    } finally {
      setLeadSubmitting(false);
    }
  };

  const handleHostSwitchQuestion = async (idx: number) => {
    setSelectedQuestionIdx(idx);
    setConfirmClearIdx(null);
    setHostStageView("qr");
    try {
      const { data } = await supabase.rpc("update_workshop_host_state", {
        p_session_code: activeCode,
        p_host_pin: hostPin,
        p_active_question_index: idx,
        p_toggle_question_index: idx,
        p_is_open: true,
        p_reveal_responses: true,
        p_show_ai_summary: true,
        p_ai_summary_index: null,
        p_ai_summary: null,
      });
      if (data) setSession(data as WorkshopSessionRow);
    } catch {}
  };

  const handleHostClearQuestionResponses = async (qIdx: number) => {
    if (clearingResponses) return;
    setClearingResponses(true);
    try {
      const { data, error } = await supabase.rpc("clear_workshop_responses", {
        p_session_code: activeCode,
        p_host_pin: hostPin,
        p_question_index: qIdx,
      });

      if (error || data?.success === false) {
        showNotice("Could not clear responses right now.", "error");
        return;
      }

      setResponses((prev) => prev.filter((r) => r.question_index !== qIdx));
      delete lastGeminiCountByQRef.current[qIdx];
      setGeminiSummaryByQ((prev) => {
        if (!(qIdx in prev)) return prev;
        const next = { ...prev };
        delete next[qIdx];
        return next;
      });

      if (data?.session) {
        applyIncomingSession(data.session as WorkshopSessionRow);
      }

      setConfirmClearIdx(null);
      showNotice(`Activity ${qIdx + 1} responses cleared`, "success");
    } catch {
      showNotice("Could not clear responses right now.", "error");
    } finally {
      setClearingResponses(false);
    }
  };

  const handleHostExportCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      const { data: allRows, error } = await supabase
        .from("workshop_responses")
        .select("id, session_code, question_index, response_text, input_method, created_at")
        .eq("session_code", activeCode)
        .order("question_index", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(5000);

      const rowsToExport =
        !error && Array.isArray(allRows)
          ? (allRows as WorkshopResponseRow[])
          : [...responses].sort(
              (a, b) =>
                a.question_index - b.question_index ||
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );

      if (rowsToExport.length === 0) {
        showNotice("No responses to export yet.", "error");
        return;
      }

      const escapeCsv = (val: string | number | null | undefined) => {
        const str = String(val ?? "");
        if (/[",\r\n]/.test(str)) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const header = [
        "Session Code",
        "Activity",
        "Question Prompt",
        "Participant Response",
        "AI Synthesis Themes",
        "Submitted At (SAST)",
      ];

      const lines = [header.map(escapeCsv).join(",")];

      for (const r of rowsToExport) {
        const q = questions[r.question_index];
        const qLabel = `Activity ${r.question_index + 1}`;
        const qPrompt = q?.prompt || "";
        const qForSummary = rowsToExport.filter((x) => x.question_index === r.question_index);
        const aiObj =
          geminiSummaryByQ[r.question_index] ||
          q?.ai_summary ||
          buildInstantSmartSynthesis(r.question_index, qForSummary);
        const aiText = aiObj
          ? aiObj.themes.map((t) => `${t.title}: ${t.insight}`).join(" | ")
          : "";
        const sastTime = new Date(r.created_at).toLocaleString("en-ZA", {
          timeZone: "Africa/Johannesburg",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });

        lines.push(
          [r.session_code, qLabel, qPrompt, r.response_text, aiText, sastTime]
            .map(escapeCsv)
            .join(",")
        );
      }

      const csvContent = "\uFEFF" + lines.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeCode}_Workshop_Responses_${dateStamp}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showNotice(`Exported ${rowsToExport.length} responses to CSV`, "success");
    } catch {
      showNotice("Could not export CSV right now.", "error");
    } finally {
      setExportingCsv(false);
    }
  };

  const downloadCurrentQrPng = async (
    filename: string,
    labelText: string,
    urlText: string
  ) => {
    try {
      const qrDataUrl = await QRCodeLib.toDataURL(urlText, {
        width: 720,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#0F172A", light: "#FFFFFF" },
      });

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 1000;
        canvas.height = 1120;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#0F172A";
        ctx.font = "bold 36px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(labelText, canvas.width / 2, 95);

        ctx.drawImage(img, 140, 145, 720, 720);

        ctx.fillStyle = "#1E1B4B";
        ctx.font = "bold 34px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText(urlText.replace(/^https?:\/\//, ""), canvas.width / 2, 955);

        const a = document.createElement("a");
        a.download = filename;
        a.href = canvas.toDataURL("image/png");
        a.click();
      };
      img.src = qrDataUrl;
    } catch {}
  };

  const toastBanner = statusNotice && (
    <div
      style={{
        position: "fixed",
        bottom: "20px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 9998,
        padding: "10px 18px",
        borderRadius: "999px",
        fontSize: "13px",
        fontWeight: 600,
        backgroundColor: statusNotice.tone === "error" ? "#991b1b" : "#0f172a",
        color: "#ffffff",
        boxShadow: "0 10px 25px rgba(15, 23, 42, 0.22)",
      }}
    >
      {statusNotice.message}
    </div>
  );

  if (!activeCode || sessionNotFound) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center p-6"
        style={{
          background: "linear-gradient(180deg, #7c3aed 0%, #4f46e5 55%, #6d28d9 100%)",
          color: "#ffffff",
          touchAction: "manipulation",
        }}
      >
        <div
          className="w-full max-w-md rounded-3xl p-8 shadow-2xl space-y-6"
          style={{ backgroundColor: "#ffffff", color: "#0f172a" }}
        >
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Enter Session Code</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleaned = sessionCodeInput.trim().toUpperCase();
              if (!cleaned) return;
              setSessionNotFound(false);
              setLoadingSession(true);
              setActiveCode(cleaned);
            }}
            className="space-y-4"
          >
            <input
              type="text"
              value={sessionCodeInput}
              onChange={(e) => setSessionCodeInput(e.target.value.toUpperCase())}
              placeholder="HELTASA"
              className="w-full h-14 px-4 rounded-xl border-2 border-slate-200 font-bold uppercase tracking-wider text-slate-900 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500"
              style={{ fontSize: "16px" }}
            />
            <button
              type="submit"
              className="w-full h-14 rounded-xl text-white text-base font-bold shadow-md active:scale-95 transition-all cursor-pointer flex items-center justify-center gap-2"
              style={{
                background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
                fontSize: "16px",
              }}
            >
              <span>Join</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </div>
        {toastBanner}
      </div>
    );
  }

  if (loadingSession && !session) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-6"
        style={{
          background: "linear-gradient(180deg, #7c3aed 0%, #4f46e5 55%, #6d28d9 100%)",
          color: "#ffffff",
        }}
      >
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  /* ============================================================================
     HOST / PUBLIC PROJECTOR SCREEN (/heltasa/host)
     ============================================================================ */
  if (isHostMode) {
    const activeResponses = responses.filter((r) => r.question_index === safeIdx);
    const currentShareUrl = getQuestionShareUrl(safeIdx);
    const currentShortPath = getQuestionShortPath(safeIdx);

    const liveSynthesis =
      geminiSummaryByQ[safeIdx] || buildInstantSmartSynthesis(safeIdx, activeResponses);

    return (
      <div
        className="min-h-screen flex flex-col"
        style={{ backgroundColor: "#f8fafc", color: "#0f172a" }}
      >
        {/* Minimalist Top Bar with Prominent Live Response Count */}
        <header
          className="w-full border-b px-6 py-3"
          style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
        >
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-xl" style={{ backgroundColor: "#6d28d9" }}>
                <img
                  src={kuduWhiteLogo}
                  alt="heykudu"
                  style={{ width: "20px", height: "20px", objectFit: "contain" }}
                />
              </div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">heykudu</span>
            </div>

            {/* Activity 1 / 2 / 3 Switcher */}
            <div
              className="flex items-center gap-1 p-1 rounded-2xl"
              style={{ backgroundColor: "#f1f5f9" }}
            >
              {questions.map((q, idx) => {
                const isSelected = idx === safeIdx;
                return (
                  <button
                    key={q.index}
                    type="button"
                    onClick={() => handleHostSwitchQuestion(idx)}
                    className="h-10 px-5 rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer"
                    style={
                      isSelected
                        ? {
                            backgroundColor: "#ffffff",
                            color: "#0f172a",
                            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.08)",
                          }
                        : {
                            backgroundColor: "transparent",
                            color: "#64748b",
                          }
                    }
                  >
                    Activity {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Prominent Live Response Counter + Stage Toggle */}
            <div className="flex items-center gap-3">
              <div
                className="h-10 px-4 rounded-xl flex items-center gap-2 font-bold text-sm"
                style={{
                  backgroundColor: "#f0fdf4",
                  border: "1.5px solid #bbf7d0",
                  color: "#166534",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "999px",
                    backgroundColor: "#16a34a",
                    display: "inline-block",
                  }}
                />
                <Users className="w-4 h-4" />
                <span style={{ fontSize: "15px", fontWeight: 800 }}>
                  {activeResponses.length}{" "}
                  {activeResponses.length === 1 ? "Response" : "Responses"}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setHostStageView(hostStageView === "qr" ? "answers" : "qr")}
                className="h-10 px-5 rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                style={{
                  backgroundColor: "#0f172a",
                  color: "#ffffff",
                }}
              >
                {hostStageView === "qr" ? (
                  <>
                    <MessageSquare className="w-4 h-4" />
                    <span>Show Answers</span>
                  </>
                ) : (
                  <>
                    <QrCodeIcon className="w-4 h-4" />
                    <span>Show QR Code</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Stage */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-6 flex flex-col">
          {hostStageView === "qr" ? (
            /* FULL-WIDTH PURE WHITE QR STAGE */
            <div
              className="flex-1 rounded-3xl border flex flex-col items-center justify-between text-center p-6 sm:p-9"
              style={{
                backgroundColor: "#ffffff",
                borderColor: "#e2e8f0",
                boxShadow: "0 8px 30px rgba(15, 23, 42, 0.04)",
              }}
            >
              <div className="max-w-3xl space-y-2">
                <p className="text-sm font-bold" style={{ color: "#6d28d9" }}>
                  Activity {safeIdx + 1} of {questions.length}
                </p>
                <h1 className="text-2xl sm:text-4xl font-bold text-slate-900 leading-tight tracking-tight">
                  {currentQuestion?.prompt}
                </h1>
              </div>

              <div
                className="my-3 p-4 rounded-3xl flex items-center justify-center"
                style={{ backgroundColor: "#ffffff" }}
              >
                {qrSvgMarkup ? (
                  <div
                    style={{ width: "min(320px, 64vw)", height: "min(320px, 64vw)" }}
                    dangerouslySetInnerHTML={{ __html: qrSvgMarkup }}
                  />
                ) : (
                  <div
                    style={{
                      width: "min(320px, 64vw)",
                      height: "min(320px, 64vw)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <p className="font-mono text-xl sm:text-2xl font-bold text-slate-900">
                  {currentShortPath}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    downloadCurrentQrPng(
                      `${activeCode}_Activity_${safeIdx + 1}_QR.png`,
                      `Activity ${safeIdx + 1} of ${questions.length}`,
                      currentShareUrl
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-400 hover:text-slate-700 cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download QR PNG</span>
                </button>
              </div>
            </div>
          ) : (
            /* PUBLIC ANSWERS STAGE */
            <div className="flex-1 flex flex-col" style={{ gap: "18px" }}>
              {/* Question + Big Response Count Readout */}
              <div
                className="rounded-3xl border px-7 py-5 flex flex-wrap items-center justify-between gap-4"
                style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
              >
                <div className="space-y-1 flex-1" style={{ minWidth: "260px" }}>
                  <p className="text-sm font-bold" style={{ color: "#6d28d9" }}>
                    Activity {safeIdx + 1} of {questions.length}
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight tracking-tight">
                    {currentQuestion?.prompt}
                  </h1>
                </div>

                <div
                  className="rounded-2xl px-5 py-3 text-right shrink-0"
                  style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                >
                  <div
                    style={{
                      fontSize: "28px",
                      fontWeight: 800,
                      lineHeight: 1.05,
                      color: "#0f172a",
                    }}
                  >
                    {activeResponses.length}
                  </div>
                  <div className="text-sm font-semibold text-slate-500">
                    {activeResponses.length === 1 ? "Response in room" : "Responses in room"}
                  </div>
                </div>
              </div>

              {/* AUTOMATIC MINIMALIST SMART AI CONTAINER ACROSS THE TOP (Collapsible) */}
              {liveSynthesis && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-3xl"
                  style={{
                    background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)",
                    color: "#ffffff",
                    boxShadow: "0 12px 34px rgba(30, 27, 75, 0.16)",
                    padding: aiMinimizedByQ[safeIdx] ? "14px 22px" : "24px 26px",
                    transition: "padding 0.2s ease",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                      className="flex items-center gap-2 text-sm font-bold"
                      style={{ color: "#c4b5fd" }}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>HeyKudu AI • Live Collective Synthesis</span>
                    </div>

                    <div className="flex items-center gap-3">
                      {!aiMinimizedByQ[safeIdx] && (
                        <span
                          className="hidden sm:inline text-sm"
                          style={{ color: "rgba(226, 232, 240, 0.72)" }}
                        >
                          Shared patterns + quieter voices preserved
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setAiMinimizedByQ((prev) => ({
                            ...prev,
                            [safeIdx]: !prev[safeIdx],
                          }))
                        }
                        aria-expanded={!aiMinimizedByQ[safeIdx]}
                        className="cursor-pointer transition-all active:scale-95 inline-flex items-center"
                        style={{
                          gap: "6px",
                          height: "32px",
                          padding: "0 12px",
                          borderRadius: "999px",
                          backgroundColor: "rgba(255, 255, 255, 0.1)",
                          border: "1px solid rgba(255, 255, 255, 0.18)",
                          color: "#e2e8f0",
                          fontSize: "12px",
                          fontWeight: 600,
                        }}
                      >
                        {aiMinimizedByQ[safeIdx] ? (
                          <>
                            <span>Expand</span>
                            <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            <span>Minimize</span>
                            <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {!aiMinimizedByQ[safeIdx] && (
                    <div
                      className="grid"
                      style={{
                        gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                        gap: "16px",
                        marginTop: "18px",
                      }}
                    >
                      {liveSynthesis.themes.map((theme, tIdx) => (
                        <div
                          key={tIdx}
                          className="rounded-2xl p-4 space-y-1.5"
                          style={{
                            backgroundColor: "rgba(255, 255, 255, 0.08)",
                            border: "1px solid rgba(255, 255, 255, 0.14)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-base font-bold" style={{ color: "#ffffff" }}>
                              {theme.title}
                            </span>
                            {theme.share && (
                              <span
                                className="text-xs font-bold px-2.5 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: "rgba(167, 139, 250, 0.25)",
                                  color: "#ede9fe",
                                }}
                              >
                                {theme.share}
                              </span>
                            )}
                          </div>
                          <p
                            className="text-sm leading-relaxed"
                            style={{ color: "rgba(241, 245, 249, 0.85)" }}
                          >
                            {theme.insight}
                          </p>
                        </div>
                      ))}

                      {liveSynthesis.distinctiveVoice && (
                        <div
                          className="rounded-2xl p-4 space-y-1.5"
                          style={{
                            backgroundColor: "rgba(16, 185, 129, 0.12)",
                            border: "1px solid rgba(110, 231, 183, 0.32)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-base font-bold" style={{ color: "#a7f3d0" }}>
                              Distinctive / Quieter Angle
                            </span>
                          </div>
                          <p className="text-sm leading-relaxed" style={{ color: "#ecfdf5" }}>
                            “{liveSynthesis.distinctiveVoice}”
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              )}

              {/* Individual Response Cards */}
              {activeResponses.length === 0 ? (
                <div
                  className="flex-1 rounded-3xl border p-12 flex items-center justify-center text-center"
                  style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
                >
                  <p className="text-lg font-medium text-slate-400">Waiting for responses...</p>
                </div>
              ) : (
                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                    gap: "16px",
                  }}
                >
                  <AnimatePresence initial={false}>
                    {activeResponses.map((resp) => (
                      <motion.div
                        key={resp.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl border p-6"
                        style={{
                          backgroundColor: "#ffffff",
                          borderColor: "#e2e8f0",
                          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.03)",
                        }}
                      >
                        <p className="text-base font-medium text-slate-900 leading-relaxed whitespace-pre-wrap">
                          {resp.response_text}
                        </p>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Subtle Facilitator Footer Actions (responses-only CSV export + per-question reset) */}
        <footer
          className="w-full max-w-6xl mx-auto px-6 pb-4 pt-1 flex items-center justify-end"
          style={{ gap: "8px" }}
        >
          <button
            type="button"
            disabled={exportingCsv}
            onClick={handleHostExportCsv}
            className="cursor-pointer transition-colors"
            style={{
              fontSize: "11px",
              fontWeight: 500,
              color: "#94a3b8",
              opacity: 0.68,
              background: "transparent",
              border: "none",
              padding: "2px 4px",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.opacity = "1";
              e.currentTarget.style.color = "#64748b";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.opacity = "0.68";
              e.currentTarget.style.color = "#94a3b8";
            }}
          >
            {exportingCsv ? "Exporting…" : "Export CSV"}
          </button>

          <span style={{ fontSize: "11px", color: "#cbd5e1", opacity: 0.7 }}>·</span>

          {confirmClearIdx === safeIdx ? (
            <div
              className="flex items-center"
              style={{ gap: "8px", fontSize: "11px", color: "#64748b" }}
            >
              <span>Clear Activity {safeIdx + 1}?</span>
              <button
                type="button"
                disabled={clearingResponses}
                onClick={() => handleHostClearQuestionResponses(safeIdx)}
                className="cursor-pointer transition-opacity"
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: "#dc2626",
                  background: "transparent",
                  border: "none",
                  padding: "2px 4px",
                  opacity: clearingResponses ? 0.5 : 1,
                }}
              >
                {clearingResponses ? "Clearing…" : "Confirm"}
              </button>
              <span style={{ color: "#cbd5e1" }}>·</span>
              <button
                type="button"
                disabled={clearingResponses}
                onClick={() => setConfirmClearIdx(null)}
                className="cursor-pointer"
                style={{
                  fontSize: "11px",
                  fontWeight: 500,
                  color: "#94a3b8",
                  background: "transparent",
                  border: "none",
                  padding: "2px 4px",
                }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearIdx(safeIdx)}
              className="cursor-pointer transition-colors"
              style={{
                fontSize: "11px",
                fontWeight: 500,
                color: "#94a3b8",
                opacity: 0.68,
                background: "transparent",
                border: "none",
                padding: "2px 4px",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.opacity = "1";
                e.currentTarget.style.color = "#64748b";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.opacity = "0.68";
                e.currentTarget.style.color = "#94a3b8";
              }}
            >
              Clear Activity {safeIdx + 1} responses
            </button>
          )}
        </footer>

        {toastBanner}
      </div>
    );
  }

  /* ============================================================================
     PARTICIPANT MOBILE SCREEN (/heltasa/1, /heltasa/2, /heltasa/3)
     ============================================================================ */
  const alreadySubmittedText = submittedByQuestion[safeIdx];
  const currentDraft = drafts[safeIdx] || "";
  const hasNextActivity = safeIdx < questions.length - 1;
  const allActivitiesCompleted =
    questions.length > 0 && questions.every((_, i) => Boolean(submittedByQuestion[i]));
  const canBrowseAboutSite = showThankYouScreen || allActivitiesCompleted || leadSaved;

  const brandLogoContent = (
    <>
      <div
        className="p-1.5 rounded-xl"
        style={{ backgroundColor: "rgba(255, 255, 255, 0.2)" }}
      >
        <img
          src={kuduWhiteLogo}
          alt="heykudu"
          style={{ width: "20px", height: "20px", objectFit: "contain" }}
        />
      </div>
      <span className="text-lg font-extrabold tracking-tight text-white">heykudu</span>
    </>
  );

  return (
    <div
      className="min-h-screen text-white flex flex-col"
      style={{
        background: "linear-gradient(180deg, #7c3aed 0%, #4f46e5 52%, #6d28d9 100%)",
        touchAction: "manipulation",
      }}
    >
      {/* Clear Activity Tabs at Top */}
      <header className="w-full max-w-lg mx-auto px-5 pt-5 pb-2 space-y-4">
        <div className="flex items-center justify-between">
          {canBrowseAboutSite ? (
            <Link
              href="/?utm_source=heltasa_workshop&utm_medium=header_logo&utm_campaign=heltasa_2026"
              className="flex items-center gap-2.5 cursor-pointer active:scale-95 transition-transform"
              style={{ textDecoration: "none", color: "#ffffff" }}
            >
              {brandLogoContent}
            </Link>
          ) : (
            <div className="flex items-center gap-2.5">{brandLogoContent}</div>
          )}

          {showThankYouScreen && (
            <button
              type="button"
              onClick={() => setShowThankYouScreen(false)}
              className="text-sm font-semibold px-3 py-1.5 rounded-full cursor-pointer"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.16)", color: "#ffffff" }}
            >
              View Answers
            </button>
          )}
        </div>

        {!showThankYouScreen && (
          <div
            className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl"
            style={{ backgroundColor: "rgba(255, 255, 255, 0.16)" }}
          >
            {questions.map((q, idx) => {
              const isDone = Boolean(submittedByQuestion[idx]);
              const isCurr = idx === safeIdx;
              return (
                <button
                  key={q.index}
                  type="button"
                  onClick={() => {
                    setSelectedQuestionIdx(idx);
                    if (typeof window !== "undefined" && activeCode === "HELTASA") {
                      window.history.replaceState({}, document.title, `/heltasa/${idx + 1}`);
                    }
                  }}
                  className="h-10 rounded-xl text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  style={
                    isCurr
                      ? { backgroundColor: "#ffffff", color: "#4c1d95" }
                      : { backgroundColor: "transparent", color: "rgba(255, 255, 255, 0.9)" }
                  }
                >
                  <span>Activity {idx + 1}</span>
                  {isDone && (
                    <Check
                      className="w-4 h-4"
                      style={{ color: isCurr ? "#059669" : "#a7f3d0" }}
                      strokeWidth={2.5}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-5 py-4 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {showThankYouScreen ? (
            <motion.div
              key="heykudu-thank-you"
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
              className="rounded-3xl shadow-2xl space-y-6 text-center"
              style={{
                backgroundColor: "#ffffff",
                color: "#0f172a",
                padding: "30px 24px",
              }}
            >
              <div className="flex flex-col items-center space-y-4">
                <div className="relative flex items-center justify-center">
                  <motion.div
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: [1, 1.18, 1], opacity: [0.35, 0.15, 0.35] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                    style={{
                      position: "absolute",
                      width: "84px",
                      height: "84px",
                      borderRadius: "999px",
                      background: "linear-gradient(135deg, #a855f7 0%, #6366f1 100%)",
                    }}
                  />
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.08 }}
                    style={{
                      position: "relative",
                      width: "68px",
                      height: "68px",
                      borderRadius: "999px",
                      background: "linear-gradient(135deg, #6d28d9 0%, #4f46e5 100%)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: "0 10px 25px rgba(109, 40, 217, 0.35)",
                    }}
                  >
                    <motion.svg
                      viewBox="0 0 24 24"
                      style={{ width: "32px", height: "32px", color: "#ffffff" }}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                    >
                      <motion.path
                        d="M20 6L9 17l-5-5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.45, delay: 0.2 }}
                      />
                    </motion.svg>
                  </motion.div>
                </div>

                <div className="space-y-2">
                  <motion.h1
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.18 }}
                    className="text-3xl font-bold text-slate-900 tracking-tight"
                  >
                    Thank you!
                  </motion.h1>
                  <motion.p
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.26 }}
                    className="text-base text-slate-600 leading-relaxed"
                  >
                    Your insights are live with the workshop.{" "}
                    <strong className="text-slate-900">HeyKudu</strong> helps universities make
                    student thinking, reflection, and real-world judgement visible.
                  </motion.p>
                </div>
              </div>

              {leadSaved ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4"
                >
                  <div
                    className="rounded-2xl p-5 space-y-2"
                    style={{ backgroundColor: "#f5f3ff", border: "1.5px solid #ddd6fe" }}
                  >
                    <p className="text-base font-bold" style={{ color: "#5b21b6" }}>
                      ✓ You’re connected with HeyKudu
                    </p>
                    <p className="text-sm text-slate-600">
                      Enjoy the rest of the HELTASA workshop — or explore how HeyKudu works below.
                    </p>
                  </div>

                  <Link
                    href="/?utm_source=heltasa_workshop&utm_medium=thank_you_cta&utm_campaign=heltasa_2026"
                    className="w-full h-14 rounded-xl text-white font-bold shadow-lg flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                    style={{
                      background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
                      color: "#ffffff",
                      fontSize: "16px",
                      textDecoration: "none",
                    }}
                  >
                    <span>Explore HeyKudu</span>
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                </motion.div>
              ) : (
                <motion.form
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.32 }}
                  onSubmit={handleSaveHeltasaLead}
                  className="space-y-4 text-left"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="heltasa-lead-email"
                      className="block text-sm font-bold text-slate-800"
                    >
                      Explore HeyKudu for your university
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-5 h-5 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ left: "14px" }}
                      />
                      <input
                        id="heltasa-lead-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={leadEmail}
                        onChange={(e) => {
                          setLeadEmail(e.target.value);
                          if (leadError) setLeadError(null);
                        }}
                        placeholder="name@university.ac.za"
                        className="w-full h-14 pr-4 rounded-xl border-2 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500"
                        style={{ paddingLeft: "44px", fontSize: "16px" }}
                      />
                    </div>
                  </div>

                  <label
                    className="flex items-start gap-3 cursor-pointer select-none"
                    style={{ fontSize: "14px", color: "#475569", lineHeight: 1.45 }}
                  >
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => {
                        setTermsAccepted(e.target.checked);
                        if (leadError) setLeadError(null);
                      }}
                      className="mt-0.5 rounded accent-purple-600 cursor-pointer shrink-0"
                      style={{ width: "18px", height: "18px" }}
                    />
                    <span>
                      I accept the{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalModalTab("terms");
                        }}
                        className="font-semibold underline cursor-pointer"
                        style={{ color: "#6d28d9", background: "none", border: "none", padding: 0 }}
                      >
                        Terms &amp; Conditions
                      </button>{" "}
                      and{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalModalTab("privacy");
                        }}
                        className="font-semibold underline cursor-pointer"
                        style={{ color: "#6d28d9", background: "none", border: "none", padding: 0 }}
                      >
                        POPIA Privacy Policy
                      </button>
                      .
                    </span>
                  </label>

                  {leadError && (
                    <div
                      className="rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-sm font-medium"
                      style={{
                        backgroundColor: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#b91c1c",
                      }}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{leadError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={leadSubmitting}
                    className="w-full h-14 rounded-xl text-white font-bold shadow-lg flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                    style={{
                      background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
                      color: "#ffffff",
                      fontSize: "16px",
                    }}
                  >
                    {leadSubmitting ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <span>Stay Connected</span>
                        <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </motion.form>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={safeIdx}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6"
              style={{ backgroundColor: "#ffffff", color: "#0f172a" }}
            >
              <div className="space-y-2">
                <p className="text-sm font-bold" style={{ color: "#6d28d9" }}>
                  Activity {safeIdx + 1} of {questions.length}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight tracking-tight">
                  {currentQuestion?.prompt}
                </h1>
              </div>

              {alreadySubmittedText ? (
                <div className="space-y-4">
                  <div
                    className="rounded-2xl p-5 space-y-2"
                    style={{ backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0" }}
                  >
                    <div
                      className="flex items-center gap-2 font-bold text-base"
                      style={{ color: "#065f46" }}
                    >
                      <Check className="w-5 h-5" style={{ color: "#059669" }} />
                      <span>Submitted</span>
                    </div>
                    <p className="text-base text-slate-700 leading-relaxed">
                      “{alreadySubmittedText}”
                    </p>
                  </div>

                  {hasNextActivity ? (
                    <button
                      type="button"
                      onClick={() => {
                        const next = safeIdx + 1;
                        setSelectedQuestionIdx(next);
                        if (typeof window !== "undefined" && activeCode === "HELTASA") {
                          window.history.replaceState({}, document.title, `/heltasa/${next + 1}`);
                        }
                      }}
                      className="w-full h-14 rounded-xl text-white font-bold flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                      style={{
                        background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
                        fontSize: "16px",
                      }}
                    >
                      <span>Next: Activity {safeIdx + 2}</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowThankYouScreen(true)}
                      className="w-full h-14 rounded-xl text-white font-bold flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                      style={{
                        background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
                        fontSize: "16px",
                      }}
                    >
                      <span>Finish</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleParticipantSubmit} className="space-y-4">
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={currentDraft}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [safeIdx]: e.target.value }))
                    }
                    placeholder="Type your short answer..."
                    className="w-full rounded-xl p-4 border-2 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500 transition-all resize-none"
                    style={{ fontSize: "16px", lineHeight: "1.5" }}
                  />

                  <button
                    type="submit"
                    disabled={submittingAnswer || !currentDraft.trim()}
                    className="w-full h-14 rounded-xl disabled:opacity-50 text-white font-bold shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer"
                    style={{
                      background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
                      color: "#ffffff",
                      fontSize: "16px",
                    }}
                  >
                    {submittingAnswer ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <span>Submit</span>
                        <Send className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </form>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <WorkshopLegalModal
        open={legalModalTab !== null}
        initialTab={legalModalTab || "terms"}
        onClose={() => setLegalModalTab(null)}
        onAcceptBoth={() => {
          setTermsAccepted(true);
          setLegalModalTab(null);
        }}
      />

      {toastBanner}
    </div>
  );
}
