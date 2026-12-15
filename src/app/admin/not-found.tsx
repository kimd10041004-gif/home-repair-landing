import Link from "next/link";
import { Empty, Page, ghostOnWhite, smallBtn } from "./ds";

// 관리 화면에서 없는(또는 볼 수 없는) 상담·현장을 열었을 때. 손님용 404(사진 상담 시작) 대신 직원 화면으로 돌아가게.
// 볼 수 없는 것도 '없는 것'과 같은 말로 보여 준다(남의 상담이 있는지조차 알 수 없게).
export default function AdminNotFound() {
  return (
    <Page narrow>
      <div className="pt-6">
        <Empty kind="search" title="찾는 화면이 없어요"
          text="지워졌거나, 주소가 바뀌었거나, 내 권한으로는 볼 수 없는 상담·현장이에요. 필요하면 사장님께 담당을 바꿔 달라고 해 주세요."
          action={<div className="flex flex-wrap justify-center gap-2"><Link href="/admin" className={smallBtn}>오늘 화면으로</Link><Link href="/admin/leads" className={`${ghostOnWhite} h-10`}>상담 목록</Link></div>} />
      </div>
    </Page>
  );
}
