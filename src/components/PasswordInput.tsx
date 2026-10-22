"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/**
 * Password input with a show/hide toggle icon.
 *
 * Usage:
 *   <PasswordInput
 *     id="password"
 *     value={password}
 *     onChange={setPassword}
 *     className={styles.input}
 *     placeholder="••••••••"
 *     autoComplete="current-password"
 *     required
 *   />
 */
export default function PasswordInput({
  id,
  value,
  onChange,
  className,
  placeholder,
  autoComplete,
  required,
  autoFocus,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  autoFocus?: boolean;
}) {
  const [show, setShow] = useState(false);

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <input
        id={id}
        className={className}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          paddingRight: 44,
          width: "100%",
          boxSizing: "border-box",
        }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        title={show ? "Hide password" : "Show password"}
        tabIndex={-1}
        // Prevent button from stealing focus from the input — critical for
        // mobile keyboards that would otherwise close/reopen when tapped.
        onMouseDown={(e) => e.preventDefault()}
        style={{
          position: "absolute",
          right: 6,
          top: "50%",
          transform: "translateY(-50%)",
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--color-text-muted)",
          borderRadius: 4,
        }}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
