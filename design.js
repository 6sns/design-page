(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- Вкладки: выбранная вкладка в адресе (#presentations, #photo, #video) ---------- */
  var tabs = $$('.ds-tab');
  var ids = tabs.map(function (t) { return t.getAttribute('href').slice(1); });

  function showTab(hash) {
    var parts = String(hash || '').split('/'), id = parts[0], sub = parts[1];
    if (ids.indexOf(id) === -1) id = ids[0];
    tabs.forEach(function (t) {
      var on = t.getAttribute('href') === '#' + id;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    // при уходе с вкладки ставим видео на паузу
    $$('.ds-panel[hidden] video').forEach(function (v) { v.pause(); });
    var panel = document.getElementById('panel-' + id);
    var hasScreens = !!(panel && panel.querySelector('[data-screen]'));
    if (panel) panel._tocItem = hasScreens ? parts[2] : parts[1];
    if (hasScreens) showScreen(panel, sub);
    else if (panel) buildToc(panel);
  }

  /* ---------- Подразделы-экраны внутри вкладки (меню слева) ---------- */
  function showScreen(panel, name) {
    var screens = $$('[data-screen]', panel);
    var names = screens.map(function (s) { return s.getAttribute('data-screen'); });
    if (names.indexOf(name) === -1) name = names[0];
    screens.forEach(function (s) { s.hidden = s.getAttribute('data-screen') !== name; });
    $$('[data-screen-btn]', panel).forEach(function (b) { b.setAttribute('aria-current', b.getAttribute('data-screen-btn') === name ? 'true' : 'false'); });
    $$('[data-screen][hidden] video', panel).forEach(function (v) { v.pause(); });
    syncDir(panel, name);
    buildToc(panel);
  }

  /* ---------- Колонка «Содержание»: пункты текущего экрана ([data-toc]) или уроки курса ---------- */
  function tocButton(n, label, meta, done) {
    var li = document.createElement('li');
    li.innerHTML = '<button type="button">' +
      (n ? '<span class="ds-toc-n">' + esc(n) + '</span>' : '') +
      '<span class="ds-toc-label">' + esc(label) + (meta ? '<span class="ds-toc-meta">' + esc(meta) + '</span>' : '') + '</span>' +
      (done ? '<svg class="ic ds-toc-done" hidden><use href="#i-check"/></svg>' : '') +
      '</button>';
    return li;
  }
  function setTocCurrent(toc, index) {
    $$('button', toc).forEach(function (b, i) { b.setAttribute('aria-current', i === index ? 'true' : 'false'); });
  }
  function buildToc(panel) {
    var toc = $('.ds-toc', panel);
    if (!toc) return;
    var list = $('ol', toc);
    var screens = $$('[data-screen]', panel);
    var screen = screens.length ? screens.filter(function (s) { return !s.hidden; })[0] : $('.ds-mat', panel);
    var course = screen && $('[data-course-toc]', screen);
    list.innerHTML = '';
    if (course && course._ds) {
      var api = course._ds;
      api.lessons.forEach(function (l, i) {
        var li = tocButton(l.num, l.title, l.dur, true);
        li.firstChild.addEventListener('click', function () { api.select(i, false); scrollToPanel(panel); });
        list.appendChild(li);
      });
      course._dsChange = function () {
        $$('button', toc).forEach(function (b, i) {
          b.setAttribute('aria-current', i === api.current() ? 'true' : 'false');
          var mark = $('.ds-toc-done', b);
          if (mark) mark.hidden = !api.isDone(i);
        });
      };
      course._dsChange();
    } else if (screen) {
      // Содержание как в книге: пункт открывает свою страницу справа, остальные скрыты
      var targets = $$('[data-toc]', screen);
      targets.forEach(function (el, i) {
        var li = tocButton(el.getAttribute('data-toc-n'), el.getAttribute('data-toc'), '', false);
        li.firstChild.addEventListener('click', function () { openPage(panel, screen, targets, i, true); });
        list.appendChild(li);
      });
      var want = panel._tocItem;
      panel._tocItem = null;
      var start = 0;
      targets.forEach(function (el, i) { if (want && el.id === want) start = i; });
      if (targets.length) openPage(panel, screen, targets, start, false);
    }
    toc.classList.toggle('ds-toc-course', !!(course && course._ds));
    var empty = !list.children.length;
    toc.hidden = empty;
    toc.parentNode.classList.toggle('ds-no-toc', empty);
  }

  function openPage(panel, screen, targets, index, userAction) {
    var toc = $('.ds-toc', panel);
    targets.forEach(function (el, i) { el.hidden = i !== index; });
    // обёртки (карточка шагов, сетка инструментов) прячем, если в них не осталось открытой страницы
    var wraps = [];
    targets.forEach(function (el) { var p = el.parentElement; if (p !== screen && wraps.indexOf(p) === -1) wraps.push(p); });
    wraps.forEach(function (w) { w.hidden = !$$('[data-toc]', w).some(function (el) { return !el.hidden; }); });
    $$('[data-toc][hidden] video', screen).forEach(function (v) { v.pause(); });
    setTocCurrent(toc, index);
    renderPager(panel, screen, targets, index);
    if (userAction) {
      var tabId = panel.id.replace('panel-', '');
      var scr = screen.getAttribute('data-screen');
      var hash = '#' + tabId + (scr ? '/' + scr : '') + (targets[index].id ? '/' + targets[index].id : '');
      if (history.replaceState) history.replaceState(null, '', hash);
      scrollToPanel(panel);
    }
  }

  function renderPager(panel, screen, targets, index) {
    var old = $('.ds-pager', screen);
    if (old) old.parentNode.removeChild(old);
    if (targets.length < 2) return;
    var pager = document.createElement('nav');
    pager.className = 'ds-pager';
    pager.setAttribute('aria-label', 'Соседние страницы');
    function link(i, dir) {
      var el = targets[i];
      var n = el.getAttribute('data-toc-n');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ds-pager-' + dir;
      b.innerHTML = '<span class="ds-pager-dir">' + (dir === 'prev' ? '← Назад' : 'Далее →') + '</span>' +
        '<span class="ds-pager-title">' + (n ? esc(n) + '. ' : '') + esc(el.getAttribute('data-toc')) + '</span>';
      b.addEventListener('click', function () { openPage(panel, screen, targets, i, true); });
      return b;
    }
    if (index > 0) pager.appendChild(link(index - 1, 'prev'));
    if (index < targets.length - 1) pager.appendChild(link(index + 1, 'next'));
    screen.appendChild(pager);
  }

  function scrollToPanel(panel) {
    var top = panel.getBoundingClientRect().top + window.pageYOffset - 16;
    if (window.pageYOffset > top) window.scrollTo({ top: top, behavior: 'smooth' });
  }

  /* ---------- Направления над меню (вариант A): показываем группу пунктов активного экрана ---------- */
  function syncDir(panel, name) {
    var groups = $$('[data-dir-group]', panel);
    if (!groups.length) return;
    var btn = panel.querySelector('[data-screen-btn="' + name + '"]');
    var g = btn && btn.closest('[data-dir-group]');
    var dir = g ? g.getAttribute('data-dir-group') : groups[0].getAttribute('data-dir-group');
    groups.forEach(function (gr) { gr.hidden = gr.getAttribute('data-dir-group') !== dir; });
    $$('[data-dir]', panel).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-dir') === dir ? 'true' : 'false'); });
  }
  $$('[data-dir]').forEach(function (b) {
    b.addEventListener('click', function () {
      var panel = b.closest('.ds-panel');
      var first = panel.querySelector('[data-dir-group="' + b.getAttribute('data-dir') + '"] [data-screen-btn]');
      if (first) first.click();
    });
  });
  $$('[data-screen-btn]').forEach(function (b) {
    b.addEventListener('click', function () {
      var panel = b.closest('.ds-panel');
      var tabId = panel.id.replace('panel-', '');
      var name = b.getAttribute('data-screen-btn');
      if (history.replaceState) history.replaceState(null, '', '#' + tabId + '/' + name); else location.hash = tabId + '/' + name;
      showScreen(panel, name);
      var top = panel.getBoundingClientRect().top + window.pageYOffset - 16;
      if (window.pageYOffset > top) window.scrollTo({ top: top, behavior: 'smooth' });
    });
  });

  /* ---------- Чек-листы ---------- */
  $$('[data-checklist]').forEach(function (list) {
    var key = 'ds-check-' + list.getAttribute('data-checklist');
    var state = {};
    try { state = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { state = {}; }
    var boxes = $$('[data-check]', list);
    var out = $('[data-check-progress]', list);
    function refresh() { var n = boxes.filter(function (b) { return b.checked; }).length; if (out) out.textContent = 'Выполнено ' + n + ' из ' + boxes.length; }
    boxes.forEach(function (b) {
      b.checked = !!state[b.getAttribute('data-check')];
      b.addEventListener('change', function () {
        state[b.getAttribute('data-check')] = b.checked;
        try { localStorage.setItem(key, JSON.stringify(state)); } catch (e) { /* хранилище недоступно */ }
        refresh();
      });
    });
    refresh();
  });

  tabs.forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.preventDefault();
      var id = t.getAttribute('href').slice(1);
      if (history.replaceState) history.replaceState(null, '', '#' + id); else location.hash = id;
      showTab(id);
    });
  });
  window.addEventListener('hashchange', function () { showTab(location.hash.slice(1)); });
  // функции объявлены ниже — вызов showTab выполняется в конце файла

  /* ---------- Переключатель macOS / Windows ---------- */
  var segButtons = $$('[data-os]');
  function setOS(os) {
    segButtons.forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-os') === os ? 'true' : 'false'); });
    $$('[data-os-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-os-panel') !== os; });
  }
  segButtons.forEach(function (b) { b.addEventListener('click', function () { setOS(b.getAttribute('data-os')); }); });
  if (/Win/i.test(navigator.platform || navigator.userAgent)) setOS('win');

  /* ---------- Переключатели групп (data-sw="группа:значение") ---------- */
  $$('[data-sw]').forEach(function (b) {
    b.addEventListener('click', function () {
      var parts = b.getAttribute('data-sw').split(':'), group = parts[0], val = parts[1];
      $$('[data-sw^="' + group + ':"]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      $$('[data-sw-panel^="' + group + ':"]').forEach(function (p) { p.hidden = p.getAttribute('data-sw-panel') !== group + ':' + val; });
    });
  });

  /* ---------- Копирование ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'absolute'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (err) { reject(err); }
      document.body.removeChild(ta);
    });
  }
  function bindCopy(btn, getText) {
    var label = btn.querySelector('span');
    var icon = btn.querySelector('use');
    var initial = label.textContent;
    btn.addEventListener('click', function () {
      copyText(getText()).then(function () {
        label.textContent = 'Скопировано';
        icon.setAttribute('href', '#i-check');
        setTimeout(function () { label.textContent = initial; icon.setAttribute('href', '#i-copy'); }, 1600);
      }).catch(function () { label.textContent = 'Не удалось скопировать'; });
    });
  }
  $$('[data-copy]').forEach(function (btn) { bindCopy(btn, function () { return btn.parentNode.querySelector('pre').textContent; }); });
  $$('[data-copy-text]').forEach(function (btn) { bindCopy(btn, function () { return btn.getAttribute('data-copy-text'); }); });

  /* ---------- Курсы: плеер + список уроков ---------- */
  var STORE_KEY = 'ds-design-watched';
  function readWatched() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveWatched(map) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(map)); } catch (e) { /* хранилище недоступно */ }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function plural(n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  function attachVideo(player) {
    var frame = document.createElement('div');
    frame.className = 'ds-web-video';
    player.replaceWith(frame);
    var button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-live', 'polite');
    frame.append(player,button);
    var lesson, request, url, seekTo;
    function setLesson(next) {
      if (request) request.abort();
      request = null;
      player.pause();
      player.removeAttribute('src');
      if (url) URL.revokeObjectURL(url);
      url = null;
      lesson = next;
      seekTo = 0;
      player.poster = lesson.poster;
      if (!lesson.parts) player.src = lesson.src;
      else player.load();
      player.controls = !lesson.parts;
      button.hidden = !lesson.parts;
      button.disabled = false;
      button.textContent = '▶ Смотреть урок';
    }
    function playAt(seconds) {
      seekTo = seconds;
      if (player.hasAttribute('src')) {
        player.currentTime = seconds;
        player.play().catch(function () {});
        return;
      }
      if (request) return;
      var active = request = new AbortController();
      button.disabled = true;
      button.textContent = 'Загружаем видео…';
      var done = 0, total = lesson.parts.length;
      Promise.all(lesson.parts.map(async function (part) {
        var res = await fetch(part.file, {signal:active.signal});
        if (!res.ok) throw Error(part.file);
        var bytes = await res.arrayBuffer();
        if (bytes.byteLength !== part.size) throw Error(part.file);
        if (request === active) button.textContent = 'Загружаем видео… ' + (++done) + ' из ' + total;
        return bytes;
      })).then(function(parts) {
        if (request !== active) return;
        url = URL.createObjectURL(new Blob(parts,{type:'video/mp4'}));
        player.src = url;
        player.controls = true;
        button.hidden = true;
        request = null;
        player.currentTime = seekTo;
        if (!player.closest('[hidden]')) player.play().catch(function () {});
      }).catch(function () {
        if (request !== active) return;
        active.abort();
        request = null;
        button.disabled = false;
        button.textContent = 'Видео не загрузилось. Повторить';
      });
    }
    button.addEventListener('click',function () { playAt(seekTo); });
    return {setLesson:setLesson, playAt:playAt};
  }

  function renderCourse(root, course) {
    var watched = readWatched();
    var lessons = course.lessons;
    var stub = !!window.DS_STANDALONE; // автономная версия для показа: без видеофайлов
    var current = 0;
    root.classList.toggle('ds-course-single', lessons.length === 1);

    root.innerHTML =
      '<div class="ds-course-head">' +
        '<p>' + esc(course.lead) + ' <span>' + lessons.length + ' ' + plural(lessons.length, 'урок', 'урока', 'уроков') + ' · ' + course.minutes + ' мин</span></p>' +
        (course.link ? '<a class="ds-btn" href="' + esc(course.link) + '" target="_blank" rel="noopener"><svg class="ic"><use href="#i-external"/></svg>' + esc(course.linkLabel || 'Открыть') + '</a>' : '') +
      '</div>' +
      '<div class="ds-course-grid">' +
        '<div class="ds-card ds-player">' +
          (stub ? '<div class="ds-stub"><img alt=""><span>Видео воспроизводится на портале</span></div>'
                : '<video controls playsinline preload="none"></video>') +
          '<div class="ds-player-info">' +
            '<h2 class="ds-player-title"></h2>' +
            '<p class="ds-player-desc"></p>' +
            '<div class="ds-player-cols">' +
              '<div><h3 class="ds-mini-h">Главное</h3><ul class="ds-key"></ul></div>' +
              '<div><h3 class="ds-mini-h">Таймкоды</h3><div class="ds-tc"></div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ds-card ds-playlist">' +
          '<div class="ds-playlist-head"><b>Уроки</b><span data-progress></span></div>' +
          '<ol>' + lessons.map(function (l, i) {
            return '<li><button class="ds-item" type="button" data-i="' + i + '">' +
              '<span class="ds-thumb"><img src="' + esc(l.poster) + '" alt="" loading="lazy"><i>' + esc(l.dur) + '</i></span>' +
              '<span><span class="ds-item-num">Урок ' + esc(l.num) + '<svg class="ic" data-done hidden><use href="#i-check"/></svg></span>' +
              '<span class="ds-item-title">' + esc(l.title) + '</span></span>' +
            '</button></li>';
          }).join('') + '</ol>' +
        '</div>' +
      '</div>';

    var video = $('video', root);
    var webPlayer = video && attachVideo(video);
    var title = $('.ds-player-title', root);
    var desc = $('.ds-player-desc', root);
    var chapters = $('.ds-tc', root);
    var keyList = $('.ds-key', root);
    var progress = $('[data-progress]', root);
    var items = $$('.ds-item', root);

    function refreshDone() {
      var done = 0;
      items.forEach(function (b, i) {
        var isDone = !!watched[lessons[i].id];
        $('[data-done]', b).hidden = !isDone;
        if (isDone) done++;
      });
      progress.textContent = 'Просмотрено ' + done + ' из ' + lessons.length;
    }
    function notify() { if (root._dsChange) root._dsChange(); }

    function select(i, autoplay) {
      current = i;
      var l = lessons[i];
      if (stub) { $('.ds-stub img', root).src = l.poster; }
      else webPlayer.setLesson(l);
      title.innerHTML = 'Урок ' + esc(l.num) + '. ' + esc(l.title) + ' <span>· ' + esc(l.dur) + '</span>';
      desc.textContent = l.desc;
      keyList.innerHTML = l.key.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('');
      chapters.innerHTML = l.chapters.map(function (c) {
        return '<button type="button" data-t="' + c.t + '"><b>' + esc(c.label) + '</b><span>' + esc(c.title) + '</span></button>';
      }).join('');
      items.forEach(function (b, k) { b.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      if (autoplay && !stub) webPlayer.playAt(0);
      if (root._dsChange) root._dsChange();
    }

    items.forEach(function (b) {
      b.addEventListener('click', function () { select(+b.getAttribute('data-i'), true); });
    });
    chapters.addEventListener('click', function (e) {
      var chip = e.target.closest('button[data-t]');
      if (!chip || stub) return;
      webPlayer.playAt(+chip.getAttribute('data-t'));
    });
    if (video) video.addEventListener('timeupdate', function () {
      if (video.duration && video.currentTime / video.duration > 0.9 && !watched[lessons[current].id]) {
        watched[lessons[current].id] = true; saveWatched(watched); refreshDone(); notify();
      }
    });
    if (video) video.addEventListener('ended', function () {
      if (current < lessons.length - 1) select(current + 1, false);
    });

    root._ds = {
      lessons: lessons,
      select: function (i, autoplay) { select(i, autoplay); },
      current: function () { return current; },
      isDone: function (i) { return !!watched[lessons[i].id]; }
    };
    refreshDone();
    // открываем первый непросмотренный урок
    var start = 0;
    for (var k = 0; k < lessons.length; k++) { if (!watched[lessons[k].id]) { start = k; break; } }
    select(start, false);
  }

  if (window.DS_COURSES) {
    $$('[data-course]').forEach(function (root) {
      var course = window.DS_COURSES[root.getAttribute('data-course')];
      if (course) renderCourse(root, course);
    });
  }

  /* ---------- Быстрые ссылки на подразделы вкладки ---------- */
  $$('[data-scroll]').forEach(function (b) {
    b.addEventListener('click', function () {
      var el = document.getElementById(b.getAttribute('data-scroll'));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  /* ---------- Переключатель вариантов «Презентаций» (автономная версия) ---------- */
  $$('[data-variant-btn]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-variant-btn');
      $$('[data-variant-btn]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      $$('[data-variant]').forEach(function (p) { p.hidden = p.getAttribute('data-variant') !== v; });
    });
  });

  showTab(location.hash.slice(1));
})();
