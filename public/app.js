/* Home page. Uses window.TBA (public/site.js) for cards, images, nav and chat. */
(function () {
  'use strict';
  var T = window.TBA;
  var esc = T.esc;
  var $ = function (selector) { return document.querySelector(selector); };
  var state = { stories: [], hero: [], heroAt: 0, query: '', busy: false };
  var ROTATE_MS = 8500;

  function norm(value) { return String(value == null ? '' : value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
  function merge(base, manual, live) {
    var all = [];
    if (Array.isArray(live)) all = all.concat(live.map(function (story) { return Object.assign({}, story, { sourceUrl: story.url || story.sourceUrl, live: true }); }));
    if (Array.isArray(manual)) all = all.concat(manual);
    if (Array.isArray(base)) all = all.concat(base);
    var seen = new Set();
    return all.filter(function (story) {
      if (!story || !story.title) return false;
      var key = norm(story.title);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); }).slice(0, 60);
  }

  /* ---------- hero ---------- */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var paused = reduceMotion.matches;
  var rotateTimer = null;
  var heroTries = 0;

  function heroImage(story) { return T.imageUrl(story.imageProxy || story.image); }

  function setHero(story, index, total) {
    if (!story) return;
    state.heroAt = index;
    heroTries = 0;
    var holder = $('#leadImage');
    var img = $('#leadImageEl');
    var credit = $('#leadImage .lead-image-credit');
    var src = heroImage(story);
    holder.classList.toggle('is-missing', !src);
    if (img) {
      img.hidden = !src;
      if (src) { img.alt = ''; img.src = src; } else { img.removeAttribute('src'); }
    }
    if (credit) credit.textContent = src ? 'الصورة: ' + (story.source || 'المصدر الأصلي') : 'لا تتوفر صورة لهذا الخبر';
    $('#leadCategory').textContent = T.CAT[story.category] || 'تقنية';
    $('#leadDate').textContent = T.dateText(story.date);
    $('#leadTitle').textContent = story.title;
    $('#leadSummary').textContent = story.summary || 'تابع الخبر والتفاصيل من مصدره الأصلي.';
    var link = $('#leadLink');
    var href = T.hrefFor(story);
    link.href = href;
    if (T.isInternal(href)) { link.removeAttribute('target'); link.removeAttribute('rel'); }
    else { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    $('#heroCounter').textContent = (index + 1) + ' / ' + total;
  }

  function chooseHero(index) {
    var total = state.hero.length;
    if (!total) return;
    setHero(state.hero[((index % total) + total) % total], ((index % total) + total) % total, total);
  }

  /* A hero image that fails to load moves to the next story instead of leaving
     an empty box; after three misses it keeps the designed gradient. */
  function onHeroImageError() {
    if (heroTries < 2 && state.hero.length > 1) { heroTries += 1; chooseHero(state.heroAt + 1); }
    else { $('#leadImage').classList.add('is-missing'); }
  }

  function syncCarousel() {
    var button = $('#heroPause');
    var status = $('#heroStatus');
    if (button) {
      button.setAttribute('aria-pressed', paused ? 'true' : 'false');
      button.setAttribute('aria-label', paused ? 'تشغيل التبديل التلقائي' : 'إيقاف التبديل التلقائي');
      button.textContent = paused ? '▶' : '⏸';
    }
    if (status) status.textContent = paused ? 'التبديل التلقائي متوقف' : 'يتجدد تلقائيًا';
    clearInterval(rotateTimer);
    rotateTimer = null;
    if (paused) return;
    rotateTimer = setInterval(function () {
      if (document.hidden) return;
      chooseHero(state.heroAt + 1);
    }, ROTATE_MS);
  }

  function initCarousel() {
    var prev = $('#heroPrev'), next = $('#heroNext'), pause = $('#heroPause'), story = $('#leadStory');
    if (prev) prev.addEventListener('click', function () { chooseHero(state.heroAt - 1); });
    if (next) next.addEventListener('click', function () { chooseHero(state.heroAt + 1); });
    if (pause) pause.addEventListener('click', function () { paused = !paused; syncCarousel(); });
    var wasPaused = false;
    function hold() { if (!paused) { wasPaused = true; clearInterval(rotateTimer); rotateTimer = null; } }
    function release() { if (wasPaused) { wasPaused = false; syncCarousel(); } }
    if (story) {
      story.addEventListener('mouseenter', hold);
      story.addEventListener('mouseleave', release);
      story.addEventListener('focusin', hold);
      story.addEventListener('focusout', release);
    }
    document.addEventListener('visibilitychange', function () { if (document.hidden) { clearInterval(rotateTimer); rotateTimer = null; } else if (!paused) syncCarousel(); });
    var onReduceChange = function () { paused = reduceMotion.matches; syncCarousel(); };
    if (typeof reduceMotion.addEventListener === 'function') reduceMotion.addEventListener('change', onReduceChange);
    else if (typeof reduceMotion.addListener === 'function') reduceMotion.addListener(onReduceChange);
    var image = $('#leadImageEl');
    if (image) image.addEventListener('error', onHeroImageError);
    syncCarousel();
  }

  /* ---------- lists ---------- */
  function renderSearchSummary(shown) {
    var summary = $('#searchSummary');
    if (!summary) return;
    var query = state.query.trim();
    if (!query) { summary.hidden = true; summary.innerHTML = ''; return; }
    summary.hidden = false;
    summary.innerHTML = '<span>نتائج البحث عن «' + esc(query) + '» — ' + shown + ' خبر</span><button type="button" id="clearSearchInline">مسح البحث ×</button>';
    var clear = document.getElementById('clearSearchInline');
    if (clear) clear.addEventListener('click', function () { clearSearch(); });
  }

  function render() {
    var list = state.stories;
    var withImage = list.filter(function (story) { return heroImage(story); });
    state.hero = (withImage.length ? withImage : list).slice(0, 6);
    chooseHero(state.heroAt % Math.max(1, state.hero.length));

    $('#latestList').innerHTML = list.slice(1, 6).map(function (story, index) {
      return T.rowLink(story, 'latest-item',
        '<span class="latest-num">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<span class="latest-copy"><small>' + esc(T.CAT[story.category] || 'تقنية') + ' · ' + esc(T.dateText(story.date)) + '</small><strong>' + esc(story.title) + '</strong></span>');
    }).join('');

    var query = norm(state.query);
    var matches = query ? list.filter(function (story) { return norm(story.title + ' ' + story.summary + ' ' + story.source).indexOf(query) !== -1; }) : list;
    var shown = query ? matches.slice(0, 24) : matches.slice(0, 6);
    $('#storyGrid').innerHTML = shown.map(function (story) { return T.storyCard(story); }).join('');
    $('#noResults').hidden = shown.length > 0;
    renderSearchSummary(shown.length);
    document.body.classList.toggle('is-searching', Boolean(query));

    $('#popularList').innerHTML = list.slice(0, 4).map(function (story) {
      var image = T.imageMarkup(story.imageProxy || story.image);
      return T.rowLink(story, 'popular-item', '<span class="popular-thumb' + image.cls + '" data-img-holder>' + image.img + '</span><span><small>' + esc(T.CAT[story.category] || 'تقنية') + '</small><strong>' + esc(story.title) + '</strong></span>');
    }).join('');

    var ticker = list.slice(0, 9).map(function (story) { return T.rowLink(story, 'ticker-item', esc(story.title)); }).join('');
    $('#tickerContent').innerHTML = ticker + ticker;

    [['shelfAi', 'ai', 'أحدث أخبار الذكاء الاصطناعي'], ['shelfDevices', 'devices', 'أحدث الأجهزة والمراجعات'], ['shelfGaming', 'gaming', 'أحدث أخبار الألعاب'], ['shelfRegional', 'regional', 'أخبار التقنية في المنطقة'], ['shelfWorld', 'world', 'أحدث أخبار التقنية العالمية']].forEach(function (row) {
      var node = document.getElementById(row[0]);
      if (!node) return;
      var match = list.filter(function (story) { return story.category === row[1]; })[0];
      node.textContent = match ? match.title : row[2];
    });
    var status = $('#feedStatus');
    if (status) {
      status.textContent = list.some(function (story) { return story.live; }) ? 'موجز يتحدث تلقائيًا' : 'آخر تحديث متاح';
      status.title = list.some(function (story) { return story.live; }) ? 'الموجز يتضمن نتائج حديثة من المصادر' : 'نعرض الأخبار المحفوظة، والخلاصة الحية غير متاحة مؤقتًا';
    }
  }

  function clearSearch() {
    state.query = '';
    var input = $('#searchInput');
    if (input) input.value = '';
    render();
  }

  function json(path, timeout) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeout || 7000);
    return fetch(path, { signal: controller.signal, cache: 'no-store' })
      .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  var reloading = false;
  function loadStories(force) {
    if (reloading) return Promise.resolve();
    reloading = true;
    var cached = state.stories;
    return json('/articles.json', 3500)
      .then(function (base) {
        state.stories = merge(base, [], []);
        render();
        return Promise.allSettled([json('/api/articles', 3500), json('/api/news' + (force ? '?refresh=1' : ''), 25000)]).then(function (results) {
          var manual = results[0].status === 'fulfilled' ? results[0].value : [];
          var live = results[1].status === 'fulfilled' ? (results[1].value.stories || []) : [];
          state.stories = merge(base, manual, live);
          render();
        });
      })
      .catch(function (error) {
        console.error('News load failed', error);
        if (!cached.length) {
          var status = $('#feedStatus');
          if (status) status.textContent = 'الأخبار الأساسية غير متاحة الآن';
          var empty = $('#noResults');
          if (empty) { empty.hidden = false; empty.textContent = 'تعذر تحميل الأخبار الآن. جرّب تحديث الصفحة.'; }
        }
      })
      .finally(function () { reloading = false; });
  }

  T.ready(function () {
    T.watchImages();
    T.nav();
    initCarousel();

    var searchToggle = $('#searchToggle');
    var searchBox = $('#searchBox');
    var searchInput = $('#searchInput');
    if (searchInput) searchInput.addEventListener('input', function (event) { state.query = event.target.value; render(); });
    var clear = $('#clearSearch');
    if (clear) clear.addEventListener('click', function () {
      clearSearch();
      if (searchBox) searchBox.hidden = true;
      if (searchToggle) searchToggle.setAttribute('aria-expanded', 'false');
    });
    var refresh = $('#refreshNews');
    if (refresh) refresh.addEventListener('click', function () {
      refresh.classList.add('spinning');
      loadStories(true).finally(function () { setTimeout(function () { refresh.classList.remove('spinning'); }, 700); });
    });
    T.initChat({ getStories: function () { return state.stories; } });
    loadStories(false);
    setInterval(function () { loadStories(false); }, 5 * 60 * 1000);
  });
})();
