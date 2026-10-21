"use client";

import styles from "./receipt.module.css";

export default function PrintButton({ label = "Print receipt" }: { label?: string }) {
  return (
    <button className={styles.printBtn} onClick={() => window.print()}>
      {label}
    </button>
  );
}
