"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Preset = "today" | "7d" | "mtd" | "30d" | "ytd";

function computePreset(preset: Preset): { from: string; to: string } {
  const now = new Date();
  const toStr = now.toISOString().slice(0, 10);

  if (preset === "today") return { from: toStr, to: toStr };
  if (preset === "mtd") {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: from.toISOString().slice(0, 10), to: toStr };
  }
  if (preset === "ytd") {
    const from = new Date(now.getFullYear(), 0, 1);
    return { from: from.toISOString().slice(0, 10), to: toStr };
  }
  const days = preset === "7d" ? 7 : 30;
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  return { from: from.toISOString().slice(0, 10), to: toStr };
}

function detectPreset(fromStr: string, toStr: string): Preset | "custom" {
  const presets: Preset[] = ["today", "7d", "mtd", "30d", "ytd"];
  for (const p of presets) {
    const r = computePreset(p);
    if (r.from === fromStr && r.to === toStr) return p;
  }
  return "custom";
}

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "mtd", label: "This month" },
  { key: "30d", label: "30 days" },
  { key: "ytd", label: "This year" },
];

export default function RangeSelector({
  fromStr,
  toStr,
  label,
}: {
  fromStr: string;
  toStr: string;
  label: string;
}) {
  const router = useRouter();
  const [customFrom, setCustomFrom] = useState(fromStr);
  const [customTo, setCustomTo] = useState(toStr);

  const current = detectPreset(fromStr, toStr);

  function applyPreset(preset: Preset) {
    const { from, to } = computePreset(preset);
    router.push(`/dashboard?from=${from}&to=${to}`);
  }

  function applyCustom() {
    if (!customFrom || !customTo) return;
    router.push(`/dashboard?from=${customFrom}&to=${customTo}`);
  }

  const btnBase: React.CSSProperties = {
    padding: "6px 12px",
    fontSize: 12,
    fontWeight: 600,
    border: "1px solid var(--color-border)",
    borderRadius: 6,
    cursor: "pointer",
    background: "var(--color-bg)",
    color: "var(--color-text)",
  };

  return (
    <div
      style={{
        background: "white",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-md)",
        padding: "16px 20px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 12,
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span
          style={{
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--color-text-muted)",
            fontWeight: 600,
          }}
        >
          Range
        </span>
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => applyPreset(p.key)}
            style={{
              ...btnBase,
              background:
                current === p.key ? "var(--color-primary)" : "var(--color-bg)",
              color:
                current === p.key
                  ? "var(--color-primary-fg)"
                  : "var(--color-text)",
              borderColor:
                current === p.key ? "var(--color-primary)" : "var(--color-border)",
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <input
          type="date"
          value={customFrom}
          onChange={(e) => setCustomFrom(e.target.value)}
          style={{
            height: 32,
            padding: "0 8px",
            border: "1px solid var(--color-border)",
            borderRadius: 6,
            fontSize: 12,
          }}
        />
        <span style={{ fontSize: 12, color: "var(--color-text-muted)" }}>to</span>
        <input
          type="date"
          value={customTo}
          onChange={(e) => setCustomTo(e.target.value)}
          style={{
            height: 32,
            padding: "0 8px",
            border: "1px solid var(--color-border)",
            borderRadius: 6,
            fontSize: 12,
          }}
        />
        <button type="button" onClick={applyCustom} style={btnBase}>
          Apply
        </button>
      </div>

      <div
        style={{
          width: "100%",
          fontSize: 12,
          color: "var(--color-text-muted)",
          marginTop: 4,
        }}
      >
        Showing: <strong style={{ color: "var(--color-text)" }}>{label}</strong>
      </div>
    </div>
  );
}
