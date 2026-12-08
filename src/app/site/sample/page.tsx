import type { Metadata } from "next";
import FieldLogView from "@/components/FieldLogView";
import type { FieldLog } from "@/lib/fieldLog";
import "../../dada.css";
import "../../dada-tools.css";

export const metadata: Metadata = {
  title: "현장 일지 예시",
  description: "다다철거 계약 고객이 받는 현장 일지 링크의 예시 화면입니다.",
  robots: { index: false, follow: true },
};

const IMG = "/demolition-support/img/";
// 예시 화면: 사진은 다다철거 현장 사진, 일정·문구는 설명용으로 만든 것이다(화면 상단에 명시).
const SAMPLE: FieldLog = {
  id: "sample",
  title: "예시 · 32평 아파트 내부 철거",
  customer: "",
  scope: "거실·주방·현관 철거, 욕실 1칸 철거\n엘리베이터·복도 보양, 폐기물 반출",
  startDate: "2026-11-20",
  endDate: "2026-11-21",
  status: "done",
  completedAt: "2026-11-21",
  crewKey: "",
  crewName: "박기사",
  checklist: [
    { id: "c1", label: "엘리베이터·복도 보양", done: true, doneAt: "2026-11-19T23:55:00.000Z", by: "crew" },
    { id: "c2", label: "철거 작업", done: true, doneAt: "2026-11-21T03:10:00.000Z", by: "crew" },
    { id: "c3", label: "폐기물 반출", done: true, doneAt: "2026-11-21T06:40:00.000Z", by: "crew" },
    { id: "c4", label: "현장 청소·정리", done: true, doneAt: "2026-11-21T07:20:00.000Z", by: "crew" },
    { id: "c5", label: "철거 후 사진", done: true, doneAt: "2026-11-21T07:30:00.000Z", by: "crew" },
  ],
  plan: [
    { date: "2026-11-20", text: "엘리베이터·복도 보양, 거실·주방 철거" },
    { date: "2026-11-21", text: "현관·욕실 철거, 폐기물 반출, 마무리 청소" },
  ],
  createdAt: "2026-11-18T00:00:00.000Z",
  updatedAt: "2026-11-21T09:00:00.000Z",
  entries: [
    { id: "1", at: "2026-11-19T23:40:00.000Z", kind: "arrive", text: "팀이 현장에 도착했습니다. 엘리베이터·복도 보양부터 시작합니다.", photos: [{ url: IMG + "step-protect.jpg", phase: "before", spot: "공용부" }, { url: IMG + "living-before.jpg", phase: "before", spot: "거실" }, { url: IMG + "entry-before.jpg", phase: "before", spot: "현관" }] },
    { id: "2", at: "2026-11-20T00:30:00.000Z", kind: "start", text: "보양을 마치고 거실 마루 철거를 시작합니다.", photos: [] },
    { id: "3", at: "2026-11-20T06:20:00.000Z", kind: "progress", text: "거실 마루·걸레받이·몰딩 철거를 마쳤습니다.", photos: [{ url: IMG + "living-after.jpg", phase: "after", spot: "거실" }] },
    { id: "4", at: "2026-11-20T08:50:00.000Z", kind: "finish", text: "오늘 작업을 마쳤습니다. 현장 정리와 폐기물 반출까지 끝냈습니다. 내일은 현관과 욕실을 합니다.", photos: [] },
    { id: "5", at: "2026-11-21T03:10:00.000Z", kind: "progress", text: "욕실 타일과 도기를 모두 걷어냈습니다.", photos: [{ url: IMG + "step-demo.jpg", phase: "after", spot: "욕실" }] },
    { id: "6", at: "2026-11-21T07:30:00.000Z", kind: "finish", text: "현관 중문과 바닥 타일까지 철거를 마치고 공사를 끝냈습니다.", photos: [{ url: IMG + "entry-after.jpg", phase: "after", spot: "현관" }] },
  ],
};

export default function SampleSitePage() {
  return <FieldLogView log={SAMPLE} sample today="2026-11-21" />;
}
