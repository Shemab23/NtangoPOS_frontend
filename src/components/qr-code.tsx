"use client";

import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** Offline QR renderer: the matrix is generated in the browser, no image service is called. */
export function QrCode({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const matrix = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    const rects: Array<{ x: number; y: number }> = [];
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) rects.push({ x: col, y: row });
      }
    }
    return { count, rects };
  }, [value]);

  const quiet = 2;
  const size = matrix.count + quiet * 2;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={size} height={size} fill="#ffffff" />
      <g fill="#141917" transform={`translate(${quiet} ${quiet})`}>
        {matrix.rects.map((cell) => (
          <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" />
        ))}
      </g>
    </svg>
  );
}
