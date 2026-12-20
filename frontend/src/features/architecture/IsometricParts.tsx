interface IsoSlabProps {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  depth: number;
  selected?: boolean;
  topFill?: string;
  leftFill?: string;
  rightFill?: string;
}

/**
 * Reusable isometric diamond platform matching the OS Visualized cream/stone/terracotta style.
 */
export function IsoSlab({
  cx,
  cy,
  rx,
  ry,
  depth,
  selected = false,
  topFill = "var(--cream-top)",
  leftFill = "var(--stone-side)",
  rightFill = "var(--stone-shadow)",
}: IsoSlabProps) {
  const top = `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
  const left = `${cx - rx},${cy} ${cx},${cy + ry} ${cx},${cy + ry + depth} ${cx - rx},${cy + depth}`;
  const right = `${cx},${cy + ry} ${cx + rx},${cy} ${cx + rx},${cy + depth} ${cx},${cy + ry + depth}`;
  const shadow = `${cx},${cy - ry + depth + 10} ${cx + rx + 6},${cy + depth + 10} ${cx},${cy + ry + depth + 12} ${cx - rx - 6},${cy + depth + 10}`;

  return (
    <g>
      <polygon points={shadow} fill="rgba(0,0,0,0.42)" />
      <polygon points={left} fill={leftFill} stroke="var(--hardware-dark)" strokeWidth="1" />
      <polygon points={right} fill={rightFill} stroke="var(--hardware-dark)" strokeWidth="1" />
      <polygon
        points={top}
        fill={topFill}
        stroke={selected ? "var(--accent-primary)" : "var(--cream-highlight)"}
        strokeWidth={selected ? "2.5" : "1.2"}
      />
    </g>
  );
}

interface IsoBoxProps {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  height: number;
  topFill?: string;
  leftFill?: string;
  rightFill?: string;
}

export function IsoBox({
  cx,
  cy,
  rx,
  ry,
  height,
  topFill = "var(--cream-highlight)",
  leftFill = "var(--accent-primary)",
  rightFill = "#9e5132",
}: IsoBoxProps) {
  const topY = cy - height;
  const top = `${cx},${topY - ry} ${cx + rx},${topY} ${cx},${topY + ry} ${cx - rx},${topY}`;
  const left = `${cx - rx},${topY} ${cx},${topY + ry} ${cx},${cy + ry} ${cx - rx},${cy}`;
  const right = `${cx},${topY + ry} ${cx + rx},${topY} ${cx + rx},${cy} ${cx},${cy + ry}`;

  return (
    <g>
      <polygon points={left} fill={leftFill} stroke="var(--hardware-dark)" strokeWidth="0.9" />
      <polygon points={right} fill={rightFill} stroke="var(--hardware-dark)" strokeWidth="0.9" />
      <polygon points={top} fill={topFill} stroke="var(--hardware-dark)" strokeWidth="0.8" />
    </g>
  );
}
