import React from 'react';

/**
 * Generates a crisp deterministic QR-style SVG badge based on an exam code/URL.
 */
export const QrCodeSvg: React.FC<{ value: string; size?: number }> = ({
  value,
  size = 136,
}) => {
  const grid = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inBox = (br: number, bc: number) =>
      r >= br && r < br + 7 && c >= bc && c < bc + 7;
    return inBox(0, 0) || inBox(0, grid - 7) || inBox(grid - 7, 0);
  };

  const finderCell = (r: number, c: number, br: number, bc: number) => {
    const lr = r - br;
    const lc = c - bc;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const cells: { r: number; c: number }[] = [];
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      let on = false;
      if (r < 7 && c < 7) on = finderCell(r, c, 0, 0);
      else if (r < 7 && c >= grid - 7) on = finderCell(r, c, 0, grid - 7);
      else if (r >= grid - 7 && c < 7) on = finderCell(r, c, grid - 7, 0);
      else if (isFinder(r, c)) on = false;
      else if (r === 6 || c === 6) on = (r + c) % 2 === 0;
      else {
        const seed = (hash ^ ((r + 1) * 73856093) ^ ((c + 1) * 19349663)) >>> 0;
        on = seed % 5 < 2 || (r * c + (hash & 7)) % 7 === 0;
      }
      if (on) cells.push({ r, c });
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${grid + 4} ${grid + 4}`}
      className="rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
      aria-label={`Mã QR đề thi ${value}`}
    >
      <rect x="-2" y="-2" width={grid + 4} height={grid + 4} fill="#FFFFFF" />
      {cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.c}
          y={cell.r}
          width={0.95}
          height={0.95}
          rx={0.18}
          fill="#1E3A8A"
        />
      ))}
    </svg>
  );
};
