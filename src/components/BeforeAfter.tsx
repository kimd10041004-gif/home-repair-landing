"use client";

import { useRef, useState } from "react";

export type CompareItem = { before: string; after: string; caption: string; altBefore: string; altAfter: string };

// 가운데 손잡이를 밀어서 철거 전/후를 비교한다. 키보드(좌우 화살표)도 지원.
export function CompareSlider({ item }: { item: CompareItem }) {
  const [pos, setPos] = useState(50);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function setFromX(clientX: number) {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  }

  return (
    <figure className="compare">
      <div
        className="compare-box"
        ref={boxRef}
        onPointerDown={(e) => { dragging.current = true; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); setFromX(e.clientX); }}
        onPointerMove={(e) => { if (dragging.current) setFromX(e.clientX); }}
        onPointerUp={() => { dragging.current = false; }}
        onPointerCancel={() => { dragging.current = false; }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.after} alt={item.altAfter} loading="lazy" draggable={false} />
        <div className="compare-before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.before} alt={item.altBefore} loading="lazy" draggable={false} />
        </div>
        <span className="compare-tag before">철거 전</span>
        <span className="compare-tag after">철거 후</span>
        <div className="compare-handle" style={{ left: `${pos}%` }} aria-hidden="true"><span /></div>
        <input
          className="compare-range"
          type="range"
          min={0}
          max={100}
          value={Math.round(pos)}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label={`${item.caption} 전후 비교 위치`}
        />
      </div>
      <figcaption>{item.caption}</figcaption>
    </figure>
  );
}

export default function BeforeAfter({ items }: { items: CompareItem[] }) {
  return <div className="compare-row">{items.map((it) => <CompareSlider key={it.caption} item={it} />)}</div>;
}
