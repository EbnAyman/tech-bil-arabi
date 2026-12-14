/* Section page. Uses window.TBA (public/site.js) for cards, images, nav and chat. */
(function () {
  'use strict';
  var T = window.TBA;
  var esc = T.esc;
  var $ = function (selector) { return document.querySelector(selector); };
  var SECTIONS = {
    all: ['كل الأخبار', 'آخر التغطيات'],
    ai: ['الذكاء الاصطناعي', 'مختبر الذكاء الاصطناعي'],
    devices: ['الأجهزة والمراجعات', 'أجهزة نستخدمها'],
    gaming: ['الألعاب', 'من عالم الألعاب'],
    regional: ['مصر والمنطقة', 'التقنية في منطقتنا'],
    world: ['حول العالم', 'مشهد التقنية العالمي']
  };
  var params = new URLSearchParams(location.search);
  var category = SECTIONS[params.get('category')] ? params.get('category') : 'all';
  var query = params.get('q') || '';
  var all = [];

  function render() {
    var needle = query.trim().toLowerCase();
    var items = all.filter(function (story) {
      if (category !== 'all' && story.category !== category) return false;
      if (!needle) return true;
      return String(story.title + ' ' + story.summary + ' ' + story.source).toLowerCase().indexOf(needle) !== -1;
    });
    $('#sectionStories').innerHTML = items.map(function (story) { return T.storyCard(story, { large: true, heading: 'h2' }); }).join('');
    $('#sectionEmpty').hidden = items.length > 0;
    $('#sectionEmpty').textContent = needle ? 'مفيش أخبار في القسم تطابق «' + query.trim() + '». جرّب كلمة تانية أو شوف كل الأخبار.' : 'لا توجد أخبار مطابقة حاليًا. جرّب البحث لاحقًا.';
    $('#sectionCount').textContent = items.length + ' خبر' + (needle ? ' مطابق' : '');
  }

  function merge(base, manual, feed) {
    var data = [];
    if (Array.isArray(feed)) data = data.concat(feed.map(function (story) { return Object.assign({}, story, { sourceUrl: story.url || story.sourceUrl, live: true }); }));
    if (Array.isArray(manual)) data = data.concat(manual);
    if (Array.isArray(base)) data = data.concat(base);
    var seen = new Set();
    all = data.filter(function (story) {
      var key = String((story && story.title) || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    }).sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
    render();
  }

  function json(path, timeout) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeout || 6500);
    return fetch(path, { signal: controller.signal, cache: 'no-store' })
      .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
      .finally(function () { clearTimeout(timer); });
  }

  function load(force) {
    return json('/articles.json', 3500)
      .then(function (base) {
        merge(base, [], []);
        return Promise.allSettled([json('/api/articles', 3500), json('/api/news' + (force ? '?refresh=1' : ''), 25000)]).then(function (results) {
          merge(base,
            results[0].status === 'fulfilled' ? results[0].value : [],
            results[1].status === 'fulfilled' ? (results[1].value.stories || []) : []);
        });
      })
      .catch(function (error) {
        console.error(error);
        $('#sectionCount').textContent = all.length ? all.length + ' خبر · آخر تحديث محفوظ' : 'تعذر تحميل الأخبار مؤقتًا';
      });
  }

  T.ready(function () {
    T.watchImages();
    T.nav();
    var info = SECTIONS[category];
    var intro = 'آخر أخبار ' + info[0] + ' من مصر والمنطقة والعالم، بموجزات عربية ومصادر واضحة.';
    document.title = info[0] + ' — تك بالعربي';
    $('#sectionTitle').textContent = info[0];
    $('#sectionEyebrow').textContent = info[1];
    $('#sectionIntro').textContent = intro;
    var description = document.getElementById('sectionDescription');
    if (description) description.content = intro;
    var canonical = document.getElementById('sectionCanonical');
    if (canonical) canonical.href = 'https://tech-bil-arabi.pages.dev/section?category=' + encodeURIComponent(category);

    var input = $('#sectionSearch');
    if (input) {
      if (query) input.value = query;
      input.addEventListener('input', function (event) { query = event.target.value; render(); });
    }
    var refresh = $('#sectionRefresh');
    if (refresh) refresh.addEventListener('click', function () {
      refresh.disabled = true;
      load(true).finally(function () { refresh.disabled = false; });
    });
    T.initChat({ getStories: function () { return all; } });
    load(false);
    setInterval(function () { load(false); }, 5 * 60 * 1000);
  });
})();
