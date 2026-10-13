"use client";

import styles from "./receipt.module.css";

export default function PrintButton() {
  return (
    <button className={styles.printBtn} onClick={() => window.print()}>
      Print receipt
    </button>
  );
}
