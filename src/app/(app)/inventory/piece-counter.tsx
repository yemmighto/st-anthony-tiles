"use client";

import styles from "./inventory.module.css";

export function PieceCounter({
  cartons,
  pieces,
  piecesPerCarton,
  onChangeCartons,
  onChangePieces,
}: {
  cartons: number;
  pieces: number;
  piecesPerCarton: number;
  onChangeCartons: (n: number) => void;
  onChangePieces: (n: number) => void;
}) {
  const maxPieces = piecesPerCarton - 1;
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <div className={styles.field} style={{ flex: 1, marginBottom: 0 }}>
        <label className={styles.label}>Cartons</label>
        <input
          className={styles.input}
          type="number"
          min="0"
          step="1"
          value={cartons}
          onChange={(e) => {
            const v = Math.max(0, Math.floor(Number(e.target.value) || 0));
            onChangeCartons(v);
          }}
        />
      </div>
      <div className={styles.field} style={{ flex: 1, marginBottom: 0 }}>
        <label className={styles.label}>Pieces (0–{maxPieces})</label>
        <input
          className={styles.input}
          type="number"
          min="0"
          max={maxPieces}
          step="1"
          value={pieces}
          onChange={(e) => {
            const v = Math.max(
              0,
              Math.min(maxPieces, Math.floor(Number(e.target.value) || 0))
            );
            onChangePieces(v);
          }}
        />
      </div>
    </div>
  );
}
