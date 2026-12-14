// 한국어 조사 붙이기: 마지막 글자에 받침이 있는지 보고 은/는, 이/가, 을/를을 고른다.
// 한글이 아닌 글자로 끝나면(숫자·영문) 받침 없는 쪽으로 본다.
const PAIRS = { "은": ["은", "는"], "이": ["이", "가"], "을": ["을", "를"], "과": ["과", "와"] } as const;

export function josa(word: string, kind: keyof typeof PAIRS): string {
  const last = word.trim().slice(-1);
  const c = last.charCodeAt(0);
  const batchim = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 !== 0 : false;
  const [withB, without] = PAIRS[kind];
  return `${word}${batchim ? withB : without}`;
}
