(() => {
  'use strict';

  const STORAGE_KEY = 'lgs_zodiac_prediction_state_v1';
  const WHEEL_SLOTS = 5;
  const $ = (id) => document.getElementById(id);
  const signGrid = $('signGrid');
  const luckWheel = $('luckWheel');
  const arena = $('fortuneArena');
  const revealStage = $('fortuneReveal');
  const spinButton = $('spinButton');
  const resetCycleButton = $('resetCycleButton');
  const nextCardButton = $('nextCardButton');
  const chooseAnotherButton = $('chooseAnotherButton');
  const toast = $('toast');
  const audio = { suspense: new Audio('/sounds/suspense.mp3'), reveal: new Audio('/sounds/celebration.mp3'), select: new Audio('/sounds/tick.mp3') };
  Object.values(audio).forEach((clip) => { clip.preload = 'auto'; clip.volume = 0.42; });
  function playAudio(name) { try { const clip = audio[name]; if (!clip) return; clip.currentTime = 0; clip.play().catch(() => {}); } catch (error) {} }

  const state = {
    data: null,
    selectedSignId: null,
    usedBySign: {},
    lastCardId: null,
    spinning: false,
    wheelRotation: 0
  };

  function readSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || saved.version !== 1) return null;
      return saved;
    } catch (error) { return null; }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        selectedSignId: state.selectedSignId,
        usedBySign: state.usedBySign,
        lastCardId: state.lastCardId,
        savedAt: Date.now()
      }));
    } catch (error) {}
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
    const top = element.getBoundingClientRect().top + window.pageYOffset - 14;
    window.scrollTo({ top, behavior: 'smooth' });
  }

  function renderSigns() {
    signGrid.innerHTML = '';
    state.data.signs.forEach((sign) => {
      const used = usedCards(sign.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sign-card' + (sign.id === state.selectedSignId ? ' is-selected' : '');
      button.dataset.signId = sign.id;
      button.setAttribute('role', 'listitem');
      button.innerHTML = `<span class="sign-symbol">${sign.symbol}</span><span class="sign-name">${sign.name}</span><span class="sign-count">${used.length} / ${sign.cards.length} كروت</span>`;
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
      slot.className = 'wheel-slot' + (used.includes(card.id) ? ' is-used' : '');
      slot.style.setProperty('--angle', `${index * (360 / WHEEL_SLOTS)}deg`);
      slot.textContent = `كارت ${String(index + 1).padStart(2, '0')}`;
      slot.setAttribute('aria-label', used.includes(card.id) ? 'كارت مستخدم' : `كارت مخفي ${index + 1}`);
      luckWheel.appendChild(slot);
    });
    $('selectedSignLabel').textContent = `${sign.symbol} ${sign.name}`;
    $('deckStatus').textContent = used.length >= sign.cards.length ? 'الدورة اكتملت — ابدأ دورة جديدة' : `${sign.cards.length - used.length} كروت مستنية حظك`;
    $('deckStatusDot').style.background = used.length >= sign.cards.length ? '#a4a4c3' : '';
    $('cycleStatus').textContent = `${used.length} / ${sign.cards.length} كروت مكشوفة لهذا البرج`;
    spinButton.disabled = state.spinning || used.length >= sign.cards.length;
    resetCycleButton.hidden = used.length < sign.cards.length;
  }

  function selectSign(signId) {
    if (state.spinning) return;
    state.selectedSignId = signId;
    playAudio('select');
    state.lastCardId = null;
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
    $('cardIndex').textContent = card.id.split('-').pop();
    $('cardSymbol').textContent = sign.symbol;
    $('cardSignName').textContent = sign.name;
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
    const colors = ['#f2c76b', '#e58bb9', '#8877ee', '#f7edda'];
    for (let i = 0; i < 22; i += 1) {
      const dot = document.createElement('i');
      dot.className = 'confetti-dot';
      dot.style.left = `${45 + Math.random() * 10}vw`;
      dot.style.top = `${34 + Math.random() * 12}vh`;
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--dx', `${(Math.random() - .5) * 270}px`);
      dot.style.setProperty('--dy', `${70 + Math.random() * 250}px`);
      document.body.appendChild(dot);
      window.setTimeout(() => dot.remove(), 1400);
    }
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
    const targetAngle = 360 - (targetIndex * (360 / WHEEL_SLOTS) + 36);
    state.wheelRotation += 1440 + targetAngle - (state.wheelRotation % 360);
    luckWheel.classList.add('is-spinning');
    luckWheel.style.transform = `rotate(${state.wheelRotation}deg)`;
    $('deckStatus').textContent = 'العجلة بتدوّر… الكارت بيختار طريقه';
    window.setTimeout(() => {
      state.spinning = false;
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

  async function boot() {
    try {
      const response = await fetch('/zodiac/predictions.json?v=1', { cache: 'no-store' });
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
        renderWheel();
      }
    } catch (error) {
      signGrid.innerHTML = '<p class="load-error">تعذر تحميل كروت الفلك. أعد فتح الصفحة.</p>';
    }
  }

  spinButton.addEventListener('click', spin);
  resetCycleButton.addEventListener('click', resetCycle);
  nextCardButton.addEventListener('click', () => { revealStage.hidden = true; spin(); });
  chooseAnotherButton.addEventListener('click', () => { revealStage.hidden = true; focusSection(document.querySelector('.sign-stage')); });
  boot();
})();
