/* Shared browser helpers: navigation, cards, image fallbacks and the assistant.
   Loaded before app.js / section.js so both pages use one implementation. */
(function () {
  'use strict';
  var CAT = { ai: 'الذكاء الاصطناعي', devices: 'الأجهزة', gaming: 'الألعاب', regional: 'مصر والمنطقة', world: 'حول العالم' };
  var MEDIA_RE = /^\/media\/[a-f0-9-]+\.(?:jpg|png|webp|avif)$/i;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(value) {
    var raw = String(value == null ? '' : value).trim();
    if (!raw) return '';
    if (raw.charAt(0) === '/') return raw.indexOf('//') === 0 ? '' : raw;
    try {
      var url = new URL(raw);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch (e) { return ''; }
  }
  // Every remote image goes through /api/image so it is cached on this origin.
  function imageUrl(value) {
    var raw = String(value == null ? '' : value).trim();
    if (!raw) return '';
    if (MEDIA_RE.test(raw)) return raw;
    if (raw.indexOf('/api/image?') === 0) return raw;
    var absolute = safeUrl(raw);
    if (!absolute || absolute.charAt(0) === '/') return '';
    return '/api/image?u=' + encodeURIComponent(absolute);
  }
  function dateText(value, long) {
    try {
      var date = new Date(value);
      if (isNaN(date.getTime())) return 'حديثًا';
      return new Intl.DateTimeFormat('ar-EG', long
        ? { day: 'numeric', month: 'long', year: 'numeric' }
        : { day: 'numeric', month: 'short' }).format(date);
    } catch (e) { return 'حديثًا'; }
  }
  function hrefFor(story) {
    if (!story) return '#';
    if (story.id) return '/article.html?id=' + encodeURIComponent(story.id);
    var url = safeUrl(story.sourceUrl || story.url);
    return url ? '/article.html?url=' + encodeURIComponent(url) : (safeUrl(story.url) || '#');
  }
  function isInternal(href) { return href.charAt(0) === '/' && href.charAt(1) !== '/'; }

  function imageMarkup(src, options) {
    var opts = options || {};
    var url = imageUrl(src);
    var missing = url ? '' : ' is-missing';
    var img = url ? '<img src="' + esc(url) + '" alt="" loading="' + (opts.eager ? 'eager' : 'lazy') + '" decoding="async"' + (opts.eager ? ' fetchpriority="high"' : '') + '>' : '';
    return { cls: missing, img: img };
  }

  function storyCard(story, options) {
    var opts = options || {};
    var href = hrefFor(story);
    var internal = isInternal(href);
    var linkAttrs = internal ? '' : ' target="_blank" rel="noopener noreferrer"';
    var image = imageMarkup(story.imageProxy || story.image);
    var heading = opts.heading === 'h2' ? 'h2' : 'h3';
    var title = esc(story.title || 'خبر');
    var summary = esc(String(story.summary || 'تابع تفاصيل الخبر من المصدر الأصلي.').slice(0, 180));
    var source = esc(story.source || 'تك بالعربي');
    return '<article class="story-card' + (opts.large ? ' story-card-large' : '') + '">' +
      '<a class="card-image' + image.cls + '" href="' + esc(href) + '"' + linkAttrs + ' data-img-holder aria-label="' + title + '">' + image.img +
      '<span class="card-category">' + esc(CAT[story.category] || 'تقنية') + '</span></a>' +
      '<div class="card-body"><div class="card-topline"><span>' + source + '</span><time>' + esc(dateText(story.date)) + '</time></div>' +
      '<' + heading + ' class="card-title"><a href="' + esc(href) + '"' + linkAttrs + '>' + title + '</a></' + heading + '>' +
      '<p class="card-summary">' + summary + '</p>' +
      '<div class="card-footer"><span>' + source + '</span><a href="' + esc(href) + '"' + linkAttrs + '>اقرأ الموجز ←</a></div></div></article>';
  }

  function rowLink(story, className, inner) {
    var href = hrefFor(story);
    var linkAttrs = isInternal(href) ? '' : ' target="_blank" rel="noopener noreferrer"';
    return '<a class="' + className + '" href="' + esc(href) + '"' + linkAttrs + '>' + inner + '</a>';
  }

  /* A dead image must never leave a hole: the error bubbles to a capture
     listener that marks the holder so CSS can draw the fallback tile. */
  function watchImages() {
    if (watchImages.done) return;
    watchImages.done = true;
    document.addEventListener('error', function (event) {
      var img = event.target;
      if (!img || img.tagName !== 'IMG') return;
      var holder = img.closest('[data-img-holder]');
      if (holder) holder.classList.add('is-missing');
      img.hidden = true;
    }, true);
  }

  function nav() {
    if (nav.done) return;
    nav.done = true;
    var year = document.getElementById('year');
    if (year) year.textContent = new Date().getFullYear();
    var today = document.getElementById('todayDate');
    if (today) today.textContent = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    var menu = document.getElementById('menuToggle');
    var mainNav = document.getElementById('mainNav');
    if (menu && mainNav) {
      menu.addEventListener('click', function () {
        var open = mainNav.classList.toggle('open');
        menu.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    var params = new URLSearchParams(location.search);
    var current = location.pathname === '/' ? '' : (location.pathname.indexOf('/section') === 0 ? (params.get('category') || 'all') : '');
    Array.prototype.forEach.call(document.querySelectorAll('.main-nav a[data-nav]'), function (link) {
      var active = current && link.getAttribute('data-nav') === current;
      link.classList.toggle('active', Boolean(active));
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    var toggle = document.getElementById('searchToggle');
    var box = document.getElementById('searchBox');
    var sectionSearch = document.getElementById('sectionSearch');
    if (toggle) {
      toggle.addEventListener('click', function () {
        if (box) {
          var open = box.hidden;
          box.hidden = !open;
          toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
          if (open) { var input = box.querySelector('input'); if (input) input.focus(); }
        } else if (sectionSearch) {
          sectionSearch.scrollIntoView({ block: 'center', behavior: 'smooth' });
          sectionSearch.focus();
        }
      });
    }
  }

  /* ---------- assistant ---------- */
  var INLINE = /\[([^\]]{1,160})\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s<>()]+)/g;
  function plainPreview(text) {
    return String(text || '')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .replace(/\*\*|__|`/g, '')
      .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1$2')
      .replace(/(^|[\s(])_([^_\n]+)_/g, '$1$2')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '');
  }
  function appendInline(parent, text, links) {
    var cursor = 0;
    var match;
    INLINE.lastIndex = 0;
    while ((match = INLINE.exec(text))) {
      if (match.index > cursor) appendEmphasis(parent, text.slice(cursor, match.index));
      var url = safeUrl(match[2] || match[3]);
      if (url) {
        if (links.indexOf(url) === -1) links.push(url);
        var label = match[1] ? match[1] : 'المصدر';
        var chip = document.createElement('span');
        chip.className = 'chat-inline-source';
        chip.textContent = label;
        parent.appendChild(chip);
      } else {
        appendEmphasis(parent, match[0]);
      }
      cursor = match.index + match[0].length;
    }
    if (cursor < text.length) appendEmphasis(parent, text.slice(cursor));
  }
  function appendEmphasis(parent, text) {
    var parts = String(text).split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`)/g);
    parts.forEach(function (part) {
      if (!part) return;
      var node;
      if (/^(\*\*|__).+(\*\*|__)$/.test(part)) { node = document.createElement('strong'); node.textContent = part.slice(2, -2); }
      else if (/^(\*|_).+(\*|_)$/.test(part)) { node = document.createElement('em'); node.textContent = part.slice(1, -1); }
      else if (/^`.+`$/.test(part)) { node = document.createElement('code'); node.textContent = part.slice(1, -1); }
      else { node = document.createTextNode(part); }
      parent.appendChild(node);
    });
  }
  // The model sometimes answers in Markdown. Render it instead of printing the
  // asterisks, and collect every source URL so it can become a card.
  function renderRich(node, text) {
    node.replaceChildren();
    var links = [];
    var list = null;
    String(text || '').replace(/\r/g, '').split('\n').forEach(function (raw) {
      var line = raw.trim();
      if (!line) { list = null; return; }
      var bullet = line.match(/^[-*•]\s+(.*)$/);
      var numbered = line.match(/^\d+[.)]\s+(.*)$/);
      if (bullet || numbered) {
        var tag = bullet ? 'ul' : 'ol';
        if (!list || list.tagName.toLowerCase() !== tag) { list = document.createElement(tag); node.appendChild(list); }
        var item = document.createElement('li');
        appendInline(item, (bullet || numbered)[1], links);
        list.appendChild(item);
        return;
      }
      list = null;
      var heading = line.match(/^#{1,6}\s+(.*)$/);
      var paragraph = document.createElement('p');
      if (heading) paragraph.className = 'chat-heading';
      appendInline(paragraph, heading ? heading[1] : line, links);
      node.appendChild(paragraph);
    });
    if (!node.childNodes.length) node.textContent = String(text || '');
    return links;
  }

  function tokens(text) {
    return String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(function (word) { return word.length > 3; });
  }
  function relatedStories(question, answer, stories) {
    var wanted = tokens(question + ' ' + answer);
    if (!wanted.length) return [];
    return stories.map(function (story) {
      var haystack = tokens(story.title + ' ' + (story.summary || ''));
      var score = haystack.filter(function (word) { return wanted.indexOf(word) !== -1; }).length;
      return { story: story, score: score };
    }).filter(function (row) { return row.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 2)
      .map(function (row) { return row.story; });
  }

  function initChat(options) {
    var opts = options || {};
    var panel = document.getElementById('chatPanel');
    var backdrop = document.getElementById('chatBackdrop');
    var form = document.getElementById('chatForm');
    var input = document.getElementById('chatInput');
    var messages = document.getElementById('chatMessages');
    var preview = document.getElementById('linkPreview');
    if (!panel || !form || !input || !messages) return null;
    var openers = ['openAssistant', 'openAssistant2', 'floatingAssistant'].map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var history = [];
    var busy = false;
    var lastFocus = null;

    function stories() { return typeof opts.getStories === 'function' ? opts.getStories() || [] : []; }
    function setOpeners(open) { openers.forEach(function (button) { button.setAttribute('aria-expanded', open ? 'true' : 'false'); }); }
    function open() {
      lastFocus = document.activeElement;
      panel.removeAttribute('inert');
      panel.setAttribute('aria-hidden', 'false');
      panel.classList.add('open');
      if (backdrop) backdrop.hidden = false;
      document.body.classList.add('chat-open');
      setOpeners(true);
      setTimeout(function () { input.focus(); }, 180);
    }
    function close() {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
      panel.setAttribute('inert', '');
      if (backdrop) backdrop.hidden = true;
      document.body.classList.remove('chat-open');
      setOpeners(false);
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    }
    openers.forEach(function (button) { button.addEventListener('click', open); });
    var closeButton = document.getElementById('closeAssistant');
    if (closeButton) closeButton.addEventListener('click', close);
    if (backdrop) backdrop.addEventListener('click', close);
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (panel.classList.contains('open')) close();
      if (preview && preview.open) preview.close();
    });
    Array.prototype.forEach.call(document.querySelectorAll('.suggestions button'), function (button) {
      button.addEventListener('click', function () { input.value = button.textContent; form.requestSubmit(); });
    });
    var previewClose = document.getElementById('closePreview');
    if (previewClose && preview) previewClose.addEventListener('click', function () { preview.close(); });

    function openPreview(data) {
      if (!preview) return;
      var url = safeUrl(data.url);
      if (!url) return;
      var host = data.source || (function () { try { return new URL(url).hostname; } catch (e) { return 'المصدر'; } })();
      var target = document.getElementById('previewContent');
      target.innerHTML = '<span class="preview-eyebrow">' + esc(host) + '</span><h3>' + esc(data.title || 'رابط من مصادر تك بالعربي') + '</h3><p>' + esc(data.summary || 'افتح الصفحة الأصلية للاطلاع على التفاصيل.') + '</p><a class="preview-open" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">فتح المصدر في نافذة جديدة ↗</a>';
      preview.showModal();
    }
    function sourceCard(data, url) {
      var known = stories().filter(function (story) { return safeUrl(story.sourceUrl || story.url) === url; })[0];
      var payload = known ? { title: known.title, summary: known.summary, source: known.source, url: url } : { title: 'افتح التغطية الأصلية', summary: 'رابط المصدر الذي استندت إليه الإجابة.', source: data.source, url: url };
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chat-link-card';
      var host = payload.source || (function () { try { return new URL(url).hostname; } catch (e) { return 'المصدر'; } })();
      button.innerHTML = '<span class="link-card-icon">↗</span><span><small>' + esc(host) + '</small><b>' + esc(payload.title) + '</b><i>اضغط لعرض معاينة ثم فتح الرابط</i></span>';
      button.addEventListener('click', function () { openPreview(payload); });
      return button;
    }
    function finish(node, text, question) {
      var links = renderRich(node, text);
      var cards = document.createElement('div');
      cards.className = 'chat-sources';
      var label = document.createElement('small');
      label.textContent = links.length ? 'المصادر' : 'من أخبار الموقع';
      var shown = 0;
      links.slice(0, 3).forEach(function (url) { cards.appendChild(sourceCard({ source: '' }, url)); shown += 1; });
      if (!shown) {
        relatedStories(question, text, stories()).forEach(function (story) {
          var url = safeUrl(story.sourceUrl || story.url);
          if (!url) return;
          cards.appendChild(sourceCard({ source: story.source }, url));
          shown += 1;
        });
      }
      if (shown) { cards.insertBefore(label, cards.firstChild); node.appendChild(cards); }
    }

    async function readStream(response, onText) {
      if (!response.body) throw new Error('no stream');
      var reader = response.body.getReader();
      var decoder = new TextDecoder();
      var pending = '';
      var answer = '';
      function line(raw) {
        if (raw.indexOf('data:') !== 0) return;
        var data = raw.slice(5).trim();
        if (!data || data === '[DONE]') return;
        try {
          var item = JSON.parse(data);
          var part = (item.choices && item.choices[0] && item.choices[0].delta && item.choices[0].delta.content) || item.response || item.text || (item.result && item.result.response) || '';
          if (typeof part === 'string' && part) { answer += part; onText(answer); }
        } catch (e) { /* partial frame */ }
      }
      for (;;) {
        var step = await reader.read();
        if (step.done) break;
        pending += decoder.decode(step.value, { stream: true });
        var lines = pending.split(/\r?\n/);
        pending = lines.pop() || '';
        lines.forEach(line);
      }
      pending += decoder.decode();
      if (pending) pending.split(/\r?\n/).forEach(line);
      return answer;
    }

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (busy) return;
      var question = input.value.trim();
      if (!question) return;
      input.value = '';
      busy = true;
      Array.prototype.forEach.call(document.querySelectorAll('.suggestions'), function (node) { node.remove(); });
      var mine = document.createElement('div');
      mine.className = 'message user-message';
      mine.textContent = question;
      messages.appendChild(mine);
      var answer = document.createElement('div');
      answer.className = 'message assistant-message thinking';
      answer.textContent = 'بفكر في سؤالك…';
      messages.appendChild(answer);
      var payload = history.concat([{ role: 'user', content: question }]).slice(-8);
      try {
        var response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(45000),
          body: JSON.stringify({
            messages: payload,
            stories: stories().slice(0, 7).map(function (story) {
              return { title: story.title, summary: story.summary, source: story.source, url: story.sourceUrl || story.url, category: story.category };
            })
          })
        });
        if (!response.ok) {
          var detail = await response.json().catch(function () { return {}; });
          answer.classList.remove('thinking');
          answer.textContent = detail.message || 'المساعد غير متاح الآن (' + (detail.error || response.status) + ').';
          history = payload;
          return;
        }
        answer.classList.remove('thinking');
        var text = await readStream(response, function (partial) {
          answer.textContent = plainPreview(partial);
          messages.scrollTop = messages.scrollHeight;
        });
        finish(answer, text || 'ماقدرتش أجهز إجابة. جرّب تاني.', question);
        history = payload.concat([{ role: 'assistant', content: text }]).slice(-8);
      } catch (error) {
        answer.classList.remove('thinking');
        answer.textContent = error && error.name === 'TimeoutError' ? 'المساعد اتأخر في الرد. جرّب سؤالًا أقصر بعد شوية.' : 'تعذر الاتصال بالمساعد. جرّب تاني بعد شوية.';
        console.error('Chat request failed', error);
      } finally {
        busy = false;
        messages.scrollTop = messages.scrollHeight;
      }
    });

    return { open: open, close: close };
  }

  /* Pages without their own page script (article, about, privacy, terms, 404)
     still need the shared chrome wired up. */
  function bootChrome() {
    watchImages();
    nav();
  }
  ready(bootChrome);

  function floatPill() {
    var pill = document.getElementById('floatingAssistant');
    if (!pill) return;
    var last = window.scrollY;
    var update = function () {
      var now = window.scrollY;
      var down = now > last && now > 120;
      pill.classList.toggle('is-hidden', down);
      last = now;
    };
    window.addEventListener('scroll', update, { passive: true });
  }
  ready(floatPill);

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  window.TBA = {
    CAT: CAT, esc: esc, safeUrl: safeUrl, imageUrl: imageUrl, dateText: dateText,
    hrefFor: hrefFor, isInternal: isInternal, storyCard: storyCard, rowLink: rowLink,
    imageMarkup: imageMarkup, watchImages: watchImages, nav: nav, initChat: initChat,
    renderRich: renderRich, plainPreview: plainPreview, ready: ready
  };
})();
