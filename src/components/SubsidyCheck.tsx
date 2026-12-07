"use client";

import { useState } from "react";
import { SITE } from "@/lib/constants";
import { CLOSING_OPTIONS, manwon, subsidyCap, type ClosingWhen } from "@/lib/pricing";

type Answer = "yes" | "no" | "unsure";

// 각 질문의 "통과" 답은 yes. 근거: 2026 희망리턴패키지 원스톱폐업지원 점포철거비 공고(생활법령 정리).
const QUESTIONS: { id: string; q: string; sub: string; fail: string; howTo: string }[] = [
  { id: "days", q: "사업자등록 후 60일 이상 운영했나요?", sub: "개업일부터 폐업일(또는 신청일)까지", fail: "운영 기간이 60일이 안 되면 신청할 수 없어요.", howTo: "사업자등록증의 개업일을 확인해 보세요." },
  { id: "rent", q: "임대료를 내는 임차 점포인가요?", sub: "내 건물이거나 무상으로 빌린 곳은 제외돼요", fail: "자가 건물이나 무상 임대차는 지원 대상이 아니에요.", howTo: "임대차계약서에 보증금·월세가 적혀 있는지 보세요." },
  { id: "use", q: "건축물대장상 상가(근린생활시설 등)인가요?", sub: "주택·아파트 같은 주거용은 제외돼요", fail: "건축물대장상 주거용이면 원칙적으로 제외예요. 실제 상업시설로 쓴 게 공단 현장 확인으로 인정되면 예외가 있어요.", howTo: "정부24에서 건축물대장을 무료로 떼어 '주용도'를 보세요." },
  { id: "first", q: "점포철거비 지원을 받은 적이 없나요?", sub: "1인 1회만 받을 수 있어요", fail: "점포철거비는 한 사람당 한 번만 받을 수 있어요.", howTo: "예전에 받았는지 모르겠다면 공단 콜센터(1533-0100)에 물어보세요." },
  { id: "move", q: "이전이나 같은 자리 재창업이 아닌가요?", sub: "단순 이전, 3년 안 같은 자리 재창업은 제외돼요", fail: "폐업이 아닌 이전이나 같은 자리 재창업은 지원되지 않아요.", howTo: "" },
  { id: "dup", q: "지자체 등 다른 곳의 철거비 지원을 안 받나요?", sub: "같은 비용을 두 번 지원받을 수 없어요", fail: "다른 정부·지자체의 점포철거 지원과 중복되면 제외되고, 나중에 환수될 수 있어요.", howTo: "구청·시청 소상공인 지원 담당에 확인해 보세요." },
];

const LABEL: Record<Answer, string> = { yes: "네", no: "아니요", unsure: "잘 모름" };

export default function SubsidyCheck() {
  const [when, setWhen] = useState<ClosingWhen | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});

  const answered = (when ? 1 : 0) + Object.keys(answers).length;
  const total = QUESTIONS.length + 1;
  const done = answered === total;
  const fails = QUESTIONS.filter((q) => answers[q.id] === "no");
  const unsure = QUESTIONS.filter((q) => answers[q.id] === "unsure");
  const tooOld = when === "old";

  let verdict: { tone: "ok" | "maybe" | "no"; title: string; body: string } | null = null;
  if (done) {
    if (tooOld || fails.length > 0) verdict = { tone: "no", title: "지금 조건으로는 어려워 보여요.", body: "아래 이유를 확인해 보세요. 그래도 철거 견적은 똑같이 받아보실 수 있어요." };
    else if (unsure.length > 0) verdict = { tone: "maybe", title: "확인할 게 조금 남았어요.", body: "잘 모르는 항목만 확인되면 대상일 가능성이 있어요. 방문 상담 때 서류를 보고 같이 확인해 드려요." };
    else verdict = { tone: "ok", title: "지원 대상일 가능성이 높아요.", body: `폐업 시기 기준 한도는 최대 ${manwon(subsidyCap(when!))}이에요. 전용면적을 넣으면 예상 지원액과 실제 부담액이 나와요.` };
  }

  return (
    <div className="check">
      <div className="check-progress" aria-live="polite"><b>{answered}/{total}</b> 확인했어요{!done && <span> · 남은 {total - answered}개만 답하면 돼요</span>}</div>

      <fieldset className="check-q">
        <legend>언제 폐업하시나요?</legend>
        <div className="check-when">
          {CLOSING_OPTIONS.map((o) => (
            <button key={o.value} type="button" aria-pressed={when === o.value} onClick={() => setWhen(o.value)}>{o.label}</button>
          ))}
        </div>
      </fieldset>

      {QUESTIONS.map((q, i) => (
        <fieldset key={q.id} className="check-q">
          <legend><span>{String(i + 2).padStart(2, "0")}</span>{q.q}</legend>
          <p>{q.sub}</p>
          <div className="check-answers">
            {(["yes", "no", "unsure"] as Answer[]).map((a) => (
              <button key={a} type="button" aria-pressed={answers[q.id] === a} onClick={() => setAnswers({ ...answers, [q.id]: a })}>{LABEL[a]}</button>
            ))}
          </div>
        </fieldset>
      ))}

      {verdict && (
        <div className={`check-result tone-${verdict.tone}`} role="status">
          <strong>{verdict.title}</strong>
          <p>{verdict.body}</p>
          {(tooOld || fails.length > 0) && (
            <ul>
              {tooOld && <li>2022년 이전 폐업은 현재 공고의 지원 기간(2023년 1월 이후 폐업)에 들지 않아요.</li>}
              {fails.map((q) => <li key={q.id}>{q.fail}</li>)}
            </ul>
          )}
          {verdict.tone === "maybe" && (
            <ul>
              {unsure.map((q) => <li key={q.id}><b>{q.q}</b> {q.howTo}</li>)}
            </ul>
          )}
          <div className="check-actions">
            {verdict.tone !== "no" && <a className="primary-button" href="#calculator">철거비 + 지원금 같이 계산 <span aria-hidden="true">↑</span></a>}
            <a className="calc-secondary" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카톡으로 물어보기</a>
            <a className="calc-secondary" href={`tel:${SITE.phone}`}>전화 상담</a>
          </div>
        </div>
      )}
      <p className="check-foot">
        공단 공고 기준의 자가 확인용이에요. 실제 지원 여부와 금액은 소상공인시장진흥공단 심사로 정해집니다.
        공식 공고와 신청: <a href="https://www.sbiz24.kr" target="_blank" rel="noopener noreferrer">소상공인24</a> · 공단 콜센터 <a href="tel:1533-0100">1533-0100</a>
      </p>
    </div>
  );
}
