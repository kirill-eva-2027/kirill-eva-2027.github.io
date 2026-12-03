(function () {
  'use strict';
  var CFG = window.WEDDING_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Toast ---------- */
  var toastEl = $('#toast'), toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }

  /* ---------- Reveal on scroll ---------- */
  (function () {
    var items = $$('.reveal');
    // лёгкая задержка для соседних элементов
    var lastParent = null, n = 0;
    items.forEach(function (el) {
      if (el.parentNode !== lastParent) { lastParent = el.parentNode; n = 0; }
      el.style.setProperty('--d', Math.min(n, 4) * 0.08 + 's');
      n++;
    });
    if (!('IntersectionObserver' in window)) { items.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el) { io.observe(el); });
  })();

  /* ---------- Accordion ---------- */
  $$('.acc__btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
    });
  });

  /* ---------- Music ---------- */
  (function () {
    var audio = $('#bgm'), player = $('#player'), sub = $('#player-sub');
    var toggles = $$('[data-music-toggle]'), labels = $$('[data-music-label]');
    var target = typeof CFG.MUSIC_VOLUME === 'number' ? CFG.MUSIC_VOLUME : 0.55;
    var START = 82; // трек начинается с 1:22
    var needSeek = true; // true, пока не встали на стартовую позицию при первом запуске
    var fadeTimer, loaded = false, broken = false, interacted = false, armed = false;
    audio.loop = false; // зацикливаем сами (см. ended), чтобы возвращаться на 1:22

    function applyStart() {
      if (!needSeek || audio.readyState < 1) return; // метаданные ещё не готовы — iOS сбросит время в 0
      if (audio.duration && audio.duration <= START) { needSeek = false; return; }
      if (Math.abs(audio.currentTime - START) > 1) { try { audio.currentTime = START; } catch (e) {} }
      else { needSeek = false; }
    }
    audio.addEventListener('loadedmetadata', applyStart);
    audio.addEventListener('canplay', applyStart);
    audio.addEventListener('playing', applyStart);
    audio.addEventListener('seeked', function () { if (Math.abs(audio.currentTime - START) <= 1) needSeek = false; });
    audio.addEventListener('ended', function () {
      try { audio.currentTime = START; } catch (e) {}
      var p = audio.play(); if (p && p.catch) p.catch(function () { setState('paused'); });
    });

    function setState(state) {
      player.setAttribute('data-state', state);
      var playing = state === 'playing';
      toggles.forEach(function (b) {
        if (b.classList.contains('player__btn')) b.setAttribute('aria-label', playing ? 'Поставить музыку на паузу' : 'Включить музыку');
      });
      labels.forEach(function (l) { l.textContent = playing ? 'Выключить музыку' : 'Включить музыку'; });
      sub.textContent = playing ? 'Играет сейчас' : state === 'unavailable' ? 'Трек пока не добавлен' : state === 'paused' ? 'На паузе' : 'Нажмите, чтобы включить';
    }
    function fade(to, ms, done) {
      clearInterval(fadeTimer);
      var steps = 24, i = 0, from = audio.volume, dt = ms / steps;
      fadeTimer = setInterval(function () {
        i++;
        audio.volume = Math.max(0, Math.min(1, from + (to - from) * (i / steps)));
        if (i >= steps) { clearInterval(fadeTimer); if (done) done(); }
      }, dt);
    }
    function unavailable() {
      broken = true; armed = false; audio.muted = false; setState('unavailable');
      if (interacted) toast('Музыкальный файл ещё не добавлен — сайт работает и без него.');
    }
    audio.addEventListener('error', function () { if (loaded || audio.getAttribute('src')) unavailable(); });

    function play() {
      interacted = true;
      if (broken) { toast('Музыкальный файл ещё не добавлен.'); return; }
      if (!audio.getAttribute('src')) {
        audio.setAttribute('src', CFG.MUSIC_SRC || 'assets/audio/miyagi-po-ushi.mp3');
        audio.load(); loaded = true;
      }
      applyStart(); // если метаданные уже есть (повторный запуск до первой позиции)
      audio.volume = 0;
      audio.muted = false; // снимаем mute внутри клика — браузер это разрешает
      if (armed && needSeek === false && audio.currentTime - START > 1) { try { audio.currentTime = START; } catch (e) {} } // «прогретый» трек: заново с 1:22
      armed = false;
      var p = audio.play();
      var ok = function () { setState('playing'); fade(target, 1800); };
      if (p && p.then) { p.then(ok).catch(function () { if (!broken) { if (audio.error) unavailable(); else setState('paused'); } }); } else { ok(); }
    }
    function pause() {
      fade(0, 700, function () { audio.pause(); });
      setState('paused');
    }
    toggles.forEach(function (b) {
      b.addEventListener('click', function () { (audio.paused || player.getAttribute('data-state') !== 'playing') ? play() : pause(); });
    });
    setState('idle');

    // Тихая попытка автозапуска (без звука). Если браузер разрешит — трек уже «прогрет» на 1:22,
    // а первый клик лишь снимет mute. Если нет — всё запустится по клику.
    (function () {
      audio.setAttribute('src', CFG.MUSIC_SRC || 'assets/audio/miyagi-po-ushi.mp3');
      loaded = true; audio.muted = true; audio.volume = 0;
      var p; try { p = audio.play(); } catch (e) {}
      if (p && p.then) {
        p.then(function () { armed = true; }).catch(function () { audio.muted = false; armed = false; });
      } else { audio.muted = false; }
    })();

    // Публичный вход для заставки: вызывается СИНХРОННО из обработчика клика.
    window.WeddingMusic = { start: function () { if (player.getAttribute('data-state') !== 'playing') play(); } };
  })();

  /* ---------- Intro ---------- */
  (function () {
    var intro = $('#intro'), openBtn = $('#intro-open'), root = document.documentElement;
    if (!intro) return;
    root.classList.add('intro-open');
    try { openBtn.focus({ preventScroll: true }); } catch (e) {}
    openBtn.addEventListener('click', function () {
      // 1) музыка — первым делом, прямо в жесте пользователя (iOS Safari / Android Chrome)
      if (window.WeddingMusic) window.WeddingMusic.start();
      // 2) затем плавно открываем сайт
      intro.classList.add('is-closing');
      root.classList.remove('intro-open');
      window.scrollTo(0, 0);
      setTimeout(function () { intro.hidden = true; intro.style.display = 'none'; }, 1400);
    });
  })();

  /* ---------- Lightbox ---------- */
  (function () {
    var box = $('#lightbox'), img = $('.lightbox__img', box), closeBtn = $('.lightbox__close', box), scroller = $('.lightbox__scroll', box);
    var lastFocus = null, hideTimer;
    function open(src, trigger) {
      lastFocus = trigger; clearTimeout(hideTimer);
      img.src = src; box.hidden = false;
      document.documentElement.classList.add('lb-open');
      requestAnimationFrame(function () { box.classList.add('is-open'); scroller.scrollLeft = 0; scroller.scrollTop = 0; closeBtn.focus({ preventScroll: true }); });
    }
    function close() {
      if (box.hidden) return;
      box.classList.remove('is-open');
      document.documentElement.classList.remove('lb-open');
      hideTimer = setTimeout(function () { box.hidden = true; }, 420);
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }
    $$('[data-lightbox]').forEach(function (b) { b.addEventListener('click', function () { open(b.getAttribute('data-lightbox'), b); }); });
    closeBtn.addEventListener('click', close);
    scroller.addEventListener('click', function (e) { if (e.target !== img) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  })();

  /* ---------- RSVP ---------- */
  (function () {
    var form = $('#rsvp-form');
    if (!form) return;
    var more = $('#form-more'), btn = $('#submit-btn'), status = $('#form-status');
    var success = $('#rsvp-success');
    var attendingRadios = $$('input[name="attending"]', form);

    function isAttending() {
      var c = attendingRadios.filter(function (r) { return r.checked; })[0];
      return c ? c.value.indexOf('Да') === 0 : null;
    }
    function syncMore() {
      var a = isAttending();
      more.classList.toggle('is-collapsed', a === false);
      $$('input, textarea, select', more).forEach(function (el) { el.disabled = (a === false); });
    }
    attendingRadios.forEach(function (r) { r.addEventListener('change', function () { syncMore(); clearError('attending'); }); });
    $('#f-name').addEventListener('input', function () { clearError('name'); });

    function fieldWrap(name) { return $('[data-field="' + name + '"]', form); }
    function setError(name, msg) {
      var w = fieldWrap(name); w.classList.add('invalid');
      $('.error', w).textContent = msg;
    }
    function clearError(name) {
      var w = fieldWrap(name); w.classList.remove('invalid');
      $('.error', w).textContent = '';
    }
    function checked(name) {
      return $$('input[name="' + name + '"]:checked', form).map(function (i) { return i.value; });
    }
    function val(name) { var el = form.elements[name]; return el ? (el.value || '').trim() : ''; }

    function validate() {
      var ok = true, first = null;
      clearError('name'); clearError('attending');
      if (!/\S+\s+\S+/.test(val('name'))) {
        setError('name', 'Пожалуйста, укажите имя и фамилию (два слова)'); ok = false; first = first || $('#f-name');
      }
      if (isAttending() === null) {
        setError('attending', 'Выберите, пожалуйста, один из вариантов'); ok = false; first = first || fieldWrap('attending');
      }
      var g = parseInt(val('guests_count'), 10);
      if (isAttending() && (isNaN(g) || g < 1 || g > 10)) {
        status.textContent = 'Количество гостей — число от 1 до 10.'; ok = false; first = first || $('#f-guests');
      } else { status.textContent = ''; }
      if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (e) {} }
      return ok;
    }

    function collect() {
      var att = isAttending();
      return {
        name: val('name'),
        attending: att ? 'Да' : 'Нет',
        guests_count: att ? (parseInt(val('guests_count'), 10) || 1) : 0,
        guests_names: att ? val('guests_names') : '',
        food: att ? checked('food').join(', ') : '',
        allergies: att ? val('allergies') : '',
        drinks: att ? checked('drinks').join(', ') : '',
        drinks_other: att ? val('drinks_other') : '',
        track: att ? val('track') : '',
        comment: val('comment'),
        website: val('website'), // honeypot
        sent_at: new Date().toISOString(),
        user_agent: navigator.userAgent
      };
    }

    function send(data) {
      var url = (CFG.RSVP_ENDPOINT || '').trim();
      if (!url) {
        // ДЕМО-РЕЖИМ
        console.info('[RSVP демо-режим] RSVP_ENDPOINT не задан в config.js. Данные анкеты:', data);
        try {
          var list = JSON.parse(localStorage.getItem('wedding_rsvp_demo') || '[]');
          list.push(data);
          localStorage.setItem('wedding_rsvp_demo', JSON.stringify(list));
        } catch (e) {}
        return new Promise(function (res) { setTimeout(res, 900); });
      }
      // text/plain — «простой» запрос без CORS-preflight; Apps Script читает e.postData.contents
      return fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(data)
      });
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (btn.classList.contains('loading')) return;
      if (!validate()) return;
      var data = collect();
      if (data.website) { showSuccess(data); return; } // бот: делаем вид, что всё хорошо
      btn.classList.add('loading'); btn.setAttribute('aria-busy', 'true');
      status.textContent = '';
      send(data).then(function () {
        showSuccess(data);
      }).catch(function (err) {
        console.error('[RSVP] ошибка отправки', err);
        status.textContent = 'Не получилось отправить. Проверьте интернет и попробуйте ещё раз — или напишите нам напрямую.';
      }).then(function () {
        btn.classList.remove('loading'); btn.removeAttribute('aria-busy');
      });
    });

    function showSuccess(data) {
      var yes = data.attending === 'Да';
      $('#success-title').textContent = yes ? 'Спасибо, ' + (data.name.split(/\s+/)[0] || 'друг') + '!' : 'Спасибо, что ответили';
      $('#success-text').textContent = yes
        ? 'Мы получили вашу анкету и очень ждём встречи 28 августа 2027 на Алтае. Если планы изменятся — просто напишите нам.'
        : 'Нам очень жаль, что вы не сможете быть рядом, но мы благодарны за честный ответ. Обязательно отметим вас в мыслях!';
      form.hidden = true; success.hidden = false;
      success.scrollIntoView({ behavior: 'smooth', block: 'center' });
      success.focus({ preventScroll: true });
    }
    syncMore();
  })();
})();
