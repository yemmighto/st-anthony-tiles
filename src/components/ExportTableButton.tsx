"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import styles from "./ExportTableButton.module.css";

/**
 * Finds a table in the DOM by data-export-table attribute,
 * parses its rows and cells, and downloads a CSV.
 *
 * Add data-export-table="report-name" to <table> and this button
 * will automatically pick it up.
 */
export default function ExportTableButton({
  tableId,
  filename,
  label = "Export CSV",
}: {
  tableId: string;
  filename: string;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);

  function handleExport() {
    setBusy(true);
    try {
      const table = document.querySelector<HTMLTableElement>(
        `[data-export-table="${tableId}"]`
      );
      if (!table) {
        alert("No table found to export.");
        return;
      }

      const rows: string[][] = [];

      // Header
      const headerCells = table.querySelectorAll<HTMLTableCellElement>("thead th");
      if (headerCells.length > 0) {
        rows.push(Array.from(headerCells).map((c) => (c.innerText || "").trim()));
      }

      // Body
      const bodyRows = table.querySelectorAll<HTMLTableRowElement>("tbody tr");
      bodyRows.forEach((tr) => {
        const cells = tr.querySelectorAll<HTMLTableCellElement>("td");
        rows.push(Array.from(cells).map((c) => (c.innerText || "").trim()));
      });

      if (rows.length === 0) {
        alert("Nothing to export.");
        return;
      }

      const csv = rows
        .map((r) =>
          r
            .map((cell) => {
              if (
                cell.includes(",") ||
                cell.includes('"') ||
                cell.includes("\n") ||
                cell !== cell.trim()
              ) {
                return `"${cell.replace(/"/g, '""')}"`;
              }
              return cell;
            })
            .join(",")
        )
        .join("\r\n");

      const blob = new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      className={styles.btn}
      onClick={handleExport}
      disabled={busy}
    >
      <Download size={14} />
      <span>{busy ? "Exporting…" : label}</span>
    </button>
  );
}
