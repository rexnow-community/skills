/* Host-side source metadata reader. Never included in an exported author HTML. */
(() => {
  'use strict';
  function read(html, allowed) {
    const tags = /<!--[\s\S]*?(?:-->|$)|<(script|style|textarea|title|template)(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'">])*?>[\s\S]*?(?:<\/\1\s*>|$)|<(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
    const entries = [], tvSizes = [];
    for (const token of html.matchAll(tags)) {
      if (!/^<meta(?=[\s/>])/i.test(token[0])) continue;
      const attributes = {};
      const pairs = /([^\s=<>\/'"`]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
      for (const pair of token[0].matchAll(pairs)) {
        const key = pair[1].toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(attributes, key)) attributes[key] = pair[2] ?? pair[3] ?? pair[4];
      }
      if ((attributes.name || '').toLowerCase() === 'rex-tv-size') tvSizes.push(attributes.content);
      if ((attributes.name || '').toLowerCase() === 'rex-widget') entries.push(attributes.content || '');
    }
    if (!entries.length) throw new Error('缺少类型声明：请添加 <meta name="rex-widget" content="type=card; width=x2; height=x2">。');
    if (entries.length !== 1) throw new Error('只能有一个 rex-widget 声明；类型和材质写在同一个 content 中。');
    const fields = {};
    for (const entry of entries[0].split(/[;,]/)) {
      const separator = entry.indexOf('='), key = (separator < 0 ? entry : entry.slice(0, separator)).trim().toLowerCase();
      if (!key) continue;
      if (separator < 0 || Object.prototype.hasOwnProperty.call(fields, key)) throw new Error('声明字段必须唯一并使用 key=value');
      fields[key] = entry.slice(separator + 1).trim();
    }
    const kind = fields.type;
    if (!kind || !/^[a-z][a-z0-9-]{0,63}$/.test(kind)) throw new Error('请在 rex-widget 中声明唯一的 type。');
    if (!['card', 'full-width', 'rail'].includes(kind)) {
      if (allowed && !new Set(allowed).has(kind)) throw new Error('未知卡片类型：' + kind);
      if (['width', 'height', 'item-ratio'].some(key => key in fields)) throw new Error('旧模板不支持尺寸参数，请使用 card / full-width / rail');
      // `content` is the raw declaration: the Home carries a legacy type only when it is exactly `type=<id>`.
      return {type: kind, content: entries[0]};
    }
    const permitted = ['type', 'background', 'height', ...(kind === 'card' ? ['width'] : kind === 'rail' ? ['item-ratio'] : [])];
    if (Object.keys(fields).some(key => !permitted.includes(key))) throw new Error('此类型包含不支持的尺寸字段');
    let sizing;
    if (kind === 'card') {
      if (!/^x[1-4]$/.test(fields.width || '') || !/^x[1-4]$/.test(fields.height || '')) throw new Error('网格卡片 width / height 只能使用 x1、x2、x3、x4');
      sizing = {kind, columns: Number(fields.width.slice(1)), rows: Number(fields.height.slice(1))};
    } else {
      if (!/^[0-9]{2,3}$/.test(fields.height || '') || Number(fields.height) < 96 || Number(fields.height) > 960) throw new Error('全宽高度须为 96～960 的整数逻辑点');
      sizing = {kind, height: Number(fields.height)};
      if (kind === 'rail') {
        const ratio = /^([1-9][0-9]?):([1-9][0-9]?)$/.exec(fields['item-ratio'] || '');
        if (!ratio || Number(ratio[1]) / Number(ratio[2]) < 1 / 3 || Number(ratio[1]) / Number(ratio[2]) > 3) throw new Error('横滑须声明 item-ratio，例如 2:3；比例范围 1:3～3:1');
        sizing.itemAspectRatio = Number(ratio[1]) / Number(ratio[2]);
        if (tvSizes.length === 1 && ['poster', 'x1', 'x2', 'x3', 'x4'].includes(tvSizes[0])) sizing.tvSize = tvSizes[0];
      }
    }
    return {type: kind, sizing};
  }
  function moduleID(html, allowed) { return read(html, allowed).type; }
  const televisionScale = 139 / 84;
  function contentScale(layout) {
    const sizing = layout.module.sizing;
    return layout.platform === 'tvos' && sizing && !sizing.tvSize
      ? Math.min(televisionScale, layout.width / 50, layout.height / 50) : 1;
  }
  function authorViewport(layout) {
    const scale = contentScale(layout), viewport = {...layout};
    for (const key of ['width', 'height', 'containerWidth', 'containerHeight', 'referenceWidth', 'referenceHeight', 'cornerRadius', 'artworkCornerRadius']) {
      if (typeof viewport[key] === 'number') viewport[key] /= scale;
    }
    return viewport;
  }
  function resolve(declaration, catalog, platform) {
    const sizing = declaration.sizing;
    if (!sizing) {
      const preset = JSON.parse(JSON.stringify(catalog.layouts[platform][declaration.type]));
      if (platform.toLowerCase() === 'tvos' && preset.module?.columns === -1 && typeof preset.artworkCornerRadius !== 'number') {
        preset.artworkCornerRadius = 12;
      }
      return preset;
    }
    const env = catalog.environments[platform], grid = env.grid;
    const span = units => units * grid.unit + (units - 1) * grid.gap;
    let width, height;
    if (sizing.kind === 'card') { width = span(sizing.columns); height = span(sizing.rows); }
    else {
      let preferredHeight = sizing.height;
      if (platform === 'tvos' && sizing.kind === 'rail') {
        const ratio = sizing.itemAspectRatio;
        let cardWidth = ratio <= 1 ? 220 : ratio <= 2 ? 360 : span(3);
        if (sizing.tvSize) cardWidth = sizing.tvSize === 'poster' ? 220 : span(Number(sizing.tvSize.slice(1)));
        preferredHeight = cardWidth / sizing.itemAspectRatio;
      } else if (platform === 'tvos' && sizing.kind === 'full-width') preferredHeight *= televisionScale;
      height = Math.min(preferredHeight, Math.max(96, Math.min(960, env.containerHeight * .85)));
      width = env.availableWidth;
      if (sizing.kind === 'rail') {
        const ratio = sizing.itemAspectRatio;
        const minimumHeight = Math.max(50, 50 / ratio);
        const maximumHeight = width / ratio;
        if (maximumHeight < minimumHeight) throw new Error('当前平台可用行宽不足以放下横滑项。');
        height = Math.min(maximumHeight, Math.max(minimumHeight, height));
        width = Math.max(50, height * ratio);
      }
    }
    const layout = {module: {id: declaration.type, title: label(declaration), style: declaration.type, columns: sizing.columns || 0, rows: sizing.rows || 0, sizing},
      platform, width, height, containerWidth: env.containerWidth, containerHeight: env.containerHeight,
      referenceWidth: env.referenceWidth, referenceHeight: env.containerHeight, fontScale: env.fontScale,
      cornerRadius: Math.min(20, width / 2, height / 2)};
    const normalizedPlatform = platform.toLowerCase();
    const isFullWidth = sizing.kind === 'rail' || sizing.kind === 'full-width';
    if (isFullWidth && ['tvos', 'ios', 'ipad', 'ipados', 'duo', 'iphone duo', 'ios on mac', 'macos'].includes(normalizedPlatform)) {
      layout.artworkCornerRadius = 12;
    }
    return layout;
  }
  function label(declaration) {
    const s = declaration.sizing;
    return !s ? declaration.type : s.kind === 'card' ? '卡片 · 宽 x' + s.columns + ' / 高 x' + s.rows : s.kind === 'rail' ? '全宽横滑 · ' + s.height + ' pt' : '全宽单卡 · ' + s.height + ' pt';
  }
  globalThis.RexWidgetTemplate = Object.freeze({moduleID, read, resolve, label, contentScale, authorViewport});
})();
