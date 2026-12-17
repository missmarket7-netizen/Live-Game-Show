(() => {
  'use strict';

  const STORAGE_KEY = 'lgs_zodiac_prediction_state_v3';
  const WHEEL_SLOTS = 5;
  const SIGN_COLORS = {
    aries: '#ff7b68', taurus: '#f4c96b', gemini: '#a58cff', cancer: '#79cfff',
    leo: '#ffd166', virgo: '#91d7a8', libra: '#f3a7c6', scorpio: '#d78cff',
    sagittarius: '#ff9f68', capricorn: '#9eb3ff', aquarius: '#72ded5', pisces: '#78dff0'
  };
  const $ = (id) => document.getElementById(id);
  const signGrid = $('signGrid');
  const luckWheel = $('luckWheel');
  const arena = $('fortuneArena');
  const revealStage = $('fortuneReveal');
  const spinButton = $('spinButton');
  const resetCycleButton = $('resetCycleButton');
  const nextCardButton = $('nextCardButton');
  const chooseAnotherButton = $('chooseAnotherButton');
  const resetPageButton = $('resetPageButton');
  const toast = $('toast');
  const audio = {
    start: new Audio('/sounds/start.mp3'),
    suspense: new Audio('/sounds/suspense.mp3'),
    reveal: new Audio('/sounds/celebration.mp3'),
    select: new Audio('/sounds/tick.mp3')
  };
  Object.values(audio).forEach((clip) => { clip.preload = 'auto'; clip.volume = 0.42; });

  const state = {
    data: null,
    selectedSignId: null,
    usedBySign: {},
    lastCardId: null,
    spinning: false,
    wheelRotation: 0
  };

  function playAudio(name) {
    try {
      const clip = audio[name];
      if (!clip) return;
      clip.currentTime = 0;
      clip.play().catch(() => {});
    } catch (error) { /* الصوت تحسين اختياري ولا يمنع الفقرة */ }
  }

  function stopAudio(name) {
    try {
      const clip = audio[name];
      if (!clip) return;
      clip.pause();
      clip.currentTime = 0;
    } catch (error) { /* fallback صامت */ }
  }

  function readSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return saved && saved.version === 2 ? saved : null;
    } catch (error) { return null; }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        selectedSignId: state.selectedSignId,
        usedBySign: state.usedBySign,
        lastCardId: state.lastCardId,
        savedAt: Date.now()
      }));
    } catch (error) { /* بعض أوضاع التصفح تمنع التخزين */ }
  }

  function currentSign() {
    return state.data?.signs.find((sign) => sign.id === state.selectedSignId) || null;
  }

  function usedCards(signId) {
    return Array.isArray(state.usedBySign[signId]) ? state.usedBySign[signId] : [];
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  function focusSection(element) {
    if (!element) return;
    element.setAttribute('data-ready', 'true');
  }

  function targetRotationForCard(targetIndex) {
    const slotAngle = targetIndex * (360 / WHEEL_SLOTS);
    const currentAngle = ((state.wheelRotation % 360) + 360) % 360;
    const pointerAngle = (360 - slotAngle) % 360;
    const correction = (pointerAngle - currentAngle + 360) % 360;
    return state.wheelRotation + 1440 + correction;
  }

  function applySignTheme(sign) {
    const color = SIGN_COLORS[sign?.id] || '#f2c76b';
    document.documentElement.style.setProperty('--sign-accent', color);
    arena.style.setProperty('--sign-accent', color);
    revealStage.style.setProperty('--sign-accent', color);
  }

  function renderSigns() {
    signGrid.innerHTML = '';
    state.data.signs.forEach((sign, index) => {
      const used = usedCards(sign.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sign-card' + (sign.id === state.selectedSignId ? ' is-selected' : '');
      button.dataset.signId = sign.id;
      button.style.setProperty('--sign-color', SIGN_COLORS[sign.id] || '#f2c76b');
      button.setAttribute('role', 'listitem');
      button.setAttribute('aria-label', `اختيار برج ${sign.name}`);
      button.innerHTML = `<span class="sign-card-no">${String(index + 1).padStart(2, '0')}</span><span class="sign-symbol">${sign.symbol}</span><span class="sign-name">${sign.name}</span><span class="sign-count">${used.length} / ${sign.cards.length}</span>`;
      button.addEventListener('click', () => selectSign(sign.id));
      signGrid.appendChild(button);
    });
  }

  function renderWheel() {
    const sign = currentSign();
    luckWheel.innerHTML = '';
    if (!sign) return;
    const used = usedCards(sign.id);
    sign.cards.forEach((card, index) => {
      const slot = document.createElement('div');
      const isUsed = used.includes(card.id);
      slot.className = `wheel-slot${isUsed ? ' is-used' : ''}`;
      slot.style.setProperty('--angle', `${index * (360 / WHEEL_SLOTS)}deg`);
      slot.innerHTML = `<span class="tarot-number">${String(index + 1).padStart(2, '0')}</span><span class="tarot-star">✦</span><span class="tarot-word">TAROT</span>`;
      slot.setAttribute('aria-label', isUsed ? 'كارت مستخدم' : `كارت مخفي ${index + 1}`);
      luckWheel.appendChild(slot);
    });
    $('selectedSignLabel').textContent = `${sign.symbol} ${sign.name}`;
    $('deckStatus').textContent = used.length >= sign.cards.length ? 'الدورة اكتملت — جاهز لإعادة الضحك' : `${sign.cards.length - used.length} كروت مستنية حظك`;
    $('deckStatusDot').classList.toggle('is-complete', used.length >= sign.cards.length);
    $('cycleStatus').textContent = `${used.length} / ${sign.cards.length} كروت مكشوفة لهذا البرج`;
    spinButton.disabled = state.spinning || used.length >= sign.cards.length;
    resetCycleButton.hidden = used.length < sign.cards.length;
  }

  function selectSign(signId) {
    if (state.spinning) return;
    state.selectedSignId = signId;
    state.lastCardId = null;
    const sign = currentSign();
    applySignTheme(sign);
    playAudio('select');
    playAudio('start');
    revealStage.hidden = true;
    arena.classList.remove('is-locked');
    renderSigns();
    renderWheel();
    saveState();
    focusSection(arena);
  }

  function availableCards(sign) {
    const used = usedCards(sign.id);
    return sign.cards.filter((card) => !used.includes(card.id));
  }

  function renderCard(card, sign) {
    applySignTheme(sign);
    $('cardIndex').textContent = card.id.split('-').pop();
    $('cardSymbol').textContent = sign.symbol;
    $('cardSignName').textContent = sign.name;
    $('signTagline').textContent = sign.tag || 'للتسلية والضحك';
    $('fortuneTitle').textContent = card.title || 'الحظ بطريقته الكوميدية';
    $('fortuneText').textContent = card.text;
    const art = $('fortuneArt');
    art.querySelector('.art-orbit b').textContent = sign.symbol;
    art.classList.remove('is-changing');
    void art.offsetWidth;
    art.classList.add('is-changing');
    const cardEl = $('fortuneCard');
    cardEl.classList.remove('celebrate');
    void cardEl.offsetWidth;
    cardEl.classList.add('celebrate');
  }

  function celebrate() {
    const colors = ['#f2c76b', '#e58bb9', '#8877ee', '#f7edda', '#68d6c5'];
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < 26; i += 1) {
      const dot = document.createElement('i');
      dot.className = i % 3 === 0 ? 'confetti-dot ribbon-dot' : 'confetti-dot';
      dot.style.left = `${42 + Math.random() * 16}vw`;
      dot.style.top = `${30 + Math.random() * 17}vh`;
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--dx', `${(Math.random() - 0.5) * 320}px`);
      dot.style.setProperty('--dy', `${80 + Math.random() * 290}px`);
      dot.style.setProperty('--rot', `${(Math.random() - 0.5) * 540}deg`);
      fragment.appendChild(dot);
      window.setTimeout(() => dot.remove(), 1600);
    }
    document.body.appendChild(fragment);
  }

  function revealCard(card, sign) {
    state.usedBySign[sign.id] = [...usedCards(sign.id), card.id];
    state.lastCardId = card.id;
    renderCard(card, sign);
    revealStage.hidden = false;
    renderSigns();
    renderWheel();
    saveState();
    celebrate();
    focusSection(revealStage);
  }

  function spin() {
    const sign = currentSign();
    if (!sign || state.spinning) return;
    const choices = availableCards(sign);
    if (!choices.length) {
      showToast('الكروت الخمسة خلصت — ابدأ دورة جديدة');
      return;
    }
    state.spinning = true;
    playAudio('suspense');
    spinButton.disabled = true;
    const card = choices[Math.floor(Math.random() * choices.length)];
    const targetIndex = sign.cards.findIndex((item) => item.id === card.id);
    state.wheelRotation = targetRotationForCard(targetIndex);
    luckWheel.classList.add('is-spinning');
    luckWheel.style.transform = `rotate(${state.wheelRotation}deg)`;
    $('deckStatus').textContent = 'العجلة بتدوّر… الكارت بيختار طريقه';
    window.setTimeout(() => {
      state.spinning = false;
      stopAudio('suspense');
      luckWheel.classList.remove('is-spinning');
      playAudio('reveal');
      revealCard(card, sign);
    }, 4400);
  }

  function resetCycle() {
    const sign = currentSign();
    if (!sign) return;
    if (!window.confirm(`تبدأ دورة جديدة لبرج ${sign.name}؟`)) return;
    state.usedBySign[sign.id] = [];
    state.lastCardId = null;
    revealStage.hidden = true;
    renderSigns();
    renderWheel();
    saveState();
    showToast(`بدأت دورة جديدة لبرج ${sign.name}`);
  }

  function resetPage() {
    if (!window.confirm('إعادة ضبط الصفحة بالكامل والبدء من أول برج؟')) return;
    state.selectedSignId = null;
    state.usedBySign = {};
    state.lastCardId = null;
    state.spinning = false;
    state.wheelRotation = 0;
    luckWheel.style.transform = '';
    luckWheel.classList.remove('is-spinning');
    revealStage.hidden = true;
    arena.classList.add('is-locked');
    spinButton.disabled = true;
    resetCycleButton.hidden = true;
    $('deckStatusDot').classList.remove('is-complete');
    localStorage.removeItem(STORAGE_KEY);
    $('selectedSignLabel').textContent = 'اختر برجك أولًا';
    $('deckStatus').textContent = 'اختار برجك عشان تبدأ';
    $('cycleStatus').textContent = 'لم تبدأ أي دورة بعد';
    renderSigns();
    renderWheel();
    applySignTheme(null);
    focusSection(document.querySelector('.sign-stage'));
    showToast('تمت إعادة ضبط هبد الفلك بالكامل');
  }

  function setSign(signId) {
    if (state.data?.signs.some((sign) => sign.id === signId)) selectSign(signId);
  }

  async function boot() {
    try {
      localStorage.removeItem('lgs_zodiac_prediction_state_v1');
      localStorage.removeItem('lgs_zodiac_prediction_state_v2');
      const response = await fetch('/zodiac/predictions.json?v=5&fresh=20261217', { cache: 'no-store' });
      if (!response.ok) throw new Error('prediction bank unavailable');
      state.data = await response.json();
      const saved = readSaved();
      if (saved) {
        state.selectedSignId = state.data.signs.some((sign) => sign.id === saved.selectedSignId) ? saved.selectedSignId : null;
        state.usedBySign = saved.usedBySign && typeof saved.usedBySign === 'object' ? saved.usedBySign : {};
      }
      renderSigns();
      if (state.selectedSignId) {
        arena.classList.remove('is-locked');
        applySignTheme(currentSign());
        renderWheel();
      }
    } catch (error) {
      signGrid.innerHTML = '<p class="load-error">تعذر تحميل كروت الفلك. أعد فتح الصفحة.</p>';
    }
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || !event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'MYTWIN_HOROSCOPE_SET_SIGN') setSign(event.data.signId);
    if (event.data.type === 'MYTWIN_HOROSCOPE_REVEAL') spin();
  });

  window.MYTWIN_HOROSCOPE = {
    setSign,
    reveal: spin,
    getData: () => state.data
  };

  spinButton.addEventListener('click', spin);
  resetCycleButton.addEventListener('click', resetCycle);
  resetPageButton.addEventListener('click', resetPage);
  nextCardButton.addEventListener('click', () => { revealStage.hidden = true; spin(); });
  chooseAnotherButton.addEventListener('click', () => { revealStage.hidden = true; focusSection(document.querySelector('.sign-stage')); });
  boot();
})();
