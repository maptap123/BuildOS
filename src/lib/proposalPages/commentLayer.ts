/**
 * The comment layer injected into every proposal page. The page itself is HTML written
 * by Claude and stored in proposal_pages.html; this script is what makes any of them
 * commentable, so it must not depend on how a page is built.
 *
 * Comments are pinned to the element that was clicked (child-index path from <body> plus
 * the click position inside it), so a pin stays put when the layout reflows between phone
 * and desktop. If the element can't be found, it falls back to the document position.
 *
 * NOTE: plain browser JS inside String.raw — no backticks and no dollar-brace in here.
 */
export const COMMENT_LAYER_JS = String.raw`
(function () {
  var CFG = window.__PP || {};
  if (!CFG.token) return;
  var API = '/api/public/proposal-pages/' + CFG.token + '/comments';
  var roots = [], replies = {}, mode = false;

  var css = [
    '#pp-pins{position:absolute;top:0;left:0;width:0;height:0;z-index:2147483000}',
    '.pp-pin{position:absolute;width:28px;height:28px;margin:-28px 0 0 -14px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#c8962e;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer}',
    '.pp-pin span{display:block;transform:rotate(45deg);text-align:center;font:700 12px/24px system-ui,sans-serif;color:#14213d}',
    '.pp-pin.pp-done{background:#9ca3af;opacity:.75}',
    '#pp-ui{position:fixed;inset:0;pointer-events:none;z-index:2147483001;font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#14213d}',
    '#pp-ui *{box-sizing:border-box}',
    '#pp-fab{pointer-events:auto;position:fixed;right:16px;bottom:16px;background:#14213d;color:#fff;border:0;border-radius:999px;padding:12px 18px;font:600 14px system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.35);cursor:pointer}',
    '#pp-fab.on{background:#c8962e;color:#14213d}',
    '#pp-hint{pointer-events:none;position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#14213d;color:#fff;border-radius:999px;padding:8px 16px;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:92vw;text-align:center}',
    '.pp-pop{pointer-events:auto;position:fixed;width:300px;max-height:70vh;overflow:auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 10px 36px rgba(0,0,0,.28);padding:12px}',
    '.pp-pop.pp-sheet{left:8px!important;right:8px;bottom:8px;top:auto!important;width:auto;max-height:75vh}',
    '.pp-pop textarea,.pp-pop input{width:100%;border:1px solid #d1d5db;border-radius:8px;padding:8px;font:inherit;color:#14213d;background:#fff;margin-top:6px}',
    '.pp-pop textarea{min-height:72px;resize:vertical}',
    '.pp-row{display:flex;gap:8px;justify-content:flex-end;margin-top:8px;align-items:center}',
    '.pp-btn{border:0;border-radius:8px;padding:8px 14px;font:600 13px system-ui,sans-serif;cursor:pointer;background:#c8962e;color:#14213d}',
    '.pp-btn.pp-ghost{background:#f3f4f6;color:#374151}',
    '.pp-btn:disabled{opacity:.5}',
    '.pp-c{padding:8px 0;border-top:1px solid #f1f1f1}',
    '.pp-c:first-of-type{border-top:0;padding-top:0}',
    '.pp-meta{font-size:12px;color:#6b7280}',
    '.pp-meta b{color:#14213d}',
    '.pp-tag{background:#14213d;color:#fff;border-radius:4px;padding:0 5px;font-size:10px;margin-left:4px}',
    '.pp-body{white-space:pre-wrap;word-break:break-word;margin-top:2px}',
    '.pp-err{color:#b91c1c;font-size:12px;margin-top:6px}',
    '.pp-thumbs{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
    '.pp-thumb{position:relative;width:64px;height:64px;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;background:#f3f4f6}',
    '.pp-thumb img{width:100%;height:100%;object-fit:cover;display:block}',
    '.pp-thumb button{position:absolute;top:2px;right:2px;width:20px;height:20px;border:0;border-radius:50%;background:rgba(20,33,61,.85);color:#fff;font:700 13px/20px system-ui,sans-serif;cursor:pointer;padding:0}',
    '.pp-thumb.pp-busy:after{content:"...";position:absolute;inset:0;background:rgba(255,255,255,.7);text-align:center;font:700 18px/64px system-ui,sans-serif}',
    '.pp-photos{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
    '.pp-photos a{display:block;width:96px;height:96px;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb}',
    '.pp-photos img{width:100%;height:100%;object-fit:cover;display:block}',
    'body.pp-mode,body.pp-mode *{cursor:crosshair!important}',
    '@media print{#pp-pins,#pp-ui{display:none!important}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var pins = document.createElement('div'); pins.id = 'pp-pins';
  var ui = document.createElement('div'); ui.id = 'pp-ui';
  document.documentElement.appendChild(pins);
  document.documentElement.appendChild(ui);

  var fab = document.createElement('button');
  fab.id = 'pp-fab'; fab.type = 'button'; fab.textContent = 'Comment';
  ui.appendChild(fab);

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function isLayer(n) { return n && n.closest && n.closest('#pp-pins,#pp-ui'); }
  function docW() { return Math.max(document.documentElement.scrollWidth, window.innerWidth); }

  function pathOf(node) {
    var parts = [];
    while (node && node !== document.body && node.parentElement) {
      var i = 0, s = node.previousElementSibling;
      while (s) { i++; s = s.previousElementSibling; }
      parts.unshift(i);
      node = node.parentElement;
    }
    return node === document.body ? parts.join('.') : null;
  }
  function resolve(path) {
    if (path == null) return null;
    var n = document.body;
    if (path === '') return n;
    var parts = path.split('.');
    for (var i = 0; i < parts.length; i++) {
      n = n.children[parseInt(parts[i], 10)];
      if (!n) return null;
    }
    return n;
  }
  function posOf(c) {
    var el = resolve(c.anchor_path);
    if (el && c.anchor_x != null && c.anchor_y != null) {
      var r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + window.pageXOffset + c.anchor_x * r.width, y: r.top + window.pageYOffset + c.anchor_y * r.height };
      }
    }
    return { x: (c.page_x || 0) * docW(), y: c.page_y || 0 };
  }
  function anchorFrom(e) {
    var t = e.target;
    if (!t || t === document.documentElement) t = document.body;
    var r = t.getBoundingClientRect();
    var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
    return {
      anchor_path: pathOf(t),
      anchor_x: r.width ? clamp((e.clientX - r.left) / r.width) : 0.5,
      anchor_y: r.height ? clamp((e.clientY - r.top) / r.height) : 0.5,
      page_x: e.pageX / docW(),
      page_y: Math.round(e.pageY)
    };
  }

  function api(method, url, body) {
    return fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || 'Something went wrong');
        return j;
      });
    });
  }

  function load() {
    return api('GET', API).then(function (j) {
      var all = j.comments || [];
      roots = []; replies = {};
      all.forEach(function (c) {
        if (c.parent_id) (replies[c.parent_id] = replies[c.parent_id] || []).push(c);
        else roots.push(c);
      });
      render();
    }).catch(function () {});
  }

  function render() {
    pins.textContent = '';
    roots.forEach(function (c, i) {
      // A comment on something currently collapsed (e.g. a line in the full estimate) has no place
      // on the page, so its pin appears once that part is opened.
      var anchorEl = resolve(c.anchor_path);
      if (anchorEl && anchorEl.getClientRects().length === 0) return;
      var p = posOf(c);
      var d = h('div', 'pp-pin' + (c.resolved ? ' pp-done' : ''));
      d.appendChild(h('span', '', String(i + 1)));
      d.style.left = Math.min(Math.max(p.x, 14), docW() - 14) + 'px';
      d.style.top = Math.max(p.y, 30) + 'px';
      d.setAttribute('data-id', c.id);
      d.addEventListener('click', function (e) { e.stopPropagation(); openThread(c.id); });
      pins.appendChild(d);
    });
  }

  function closePop() {
    var old = ui.querySelector('.pp-pop');
    if (old) old.remove();
  }
  function place(pop, x, y) {
    if (window.innerWidth < 600) { pop.className += ' pp-sheet'; return; }
    pop.style.left = Math.max(8, Math.min(x + 12, window.innerWidth - 316)) + 'px';
    pop.style.top = Math.max(8, Math.min(y - 12, window.innerHeight - 300)) + 'px';
  }
  function when(s) {
    try { return new Date(s).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
    catch (e) { return ''; }
  }
  function nameField() {
    if (CFG.staff) return null;
    var i = h('input'); i.type = 'text'; i.placeholder = 'Your name'; i.maxLength = 80;
    try { i.value = localStorage.getItem('pp-name') || ''; } catch (e) {}
    return i;
  }
  function remember(name) { try { localStorage.setItem('pp-name', name); } catch (e) {} }

  // Photos are shrunk in the browser (max 1600px, JPEG) so a phone picture is a few hundred KB.
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * s));
        c.height = Math.max(1, Math.round(img.naturalHeight * s));
        var g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('Could not read that photo.')); }, 'image/jpeg', 0.85);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('That photo type is not supported. Try a JPG or PNG.'));
      };
      img.src = url;
    });
  }
  function uploadPhoto(file) {
    return shrink(file).then(function (blob) {
      var fd = new FormData();
      fd.append('file', blob, 'photo.jpg');
      return fetch(API + '/upload', { method: 'POST', body: fd }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.error || 'Upload failed');
          return j;
        });
      });
    });
  }
  function photosOf(m) {
    if (!m.attachments || !m.attachments.length) return null;
    var wrap = h('div', 'pp-photos');
    m.attachments.forEach(function (u) {
      var a = h('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener';
      var im = h('img'); im.src = u; im.alt = 'Attached photo'; im.loading = 'lazy';
      a.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openLightbox([u], 0); });
      a.appendChild(im); wrap.appendChild(a);
    });
    return wrap;
  }

  function form(placeholder, label, onSend, onCancel) {
    var wrap = h('div');
    var name = nameField();
    if (name) wrap.appendChild(name);
    var ta = h('textarea'); ta.placeholder = placeholder; ta.maxLength = 2000;
    wrap.appendChild(ta);
    var photos = [], pending = 0;
    var thumbs = h('div', 'pp-thumbs'); thumbs.style.display = 'none';
    wrap.appendChild(thumbs);
    var err = h('div', 'pp-err'); err.style.display = 'none';
    wrap.appendChild(err);
    var row = h('div', 'pp-row');
    var file = h('input'); file.type = 'file'; file.accept = 'image/*'; file.style.display = 'none';
    var attach = h('button', 'pp-btn pp-ghost', 'Add photo'); attach.type = 'button';
    attach.style.marginRight = 'auto';
    attach.addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      if (photos.length + pending >= 3) { err.textContent = 'You can attach up to 3 photos.'; err.style.display = 'block'; return; }
      err.style.display = 'none';
      var box = h('div', 'pp-thumb pp-busy'); thumbs.style.display = 'flex'; thumbs.appendChild(box);
      pending++; send.disabled = true;
      uploadPhoto(f).then(function (j) {
        pending--; box.className = 'pp-thumb';
        var im = h('img'); im.src = j.url; box.appendChild(im);
        var x = h('button', '', 'x'); x.type = 'button'; x.title = 'Remove';
        var entry = j.path; photos.push(entry);
        x.addEventListener('click', function () {
          photos = photos.filter(function (p) { return p !== entry; }); box.remove();
          if (!photos.length && !pending) thumbs.style.display = 'none';
        });
        box.appendChild(x);
      }).catch(function (e) {
        pending--; box.remove();
        if (!photos.length && !pending) thumbs.style.display = 'none';
        err.textContent = e.message; err.style.display = 'block';
      }).then(function () { if (!pending) send.disabled = false; });
    });
    row.appendChild(file); row.appendChild(attach);
    if (onCancel) {
      var cancel = h('button', 'pp-btn pp-ghost', 'Cancel'); cancel.type = 'button';
      cancel.addEventListener('click', onCancel); row.appendChild(cancel);
    }
    var send = h('button', 'pp-btn', label); send.type = 'button';
    send.addEventListener('click', function () {
      var text = ta.value.trim();
      var nm = name ? name.value.trim() : '';
      err.style.display = 'none';
      if (name && !nm) { err.textContent = 'Please add your name.'; err.style.display = 'block'; return; }
      if (!text && !photos.length) { err.textContent = 'Write a comment first.'; err.style.display = 'block'; return; }
      if (name) remember(nm);
      send.disabled = true;
      onSend(nm, text, photos.slice()).catch(function (e) {
        send.disabled = false; err.textContent = e.message; err.style.display = 'block';
      });
    });
    row.appendChild(send); wrap.appendChild(row);
    setTimeout(function () { (name && !name.value ? name : ta).focus(); }, 0);
    return wrap;
  }

  function openComposer(anchor, x, y) {
    closePop();
    var pop = h('div', 'pp-pop');
    pop.appendChild(h('div', 'pp-meta', 'New comment'));
    pop.appendChild(form('What would you like to say about this spot?', 'Post', function (nm, text, photos) {
      var body = { author_name: nm, body: text, attachments: photos };
      for (var k in anchor) body[k] = anchor[k];
      return api('POST', API, body).then(function () { closePop(); return load(); });
    }, closePop));
    place(pop, x, y); ui.appendChild(pop);
  }

  function openThread(id) {
    closePop();
    var c = roots.filter(function (r) { return r.id === id; })[0];
    if (!c) return;
    var pin = pins.querySelector('[data-id="' + id + '"]');
    var rect = pin ? pin.getBoundingClientRect() : { right: 40, top: 80 };
    var pop = h('div', 'pp-pop');
    [c].concat(replies[id] || []).forEach(function (m) {
      var box = h('div', 'pp-c');
      var meta = h('div', 'pp-meta');
      meta.appendChild(h('b', '', m.author_name));
      if (m.is_staff) meta.appendChild(h('span', 'pp-tag', 'JDC'));
      meta.appendChild(document.createTextNode('  ' + when(m.created_at)));
      box.appendChild(meta);
      if (m.body) box.appendChild(h('div', 'pp-body', m.body));
      var ph = photosOf(m); if (ph) box.appendChild(ph);
      pop.appendChild(box);
    });
    pop.appendChild(form('Reply…', 'Reply', function (nm, text, photos) {
      return api('POST', API, { author_name: nm, body: text, attachments: photos, parent_id: id }).then(function () {
        return load().then(function () { openThread(id); });
      });
    }, null));
    if (CFG.staff) {
      var row = h('div', 'pp-row');
      var rs = h('button', 'pp-btn pp-ghost', c.resolved ? 'Reopen' : 'Resolve'); rs.type = 'button';
      rs.addEventListener('click', function () {
        api('PATCH', API, { id: id, resolved: !c.resolved }).then(function () { closePop(); return load(); });
      });
      var del = h('button', 'pp-btn pp-ghost', 'Delete'); del.type = 'button';
      del.addEventListener('click', function () {
        if (!confirm('Delete this comment thread?')) return;
        api('DELETE', API + '?id=' + id).then(function () { closePop(); return load(); });
      });
      row.appendChild(del); row.appendChild(rs); pop.appendChild(row);
    }
    var close = h('button', 'pp-btn pp-ghost', 'Close'); close.type = 'button';
    close.addEventListener('click', closePop);
    var crow = h('div', 'pp-row'); crow.appendChild(close); pop.appendChild(crow);
    place(pop, rect.right, rect.top); ui.appendChild(pop);
  }

  // Lightbox: click any photo on the page to view it full screen (arrows / swipe / Esc to move or close).
  var lb = null, lbList = [], lbIdx = 0;
  function lbShow() {
    var im = lb.querySelector('img');
    im.src = lbList[lbIdx];
    var multi = lbList.length > 1;
    lb.querySelector('.pp-lb-prev').style.display = multi ? 'block' : 'none';
    lb.querySelector('.pp-lb-next').style.display = multi ? 'block' : 'none';
    lb.querySelector('.pp-lb-count').textContent = multi ? (lbIdx + 1) + ' / ' + lbList.length : '';
  }
  function lbStep(d) { lbIdx = (lbIdx + d + lbList.length) % lbList.length; lbShow(); }
  function closeLightbox() { if (lb) { lb.remove(); lb = null; document.documentElement.style.overflow = lbPrevOverflow; } }
  var lbPrevOverflow = '';
  function openLightbox(list, idx) {
    closeLightbox();
    lbList = list; lbIdx = idx;
    lbPrevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    lb = h('div', 'pp-lb');
    var im = h('img'); im.alt = 'Photo';
    var x = h('button', 'pp-lb-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close');
    var pv = h('button', 'pp-lb-prev', '‹'); pv.type = 'button';
    var nx = h('button', 'pp-lb-next', '›'); nx.type = 'button';
    lb.appendChild(im); lb.appendChild(x); lb.appendChild(pv); lb.appendChild(nx);
    lb.appendChild(h('div', 'pp-lb-count'));
    lb.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === pv) lbStep(-1);
      else if (e.target === nx) lbStep(1);
      else if (e.target !== im) closeLightbox();
      else closeLightbox();
    });
    var sx = null;
    lb.addEventListener('touchstart', function (e) { sx = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (sx == null || lbList.length < 2) return;
      var dx = e.changedTouches[0].clientX - sx; sx = null;
      if (Math.abs(dx) > 60) { e.preventDefault(); lbStep(dx < 0 ? 1 : -1); }
    });
    document.documentElement.appendChild(lb);
    lbShow();
  }
  function pageImages() {
    var out = [];
    var imgs = document.body.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      if (isLayer(im)) continue;
      var r = im.getBoundingClientRect();
      if (r.width < 60 || r.height < 60) continue;
      out.push(im);
    }
    return out;
  }
  document.addEventListener('click', function (e) {
    if (mode || isLayer(e.target) || lb) return;
    var t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    var r = t.getBoundingClientRect();
    if (r.width < 60 || r.height < 60) return;
    var imgs = pageImages();
    var idx = imgs.indexOf(t);
    if (idx < 0) return;
    e.preventDefault(); e.stopPropagation();
    var list = imgs.map(function (im) { return im.currentSrc || im.src; });
    openLightbox(list, idx);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (!lb) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft' && lbList.length > 1) lbStep(-1);
    else if (e.key === 'ArrowRight' && lbList.length > 1) lbStep(1);
  });
  var lbCss = document.createElement('style');
  lbCss.textContent = [
    'img{cursor:zoom-in}',
    '.pp-lb{position:fixed;inset:0;z-index:2147483600;background:rgba(10,14,25,.94);display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif}',
    '.pp-lb img{max-width:96vw;max-height:92vh;object-fit:contain;cursor:default;touch-action:pinch-zoom;box-shadow:0 8px 40px rgba(0,0,0,.6)}',
    '.pp-lb button{position:absolute;border:0;background:rgba(255,255,255,.16);color:#fff;cursor:pointer;border-radius:50%;width:46px;height:46px;font-size:30px;line-height:44px;padding:0}',
    '.pp-lb-x{top:14px;right:14px}',
    '.pp-lb-prev{left:12px;top:50%;margin-top:-23px}',
    '.pp-lb-next{right:12px;top:50%;margin-top:-23px}',
    '.pp-lb-count{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#fff;font-size:13px;opacity:.8}',
    '@media print{.pp-lb{display:none!important}}'
  ].join('');
  document.head.appendChild(lbCss);

  var hint = null;
  function setMode(on) {
    mode = on;
    fab.textContent = on ? 'Cancel' : 'Comment';
    fab.className = on ? 'on' : '';
    document.body.classList.toggle('pp-mode', on);
    if (hint) { hint.remove(); hint = null; }
    if (on) {
      closePop();
      hint = h('div', '', 'Click anywhere on the page to leave a comment');
      hint.id = 'pp-hint'; ui.appendChild(hint);
    }
  }
  fab.addEventListener('click', function () { setMode(!mode); });

  document.addEventListener('click', function (e) {
    if (!mode || isLayer(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    var a = anchorFrom(e);
    setMode(false);
    openComposer(a, e.clientX, e.clientY);
  }, true);
  document.addEventListener('mousedown', function (e) {
    if (!isLayer(e.target) && !mode) closePop();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { setMode(false); closePop(); }
  });

  var t = null;
  function relayout() { clearTimeout(t); t = setTimeout(render, 80); }
  window.addEventListener('resize', relayout);
  window.addEventListener('load', relayout);
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(document.body);
  setInterval(function () { if (!document.hidden && !ui.querySelector('.pp-pop')) load(); }, 25000);
  load();
})();
`
