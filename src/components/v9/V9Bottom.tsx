import { SITE } from "@/lib/constants";

// 휴대폰 하단 고정 상담 바. 계산기 화면은 자기 바(예상 금액)를 따로 띄운다.
export default function V9Bottom() {
  return (
    <nav className="v9 bottom v9-bottom" aria-label="빠른 상담">
      <div className="b-def">
        <a className="btn kakao" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4C7 4 3 7.1 3 11c0 2.4 1.6 4.6 4 5.8L6 20l4-2.4c.6.1 1.3.2 2 .2 5 0 9-3.1 9-7s-4-7-9-7z" fill="currentColor" /></svg>
          카톡으로 사진 보내고 상담
        </a>
        <a className="b-tel" href={`tel:${SITE.phone}`} aria-label={`전화 ${SITE.phone}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 5.9 5.9l1.5-2L21 14.4v3A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        </a>
      </div>
    </nav>
  );
}
