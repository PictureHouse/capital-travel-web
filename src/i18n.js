// Korean copula after a noun: "파리였어요" / "서울이었어요"
function wasKo(word) {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return `${word}(이)었어요`;
  return (code - 0xac00) % 28 ? `${word}이었어요` : `${word}였어요`;
}

export const STRINGS = {
  ko: {
    siteName: '수도 퀴즈',
    tagline: '지구를 날아다니며 세계의 수도를 맞혀보세요',
    loading: '지구를 불러오는 중…',
    region: '지역',
    count: '문제 수',
    all: '전체',
    start: '시작하기',
    continents: {
      ALL: '전 세계',
      AS: '아시아',
      EU: '유럽',
      AF: '아프리카',
      NA: '북중미',
      SA: '남미',
      OC: '오세아니아',
    },
    questionLabel: '이 나라의 수도는?',
    placeholder: '수도 이름을 입력하세요',
    submit: '확인',
    hint: '힌트',
    skip: '건너뛰기',
    correct: (cap) => `정답! ${cap}`,
    almost: (cap) => `정답! (정확한 철자: ${cap})`,
    wrong: '틀렸어요. 다시 시도해보세요!',
    skipped: (cap) => `정답은 ${wasKo(cap)}`,
    hintText: (h) => `힌트: ${h}`,
    flying: '다음 나라로 비행 중…',
    progress: (i, n) => `${i} / ${n}`,
    score: '점수',
    streak: '연속',
    finishTitle: '퀴즈 완료!',
    finishSummary: (correct, total) => `${total}문제 중 ${correct}문제를 맞혔어요`,
    missed: '놓친 문제',
    playAgain: '다시 하기',
    quit: '그만하기',
    acceptBoth: '한국어·영어 모두 입력 가능',
  },
  en: {
    siteName: 'Capital City Quiz',
    tagline: 'Fly around the globe and name the capital of every country',
    loading: 'Loading the globe…',
    region: 'Region',
    count: 'Questions',
    all: 'All',
    start: 'Start',
    continents: {
      ALL: 'World',
      AS: 'Asia',
      EU: 'Europe',
      AF: 'Africa',
      NA: 'N. & C. America',
      SA: 'South America',
      OC: 'Oceania',
    },
    questionLabel: 'What is the capital of',
    placeholder: 'Type the capital city',
    submit: 'Enter',
    hint: 'Hint',
    skip: 'Skip',
    correct: (cap) => `Correct! ${cap}`,
    almost: (cap) => `Correct! (Spelled: ${cap})`,
    wrong: 'Not quite. Try again!',
    skipped: (cap) => `The answer was ${cap}`,
    hintText: (h) => `Hint: ${h}`,
    flying: 'Flying to the next country…',
    progress: (i, n) => `${i} / ${n}`,
    score: 'Score',
    streak: 'Streak',
    finishTitle: 'Quiz complete!',
    finishSummary: (correct, total) => `You got ${correct} out of ${total} right`,
    missed: 'Missed',
    playAgain: 'Play again',
    quit: 'Quit',
    acceptBoth: 'English or Korean answers accepted',
  },
};

const LANG_KEY = 'ccq.lang';

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

export async function lookupCountryCode() {
  // Free, key-less IP → country lookups, tried in order.
  const providers = [
    async () => (await (await fetch('https://api.country.is/')).json()).country,
    async () => (await (await fetch('https://ipapi.co/country/')).text()).trim(),
  ];
  for (const provider of providers) {
    try {
      const code = await withTimeout(provider(), 2500);
      if (/^[A-Z]{2}$/.test(code)) return code;
    } catch {
      // try next provider
    }
  }
  return null;
}

/**
 * Language resolution order:
 *  1. ?lang=ko|en in the URL
 *  2. language the user picked manually before (localStorage)
 *  3. visitor's country by IP: KR → ko, else en
 *  4. fallback when IP lookup fails: Korean time zone → ko, else en
 */
export function resolveLanguage(countryCode) {
  const param = new URLSearchParams(location.search).get('lang');
  if (param === 'ko' || param === 'en') return param;

  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ko' || saved === 'en') return saved;
  } catch {
    // storage unavailable
  }

  if (countryCode) return countryCode === 'KR' ? 'ko' : 'en';
  return guessLanguageOffline();
}

export function guessLanguageOffline() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return tz === 'Asia/Seoul' ? 'ko' : 'en';
}

export function saveLanguage(lang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // storage unavailable
  }
}
