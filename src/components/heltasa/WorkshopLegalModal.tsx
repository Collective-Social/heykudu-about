"use client";

import React, { useState, useEffect } from "react";
import { Scale, Shield, X, Check } from "lucide-react";

export type WorkshopLegalTab = "terms" | "privacy";

export const LEGAL_VERSION =
  "2026.11 (POPIA, HPCSA, National Health Act & Higher Education Edition)";

interface WorkshopLegalModalProps {
  open: boolean;
  initialTab?: WorkshopLegalTab;
  onClose: () => void;
  onAcceptBoth: () => void;
}

export function WorkshopLegalModal({
  open,
  initialTab = "terms",
  onClose,
  onAcceptBoth,
}: WorkshopLegalModalProps) {
  const [activeTab, setActiveTab] = useState<WorkshopLegalTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "620px",
          maxHeight: "86vh",
          backgroundColor: "#ffffff",
          color: "#0f172a",
          borderRadius: "24px",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.35)",
        }}
      >
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #6d28d9 0%, #4338ca 100%)",
            color: "#ffffff",
            padding: "20px 24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              {activeTab === "terms" ? (
                <Scale style={{ width: "22px", height: "22px" }} />
              ) : (
                <Shield style={{ width: "22px", height: "22px" }} />
              )}
              <div>
                <div style={{ fontSize: "18px", fontWeight: 700, lineHeight: 1.25 }}>
                  {activeTab === "terms" ? "Terms & Conditions" : "POPIA Privacy Policy"}
                </div>
                <div style={{ fontSize: "12px", opacity: 0.85, marginTop: "2px" }}>
                  HeyKudu (about.heykudu.com)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              style={{
                background: "rgba(255,255,255,0.16)",
                border: "none",
                borderRadius: "999px",
                width: "36px",
                height: "36px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                cursor: "pointer",
              }}
            >
              <X style={{ width: "18px", height: "18px" }} />
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "6px",
              marginTop: "14px",
              padding: "4px",
              borderRadius: "14px",
              backgroundColor: "rgba(255,255,255,0.14)",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("terms")}
              style={{
                height: "38px",
                borderRadius: "10px",
                border: "none",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
                backgroundColor: activeTab === "terms" ? "#ffffff" : "transparent",
                color: activeTab === "terms" ? "#4c1d95" : "#ffffff",
              }}
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("privacy")}
              style={{
                height: "38px",
                borderRadius: "10px",
                border: "none",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
                backgroundColor: activeTab === "privacy" ? "#ffffff" : "transparent",
                color: activeTab === "privacy" ? "#4c1d95" : "#ffffff",
              }}
            >
              POPIA Privacy Policy
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          style={{
            padding: "22px 24px",
            overflowY: "auto",
            fontSize: "14px",
            lineHeight: 1.6,
            color: "#334155",
          }}
        >
          {activeTab === "terms" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <p>
                <strong style={{ color: "#0f172a" }}>1. Workshop Participation:</strong> Live
                responses submitted during a HeyKudu workshop pulse session are anonymous by default
                and displayed to the workshop group and facilitator for educational discussion and
                live collective synthesis.
              </p>
              <p>
                <strong style={{ color: "#0f172a" }}>2. Optional Institutional Contact:</strong>{" "}
                Providing your email address on the completion screen is optional and authorizes
                HeyKudu to share follow-up resources on higher-education assessment, reflection, and
                institutional pilots. You may opt out at any time in one click.
              </p>
              <p>
                <strong style={{ color: "#0f172a" }}>3. Responsible Use:</strong> Please do not
                include confidential personal or student-identifiable information in public live
                workshop responses.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <p>
                <strong style={{ color: "#0f172a" }}>1. POPIA Compliance:</strong> HeyKudu processes
                personal information strictly in accordance with South Africa&apos;s Protection of
                Personal Information Act (POPIA, Act 4 of 2013).
              </p>
              <p>
                <strong style={{ color: "#0f172a" }}>2. Data Minimization &amp; Separation:</strong>{" "}
                Anonymous workshop activity responses are stored separately from your optional
                contact email. Your email is never linked publicly to your workshop answers.
              </p>
              <p>
                <strong style={{ color: "#0f172a" }}>3. Your Rights &amp; Removal:</strong> You may
                request access, correction, or deletion of your contact details at any time by
                emailing{" "}
                <a href="mailto:hello@heykudu.com" style={{ color: "#6d28d9", fontWeight: 600 }}>
                  hello@heykudu.com
                </a>
                .
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
            backgroundColor: "#f8fafc",
          }}
        >
          <button
            type="button"
            onClick={onAcceptBoth}
            style={{
              height: "46px",
              padding: "0 20px",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
              color: "#ffffff",
              fontSize: "15px",
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <Check style={{ width: "18px", height: "18px" }} />
            <span>Accept &amp; Continue</span>
          </button>
        </div>
      </div>
    </div>
  );
}
