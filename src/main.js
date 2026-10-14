import { COUNTRIES, CONTINENTS } from './data/countries.js';
import { STRINGS, lookupCountryCode, resolveLanguage, guessLanguageOffline, saveLanguage } from './i18n.js';
import { checkAnswer, makeHint, shuffle, flagEmoji } from './quiz.js';
import { GlobeView } from './globe.js';

const $ = (id) => document.getElementById(id);

const el = {
  loading: $('loading'),
  loadingText: $('loading-text'),
  topbar: document.querySelector('.topbar'),
  stats: $('stats'),
  score: $('score'),
  progress: $('progress'),
  streak: $('streak'),
  quitBtn: $('quit-btn'),
  panel: $('quiz-panel'),
  flag: $('flag'),
  questionLabel: $('question-label'),
  countryName: $('country-name'),
  form: $('answer-form'),
  input: $('answer'),
  submitBtn: $('submit-btn'),
  feedback: $('feedback'),
  hintBtn: $('hint-btn'),
  skipBtn: $('skip-btn'),
  startScreen: $('start-screen'),
  regionChips: $('region-chips'),
  countChips: $('count-chips'),
  startBtn: $('start-btn'),
  resultScreen: $('result-screen'),
  resultSummary: $('result-summary'),
  missedWrap: $('missed-wrap'),
  missedList: $('missed-list'),
  againBtn: $('again-btn'),
};

const COUNT_OPTIONS = [10, 20, 'all'];

const state = {
  lang: guessLanguageOffline(),
  region: 'ALL',
  count: 10,
  queue: [],
  index: 0,
  score: 0,
  streak: 0,
  hintLevel: 0,
  missed: [],
  // 'idle' | 'playing' | 'answered' | 'flying' | 'done'
  phase: 'idle',
  feedback: null, // () => [text, className] so it can be re-rendered on language change
};

const t = () => STRINGS[state.lang];
const current = () => state.queue[state.index];

// ── Language ────────────────────────────────────────────────────────────
function applyLanguage(lang) {
  state.lang = lang;
  const s = t();
  document.documentElement.lang = lang;
  document.title = s.siteName;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = s[node.dataset.i18n];
  });
  document.querySelectorAll('.lang-toggle button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === lang);
  });
  el.input.placeholder = s.placeholder;
  el.quitBtn.setAttribute('aria-label', s.quit);
  el.loadingText.textContent = s.loading;
  renderChips();
  renderQuestion();
  renderFeedback();
  if (state.phase === 'done') renderResults();
}

document.querySelectorAll('.lang-toggle button').forEach((btn) => {
  btn.addEventListener('click', () => {
    saveLanguage(btn.dataset.lang);
    applyLanguage(btn.dataset.lang);
  });
});

// ── Start screen ────────────────────────────────────────────────────────
function poolFor(region) {
  return region === 'ALL' ? COUNTRIES : COUNTRIES.filter((c) => c.cont === region);
}

function renderChips() {
  const s = t();
  el.regionChips.replaceChildren(
    ...CONTINENTS.map((code) => {
      const chip = document.createElement('button');
      chip.className = 'chip' + (state.region === code ? ' active' : '');
      chip.innerHTML = `${s.continents[code]}<small>${poolFor(code).length}</small>`;
      chip.addEventListener('click', () => {
        state.region = code;
        renderChips();
      });
      return chip;
    }),
  );
  el.countChips.replaceChildren(
    ...COUNT_OPTIONS.map((n) => {
      const chip = document.createElement('button');
      chip.className = 'chip' + (state.count === n ? ' active' : '');
      chip.textContent = n === 'all' ? s.all : String(n);
      chip.addEventListener('click', () => {
        state.count = n;
        renderChips();
      });
      return chip;
    }),
  );
}

// ── Screen layout / mobile keyboard ────────────────────────────────────
// On phones the on-screen keyboard shrinks only the visual viewport, while fixed
// elements stay laid out against the full window (and iOS may pan the page to
// reveal the input). Expose the visible area to CSS so the top bar stays on
// screen and the quiz panel sits right above the keyboard.
function syncViewport() {
  const vv = window.visualViewport;
  const zoomed = vv && Math.abs(vv.scale - 1) > 0.01;
  const top = vv && !zoomed ? vv.offsetTop : 0;
  const bottom = vv && !zoomed ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  document.documentElement.style.setProperty('--vv-top', `${top}px`);
  document.documentElement.style.setProperty('--vv-bottom', `${bottom}px`);
  document.body.classList.toggle('keyboard-open', bottom > 80);
  syncInsets();
}

/** Tell the globe which parts of the screen are covered so it centers the country in the rest. */
function syncInsets() {
  const visible = !el.panel.classList.contains('hidden');
  const keyboardOpen = document.body.classList.contains('keyboard-open');
  // Measured against the globe's own box, so the numbers are in canvas pixels
  // however the browser reports coordinates while the page is panned.
  const globe = view.container.getBoundingClientRect();
  const top = visible && keyboardOpen ? Math.max(0, el.topbar.getBoundingClientRect().bottom - globe.top) : 0;
  const bottom = visible ? Math.max(0, globe.bottom - el.panel.getBoundingClientRect().top) : 0;
  view.setInsets(top, bottom);
}

window.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('resize', syncViewport);
window.visualViewport?.addEventListener('scroll', syncViewport);
new ResizeObserver(syncInsets).observe(el.panel);

// Keep the answer box focused for the whole quiz so the mobile keyboard never
// closes between questions: taps on buttons or the globe must not steal focus
// (iOS only reopens the keyboard for a focus() made inside a tap).
document.addEventListener('mousedown', (e) => {
  if (!el.panel.classList.contains('hidden') && e.target !== el.input) e.preventDefault();
});
el.panel.addEventListener('click', (e) => {
  if (state.phase !== 'idle' && state.phase !== 'done' && !e.target.closest('button')) el.input.focus();
});

function showStartScreen() {
  state.phase = 'idle';
  el.startScreen.classList.remove('hidden');
  el.resultScreen.classList.add('hidden');
  el.panel.classList.add('hidden');
  el.stats.classList.add('hidden');
  el.quitBtn.classList.add('hidden');
  document.body.classList.remove('playing');
  view.setHighlight(null);
  view.showCapitalPulse(null);
  view.globe.controls().autoRotate = true;
  view.globe.controls().autoRotateSpeed = 0.35;
  el.input.blur();
  syncInsets();
  el.startBtn.focus();
}

// ── Quiz flow ───────────────────────────────────────────────────────────
async function startQuiz() {
  const pool = shuffle(poolFor(state.region));
  state.queue = state.count === 'all' ? pool : pool.slice(0, state.count);
  state.index = 0;
  state.score = 0;
  state.streak = 0;
  state.missed = [];

  el.startScreen.classList.add('hidden');
  el.resultScreen.classList.add('hidden');
  el.panel.classList.remove('hidden');
  el.stats.classList.remove('hidden');
  el.quitBtn.classList.remove('hidden');
  document.body.classList.add('playing');
  view.globe.controls().autoRotate = false;
  view.clearTrails();
  // Focus now, while still inside the tap on Start: mobile browsers only open the
  // keyboard for a focus() made during a user gesture, and it stays open from here.
  el.input.focus();
  syncInsets();

  await travelTo(current());
}

/** Highlight the next country, fly the plane there, then open the question. */
async function travelTo(country) {
  state.phase = 'flying';
  state.hintLevel = 0;
  setFeedback(() => [t().flying, '']);
  el.panel.classList.add('flying');
  el.input.value = '';
  el.input.className = '';
  setInputEnabled(false);
  renderQuestion();
  renderStats();

  view.setHighlight(country);
  await view.afterRender(); // build the highlight geometry before the flight clock starts
  await view.flyTo(country);
  if (current() !== country || state.phase !== 'flying') return; // quiz was quit mid-flight

  view.showCapitalPulse(country);
  el.panel.classList.remove('flying');
  state.phase = 'playing';
  setFeedback(null);
  setInputEnabled(true);
  el.input.focus();
}

// The text box itself is never disabled: disabling it would blur it and close the
// mobile keyboard. Typing ahead during a flight is fine; it can be submitted on landing.
function setInputEnabled(enabled) {
  el.submitBtn.disabled = !enabled;
  el.skipBtn.disabled = !enabled;
  el.hintBtn.disabled = !enabled || state.hintLevel >= 2;
}

function renderQuestion() {
  const country = current();
  if (!country || state.phase === 'idle') return;
  el.flag.textContent = flagEmoji(country.iso2);
  el.questionLabel.textContent = t().questionLabel;
  el.countryName.textContent = country.name[state.lang] + (state.lang === 'en' ? '?' : '');
}

function renderStats() {
  el.score.textContent = state.score;
  el.progress.textContent = t().progress(Math.min(state.index + 1, state.queue.length), state.queue.length);
  el.streak.textContent = state.streak;
}

function setFeedback(fn) {
  state.feedback = fn;
  renderFeedback();
}

function renderFeedback() {
  const [text, cls] = state.feedback ? state.feedback() : ['', ''];
  el.feedback.textContent = text;
  el.feedback.className = 'feedback' + (cls ? ` ${cls}` : '');
}

function submitAnswer() {
  if (state.phase !== 'playing') return;
  const country = current();
  const result = checkAnswer(el.input.value, country);

  if (!result) {
    if (!el.input.value.trim()) return;
    state.streak = 0;
    renderStats();
    setFeedback(() => [t().wrong, 'bad']);
    el.input.classList.remove('bad');
    void el.input.offsetWidth; // restart shake animation
    el.input.classList.add('bad');
    el.input.select();
    return;
  }

  state.phase = 'answered';
  state.score++;
  state.streak++;
  renderStats();
  el.input.className = 'good';
  setFeedback(() => {
    const cap = country.capital[state.lang];
    return [result === 'exact' ? t().correct(cap) : t().almost(cap), 'good'];
  });
  setInputEnabled(false);
  setTimeout(next, 900);
}

function skipQuestion() {
  if (state.phase !== 'playing') return;
  const country = current();
  state.phase = 'answered';
  state.streak = 0;
  state.missed.push(country);
  renderStats();
  el.input.value = country.capital[state.lang];
  setFeedback(() => [t().skipped(country.capital[state.lang]), 'bad']);
  setInputEnabled(false);
  setTimeout(next, 1700);
}

function showHint() {
  if (state.phase !== 'playing' || state.hintLevel >= 2) return;
  state.hintLevel++;
  const level = state.hintLevel;
  const country = current();
  setFeedback(() => [t().hintText(makeHint(country.capital[state.lang], level)), 'hint']);
  el.hintBtn.disabled = state.hintLevel >= 2;
  el.input.focus();
}

function next() {
  if (state.phase !== 'answered') return;
  state.index++;
  if (state.index >= state.queue.length) {
    finish();
  } else {
    travelTo(current());
  }
}

function finish() {
  state.phase = 'done';
  view.showCapitalPulse(null);
  el.input.blur();
  el.panel.classList.add('hidden');
  el.resultScreen.classList.remove('hidden');
  syncInsets();
  renderResults();
  el.againBtn.focus();
}

function renderResults() {
  const s = t();
  el.resultSummary.textContent = s.finishSummary(state.score, state.queue.length);
  el.missedWrap.classList.toggle('hidden', state.missed.length === 0);
  el.missedList.replaceChildren(
    ...state.missed.map((c) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = `${flagEmoji(c.iso2)} ${c.name[state.lang]}`;
      const cap = document.createElement('span');
      cap.textContent = c.capital[state.lang];
      li.append(name, cap);
      return li;
    }),
  );
}

el.form.addEventListener('submit', (e) => {
  e.preventDefault();
  submitAnswer();
});
el.input.addEventListener('input', () => el.input.classList.remove('bad'));
el.hintBtn.addEventListener('click', showHint);
el.skipBtn.addEventListener('click', skipQuestion);
el.startBtn.addEventListener('click', startQuiz);
el.againBtn.addEventListener('click', showStartScreen);
el.quitBtn.addEventListener('click', showStartScreen);

// ── Boot ────────────────────────────────────────────────────────────────
const view = new GlobeView($('globe'));
applyLanguage(state.lang);
syncViewport();

const countryPromise = lookupCountryCode();

Promise.all([view.whenReady(), view.loadCountries('/data/countries-50m.json'), countryPromise]).then(
  ([, , countryCode]) => {
    applyLanguage(resolveLanguage(countryCode));

    // The plane starts parked at the visitor's own capital (Seoul if unknown).
    const home = COUNTRIES.find((c) => c.iso2 === countryCode) ?? COUNTRIES.find((c) => c.iso2 === 'KR');
    view.placePlaneAt(home, 0);

    el.loading.classList.add('fade');
    setTimeout(() => el.loading.remove(), 700);
    showStartScreen();
  },
);
