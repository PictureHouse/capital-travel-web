// Answer matching and quiz helpers.

export function normalize(text) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip accents (é → e)
    .normalize('NFC') // recompose Hangul syllables split by NFD
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]|\p{Lm}/gu, ''); // drop spaces, punctuation, ʻokina etc.
}

function levenshtein(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

const HANGUL = /[가-힣]/;

function typoAllowance(answer) {
  if (HANGUL.test(answer)) return answer.length >= 5 ? 1 : 0;
  if (answer.length >= 10) return 2;
  if (answer.length >= 5) return 1;
  return 0;
}

export function acceptedAnswers(country) {
  return [country.capital.en, country.capital.ko, ...country.alt];
}

/**
 * Returns 'exact' | 'close' | null.
 * Both English and Korean answers are accepted regardless of the UI language.
 */
export function checkAnswer(input, country) {
  const guess = normalize(input);
  if (!guess) return null;
  const answers = acceptedAnswers(country).map(normalize);
  if (answers.includes(guess)) return 'exact';
  for (const answer of answers) {
    const allowance = typoAllowance(answer);
    if (allowance && levenshtein(guess, answer) <= allowance) return 'close';
  }
  return null;
}

/** Hint level 1 reveals the first letter, level 2 reveals roughly half. */
export function makeHint(answer, level) {
  const chars = [...answer];
  const letters = chars.filter((ch) => /\p{L}/u.test(ch)).length;
  const reveal = level >= 2 ? Math.max(2, Math.ceil(letters / 2)) : 1;
  let shown = 0;
  return chars
    .map((ch) => {
      if (!/\p{L}/u.test(ch)) return ch;
      shown++;
      return shown <= reveal ? ch : '_';
    })
    .join(' ');
}

export function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function flagEmoji(iso2) {
  return String.fromCodePoint(...[...iso2].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}
