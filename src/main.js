import { COUNTRIES, CONTINENTS } from './data/countries.js';
import { STRINGS, lookupCountryCode, resolveLanguage, guessLanguageOffline, saveLanguage } from './i18n.js';
import { checkAnswer, makeHint, shuffle, flagEmoji, typedProgress, distanceKm, nearestRoute } from './quiz.js';
import { GlobeView } from './globe.js';
import { inject } from '@vercel/analytics';
import { showAd } from './ads.js';

inject();

const $ = (id) => document.getElementById(id);

const el = {
  loading: $('loading'),
  loadingText: $('loading-text'),
  topbar: document.querySelector('.topbar'),
  stats: $('stats'),
  score: $('score'),
  progress: $('progress'),
  streak: $('streak'),
  distance: $('distance'),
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
  homeScreen: $('home-screen'),
  modeCards: [...document.querySelectorAll('.mode-card')],
  setupScreen: $('setup-screen'),
  setupIcon: $('setup-icon'),
  setupTitle: $('setup-title'),
  setupDesc: $('setup-desc'),
  setupNote: $('setup-note'),
  backBtn: $('back-btn'),
  regionChips: $('region-chips'),
  countLabel: $('count-label'),
  countChips: $('count-chips'),
  routeChips: $('route-chips'),
  startBtn: $('start-btn'),
  resultScreen: $('result-screen'),
  resultIcon: $('result-icon'),
  resultTitle: $('result-title'),
  resultSummary: $('result-summary'),
  missedWrap: $('missed-wrap'),
  listLabel: $('list-label'),
  missedList: $('missed-list'),
  againBtn: $('again-btn'),
  homeBtn: $('home-btn'),
};

const COUNT_OPTIONS = [10, 20, 'all'];
const ROUTE_OPTIONS = ['random', 'nearest'];
const MODE_ICONS = { travel: '🧳', quiz: '🎯' };

const state = {
  lang: guessLanguageOffline(),
  mode: 'travel', // 'travel' | 'quiz'
  screen: 'home', // 'home' | 'setup' | 'game'
  options: {
    travel: { region: 'ALL', count: 10, route: 'random' },
    quiz: { region: 'ALL', count: 10 },
  },
  queue: [],
  index: 0,
  score: 0,
  streak: 0,
  hintLevel: 0,
  missed: [],
  km: 0,
  // 'idle' | 'playing' | 'answered' | 'flying' | 'done'
  phase: 'idle',
  feedback: null, // () => [text, className] so it can be re-rendered on language change
};

const t = () => STRINGS[state.lang];
const current = () => state.queue[state.index];
const opts = () => state.options[state.mode];
const isTravel = () => state.mode === 'travel';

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
  el.quitBtn.setAttribute('aria-label', s.quit);
  el.loadingText.textContent = s.loading;
  renderSetup();
  renderQuestion();
  renderStats();
  renderFeedback();
  if (state.phase === 'done') renderResults();
}

document.querySelectorAll('.lang-toggle button').forEach((btn) => {
  btn.addEventListener('click', () => {
    saveLanguage(btn.dataset.lang);
    applyLanguage(btn.dataset.lang);
  });
});

// ── Home / setup screens ────────────────────────────────────────────────
function poolFor(region) {
  return region === 'ALL' ? COUNTRIES : COUNTRIES.filter((c) => c.cont === region);
}

function makeChips(container, values, selected, label, onPick) {
  container.replaceChildren(
    ...values.map((value) => {
      const chip = document.createElement('button');
      chip.className = 'chip' + (selected === value ? ' active' : '');
      chip.setAttribute('aria-pressed', String(selected === value));
      chip.innerHTML = label(value);
      chip.addEventListener('click', () => {
        onPick(value);
        renderSetup();
      });
      return chip;
    }),
  );
}

function renderSetup() {
  const s = t();
  const o = opts();
  document.body.dataset.mode = state.mode;
  el.input.placeholder = isTravel() ? s.travelPlaceholder : s.placeholder;
  el.setupIcon.textContent = MODE_ICONS[state.mode];
  el.setupTitle.textContent = isTravel() ? s.travelMode : s.quizMode;
  el.setupDesc.textContent = isTravel() ? s.travelDesc : s.quizDesc;
  el.setupNote.textContent = isTravel() ? s.travelNote : s.acceptBoth;
  el.countLabel.textContent = isTravel() ? s.cities : s.count;
  el.startBtn.textContent = isTravel() ? s.startTravel : s.startQuiz;
  makeChips(el.regionChips, CONTINENTS, o.region, (code) => `${s.continents[code]}<small>${poolFor(code).length}</small>`, (v) => (o.region = v));
  makeChips(el.countChips, COUNT_OPTIONS, o.count, (n) => (n === 'all' ? s.all : String(n)), (v) => (o.count = v));
  if (isTravel()) makeChips(el.routeChips, ROUTE_OPTIONS, o.route, (r) => s.routes[r], (v) => (o.route = v));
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

/** Back to an idle globe (no game running) with one overlay showing. */
function showScreen(screen) {
  state.screen = screen;
  state.phase = 'idle';
  el.homeScreen.classList.toggle('hidden', screen !== 'home');
  el.setupScreen.classList.toggle('hidden', screen !== 'setup');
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
}

function showHome() {
  showScreen('home');
  showAd($('home-ad'));
  el.modeCards.find((card) => card.dataset.mode === state.mode)?.focus();
}

function showSetup(mode = state.mode) {
  state.mode = mode;
  renderSetup();
  showScreen('setup');
  el.startBtn.focus();
}

// ── Quiz flow ───────────────────────────────────────────────────────────
async function startGame() {
  const o = opts();
  // A nearest-first trip departs from wherever the plane is parked, so that city isn't a stop.
  const pool =
    isTravel() && o.route === 'nearest'
      ? nearestRoute(
          poolFor(o.region).filter((c) => distanceKm(view.planePos, c) > 1),
          view.planePos,
        )
      : shuffle(poolFor(o.region));
  state.queue = o.count === 'all' ? pool : pool.slice(0, o.count);
  state.index = 0;
  state.score = 0;
  state.streak = 0;
  state.missed = [];
  state.km = 0;
  state.screen = 'game';

  el.setupScreen.classList.add('hidden');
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
  setFeedback(() => [isTravel() ? t().travelFlying : t().flying, '']);
  el.panel.classList.add('flying');
  el.input.value = '';
  el.input.className = '';
  setInputEnabled(false);
  renderQuestion();
  renderStats();

  const leg = distanceKm(view.planePos, country);
  view.setHighlight(country);
  await view.afterRender(); // build the highlight geometry before the flight clock starts
  await view.flyTo(country);
  if (current() !== country || state.phase !== 'flying') return; // quiz was quit mid-flight

  state.km += leg;
  renderStats();
  view.showCapitalPulse(country);
  el.panel.classList.remove('flying');
  state.phase = 'playing';
  setFeedback(isTravel() ? () => [t().arrived(country.capital[state.lang]), ''] : null);
  setInputEnabled(true);
  el.input.focus();
  if (isTravel()) checkTyping(); // the name may have been typed during the flight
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
  if (isTravel()) {
    // The city to type, one span per character so typed progress can be shown.
    // In Korean the English name is shown next to it as well.
    el.questionLabel.textContent = t().travelLabel(country.name[state.lang]);
    el.countryName.replaceChildren(spellOut(country.capital[state.lang], 'target'));
    if (state.lang === 'ko') el.countryName.append(spellOut(country.capital.en, 'target alt'));
    renderTyping();
  } else {
    el.questionLabel.textContent = t().questionLabel;
    el.countryName.textContent = country.name[state.lang] + (state.lang === 'en' ? '?' : '');
  }
}

function spellOut(text, className) {
  const wrap = document.createElement('span');
  wrap.className = className;
  wrap.dataset.text = text;
  wrap.append(
    ...[...text].map((ch) => {
      const span = document.createElement('span');
      span.textContent = ch;
      return span;
    }),
  );
  return wrap;
}

function renderStats() {
  el.score.textContent = state.score;
  el.progress.textContent = t().progress(Math.min(state.index + 1, state.queue.length), state.queue.length);
  el.streak.textContent = state.streak;
  el.distance.textContent = t().km(Math.round(state.km));
}

// ── Travel mode typing ──────────────────────────────────────────────────
/** Color the letters typed so far and flag input that has gone off the name. */
function renderTyping() {
  const targets = [...el.countryName.querySelectorAll('.target')];
  if (!targets.length) return;
  const value = el.input.value;
  const progress = targets.map((node) => typedProgress(value, node.dataset.text));
  // Follow whichever name (Korean or English) the typing matches best.
  const best = progress.reduce((b, p, i) => (p.covered > progress[b].covered ? i : b), 0);
  targets.forEach((node, i) => {
    const covered = i === best ? progress[i].covered : 0;
    [...node.children].forEach((span, j) => {
      span.classList.toggle('done', j < covered);
      span.classList.toggle('next', j === covered && i === best && value.trim() !== '');
    });
  });
  // A trailing Hangul syllable or jamo may still be mid-composition (서 → 서우 → 서울).
  const { extra } = progress[best];
  const composing = extra === 1 && /[가-힣ㄱ-ㆎ]$/.test(value.trim());
  el.input.classList.toggle('off', extra > 0 && !composing);
}

function checkTyping() {
  renderTyping();
  if (state.phase === 'playing' && checkAnswer(el.input.value, current()) === 'exact') arrive();
}

function arrive() {
  state.phase = 'answered';
  state.score++;
  el.input.className = 'good';
  const last = state.index + 1 >= state.queue.length;
  setFeedback(() => [last ? t().typedLast : t().typed, 'good']);
  setInputEnabled(false);
  setTimeout(next, 700);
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
  if (isTravel() && result === 'exact') {
    arrive();
    return;
  }

  if (!result || isTravel()) {
    if (!el.input.value.trim()) return;
    state.streak = 0;
    renderStats();
    setFeedback(() => [isTravel() ? t().mistyped : t().wrong, 'bad']);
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
  setInputEnabled(false);
  if (isTravel()) {
    el.input.value = '';
    renderTyping();
    setFeedback(() => [t().travelSkipped, '']);
    setTimeout(next, 500);
    return;
  }
  state.missed.push(country);
  renderStats();
  el.input.value = country.capital[state.lang];
  setFeedback(() => [t().skipped(country.capital[state.lang]), 'bad']);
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
  el.resultIcon.textContent = isTravel() ? '🗺️' : '🏁';
  syncInsets();
  renderResults();
  el.againBtn.focus();
}

function renderResults() {
  const s = t();
  const list = isTravel() ? state.queue : state.missed;
  el.resultTitle.textContent = isTravel() ? s.travelTitle : s.finishTitle;
  el.resultSummary.textContent = isTravel()
    ? s.travelSummary(state.queue.length, s.km(Math.round(state.km)))
    : s.finishSummary(state.score, state.queue.length);
  el.listLabel.textContent = isTravel() ? s.visited : s.missed;
  el.missedWrap.classList.toggle('hidden', list.length === 0);
  el.missedList.replaceChildren(
    ...list.map((c) => {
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
el.input.addEventListener('input', (e) => {
  el.input.classList.remove('bad');
  if (!isTravel()) return;
  // Wait for an IME composition (Korean) to finish before accepting the name.
  if (e.isComposing) renderTyping();
  else checkTyping();
});
el.input.addEventListener('compositionend', () => {
  if (isTravel()) checkTyping();
});
el.hintBtn.addEventListener('click', showHint);
el.skipBtn.addEventListener('click', skipQuestion);
el.modeCards.forEach((card) => card.addEventListener('click', () => showSetup(card.dataset.mode)));
el.backBtn.addEventListener('click', showHome);
el.startBtn.addEventListener('click', startGame);
el.againBtn.addEventListener('click', () => showSetup());
el.homeBtn.addEventListener('click', showHome);
el.quitBtn.addEventListener('click', () => showSetup());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.screen === 'setup') showHome();
});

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
    showHome();
  },
);
