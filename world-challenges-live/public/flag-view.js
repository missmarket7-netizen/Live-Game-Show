/* FLAG_VIEW_V2 — رسم موحّد وثابت لأسئلة الأعلام بعد انتهاء كل طبقات الواجهة */
(function () {
  'use strict';
  if (window.__FLAG_VIEW_V2__) return;
  window.__FLAG_VIEW_V2__ = true;

  var RETRIES = [0, 80, 180, 360, 700];
  var paintTimer = null;
  var lastKey = '';

  function stateNow() {
    return window.state || null;
  }

  function currentQuestion() {
    var s = stateNow();
    return s && Array.isArray(s.questions) ? (s.questions[s.currentIndex] || null) : null;
  }

  function isFlagQuestion(q) {
    if (!q) return false;
    var category = String(q.category || '').trim();
    var values = [q.image, q.imageUrl, q.media, q.asset, q.visual, q.flag, q.question];
    var hasFlagPath = values.some(function (value) {
      return /(?:^|\/)flags\/[a-z]{2}\.(?:svg|png|jpe?g|webp)(?:$|[?#])/i.test(String(value || '').trim());
    });
    return /^(?:خمن\s*الدولة|أعلام(?:\s*الدول)?)$/i.test(category)
      || hasFlagPath
      || /^علم\s+\S/i.test(String(q.question || '').trim());
  }

  function flagSource(q) {
    if (!q) return null;
    var values = [q.image, q.imageUrl, q.media, q.asset, q.visual, q.flag, q.question];
    for (var i = 0; i < values.length; i += 1) {
      var value = String(values[i] || '').trim().replace(/\\/g, '/');
      var match = value.match(/(?:^|\/)flags\/([a-z]{2})\.(?:svg|png|jpe?g|webp)(?:$|[?#])/i);
      if (match) return '/flags/' + match[1].toLowerCase() + '.svg';
    }

    var resolver = window.resolveFlagPath;
    if (typeof resolver !== 'function') return null;
    var question = String(q.question || '').trim();
    var answer = String(q.answer || '').trim();
    var resolved = resolver(question) || (answer ? resolver('علم ' + answer) : null);
    return typeof resolved === 'string' && /^\/flags\/[a-z]{2}\.svg$/i.test(resolved) ? resolved : null;
  }

  function flagAltText() {
    return 'علم الدولة';
  }

  window.WCQFlagView = Object.freeze({ isFlagQuestion: isFlagQuestion, resolveSource: flagSource, altText: flagAltText });

  function titleNode() {
    return document.getElementById('questionText');
  }

  function makeImage(src, q, host) {
    var wrapper = document.createElement('div');
    wrapper.className = 'flag-question-wrap stable-flag-wrap';
    wrapper.setAttribute('data-stable-flag', src);

    var img = document.createElement('img');
    img.className = 'flag-question-img stable-flag-img';
    img.alt = flagAltText();
    img.draggable = false;
    img.loading = 'eager';
    img.decoding = 'async';
    img.src = src;

    img.onerror = function () {
      wrapper.classList.add('flag-load-error');
      img.removeAttribute('src');
      var error = wrapper.querySelector('.flag-question-fallback');
      if (!error) {
        error = document.createElement('div');
        error.className = 'flag-question-fallback';
        error.textContent = '🏳️ تعذر تحميل العلم';
        wrapper.appendChild(error);
      }
    };

    var prompt = document.createElement('p');
    prompt.className = 'flag-question-prompt';
    prompt.textContent = 'ما اسم هذه الدولة؟';
    wrapper.appendChild(img);
    wrapper.appendChild(prompt);
    host.replaceChildren(wrapper);
  }

  function paint() {
    var q = currentQuestion();
    var host = titleNode();
    if (!q || !host) return;

    if (!isFlagQuestion(q)) {
      host.classList.remove('is-flag-question', 'question-media-host', 'is-flag-visual');
      return;
    }

    var src = flagSource(q);
    if (!src) {
      host.classList.remove('question-media-host', 'is-flag-visual');
      host.classList.add('is-flag-question');
      var missingText = 'تعذّر ربط ملف العلم بهذا السؤال';
      var missingKey = String(stateNow().currentIndex) + '|missing';
      if (lastKey !== missingKey || host.textContent !== missingText) host.textContent = missingText;
      lastKey = missingKey;
      return;
    }
    var key = String(stateNow().currentIndex) + '|' + src;
    var current = host.querySelector('.stable-flag-wrap');
    if (!current || current.getAttribute('data-stable-flag') !== src || lastKey !== key) {
      host.classList.remove('question-media-host', 'is-landmark-visual');
      host.classList.add('is-flag-question', 'question-media-host', 'is-flag-visual');
      host.setAttribute('data-flag-src', src);
      makeImage(src, q, host);
      lastKey = key;
    }

    var number = document.getElementById('questionNumber');
    var category = document.getElementById('categoryBadge');
    if (number) number.style.display = 'none';
    if (category) category.textContent = '🏳️ خمن الدولة';

    var grid = document.getElementById('optionsGrid');
    if (grid && !grid.querySelector('.stable-flag-hint')) {
      grid.replaceChildren();
      var hint = document.createElement('div');
      hint.className = 'think-pill huge-flag-hint stable-flag-hint';
      hint.textContent = '🔍 حدّد الدولة من شكل العلم… الإجابة تظهر عند الكشف';
      grid.appendChild(hint);
    }
  }

  function schedulePaint() {
    RETRIES.forEach(function (delay) {
      window.setTimeout(paint, delay);
    });
  }

  function wrap(name, marker) {
    if (window[marker] || typeof window[name] !== 'function') return;
    window[marker] = true;
    var original = window[name];
    window[name] = function () {
      var result = original.apply(this, arguments);
      schedulePaint();
      return result;
    };
  }

  function boot() {
    wrap('renderQuestion', '__FLAG_RENDER_WRAP_V2__');
    schedulePaint();
    if (window.MutationObserver) {
      var observer = new MutationObserver(function () {
        if (paintTimer) window.clearTimeout(paintTimer);
        paintTimer = window.setTimeout(paint, 40);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { window.setTimeout(boot, 40); });
  } else {
    window.setTimeout(boot, 40);
  }
})();
