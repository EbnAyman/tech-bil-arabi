/* Client fallback for /article.html. The page is normally rendered on the
   server by functions/article.html.js; this keeps the static file honest if it
   is ever served directly. Same rule as the server: a publisher feed excerpt is
   shown as the publisher's words, never as an article written here. */
(function () {
  'use strict';
  var T = window.TBA;
  var esc = T.esc;
  var CATS = T.CAT;
  var $ = function (selector) { return document.querySelector(selector); };

  function paragraphs(text) {
    return String(text || '').split(/\n\s*\n/).filter(Boolean).map(function (block) {
      return '<p>' + esc(block).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }

  function related(story, pool) {
    var others = pool.filter(function (item) { return item && item.title !== story.title; });
    var same = others.filter(function (item) { return item.category === story.category; });
    var picked = same.concat(others.filter(function (item) { return item.category !== story.category; })).slice(0, 3);
    if (!picked.length) return '';
    return '<section class="related-stories"><div class="section-heading compact"><div><span class="section-overline">بعد هذا الخبر</span><h2>اقرأ أيضًا</h2></div></div><div class="story-grid related-grid">' +
      picked.map(function (item) { return T.storyCard(item); }).join('') + '</div></section>';
  }

  function setMeta(title, description, canonical, image) {
    document.title = title;
    var pairs = [['#articleDescription', description], ['#articleOgTitle', title], ['#articleOgDescription', description]];
    pairs.forEach(function (pair) { var node = $(pair[0]); if (node) node.content = pair[1]; });
    var link = $('#articleCanonical');
    if (link) link.href = canonical;
    var ogImage = document.getElementById('articleOgImage');
    if (ogImage && image) ogImage.content = image;
  }

  function own(story, pool) {
    var image = T.imageUrl(story.imageProxy || story.image);
    var source = T.safeUrl(story.sourceUrl);
    return '<div class="article-category">' + esc(CATS[story.category] || 'تقنية') + '</div>' +
      '<h1>' + esc(story.title) + '</h1>' +
      (story.summary ? '<p class="article-deck">' + esc(story.summary) + '</p>' : '') +
      '<div class="article-byline"><span>تحرير: تك بالعربي</span><span>' + esc(story.source || 'مصدر الخبر') + (story.sourceAuthor ? ' · ' + esc(story.sourceAuthor) : '') + '</span><time>' + esc(T.dateText(story.date, true)) + '</time></div>' +
      (image ? '<div class="article-hero-wrap" data-img-holder><img class="article-hero" src="' + esc(image) + '" alt="' + esc(story.title) + '"></div>' : '') +
      '<div class="article-body">' + paragraphs(story.body || story.summary) +
      '<aside class="source-box"><b>المصدر الأصلي</b><span>' + esc(story.source || '') + '</span>' + (source ? '<a href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">اقرأ التغطية الأصلية كاملة ↗</a>' : '') + '</aside></div>' +
      related(story, pool);
  }

  function live(story, pool) {
    var image = T.imageUrl(story.imageProxy || story.image);
    var target = T.safeUrl(story.url || story.sourceUrl);
    var source = story.source || 'الناشر الأصلي';
    return '<div class="article-category">' + esc(CATS[story.category] || 'تقنية') + '</div>' +
      '<h1>' + esc(story.title) + '</h1>' +
      '<div class="article-byline"><span>من خلاصة <b>' + esc(source) + '</b></span><time>' + esc(T.dateText(story.date, true)) + '</time></div>' +
      '<aside class="article-live-note" role="note"><b>هذا موجز آلي من خلاصة الناشر، ولم يكتبه محرر «تك بالعربي».</b><p>نعرض عنوان الخبر ومقتطفًا قصيرًا كما وصل من ' + esc(source) + '، مع رابط مباشر إلى التغطية الأصلية كاملة. النص التالي ليس تحريرًا من الموقع.</p></aside>' +
      (image ? '<div class="article-hero-wrap" data-img-holder><img class="article-hero" src="' + esc(image) + '" alt=""></div>' : '') +
      (story.summary ? '<figure class="article-excerpt"><blockquote><p>' + esc(story.summary) + '</p></blockquote><figcaption>مقتطف من خلاصة ' + esc(source) + ' — النص كما ورد لدى الناشر.</figcaption></figure>' : '') +
      (target ? '<div class="source-cta"><div><b>التغطية الكاملة على ' + esc(source) + '</b><p>الخبر كاملًا، بالتفاصيل والسياق، من مصدره الأصلي.</p></div><a class="source-cta-button" href="' + esc(target) + '" target="_blank" rel="noopener noreferrer">افتح التغطية الكاملة ↗</a></div>' : '') +
      related(story, pool);
  }

  function state(message) {
    $('#articleContent').innerHTML = '<p class="article-state">' + esc(message) + '</p>';
  }

  T.ready(function () {
    T.watchImages();
    T.nav();
    var params = new URLSearchParams(location.search);
    var id = params.get('id');
    var liveUrl = params.get('url');
    if (!id && !liveUrl) return state('الخبر غير موجود. ارجع للرئيسية واختر خبرًا.');
    Promise.allSettled([
      fetch('/articles.json').then(function (r) { return r.json(); }),
      fetch('/api/articles').then(function (r) { return r.ok ? r.json() : []; }),
      fetch('/api/news').then(function (r) { return r.ok ? r.json() : { stories: [] }; })
    ]).then(function (results) {
      var seeded = results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : [];
      var manual = results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : [];
      var feed = results[2].status === 'fulfilled' && results[2].value && Array.isArray(results[2].value.stories) ? results[2].value.stories : [];
      var ownPool = manual.concat(seeded).map(function (story) { return Object.assign({}, story, { kind: 'own' }); });
      var livePool = feed.map(function (story) { return Object.assign({}, story, { sourceUrl: story.url, kind: 'live' }); });
      var pool = ownPool.concat(livePool);
      var story = null;
      if (liveUrl) story = pool.filter(function (item) { return T.safeUrl(item.url || item.sourceUrl) === T.safeUrl(liveUrl); })[0];
      else story = ownPool.filter(function (item) { return item.id === id; })[0];
      if (!story) return state('الخبر لم يعد ضمن الأخبار المتاحة حاليًا. ارجع للرئيسية واختر خبرًا حديثًا.');
      var isOwn = story.kind === 'own';
      var canonical = location.origin + (isOwn ? '/article.html?id=' + encodeURIComponent(story.id) : '/article.html?url=' + encodeURIComponent(story.url));
      var description = String(story.summary || '').slice(0, 200) || 'خبر من تك بالعربي.';
      var image = T.imageUrl(story.imageProxy || story.image);
      setMeta(story.title + ' — تك بالعربي', description, canonical, image ? location.origin + image : location.origin + '/og.png');
      $('#articleContent').innerHTML = isOwn ? own(story, pool) : live(story, pool);
    });
  });
})();
