"use client";

import { useRef, useState } from "react";

export type CompareItem = { before: string; after: string; caption: string; altBefore: string; altAfter: string };

// 가운데 손잡이를 밀어서 철거 전/후를 비교한다. 키보드(좌우 화살표)도 지원.
export function CompareSlider({ item }: { item: CompareItem }) {
  const [pos, setPos] = useState(50);
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; pos: number } | null>(null);

  function clamp(v: number) {
    return Math.min(100, Math.max(0, v));
  }
  function setFromX(clientX: number) {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return pos;
    const v = clamp(((clientX - r.left) / r.width) * 100);
    setPos(v);
    return v;
  }
  // 손가락은 움직인 거리만큼만 따라간다. 사진 위에서 세로로 스크롤할 때 경계선이 튀지 않는다.
  function moveBy(clientX: number) {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || !drag.current) return;
    setPos(clamp(drag.current.pos + ((clientX - drag.current.x) / r.width) * 100));
  }

  return (
    <figure className="compare">
      <div
        className="compare-box"
        ref={boxRef}
        onPointerDown={(e) => {
          const start = e.pointerType === "touch" ? pos : setFromX(e.clientX);
          drag.current = { x: e.clientX, pos: start };
        }}
        onPointerMove={(e) => moveBy(e.clientX)}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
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
