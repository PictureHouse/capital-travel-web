// Korean copula after a noun: "파리였어요" / "서울이었어요"
function wasKo(word) {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return `${word}(이)었어요`;
  return (code - 0xac00) % 28 ? `${word}이었어요` : `${word}였어요`;
}

export const STRINGS = {
  ko: {
    siteName: '수도 여행',
    tagline: '비행기를 타고 세계의 수도를 여행해보세요',
    loading: '지구를 불러오는 중…',
    travelMode: '여행 모드',
    travelDesc: '화면에 나온 수도 이름을 따라 입력하며 세계 곳곳을 날아다녀요',
    quizMode: '퀴즈 모드',
    quizDesc: '나라를 보고 수도를 맞혀보세요. 힌트도 쓸 수 있어요',
    back: '모드 선택',
    region: '지역',
    count: '문제 수',
    cities: '도시 수',
    route: '경로',
    routes: { random: '무작위', nearest: '가까운 곳부터' },
    all: '전체',
    startQuiz: '퀴즈 시작',
    startTravel: '여행 시작',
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
    travelLabel: (country) => `${country}의 수도`,
    travelPlaceholder: '도시 이름을 따라 입력하세요',
    submit: '확인',
    hint: '힌트',
    skip: '건너뛰기',
    correct: (cap) => `정답! ${cap}`,
    almost: (cap) => `정답! (정확한 철자: ${cap})`,
    wrong: '틀렸어요. 다시 시도해보세요!',
    skipped: (cap) => `정답은 ${wasKo(cap)}`,
    hintText: (h) => `힌트: ${h}`,
    flying: '다음 나라로 비행 중…',
    travelFlying: '다음 도시로 비행 중…',
    arrived: (cap) => `${cap}에 도착했어요!`,
    typed: '좋아요! 다음 도시로 출발해요',
    typedLast: '좋아요! 여행을 마무리해요',
    mistyped: '화면에 나온 이름 그대로 입력해보세요',
    travelSkipped: '이 도시는 건너뛸게요',
    progress: (i, n) => `${i} / ${n}`,
    score: '점수',
    streak: '연속',
    distance: '거리',
    km: (n) => `${n.toLocaleString('ko-KR')}km`,
    finishTitle: '퀴즈 완료!',
    finishSummary: (correct, total) => `${total}문제 중 ${correct}문제를 맞혔어요`,
    travelTitle: '여행 완료!',
    travelSummary: (cities, km) => `수도 ${cities}곳을 거쳐 ${km}를 날았어요`,
    missed: '놓친 문제',
    visited: '여행한 도시',
    playAgain: '다시 하기',
    changeMode: '모드 선택으로',
    quit: '그만하기',
    acceptBoth: '한국어·영어 모두 입력 가능',
    travelNote: '한국어·영어 중 편한 이름으로 입력하세요',
  },
  en: {
    siteName: 'Capital Travel',
    tagline: 'Hop on a plane and travel the capitals of the world',
    loading: 'Loading the globe…',
    travelMode: 'Travel mode',
    travelDesc: 'Type each capital’s name as it appears and fly from city to city',
    quizMode: 'Quiz mode',
    quizDesc: 'See the country, name its capital. Hints are there if you need them',
    back: 'Modes',
    region: 'Region',
    count: 'Questions',
    cities: 'Cities',
    route: 'Route',
    routes: { random: 'Random', nearest: 'Nearest first' },
    all: 'All',
    startQuiz: 'Start quiz',
    startTravel: 'Start trip',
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
    travelLabel: (country) => `Capital of ${country}`,
    travelPlaceholder: 'Type the city name shown',
    submit: 'Enter',
    hint: 'Hint',
    skip: 'Skip',
    correct: (cap) => `Correct! ${cap}`,
    almost: (cap) => `Correct! (Spelled: ${cap})`,
    wrong: 'Not quite. Try again!',
    skipped: (cap) => `The answer was ${cap}`,
    hintText: (h) => `Hint: ${h}`,
    flying: 'Flying to the next country…',
    travelFlying: 'Flying to the next city…',
    arrived: (cap) => `Welcome to ${cap}!`,
    typed: 'Nice! Off to the next city',
    typedLast: 'Nice! That wraps up the trip',
    mistyped: 'Type the name exactly as shown',
    travelSkipped: 'Skipping this city',
    progress: (i, n) => `${i} / ${n}`,
    score: 'Score',
    streak: 'Streak',
    distance: 'Distance',
    km: (n) => `${n.toLocaleString('en-US')} km`,
    finishTitle: 'Quiz complete!',
    finishSummary: (correct, total) => `You got ${correct} out of ${total} right`,
    travelTitle: 'Trip complete!',
    travelSummary: (cities, km) => `You flew ${km} through ${cities} capital${cities === 1 ? '' : 's'}`,
    missed: 'Missed',
    visited: 'Your route',
    playAgain: 'Play again',
    changeMode: 'Back to modes',
    quit: 'Quit',
    acceptBoth: 'English or Korean answers accepted',
    travelNote: 'Type the name in English or Korean, whichever you like',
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
