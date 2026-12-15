"use client";

import { useState } from "react";
import type {
  SiteData,
  RepairCategoryData,
  WorkCaseData,
  AboutPhotoData,
  FaqData,
} from "@/lib/siteData";
import PhotoUploadButton from "./PhotoUploadButton";
import { PageHead, Segmented, btn, ask, toast } from "./ds";

type Tab = "photos" | "pricing" | "copy" | "faq";

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next.map((item, i) => ({ ...(item as object), order: i }) as T);
}

function withOrder<T>(list: T[]): T[] {
  return list.map((item, i) => ({ ...(item as object), order: i }) as T);
}

let idCounter = 0;
function nextId(prefix: string) {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

export default function AdminDashboard({ initialData }: { initialData: SiteData }) {
  const [data, setData] = useState<SiteData>(initialData);
  const [tab, setTab] = useState<Tab>("photos");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  function update(patch: Partial<SiteData>) {
    setData((prev) => ({ ...prev, ...patch }));
    setDirty(true);
    setSaveMessage(null);
  }

  async function handleSave() {
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/admin/site-data", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const saved = await res.json();
      if (!res.ok) {
        setSaveMessage(saved.error ?? "저장하지 못했어요. 다시 눌러 주세요.");
        return;
      }
      setData(saved);
      setDirty(false);
      setSaveMessage(null);
      toast("저장했어요. 홈페이지에 곧 반영돼요.");
    } catch {
      setSaveMessage("인터넷 연결이 끊겨 저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 pb-52 pt-5 text-[#191f28] md:pb-32 [&>*]:min-w-0">
      <PageHead section="site" badge back={{ href: "/admin/more", label: "전체" }} title="홈페이지" sub="홈페이지에 보이는 사진·가격·문구·자주 묻는 질문을 고쳐요. 저장하면 곧 반영돼요." />
      <div className="sticky top-[57px] z-30 -mx-4 bg-[#f2f4f6]/95 px-4 py-2 backdrop-blur">
        <Segmented label="편집할 내용" value={tab} onChange={setTab} items={[{ key: "photos", label: "사진" }, { key: "pricing", label: "서비스·가격" }, { key: "copy", label: "문구" }, { key: "faq", label: "질문" }]} />
      </div>

      <div>
        {tab === "photos" ? (
          <PhotosTab data={data} update={update} />
        ) : tab === "pricing" ? (
          <PricingTab data={data} update={update} />
        ) : tab === "copy" ? (
          <CopyTab data={data} update={update} />
        ) : (
          <FaqTab data={data} update={update} />
        )}
      </div>

      <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-30 px-3 pb-2 md:bottom-0 md:pb-4">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl bg-white p-3 pl-4 shadow-[0_4px_20px_rgba(0,0,0,0.10)]">
          <p className={`flex items-center gap-2 text-[14px] ${dirty ? "font-semibold text-[#a35c00]" : "text-[#6b7684]"}`} role="status">
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dirty ? "bg-[#ffb31a]" : "bg-[#12a150]"}`} />
            {saveMessage ? saveMessage : dirty ? "저장하지 않은 변경이 있어요" : "모두 저장됐어요"}
          </p>
          <button type="button" onClick={handleSave} disabled={saving || !dirty} className={`${btn} shrink-0 px-6`}>
            {saving ? "저장 중" : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 사진 관리 탭 ───────────────────────────────────────────────────────
function PhotosTab({
  data,
  update,
}: {
  data: SiteData;
  update: (patch: Partial<SiteData>) => void;
}) {
  const workCases = [...data.workCases].sort((a, b) => a.order - b.order);
  const aboutPhotos = [...data.aboutPhotos].sort((a, b) => a.order - b.order);

  function updateWorkCase(id: string, patch: Partial<WorkCaseData>) {
    update({ workCases: data.workCases.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  }
  function moveWorkCase(id: string, dir: -1 | 1) {
    const idx = workCases.findIndex((c) => c.id === id);
    update({ workCases: moveItem(workCases, idx, dir) });
  }
  async function deleteWorkCase(id: string) {
    if (!(await ask({ title: "이 작업 예시를 지울까요?", text: "저장을 눌러야 홈페이지에서도 빠져요.", ok: "지우기", danger: true }))) return;
    update({ workCases: withOrder(workCases.filter((c) => c.id !== id)) });
  }
  function addWorkCase() {
    const newCase: WorkCaseData = {
      id: nextId("case"),
      category: "repair",
      workType: "새 작업 유형",
      problemSolved: "",
      scope: "",
      materials: "",
      siteDifference: "",
      isRealCase: false,
      caseTypeLabel: "자체 기능시험",
      photoUrl: "",
      order: workCases.length,
    };
    update({ workCases: [...workCases, newCase] });
  }

  function updateAboutPhoto(id: string, patch: Partial<AboutPhotoData>) {
    update({ aboutPhotos: data.aboutPhotos.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }
  function moveAboutPhoto(id: string, dir: -1 | 1) {
    const idx = aboutPhotos.findIndex((p) => p.id === id);
    update({ aboutPhotos: moveItem(aboutPhotos, idx, dir) });
  }
  async function deleteAboutPhoto(id: string) {
    if (!(await ask({ title: "이 사진을 지울까요?", text: "저장을 눌러야 홈페이지에서도 빠져요.", ok: "지우기", danger: true }))) return;
    update({ aboutPhotos: withOrder(aboutPhotos.filter((p) => p.id !== id)) });
  }
  function addAboutPhoto() {
    const newPhoto: AboutPhotoData = { id: nextId("photo"), src: "", alt: "", order: aboutPhotos.length };
    update({ aboutPhotos: [...aboutPhotos, newPhoto] });
  }

  return (
    <div className="flex flex-col gap-10">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold text-[#191f28]">작업 예시 사진</h2>
          <button
            type="button"
            onClick={addWorkCase}
            className="min-h-11 rounded-xl bg-[#eaf1ec] px-4 text-[14px] font-semibold text-[#23392f] active:opacity-80"
          >
            + 새 작업 예시
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-4">
          {workCases.map((c, i) => (
            <div key={c.id} className="rounded-2xl bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                <div className="w-full sm:w-40 sm:shrink-0">
                  <PhotoUploadButton
                    currentUrl={c.photoUrl || undefined}
                    onUploaded={(url) => updateWorkCase(c.id, { photoUrl: url })}
                    label="사진 선택"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-[auto_minmax(0,1fr)]">
                    <select
                      aria-label="분류"
                      value={c.category}
                      onChange={(e) =>
                        updateWorkCase(c.id, { category: e.target.value as WorkCaseData["category"] })
                      }
                      className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                    >
                      <option value="repair">생활 집수리</option>
                      <option value="tenant-care">세입자·주거 케어</option>
                      <option value="smart-home">스마트홈 IoT</option>
                    </select>
                    <input
                      value={c.workType}
                      onChange={(e) => updateWorkCase(c.id, { workType: e.target.value })}
                      placeholder="작업 유형 (예: 수전교체)"
                      aria-label="작업 유형"
                      className="min-h-11 w-full min-w-0 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] outline-none focus:border-[#23392f]"
                    />
                  </div>
                  <input
                    value={c.problemSolved}
                    onChange={(e) => updateWorkCase(c.id, { problemSolved: e.target.value })}
                    placeholder="해결한 문제"
                    aria-label="해결한 문제"
                    className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <textarea
                    value={c.scope}
                    onChange={(e) => updateWorkCase(c.id, { scope: e.target.value })}
                    placeholder="작업 범위"
                    aria-label="작업 범위"
                    rows={2}
                    className="rounded-xl border border-[#e5e8eb] bg-white px-3 py-2.5 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <input
                    value={c.materials}
                    onChange={(e) => updateWorkCase(c.id, { materials: e.target.value })}
                    placeholder="사용 제품·자재"
                    aria-label="사용 제품·자재"
                    className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <textarea
                    value={c.siteDifference}
                    onChange={(e) => updateWorkCase(c.id, { siteDifference: e.target.value })}
                    placeholder="현장별 차이"
                    aria-label="현장별 차이"
                    rows={2}
                    className="rounded-xl border border-[#e5e8eb] bg-white px-3 py-2.5 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <label className="flex min-h-11 items-center gap-2 text-[14px] text-[#4e5968]">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-[#23392f]"
                      checked={c.isRealCase}
                      onChange={(e) => updateWorkCase(c.id, { isRealCase: e.target.checked })}
                    />
                    실제 고객 작업 사례입니다 (체크 해제 시 &quot;예시/시험&quot;으로 표시)
                  </label>
                  {!c.isRealCase && (
                    <input
                      value={c.caseTypeLabel}
                      onChange={(e) => updateWorkCase(c.id, { caseTypeLabel: e.target.value })}
                      placeholder="예시 표기 문구 (예: 자체 기능시험)"
                      className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                    />
                  )}
                </div>
                <div className="flex shrink-0 flex-row gap-2 sm:flex-col sm:gap-1">
                  <button
                    type="button"
                    onClick={() => moveWorkCase(c.id, -1)}
                    disabled={i === 0}
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWorkCase(c.id, 1)}
                    disabled={i === workCases.length - 1}
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteWorkCase(c.id)}
                    className="min-h-11 rounded-xl px-3 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]"
                  >
                    지우기
                  </button>
                </div>
              </div>
            </div>
          ))}
          {workCases.length === 0 && <p className="text-[14px] text-[#6b7684]">등록된 작업 예시가 없습니다.</p>}
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold text-[#191f28]">회사소개 사진</h2>
          <button
            type="button"
            onClick={addAboutPhoto}
            className="min-h-11 rounded-xl bg-[#eaf1ec] px-4 text-[14px] font-semibold text-[#23392f] active:opacity-80"
          >
            + 사진 추가
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {aboutPhotos.map((p, i) => (
            <div key={p.id} className="rounded-2xl bg-white p-4">
              <PhotoUploadButton currentUrl={p.src || undefined} onUploaded={(url) => updateAboutPhoto(p.id, { src: url })} />
              <input
                value={p.alt}
                onChange={(e) => updateAboutPhoto(p.id, { alt: e.target.value })}
                placeholder="사진 설명 (예: 조명 교체 작업 현장)"
                className="mt-2 min-h-11 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] outline-none focus:border-[#23392f]"
              />
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => moveAboutPhoto(p.id, -1)}
                  disabled={i === 0}
                  className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveAboutPhoto(p.id, 1)}
                  disabled={i === aboutPhotos.length - 1}
                  className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => deleteAboutPhoto(p.id)}
                  className="min-h-11 rounded-xl px-3 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]"
                >
                  지우기
                </button>
              </div>
            </div>
          ))}
          {aboutPhotos.length === 0 && <p className="text-[14px] text-[#6b7684]">등록된 사진이 없습니다.</p>}
        </div>
      </section>
    </div>
  );
}

// ── 서비스·가격 관리 탭 ─────────────────────────────────────────────────
function PricingTab({
  data,
  update,
}: {
  data: SiteData;
  update: (patch: Partial<SiteData>) => void;
}) {
  const repairCategories = [...data.repairCategories].sort((a, b) => a.order - b.order);

  function updateCategory(id: string, patch: Partial<RepairCategoryData>) {
    update({ repairCategories: data.repairCategories.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  }
  function moveCategory(id: string, dir: -1 | 1) {
    const idx = repairCategories.findIndex((c) => c.id === id);
    update({ repairCategories: moveItem(repairCategories, idx, dir) });
  }
  async function deleteCategory(id: string) {
    if (!(await ask({ title: "이 서비스 항목을 지울까요?", text: "저장을 눌러야 홈페이지에서도 빠져요.", ok: "지우기", danger: true }))) return;
    update({ repairCategories: withOrder(repairCategories.filter((c) => c.id !== id)) });
  }
  function addCategory() {
    const newCategory: RepairCategoryData = {
      id: nextId("category"),
      title: "새 서비스",
      representativeWork: "",
      description: "",
      priceRangeText: "",
      imageUrl: "",
      order: repairCategories.length,
    };
    update({ repairCategories: [...repairCategories, newCategory] });
  }

  function updateTenantPkg(id: string, patch: Partial<SiteData["tenantCarePackages"][number]>) {
    update({
      tenantCarePackages: data.tenantCarePackages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  }
  function updateSmartPkg(id: string, patch: Partial<SiteData["smartHomePackages"][number]>) {
    update({
      smartHomePackages: data.smartHomePackages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  }
  function updateAirbnbPkg(id: string, patch: Partial<SiteData["airbnbSetupPackages"][number]>) {
    update({
      airbnbSetupPackages: data.airbnbSetupPackages.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  }

  return (
    <div className="flex flex-col gap-10">
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold text-[#191f28]">생활 집수리 서비스 항목</h2>
          <button
            type="button"
            onClick={addCategory}
            className="min-h-11 rounded-xl bg-[#eaf1ec] px-4 text-[14px] font-semibold text-[#23392f] active:opacity-80"
          >
            + 서비스 추가
          </button>
        </div>
        <div className="mt-4 flex flex-col gap-4">
          {repairCategories.map((c, i) => (
            <div key={c.id} className="rounded-2xl bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                <div className="w-full sm:w-32 sm:shrink-0">
                  <PhotoUploadButton
                    currentUrl={c.imageUrl || undefined}
                    onUploaded={(url) => updateCategory(c.id, { imageUrl: url })}
                    label="사진 선택"
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input
                    value={c.title}
                    onChange={(e) => updateCategory(c.id, { title: e.target.value })}
                    placeholder="서비스 이름 (예: 수도·배수)"
                    className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] font-semibold text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <input
                    value={c.representativeWork}
                    onChange={(e) => updateCategory(c.id, { representativeWork: e.target.value })}
                    placeholder="대표 작업 (예: 수전 교체·배수구 교체·누수 점검)"
                    className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <textarea
                    value={c.description}
                    onChange={(e) => updateCategory(c.id, { description: e.target.value })}
                    placeholder="설명"
                    rows={2}
                    className="rounded-xl border border-[#e5e8eb] bg-white px-3 py-2.5 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                  <input
                    value={c.priceRangeText}
                    onChange={(e) => updateCategory(c.id, { priceRangeText: e.target.value })}
                    placeholder="가격범위 (예: 8만원~12만원). 비워두면 가격을 표시하지 않습니다."
                    className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                  />
                </div>
                <div className="flex shrink-0 flex-row gap-2 sm:flex-col sm:gap-1">
                  <button
                    type="button"
                    onClick={() => moveCategory(c.id, -1)}
                    disabled={i === 0}
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveCategory(c.id, 1)}
                    disabled={i === repairCategories.length - 1}
                    className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCategory(c.id)}
                    className="min-h-11 rounded-xl px-3 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]"
                  >
                    지우기
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[17px] font-bold text-[#191f28]">세입자·주거 케어 패키지 가격</h2>
        <div className="mt-4 flex flex-col gap-3">
          {data.tenantCarePackages.map((p) => (
            <div key={p.id} className="grid grid-cols-1 gap-2 rounded-xl bg-[#f9fafb] p-3 sm:grid-cols-4">
              <input
                value={p.name}
                onChange={(e) => updateTenantPkg(p.id, { name: e.target.value })}
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] font-semibold text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <input
                type="number"
                value={p.priceWon}
                onChange={(e) => updateTenantPkg(p.id, { priceWon: Number(e.target.value) })}
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <input
                value={p.targetNote}
                onChange={(e) => updateTenantPkg(p.id, { targetNote: e.target.value })}
                placeholder="추천 대상"
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <input
                value={p.visitNote}
                onChange={(e) => updateTenantPkg(p.id, { visitNote: e.target.value })}
                placeholder="방문 안내"
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[17px] font-bold text-[#191f28]">스마트홈 IoT 패키지 가격</h2>
        <div className="mt-4 flex flex-col gap-3">
          {data.smartHomePackages.map((p) => (
            <div key={p.id} className="grid grid-cols-1 gap-2 rounded-xl bg-[#f9fafb] p-3 sm:grid-cols-4">
              <input
                value={p.name}
                onChange={(e) => updateSmartPkg(p.id, { name: e.target.value })}
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] font-semibold text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <input
                type="number"
                value={p.priceWon}
                onChange={(e) => updateSmartPkg(p.id, { priceWon: Number(e.target.value) })}
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <label className="flex min-h-11 items-center gap-2 text-[14px] text-[#4e5968]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-[#23392f]"
                  checked={p.priceFrom}
                  onChange={(e) => updateSmartPkg(p.id, { priceFrom: e.target.checked })}
                />
                &quot;부터&quot; 표시
              </label>
              <input
                value={p.visitNote}
                onChange={(e) => updateSmartPkg(p.id, { visitNote: e.target.value })}
                placeholder="방문 안내"
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[17px] font-bold text-[#191f28]">에어비앤비 세팅 케어 가격</h2>
        <div className="mt-4 flex flex-col gap-3">
          {data.airbnbSetupPackages.map((p) => (
            <div key={p.id} className="grid grid-cols-1 gap-2 rounded-xl bg-[#f9fafb] p-3 sm:grid-cols-4">
              <input
                value={p.name}
                onChange={(e) => updateAirbnbPkg(p.id, { name: e.target.value })}
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] font-semibold text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <input
                type="number"
                value={p.priceWon}
                onChange={(e) => updateAirbnbPkg(p.id, { priceWon: Number(e.target.value) })}
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
              <label className="flex min-h-11 items-center gap-2 text-[14px] text-[#4e5968]">
                <input
                  type="checkbox"
                  className="h-5 w-5 shrink-0 accent-[#23392f]"
                  checked={p.priceFrom}
                  onChange={(e) => updateAirbnbPkg(p.id, { priceFrom: e.target.checked })}
                />
                &quot;부터&quot; 표시
              </label>
              <input
                value={p.visitNote}
                onChange={(e) => updateAirbnbPkg(p.id, { visitNote: e.target.value })}
                placeholder="방문 안내"
                className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
              />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-[17px] font-bold text-[#191f28]">공통 정책 금액</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="text-[14px] text-[#4e5968]">출장비 (원)</label>
            <input
              type="number"
              value={data.policy.travelFeeWon}
              onChange={(e) => update({ policy: { ...data.policy, travelFeeWon: Number(e.target.value) } })}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] outline-none focus:border-[#23392f]"
            />
          </div>
          <div>
            <label className="text-[14px] text-[#4e5968]">기본 구매대행비 (원)</label>
            <input
              type="number"
              value={data.policy.purchaseAgencyFeeWon}
              onChange={(e) => update({ policy: { ...data.policy, purchaseAgencyFeeWon: Number(e.target.value) } })}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] outline-none focus:border-[#23392f]"
            />
          </div>
        </div>
      </section>
    </div>
  );
}

// ── 문구 관리 탭 ───────────────────────────────────────────────────────
// 마케팅 카피(히어로/소개 문구)만 편집 대상이다. 계약금·A/S·취소·서비스지역 등
// "고정 정책 문구"는 여기 노출하지 않고 계속 constants.ts에 하드코딩한다.
function CopyTab({
  data,
  update,
}: {
  data: SiteData;
  update: (patch: Partial<SiteData>) => void;
}) {
  function updateCopy(patch: Partial<SiteData["copy"]>) {
    update({ copy: { ...data.copy, ...patch } });
  }

  const fields: {
    key: keyof SiteData["copy"];
    label: string;
    hint?: string;
    multiline?: boolean;
  }[] = [
    { key: "heroTitle", label: "메인 히어로 제목", hint: "줄바꿈하려면 Enter를 누르세요.", multiline: true },
    { key: "heroSubtitle", label: "메인 히어로 부제", hint: "줄바꿈하려면 Enter를 누르세요.", multiline: true },
    { key: "servicesIntro", label: "생활 집수리 페이지 상단 소개문구", multiline: true },
    { key: "tenantCareIntro", label: "세입자·주거 케어 페이지 도입부", multiline: true },
    { key: "tenantCareDescription", label: "세입자·주거 케어 페이지 설명", multiline: true },
    { key: "smartHomeDescription", label: "스마트홈 IoT 페이지 설명", multiline: true },
    { key: "airbnbSetupIntro", label: "에어비앤비 세팅 케어 페이지 도입부", multiline: true },
    { key: "airbnbSetupDescription", label: "에어비앤비 세팅 케어 페이지 설명", multiline: true },
  ];

  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-2xl bg-white p-4 text-[14px] leading-relaxed text-[#4e5968]">
        여기서는 각 페이지의 소개·설명 문구(마케팅 카피)만 수정할 수 있습니다. 계약금·A/S·취소·서비스
        지역 안내 등 법적·정책 문구는 실수로 지워지는 것을 막기 위해 이 화면에서 편집할 수 없습니다.
      </p>
      {fields.map((f) => (
        <div key={f.key}>
          <label className="text-[13px] font-semibold text-[#4e5968]">{f.label}</label>
          {f.hint && <p className="text-[12px] text-[#8b95a1]">{f.hint}</p>}
          <textarea
            value={data.copy[f.key]}
            onChange={(e) => updateCopy({ [f.key]: e.target.value })}
            rows={f.multiline ? 3 : 1}
            className="mt-1.5 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 py-2.5 text-[15px] outline-none focus:border-[#23392f]"
          />
        </div>
      ))}
    </div>
  );
}

// ── FAQ 관리 탭 ─────────────────────────────────────────────────────────
const FAQ_CATEGORIES: { id: FaqData["category"]; label: string }[] = [
  { id: "main", label: "메인 페이지" },
  { id: "tenant-care", label: "세입자·주거 케어" },
  { id: "smart-home", label: "스마트홈 IoT" },
  { id: "airbnb-setup", label: "에어비앤비 세팅 케어" },
];

function FaqTab({
  data,
  update,
}: {
  data: SiteData;
  update: (patch: Partial<SiteData>) => void;
}) {
  function updateFaq(id: string, patch: Partial<FaqData>) {
    update({ faqs: data.faqs.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  }
  function moveFaq(category: FaqData["category"], id: string, dir: -1 | 1) {
    const categoryFaqs = data.faqs.filter((f) => f.category === category).sort((a, b) => a.order - b.order);
    const idx = categoryFaqs.findIndex((f) => f.id === id);
    const moved = moveItem(categoryFaqs, idx, dir);
    const others = data.faqs.filter((f) => f.category !== category);
    update({ faqs: [...others, ...moved] });
  }
  async function deleteFaq(category: FaqData["category"], id: string) {
    if (!(await ask({ title: "이 질문을 지울까요?", text: "저장을 눌러야 홈페이지에서도 빠져요.", ok: "지우기", danger: true }))) return;
    const categoryFaqs = withOrder(data.faqs.filter((f) => f.category === category && f.id !== id));
    const others = data.faqs.filter((f) => f.category !== category);
    update({ faqs: [...others, ...categoryFaqs] });
  }
  function addFaq(category: FaqData["category"]) {
    const categoryFaqs = data.faqs.filter((f) => f.category === category);
    const newFaq: FaqData = {
      id: nextId("faq"),
      category,
      question: "새 질문",
      answer: "",
      order: categoryFaqs.length,
    };
    update({ faqs: [...data.faqs, newFaq] });
  }

  return (
    <div className="flex flex-col gap-10">
      {FAQ_CATEGORIES.map(({ id: category, label }) => {
        const categoryFaqs = data.faqs.filter((f) => f.category === category).sort((a, b) => a.order - b.order);
        return (
          <section key={category}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold text-[#191f28]">{label} FAQ</h2>
              <button
                type="button"
                onClick={() => addFaq(category)}
                className="min-h-11 rounded-xl bg-[#eaf1ec] px-4 text-[14px] font-semibold text-[#23392f] active:opacity-80"
              >
                + 질문 추가
              </button>
            </div>
            <div className="mt-4 flex flex-col gap-3">
              {categoryFaqs.map((f, i) => (
                <div key={f.id} className="rounded-2xl bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <input
                        value={f.question}
                        onChange={(e) => updateFaq(f.id, { question: e.target.value })}
                        placeholder="질문"
                        className="min-h-11 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px] font-semibold text-[#191f28] outline-none focus:border-[#23392f]"
                      />
                      <textarea
                        value={f.answer}
                        onChange={(e) => updateFaq(f.id, { answer: e.target.value })}
                        placeholder="답변"
                        rows={2}
                        className="rounded-xl border border-[#e5e8eb] bg-white px-3 py-2.5 text-[15px] text-[#191f28] outline-none focus:border-[#23392f]"
                      />
                    </div>
                    <div className="flex shrink-0 flex-row gap-2 sm:flex-col sm:gap-1">
                      <button
                        type="button"
                        onClick={() => moveFaq(category, f.id, -1)}
                        disabled={i === 0}
                        className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFaq(category, f.id, 1)}
                        disabled={i === categoryFaqs.length - 1}
                        className="grid min-h-11 min-w-11 place-items-center rounded-xl bg-[#f2f4f6] px-2 text-[15px] text-[#4e5968] active:bg-[#e5e8eb] disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFaq(category, f.id)}
                        className="min-h-11 rounded-xl px-3 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]"
                      >
                        지우기
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {categoryFaqs.length === 0 && <p className="text-[14px] text-[#6b7684]">등록된 질문이 없습니다.</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
