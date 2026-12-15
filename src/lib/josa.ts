// 한국어 조사 붙이기: 마지막 글자에 받침이 있는지 보고 은/는, 이/가, 을/를, 과/와, 으로/로를 고른다.
// 한글이 아닌 글자로 끝나면(숫자·영문) 받침 없는 쪽으로 본다.
const PAIRS = { "은": ["은", "는"], "이": ["이", "가"], "을": ["을", "를"], "과": ["과", "와"], "로": ["으로", "로"] } as const;

/** 조사만 돌려준다: 따옴표로 감싼 이름 뒤에 쓸 때 ('예시팀장'으로) */
export function particle(word: string, kind: keyof typeof PAIRS): string {
  const c = word.trim().slice(-1).charCodeAt(0);
  const jong = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0;
  // '로'는 ㄹ 받침(8) 뒤에도 '로'
  const batchim = kind === "로" ? jong !== 0 && jong !== 8 : jong !== 0;
  return PAIRS[kind][batchim ? 0 : 1];
}

export function josa(word: string, kind: keyof typeof PAIRS): string {
  return `${word}${particle(word, kind)}`;
}
