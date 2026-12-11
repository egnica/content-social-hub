"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import styles from "@/components/ui.module.css";
import { INSTAGRAM_CROP_RATIOS } from "@/lib/instagram-crop-logic";

export default function InstagramImageCrop({ asset, existingCrop, busy, onApply, onCancel }) {
  const [ratio, setRatio] = useState(existingCrop?.ratio || "4:5");
  const [x, setX] = useState(existingCrop?.x ?? 50);
  const [y, setY] = useState(existingCrop?.y ?? 50);
  const [loaded, setLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const preset = INSTAGRAM_CROP_RATIOS.find((item) => item.value === ratio);
  const src = asset.previewUrl || `/api/media/${asset._id}/url`;
  return (
    <section className={styles.instagramCropPanel} aria-label="Crop Instagram photo">
      <div className={styles.sectionHeader}>
        <h3>Crop for Instagram</h3>
        <p>Adjust the framing. Only this Instagram destination will use the cropped copy.</p>
      </div>
      <label className={styles.field}>
        <span className={styles.label}>Aspect ratio</span>
        <select className={styles.input} value={ratio} onChange={(event) => setRatio(event.target.value)} disabled={busy}>
          {INSTAGRAM_CROP_RATIOS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <div className={styles.instagramCropFrame} style={{ aspectRatio: `${preset.width} / ${preset.height}` }}>
        <img src={src} alt="Photo crop preview" onLoad={() => { setLoaded(true); setImageError(false); }}
          onError={() => setImageError(true)}
          style={{ objectPosition: `${x}% ${y}%` }} />
      </div>
      {imageError ? <p className={styles.errorNotice}>Unable to load the photo preview. Reopen the editor and try again.</p> : null}
      <label className={styles.field}>
        <span className={styles.label}>Horizontal position</span>
        <input type="range" min="0" max="100" value={x} disabled={busy} onChange={(event) => setX(Number(event.target.value))} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Vertical position</span>
        <input type="range" min="0" max="100" value={y} disabled={busy} onChange={(event) => setY(Number(event.target.value))} />
      </label>
      <div className={styles.formActions}>
        <button type="button" className={styles.buttonSecondary} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={styles.buttonSecondary} disabled={busy} onClick={() => { setX(50); setY(50); }}>Center photo</button>
        <button type="button" className={styles.button} disabled={busy || !loaded || imageError}
          onClick={() => onApply({ ratio, x, y })}>{busy ? "Creating crop…" : "Apply crop"}</button>
      </div>
    </section>
  );
}
