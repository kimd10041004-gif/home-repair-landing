"use client";

export default function PrintButton() {
  return <button type="button" className="calc-secondary" style={{ width: "100%" }} onClick={() => window.print()}>확인서 저장 · 인쇄</button>;
}
