"use client";

import { useEffect, useState } from "react";
import styles from "./login.module.css";

type Tile = {
  id: string;
  label: string;
  sublabel: string | null;
  imageUrl: string;
};

type Placeholder = {
  id: string;
  label: string;
  className: string;
};

const PLACEHOLDERS: Placeholder[] = [
  { id: "ph-terracotta", label: "Terracotta", className: styles.tileTerracotta },
  { id: "ph-marble", label: "Marble", className: styles.tileMarble },
  { id: "ph-mosaic", label: "Mosaic", className: styles.tileMosaic },
  { id: "ph-slate", label: "Slate", className: styles.tileSlate },
  { id: "ph-encaustic", label: "Encaustic", className: styles.tileEncaustic },
  { id: "ph-fluted", label: "Fluted", className: styles.tileFluted },
];

type DisplayTile = {
  key: string;
  label: string;
  sublabel: string | null;
  imageUrl: string | null;
  className: string | null;
};

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickSix(tiles: Tile[]): DisplayTile[] {
  const real = shuffle(tiles);
  const placeholders = shuffle(PLACEHOLDERS);
  const result: DisplayTile[] = [];

  // Fill with real images first (up to 6)
  for (const t of real) {
    if (result.length >= 6) break;
    result.push({
      key: t.id,
      label: t.label,
      sublabel: t.sublabel,
      imageUrl: t.imageUrl,
      className: null,
    });
  }

  // Fill remaining slots with CSS placeholders
  for (const p of placeholders) {
    if (result.length >= 6) break;
    result.push({
      key: p.id,
      label: p.label,
      sublabel: null,
      imageUrl: null,
      className: p.className,
    });
  }

  // Shuffle final order so real image isn't always tile 1
  return shuffle(result);
}

const ONE_HOUR_MS = 60 * 60 * 1000;

export default function TileShowcase({ tiles }: { tiles: Tile[] }) {
  const [display, setDisplay] = useState<DisplayTile[]>(() => pickSix(tiles));

  useEffect(() => {
    const interval = setInterval(() => {
      setDisplay(pickSix(tiles));
    }, ONE_HOUR_MS);
    return () => clearInterval(interval);
  }, [tiles]);

  return (
    <div className={styles.showcase} aria-hidden="true">
      {display.map((t) => (
        <div key={t.key} className={styles.tileCard}>
          <div
            className={`${styles.tileImage} ${
              t.className ? t.className : ""
            }`}
          >
            {t.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.imageUrl} alt={t.label} />
            )}
          </div>
          <div className={styles.tileLabel}>
            {t.label}
            {t.sublabel && (
              <span className={styles.tileSublabel}>{t.sublabel}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
