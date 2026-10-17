"use client";

import styles from "./order-print.module.css";

export default function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button className={styles.printBtn} onClick={() => window.print()}>
      {label}
    </button>
  );
}
