// Donate Panel as a SideQuest/Altspace Creator SDK snippet.
//
//   <bs-snippet name="tip" title="Donate Panel"
//     script="https://firer.at/donate/snippet.js" style="kiosk" position="0 0 2" yaw="180"></bs-snippet>
//
// A kiosk, wall sign or tip jar with a QR code on it. Scan the code with your phone (it works through a Quest lens),
// or click it to open the donate panel in the world: pick an amount, and either have the links emailed to you, or
// open Ko-fi / PayPal / Patreon in the app's browser. The panel is yours alone: no one else sees it or what you type.
//
// The links, amounts and wording come from config.json next to this script, so they can't be changed from a world:
// to take donations of your own, fork the repo and host it on your own domain (see the README).
//
// Settings (attributes on the element, all optional):
//   style          kiosk (stands on the floor), sign (hangs on a wall) or jar (sits on a table).  Default kiosk
//   position       Where it goes, "x y z": the floor under a kiosk, the middle of a sign, the base of a jar. Default 0 0 2
//   yaw            Which way it faces, in degrees about up. 0 faces -Z (people stand on the -Z side). Default 0
//   scale          Size, 1 is normal.                                                          Default 1
//   accent         Accent colour, "#rrggbb".                                                  Default #ff7a1a
//   qr             "false" hides the QR code on the kiosk or sign (the jar never has one).   Default true
//   title-text     The big words.                                    auto: the headline in config.json
//   subtitle-text  The small words.     auto: "Scan or click to tip" ("Click to tip" on a jar, or with qr="false")
//   short-url      The address shown under the code.                 auto: shortUrl in config.json
//   text-scale     Make all the words bigger or smaller.                                     Default 1
//   panel-offset   Where the panel opens, "x y z" from position, turned with yaw and sized with scale.
//                  auto: kiosk 0 1.5 -0.35, sign 0 0 -0.3, jar 0 0.6 -0.3
//   (An empty setting is the same as auto.)
//   panel-scale    Size of the panel, 1 is about 0.92 x 0.58 m (scale doesn't change it).   Default 1
//
//   donatePanel.open()      opens the first one's panel (donatePanel.open(2) the second); donatePanel.close()
(() => {
  // Its slug on altvr.app. Only elements with this name are built, so other snippets' elements are left alone.
  const SNIPPET_NAME = 'tip';
  const LOG = 'Donate Panel (snippet)';
  const PAGE_W = 1200;
  const PAGE_H = 760;

  const thisScript = document.currentScript;
  const started = new WeakSet();
  const spots = [];
  let count = 0;

  const scriptBase = (el) => new URL(el.getAttribute('script') || (thisScript && thisScript.src) || location.href, location.href);

  // Used when config.json can't be read (if you fork this, change them to match yours).
  const FALLBACK = { headline: 'Support FireRat', shortUrl: 'firer.at/tip' };
  let configPromise = null;
  const loadConfig = (el) => {
    configPromise = configPromise || fetch(new URL('config.json', scriptBase(el)))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .catch((err) => { console.warn(`${LOG}: couldn't read config.json, so using the built-in wording`, err); return {}; });
    return configPromise;
  };
  // An empty setting, or "auto", means "work it out".
  const isAuto = (v) => v === '' || v.toLowerCase() === 'auto';

  const vec3 = (text, fallback) => {
    const parts = String(text || '').trim().split(/[\s,]+/).map(parseFloat);
    return parts.length === 3 && parts.every(Number.isFinite) ? parts : fallback;
  };
  const num = (text, fallback) => { const n = parseFloat(text); return Number.isFinite(n) ? n : fallback; };
  const colour = (hex, a = 1) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    const v = m ? parseInt(m[1], 16) : 0xff7a1a;
    return new BS.Vector4(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, a);
  };
  const hexColour = (hex) => colour(hex);
  const plainText = (s) => String(s || '').replace(/[<>]/g, ''); // the text is rich text: no tags from attributes

  const DARK = '#0b120e';
  const LIGHT = '#f5f7f6';
  const MUTED = '#a9b8b0';
  const GOLD = '#ffc93c';

  // ---- Building blocks. Text, planes and browsers are seen from the object's -Z side, so faces are put at -Z.
  const part = async (name, parent, pos = [0, 0, 0], rot = [0, 0, 0], extra = {}) => {
    const obj = new BS.GameObject({
      name, parent,
      localPosition: new BS.Vector3(...pos),
      localEulerAngles: new BS.Vector3(...rot),
      ...extra,
    });
    await obj.Async();
    return obj;
  };
  const solid = async (obj, shape, color, shader = 'Unlit/Diffuse') => {
    await obj.AddComponent(shape);
    await obj.AddComponent(new BS.Material({ shaderName: shader, color, side: BS.MaterialSide.Front }));
    return obj;
  };
  const box = (name, parent, pos, size, color) =>
    part(name, parent, pos).then((o) => solid(o, new BS.Box({ width: size[0], height: size[1], depth: size[2] }), color));
  const cylinder = (name, parent, pos, r, h, color, shader) =>
    part(name, parent, pos).then((o) => solid(o, new BS.Cylinder({ radiusTop: r, radiusBottom: r, height: h, radialSegments: 32 }), color, shader));
  const text = async (name, parent, pos, words, size, color, area = [1, 0.2], align = 1) => {
    const o = await part(name, parent, pos);
    await o.AddComponent(new BS.Text({
      text: words, color, fontSize: size,
      horizontalAlignment: align, verticalAlignment: 1,
      richText: true, enableWordWrapping: true,
      rectTransformSizeDelta: new BS.Vector2(area[0], area[1]),
    }));
    return o;
  };
  const qrPlane = async (parent, pos, size, url) => {
    const o = await part('qr', parent, pos);
    await o.AddComponent(new BS.Plane({ width: size, height: size }));
    await o.AddComponent(new BS.Material({ shaderName: 'Unlit/Diffuse', texture: url, color: new BS.Vector4(1, 1, 1, 1), side: BS.MaterialSide.Front, generateMipMaps: false }));
    return o;
  };
  // The clickable part: an invisible trigger box on the UI layer (only UI and Menu layers get clicks).
  const hitBox = async (parent, pos, size) => {
    const ui = (BS.L && BS.L.UI !== undefined) ? BS.L.UI : 5;
    const o = await part('click', parent, pos, [0, 0, 0], { layer: ui });
    await o.AddComponent(new BS.BoxCollider({ isTrigger: true, center: new BS.Vector3(0, 0, 0), size: new BS.Vector3(...size) }));
    return o;
  };

  // ---- The three styles. Each builds under `root` and returns its clickable object and default panel offset.
  // Sizes in metres; t is text-scale.
  const STYLES = {
    async kiosk(root, s) {
      const t = s.textScale;
      await cylinder('base', root, [0, 0.02, 0], 0.22, 0.04, hexColour(DARK));
      await cylinder('post', root, [0, 0.56, 0], 0.035, 1.08, hexColour('#1b2620'));
      const board = await part('board', root, [0, 1.42, 0], [8, 0, 0]); // leans back a little, away from readers
      await box('back', board, [0, 0, 0], [0.62, 0.84, 0.04], hexColour(DARK));
      // The trims are a little wider than the board, so their ends don't share a plane with its sides.
      await box('rim', board, [0, 0.43, 0], [0.626, 0.03, 0.045], s.accentColour);
      await box('rim-low', board, [0, -0.43, 0], [0.626, 0.015, 0.045], s.accentColour);
      const face = -0.0215;
      await text('title', board, [0, 0.33, face], `<b>${s.title}</b>`, 0.62 * t, s.accentColour, [0.58, 0.12]);
      if (s.qr) await qrPlane(board, [0, 0.04, face], 0.4, s.qrUrl);
      await text('url', board, [0, s.qr ? -0.245 : 0.04, face], `<b>${s.shortUrl}</b>`, 0.58 * t, hexColour(GOLD), [0.6, 0.1]);
      await text('hint', board, [0, s.qr ? -0.345 : -0.1, face], s.subtitle, 0.3 * t, hexColour(MUTED), [0.58, 0.08]);
      const click = await hitBox(board, [0, 0, 0], [0.66, 0.88, 0.1]);
      return { click, panelOffset: [0, 1.5, -0.35] };
    },

    async sign(root, s) {
      // A landscape board: the QR code on the left, and a column of left-aligned words to its right.
      const t = s.textScale;
      const W = s.qr ? 1.0 : 0.8, H = 0.5;
      // The rim sits beside the board, not inside it, so no two faces share a plane (that flickers: z-fighting).
      const RIM = 0.025;
      await box('back', root, [RIM / 2, 0, 0], [W - RIM, H, 0.03], hexColour(DARK));
      await box('rim', root, [-W / 2 + RIM / 2, 0, -0.001], [RIM, H + 0.004, 0.034], s.accentColour);
      const face = -0.0165;
      const qrSize = 0.4;
      const left = s.qr ? -W / 2 + 0.05 + qrSize + 0.05 : -W / 2 + 0.07; // where the words start
      const width = W / 2 - 0.04 - left;
      const x = left + width / 2; // the text box's middle; the words inside it are left-aligned
      if (s.qr) await qrPlane(root, [-W / 2 + 0.05 + qrSize / 2, 0, face], qrSize, s.qrUrl);
      await text('title', root, [x, 0.12, face], `<b>${s.title}</b>`, 0.5 * t, s.accentColour, [width, 0.14], 0);
      await text('url', root, [x, -0.02, face], `<b>${s.shortUrl}</b>`, 0.56 * t, hexColour(GOLD), [width, 0.1], 0);
      await text('hint', root, [x, -0.13, face], s.subtitle, 0.3 * t, hexColour(MUTED), [width, 0.07], 0);
      const click = await hitBox(root, [0, 0, 0], [W + 0.04, H + 0.04, 0.1]);
      return { click, panelOffset: [0, 0, -0.3] };
    },

    async jar(root, s) {
      const t = s.textScale;
      const r = 0.09, h = 0.22;
      // Coins first, then the glass round them, so the glass draws over them.
      const coins = [[0, 0.012, 0, 0], [0.03, 0.02, 0.01, 25], [-0.025, 0.024, -0.02, -15], [0.005, 0.032, 0.03, 40], [-0.01, 0.04, 0.0, 10]];
      for (const [i, [x, y, z, tilt]] of coins.entries()) {
        const c = await part(`coin-${i}`, root, [x, y, z], [tilt, i * 37, 0]);
        await solid(c, new BS.Cylinder({ radiusTop: 0.024, radiusBottom: 0.024, height: 0.006, radialSegments: 24 }), hexColour(GOLD));
      }
      await cylinder('glass', root, [0, h / 2, 0], r, h, new BS.Vector4(0.75, 0.95, 1, 0.22), 'Unlit/DiffuseTransparent');
      await cylinder('lid', root, [0, h + 0.012, 0], r + 0.006, 0.024, s.accentColour);
      const label = await part('label', root, [0, h * 0.5, -r - 0.004]);
      await text('label-text', label, [0, 0, 0], `<b>TIPS</b>`, 0.42 * t, s.accentColour, [0.16, 0.06]);
      // A floating sign over the jar, always turned to whoever looks at it.
      const over = await part('over', root, [0, h + 0.16, 0]);
      await over.AddComponent(new BS.Billboard({ smoothing: 0 }));
      await text('over-title', over, [0, 0.03, 0], `<b>${s.title}</b>`, 0.4 * t, s.accentColour, [0.6, 0.06]);
      await text('over-hint', over, [0, -0.025, 0], s.subtitle, 0.24 * t, hexColour(LIGHT), [0.6, 0.05]);
      const click = await hitBox(root, [0, h / 2 + 0.02, 0], [r * 2.4, h + 0.08, r * 2.4]);
      return { click, panelOffset: [0, 0.6, -0.3] };
    },
  };

  // ---- The panel: a BS Browser with the donate page, opened and closed by clicking.
  const pageUrl = (el) => {
    const u = new URL('./', scriptBase(el));
    u.searchParams.set('embed', '1');
    return u.href;
  };

  const SAFE_HOSTS = /(^|\.)(ko-fi\.com|paypal\.me|paypal\.com|patreon\.com|buymeacoffee\.com|liberapay\.com|firer\.at)$/i;
  const onMessage = (spot) => (e) => {
    let message;
    try { message = JSON.parse(e.detail); } catch { return; }
    if (!message || message.from !== 'donate-panel') return;
    if (message.action === 'close') closePanel(spot);
    else if (message.action === 'open') {
      try {
        const url = new URL(String(message.url));
        if (url.protocol === 'https:' && (SAFE_HOSTS.test(url.hostname) || url.hostname === scriptBase(spot.el).hostname)) {
          BS.Scene.GetInstance().OpenPage(url.href);
        } else console.warn(`${LOG}: not opening ${url.href}`);
      } catch (err) { console.warn(`${LOG}: bad link from the panel`, err); }
    }
  };

  const openPanel = async (spot) => {
    if (spot.panel || spot.opening) return;
    spot.opening = true;
    try {
      const k = spot.panelScale;
      const obj = await part(`${spot.key}-panel`, spot.root, spot.panelOffset, [0, 0, 0], { localScale: new BS.Vector3(k, k, k) });
      obj.On('browser-message', onMessage(spot));
      await obj.AddComponent(new BS.Browser({ url: pageUrl(spot.el), pageWidth: PAGE_W, pageHeight: PAGE_H }));
      spot.panel = obj;
    } catch (err) {
      console.error(`${LOG}: couldn't open the panel`, err);
    } finally {
      spot.opening = false;
    }
  };
  // Closing removes the browser: each one is a whole browser, so none is kept running when no one's looking.
  const closePanel = (spot) => {
    if (!spot.panel) return;
    const p = spot.panel;
    spot.panel = null;
    try { p.Destroy(); } catch (e) {}
  };
  const toggle = (spot) => (spot.panel ? closePanel(spot) : openPanel(spot));

  const start = async (el) => {
    if (started.has(el)) return;
    started.add(el);
    const attr = (name) => (el.getAttribute(name) || '').trim();
    const config = await loadConfig(el);
    const style = STYLES[attr('style').toLowerCase()] ? attr('style').toLowerCase() : 'kiosk';
    if (attr('style') && style !== attr('style').toLowerCase()) console.warn(`${LOG}: style="${attr('style')}" isn't kiosk, sign or jar, so it's a kiosk`);
    const position = vec3(attr('position'), [0, 0, 2]);
    const yaw = num(attr('yaw'), 0);
    const scale = Math.max(0.05, num(attr('scale'), 1));
    const settings = {
      accentColour: hexColour(attr('accent') || '#ff7a1a'),
      qr: attr('qr').toLowerCase() !== 'false',
      qrUrl: new URL('qr.png', scriptBase(el)).href,
      title: plainText(isAuto(attr('title-text')) ? config.headline || FALLBACK.headline : attr('title-text')),
      // The jar has no QR code on it (nor does a kiosk or sign with qr="false"), so it only says click.
      subtitle: plainText(isAuto(attr('subtitle-text')) ? (style !== 'jar' && attr('qr').toLowerCase() !== 'false' ? 'Scan or click to tip' : 'Click to tip') : attr('subtitle-text')),
      shortUrl: plainText(isAuto(attr('short-url')) ? config.shortUrl || FALLBACK.shortUrl : attr('short-url')),
      textScale: Math.max(0.1, num(attr('text-scale'), 1)),
    };
    const key = `donate-${attr('instance') || ++count}`;
    try {
      const root = await part(key, undefined, position, [0, yaw, 0], { localScale: new BS.Vector3(scale, scale, scale) });
      const { click, panelOffset } = await STYLES[style](root, settings);
      const spot = { el, key, root, panel: null, opening: false,
        panelOffset: vec3(attr('panel-offset'), panelOffset),
        panelScale: Math.max(0.1, num(attr('panel-scale'), 1)) / scale };
      click.On('click', () => toggle(spot));
      spots.push(spot);
      console.log(`${LOG}: ${style} ${key} at ${position.join(' ')}`);
    } catch (err) {
      console.error(`${LOG}: failed to build ${key}`, err);
    }
  };

  const pick = (which) => (typeof which === 'number' ? spots[which - 1] : spots.find((s) => s.key === which)) || (which === undefined ? spots[0] : null);
  window.donatePanel = {
    open: (which) => { const s = pick(which); return s ? openPanel(s) : false; },
    close: (which) => { if (which === undefined) spots.forEach(closePanel); else { const s = pick(which); if (s) closePanel(s); } },
    keys: () => spots.map((s) => s.key),
  };

  const scan = () => document.querySelectorAll(`bs-snippet[name="${SNIPPET_NAME}"]`).forEach(start);
  window.addEventListener('bs-loaded', () => {
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  });
})();
