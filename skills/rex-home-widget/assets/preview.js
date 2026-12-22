/* Browser-only layout harness. This is not the Rex native validator/runtime. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const frame = el('preview');
  const bytes = text => new TextEncoder().encode(text).length;
  const fixture = {items: [
    {id: 'preview:one', type: 'preview', mediaType: 'movie', title: '合成样本 · 长标题与封面',
      posterPath: 'icon:preview.cover', genreTitle: '合成分类',
      description: '这不是影片资料。用于检查内容异步送达、逻辑尺寸变化、换行和留白。'},
    {id: 'preview:two', type: 'preview', mediaType: 'tv', title: '合成样本 · 无图无评分',
      description: '此条故意不提供封面和评分，不应自动复制上一条的图或分数。'}
  ]};
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360">' +
    '<rect width="240" height="360" fill="#304562"/><circle cx="120" cy="120" r="60" fill="#536f92"/>' +
    '<text x="120" y="260" text-anchor="middle" font-size="22" fill="white">合成封面</text></svg>';
  let cover = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  let authorHTML = '';
  let channel = '';
  let ready = false;
  let loadRevision = 0;
  let firstDataTimer;
  let htmlSelection = 0;
  let imageSelection = 0;
  function status(text) { el('status').textContent = text; }
  const catalog = window.RexPreviewSizes;
  if (!catalog) { status('缺少 preview-layouts.js，请使用完整作者包。'); return; }
  let declaredType = null, declaration = null;
  function isRail() { return declaredType === 'rail' || declaredType === 'poster-full'; }
  function layout() {
    const value = declaration && RexWidgetTemplate.resolve(declaration, catalog, el('platform').value);
    if (!value) throw new Error('请先载入声明了类型的 HTML。');
    const viewport = RexWidgetTemplate.authorViewport(value);
    frame.style.width = viewport.width + 'px';
    frame.style.height = viewport.height + 'px';
    frame.style.zoom = String(RexWidgetTemplate.contentScale(value));
    return {...viewport, index: 0};
  }
  function content() {
    const value = JSON.parse(el('content').value);
    if (!value || !Array.isArray(value.items) || value.items.length > 64 ||
        value.items.some(item => !item || Array.isArray(item) || typeof item !== 'object' ||
          typeof item.id !== 'string' || typeof item.type !== 'string')) {
      throw new Error('内容须为 {items:[...]}，每项有字符串 id/type，最多 64 条。');
    }
    if (bytes(JSON.stringify(value)) > 65536) throw new Error('内容 JSON 超过 64 KiB。');
    return value;
  }
  function send(kind, value) {
    if (kind === 'content' && isRail() && value) value = {...value, items: value.items.slice(0, 1)};
    if (ready) frame.contentWindow.postMessage({channel, kind, value}, '*');
  }
  function safely(operation) {
    try { operation(); } catch (error) { status(error.message); }
  }
  // Serialized into a sandboxed, opaque-origin iframe before author scripts.
  function navigationAction(target, id) {
    if (target === 'list' && id === undefined) return 'open:list';
    if (!['item', 'person'].includes(target) || typeof id !== 'string' || !id.trim()) return null;
    return 'open:' + JSON.stringify([target, id]);
  }
  function navigationTarget(action, page) {
    if (!page || !Array.isArray(page.items)) return null;
    if (action === 'open:list') return {kind: '模块列表', title: '当前数据模块'};
    if (typeof action !== 'string' || !action.startsWith('open:')) return null;
    let target;
    try { target = JSON.parse(action.slice(5)); } catch { return null; }
    if (!Array.isArray(target) || target.length !== 2) return null;
    const [kind, id] = target;
    if (!['item', 'person'].includes(kind) || typeof id !== 'string' || !id.trim()) return null;
    if (kind === 'item') {
      const matches = page.items.filter(item => item.id === id && item.type !== 'text' && item.type !== 'person' && item.mediaType !== 'person');
      return matches.length === 1 ? {kind: '作品详情', title: matches[0].title || '未提供标题', id} : null;
    }
    const matches = [];
    for (const item of page.items) {
      if (item.id === id && (item.mediaType === 'person' || item.type === 'person')) matches.push({person: item, source: item.type === 'tmdb' ? 'tmdb' : 'script'});
      for (const person of item.peoples || []) if (person.id === id) matches.push({person, source: 'script'});
    }
    const valid = matches.filter(value => (value.person.title || '').trim());
    if (!valid.length || new Set(valid.map(value => value.source)).size !== 1) return null;
    return {kind: '人物页', title: valid[0].person.title, id};
  }
  function bootstrap(config, navigationAction, navigationTarget) {
    'use strict';
    let page = null, geometry = config.layout, state = {index: 0}, inFlight = false;
    const listeners = {content: new Set(), layout: new Set(), state: new Set(), marks: new Set()};
    const copy = value => value == null ? null : JSON.parse(JSON.stringify(value));
    const notify = kind => { for (const fn of listeners[kind]) fn(); };
    const report = message => parent.postMessage({channel: config.channel, kind: 'status', message}, '*');
    let markPage = null, markSignature = null, navigationValid = true, markActivation = false;
    const markStates = new Map(), markPending = new Set();
    const markSignatureOf = page => JSON.stringify((page?.items || []).map(({posterPath, cleanPosterPath, backdropPath, titleLogoPath, episodeImagePath, ...item}) => item), (_, value) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
    function setMarkPage(page) {
      const signature = markSignatureOf(page);
      if (markSignature !== null && signature !== markSignature) navigationValid = false;
      if (page !== null) markSignature = signature;
      markPage = page;
    }
    function canMark(kind, id) {
      return navigationValid && ['watchlist', 'favorite'].includes(kind) && typeof id === 'string' && !!id.trim()
        && (markPage?.items || []).filter(item => item.id === id && !['text', 'person'].includes(item.type) && item.mediaType !== 'person').length === 1;
    }
    function marks(id) {
      if (!canMark('watchlist', id)) return null;
      return {...(markStates.get(id) || {watchlist: false, favorite: false})};
    }
    function mark(kind, id) {
      const key = JSON.stringify([kind, id]);
      if (!markActivation || !canMark(kind, id) || markPending.has(key) || config.allowActions === false)
        return Promise.reject(new Error('mark target unavailable'));
      markPending.add(key);
      return Promise.resolve().then(() => {
        if (!canMark(kind, id)) throw new Error('mark target unavailable');
        const before = inList(id);
        const value = marks(id); value[kind] = !value[kind]; markStates.set(id, value);
        notify('marks');
        if (before !== inList(id)) for (const handler of listListeners) handler();
        return value[kind];
      }).finally(() => markPending.delete(key));
    }
    const playlist = new Set(), listListeners = new Set();
    let feedback;
    function showFeedback(message) {
      if (feedback) feedback.remove();
      const label = document.createElement('div');
      feedback = label;
      label.textContent = message;
      label.style.cssText = 'position:fixed;bottom:8px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;background:#111e;color:white;padding:5px 10px;border-radius:12px;font:12px system-ui;white-space:nowrap';
      (document.body || document.documentElement).appendChild(label);
      setTimeout(() => label.remove(), 900);
    }
    function haptic(kind, style) {
      if (!(kind === 'impact' && arguments.length === 2 && ['light', 'medium', 'heavy', 'rigid', 'soft'].includes(style)) &&
          !(kind === 'notification' && arguments.length === 2 && ['success', 'warning', 'error'].includes(style)) &&
          !(kind === 'selection' && arguments.length === 1)) throw new TypeError('Invalid haptic arguments');
      showFeedback('模拟触感 · ' + (style || kind));
    }
    function canAddToList(id) {
      if (config.allowActions === false || !navigationValid || typeof id !== 'string' || !id.trim()) return false;
      const items = (markPage?.items || []).filter(item => item.id === id);
      return items.length === 1 && !['text', 'person'].includes(items[0].type) && items[0].mediaType !== 'person';
    }
    function showsWatchlist(id) {
      const item = markPage?.items?.find(item => item.id === id);
      return ['movie', 'tv', 'series', 'episode', 'video', 'musicvideo'].includes(String(item?.mediaType || item?.type).toLowerCase())
        && window.RexWidget.canMark('watchlist', id);
    }
    function isOpaqueContainer(item) {
      return ['album', 'musicalbum', 'playlist', 'audiobook'].includes(String(item?.mediaType || item?.type).toLowerCase());
    }
    function inList(id) {
      if (!canAddToList(id)) return null;
      const item = markPage?.items?.find(item => item.id === id);
      if (isOpaqueContainer(item)) return null;
      return playlist.has(id) || (showsWatchlist(id) && !!window.RexWidget.marks(id)?.watchlist);
    }
    function togglePlaylist(id) {
      const item = markPage?.items?.find(item => item.id === id);
      if (isOpaqueContainer(item)) {
        showFeedback('模拟加入播放列表');
        return;
      }
      const before = inList(id);
      if (playlist.has(id)) playlist.delete(id);
      else playlist.add(id);
      showFeedback(playlist.has(id) ? '模拟加入播放列表' : '模拟移出播放列表');
      if (before !== inList(id)) for (const handler of listListeners) handler();
    }
    function showDestinations(id) {
      if (!showsWatchlist(id)) { togglePlaylist(id); return; }
      const menu = document.createElement('dialog');
      menu.style.cssText = 'position:fixed;inset:0;margin:auto;padding:4px;border:0;border-radius:12px;background:Canvas;color:CanvasText;max-height:90vh;overflow:auto';
      menu.setAttribute('aria-label', '添加到…');
      menu.addEventListener('close', () => menu.remove());
      menu.addEventListener('click', event => { if (event.target === menu) menu.close(); });
      function option(title, checked, action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = (checked ? '✓ ' : '　') + title;
        button.style.cssText = 'display:block;position:static;width:100%;padding:6px 12px;text-align:left;background:transparent;color:inherit;border:0;font:14px system-ui;cursor:pointer';
        button.addEventListener('click', event => {
          if (!event.isTrusted) return;
          event.stopPropagation();
          menu.close();
          if (canAddToList(id)) action();
        });
        menu.appendChild(button);
      }
      option('待看', window.RexWidget.marks(id)?.watchlist, () => {
        window.RexWidget.mark('watchlist', id).then(on => showFeedback(on ? '模拟加入待看' : '模拟移出待看'), () => showFeedback('待看不可用'));
      });
      option('播放列表', playlist.has(id), () => togglePlaylist(id));
      document.body.appendChild(menu);
      menu.showModal();
    }
    function onListChanged(handler) { listListeners.add(handler); }
    function offListChanged(handler) { listListeners.delete(handler); }
    document.addEventListener('click', event => {
      if (!event.isTrusted) return;
      const button = event.target.closest?.('button[data-rex-playlist]');
      const id = button?.getAttribute('data-rex-playlist');
      if (button && !button.disabled && canAddToList(id)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        showDestinations(id);
        return;
      }
      markActivation = true;
      // A native click can checkpoint microtasks between capture and target listeners.
      setTimeout(() => { markActivation = false; }, 0);
    }, true);
    Object.defineProperty(window, 'RexWidget', {value: Object.freeze({
      get content() { return copy(page); },
      get layout() { return copy(geometry); },
      get state() { return geometry.module.id === 'rail' || geometry.module.id === 'poster-full' ? {} : copy(state); },
      onContentChanged(fn) { listeners.content.add(fn); },
      offContentChanged(fn) { listeners.content.delete(fn); },
      onLayoutChanged(fn) { listeners.layout.add(fn); },
      offLayoutChanged(fn) { listeners.layout.delete(fn); },
      onStateChanged(fn) { listeners.state.add(fn); },
      offStateChanged(fn) { listeners.state.delete(fn); },
      haptic, canAddToList, inList, onListChanged, offListChanged, canMark, mark, marks,
      onMarksChanged(fn) { listeners.marks.add(fn); }, offMarksChanged(fn) { listeners.marks.delete(fn); },
      canOpen(target, id) { return navigationValid && !!navigationTarget(navigationAction(target, id), page); },
      open(target, id) {
        const action = navigationAction(target, id);
        if (!navigationValid || !navigationTarget(action, page)) return Promise.reject(new Error('navigation target unavailable'));
        return window.RexWidget.request(action);
      },
      request(action) {
        // Mock only: native activation checks and quotas are not reproduced here.
        const destination = navigationTarget(action, page);
        if (inFlight || (!destination && (geometry.module.id === 'rail' || geometry.module.id === 'poster-full' || !['previous', 'next'].includes(action)))) {
          return Promise.reject(new Error('预览器只模拟切换和已绑定的导航目标，一次一个请求'));
        }
        inFlight = true;
        return Promise.resolve().then(() => {
          if (destination) { report('浏览器模拟 · ' + destination.kind + ' · ' + destination.title + '；未打开 App 页面。'); return null; }
          const count = page && page.items ? page.items.length : 0;
          state = {index: count ? (state.index + (action === 'next' ? 1 : count - 1)) % count : 0};
          notify('state');
          report('mock 动作：' + action + '，index=' + state.index + '；不是数据翻页。');
          return null;
        }).finally(() => { inFlight = false; });
      }
    }), writable: false, configurable: false});
    const resolveImages = () => {
      for (const img of document.querySelectorAll('img')) {
        const src = img.getAttribute('src');
        if (src === 'icon:preview.cover') img.setAttribute('src', config.cover);
        else if (src && src.startsWith('icon:')) img.removeAttribute('src');
      }
    };
    window.addEventListener('message', event => {
      const data = event.data;
      if (event.source !== parent || !data || data.channel !== config.channel) return;
      if (data.kind === 'content') {
        page = copy(data.value); setMarkPage(page);
        const count = page && page.items ? page.items.length : 0;
        if (state.index >= count) state = {index: 0};
        notify('content'); notify('marks');
        notify('state');
      } else if (data.kind === 'layout') {
        geometry = copy(data.value);
        notify('layout');
      }
    });
    window.addEventListener('error', event => report('作者脚本错误：' + event.message));
    window.addEventListener('unhandledrejection', () => report('作者脚本有未处理的 Promise 拒绝。'));
    document.addEventListener('DOMContentLoaded', () => {
      new MutationObserver(resolveImages).observe(document.documentElement,
        {subtree: true, childList: true, attributes: true, attributeFilter: ['src']});
      resolveImages();
      parent.postMessage({channel: config.channel, kind: 'ready'}, '*');
    });
  }
  function mount() {
    if (!authorHTML) throw new Error('请先选择作者 HTML 文件。');
    const geometry = layout();
    content();
    const delay = Number(el('delay').value);
    if (!Number.isFinite(delay) || delay < 0 || delay > 10000) throw new Error('数据延迟范围 0…10000 ms。');
    clearTimeout(firstDataTimer);
    loadRevision++;
    ready = false;
    channel = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    frame.width = String(geometry.width);
    frame.height = String(geometry.height);
    const config = JSON.stringify({channel, layout: geometry, cover})
      .replace(/</g, String.fromCharCode(92) + 'u003c');
    const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
      "img-src data: blob:; connect-src 'none'; media-src 'none'; frame-src 'none'; " +
      "object-src 'none'; base-uri 'none'; form-action 'none'";
    // Author source lives only inside srcdoc, never inside the parent document.
    frame.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta http-equiv="Content-Security-Policy" content="' +
      policy + '"><script>(' + bootstrap.toString() + ')(' + config + ',' + navigationAction.toString() + ',' + navigationTarget.toString() + ');</script>' + authorHTML;
    status('正在加载；首次 content=null，随后异步送达。');
  }
  window.addEventListener('message', event => {
    const data = event.data;
    if (event.source !== frame.contentWindow || !data || data.channel !== channel) return;
    if (data.kind === 'ready' && !ready) {
      ready = true;
      safely(() => send('layout', layout()));
      const revision = loadRevision;
      firstDataTimer = setTimeout(() => safely(() => {
        if (revision !== loadRevision) return;
        send('content', content());
        status('浏览器内容已送达。只做排版预览，原生效果待验收。');
      }), Number(el('delay').value));
    } else if (data.kind === 'status' && typeof data.message === 'string') status(data.message.slice(0, 500));
  });
  el('htmlFile').addEventListener('change', async () => {
    const selection = ++htmlSelection;
    const file = el('htmlFile').files[0];
    if (!file) return;
    try {
      if (file.size > 32768) throw new Error('作者 HTML 超过 32,768 字节。');
      const source = await file.text();
      if (selection !== htmlSelection) return;
      if (bytes(source) > 32768 || source.includes('\0')) throw new Error('HTML 超限或包含 NUL。');
      const module = RexWidgetTemplate.moduleID(source, catalog.modules.map(value => value.id));
      authorHTML = source; declaredType = module; declaration = RexWidgetTemplate.read(source, catalog.modules.map(value => value.id));
      el('declared-type').textContent = declaration.sizing ? RexWidgetTemplate.label(declaration) : catalog.modules.find(value => value.id === module).title;
      mount();
    } catch (error) { status(error.message); }
  });
  el('imageFile').addEventListener('change', async () => {
    const selection = ++imageSelection;
    const file = el('imageFile').files[0];
    if (!file) return;
    try {
      if (file.size > 262144 || !file.type.startsWith('image/')) throw new Error('选择 ≤256 KiB 的图片。');
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      if (selection !== imageSelection) return;
      if (typeof data !== 'string' || bytes(data) > 352 * 1024) throw new Error('图片展开后超过 352 KiB。');
      cover = data;
      if (authorHTML) mount();
      else status('图片已准备，请选择作者 HTML。');
    } catch (error) { status(error.message || '图片读取失败。'); }
  });
  function applyContent(value) {
    clearTimeout(firstDataTimer);
    el('content').value = JSON.stringify(value, null, 2);
    send('content', content());
    status(ready ? '内容已更新；组件应通过 onContentChanged 响应。' : '内容已准备，请选择 HTML。');
  }
  el('sample').addEventListener('click', () => safely(() => applyContent(fixture)));
  el('empty').addEventListener('click', () => safely(() => applyContent({items: []})));
  el('apply').addEventListener('click', () => safely(() => applyContent(content())));
  el('resize').addEventListener('click', () => safely(() => {
    const value = layout();
    frame.width = String(value.width);
    frame.height = String(value.height);
    send('layout', value);
    status(ready ? '尺寸已更新，未重建 iframe。' : '尺寸已准备，请选择 HTML。');
  }));
  for (const id of ['platform']) el(id).addEventListener('change', () => el('resize').click());
  el('restart').addEventListener('click', () => safely(mount));
  el('content').value = JSON.stringify(fixture, null, 2);
})();
