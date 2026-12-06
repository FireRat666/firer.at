// FireRat's game info button, shared by every game (Chess, Checkers, UNO...).
//
// A game loads this file and, while it builds its BanterUI panel, asks for an (i) button:
//
//   const info = window.FireGameInfo && await FireGameInfo.attach({
//     panel,                 // the game's BS.BanterUI
//     root: rootEl,          // the panel's top element: the info card covers it
//     header: headerRow,     // where the (i) button goes (it's appended, so add it where you want it);
//                            // without one it sits in the panel's top right corner
//     anchor: uiObj,         // the GameObject holding the panel: the donate window opens in front of it
//     anchorScale: 0.24,     // the anchor's size in the world (its scale times its parents')
//     mount: { parent: boardRoot, position: [0, 1, 0], parentScale: 1.5 },  (no parent: the scene's top)
//                            // where the panel sits (its parent, its place in it, the parent's size in
//                            // the world): the donate window opens there, in front of the panel
//     panelPixels: [650, 270], // the BanterUI's size in pixels, when it isn't 650 x 270
//     fontScale: 1,          // bigger text on the card, for a panel with more pixels
//     game: 'Chess',
//     guideUrl: 'https://chess.firer.at/',
//   });
//
// Clicking (i) shows a card over the game's panel: "Chess by FireRat", a button that opens the
// game's setup guide in the menu browser, and a Donate button that opens the donate panel
// (https://firer.at/donate/?embed=1) in a browser window beside the game's panel. Everything here is
// local: nobody else sees the card or the donate window.
//
// If this file doesn't load, the game just has no (i) button.
(() => {
  if (window.FireGameInfo) return;
  const LOG = 'FireGameInfo';
  const thisScript = document.currentScript;
  const BASE = new URL('./', (thisScript && thisScript.src) || 'https://firer.at/donate/game-info.js');
  const DONATE_URL = (() => { const u = new URL('./', BASE); u.searchParams.set('embed', '1'); return u.href; })();
  // The donate page's size in pixels; at scale 1 the window is about 0.92 x 0.58 m.
  const PAGE_W = 1200;
  const PAGE_H = 760;
  // A 650 px game panel's width in the world for each unit of its anchorScale (measured in the
  // client: Chess's panel at anchorScale 0.36 is about 2.1 m wide). The donate page is 0.92 m wide
  // at scale 1, and 0.63 times as tall as it is wide.
  const PANEL_PER_ANCHOR = 5.8;
  const PAGE_M = 0.92;
  // The donate window is always this wide in the world (and 0.63 times as tall), whatever the
  // game's scale, so it reads clearly even beside a tiny board. Only the viewer who clicked sees it.
  const WINDOW_WIDTH_M = 2.4;
  // Links the donate page may ask to open in the menu browser.
  const SAFE_HOSTS = /(^|\.)(ko-fi\.com|paypal\.me|paypal\.com|patreon\.com|buymeacoffee\.com|liberapay\.com|firer\.at)$/i;

  const ACCENT = '#ff7a1a';
  const CLEAR = 'rgba(0,0,0,0)';

  // Only one donate window at a time, whichever game opened it.
  let donate = null;
  let donateOpening = false;

  const openPage = (url) => {
    try {
      const Scene = BS.Scene || BS.BanterScene;
      const scene = Scene && Scene.GetInstance();
      if (scene && typeof scene.OpenPage === 'function') { scene.OpenPage(url); return true; }
    } catch (e) { console.warn(`${LOG}: couldn't open ${url}`, e); }
    if (typeof window.openPage === 'function') { window.openPage(url); return true; }
    return false;
  };

  const closeDonate = () => {
    const d = donate;
    donate = null;
    if (d) { try { d.Destroy(); } catch (e) {} }
  };

  const onDonateMessage = (e) => {
    let message;
    try { message = JSON.parse(e.detail); } catch { return; }
    if (!message || message.from !== 'donate-panel') return;
    if (message.action === 'close') closeDonate();
    else if (message.action === 'open') {
      try {
        const url = new URL(String(message.url));
        if (url.protocol === 'https:' && SAFE_HOSTS.test(url.hostname)) openPage(url.href);
        else console.warn(`${LOG}: not opening ${url.href}`);
      } catch (err) { console.warn(`${LOG}: bad link from the donate panel`, err); }
    }
  };

  // The donate window. It goes on an object of its own at the panel's place, turned to face the
  // viewer the way the panel is: a browser made a child of the panel's own object (the one with the
  // BanterUI on it) never showed. It sits a little in front of the panel (the -Z side, as for the
  // donate kiosk) and comes out the same size in every game. opts.mount says where the panel is:
  //   { parent: the panel object's parent, position: [x, y, z] in it, parentScale: that parent's
  //     size in the world }
  // Without it the window goes under opts.anchor as before.
  const openDonate = async (opts) => {
    if (donateOpening) return;
    if (donate) { closeDonate(); return; }
    donateOpening = true;
    const step = (what) => console.log(`${LOG}: donate window: ${what}`);
    try {
      const m = opts.mount;
      const s = m ? (m.parentScale > 0 ? m.parentScale : 1) : (opts.anchorScale > 0 ? opts.anchorScale : 1);
      // Always WINDOW_WIDTH_M wide (opts.donateWidth, in metres, to change it), beside the game's
      // panel with a small gap so it doesn't cover it: on its right by default (opts.donateSide:
      // 'right', 'left' or 'above'). The panel's size is used only to find its edge; opts.panelWidth
      // (metres) gives it when the panel isn't a 650 px one.
      const [pxW, pxH] = opts.panelPixels || [650, 270];
      const panelW = opts.panelWidth || (opts.anchorScale > 0 ? opts.anchorScale : 0.24) * PANEL_PER_ANCHOR * (pxW / 650);
      const panelH = opts.panelHeight || panelW * (pxH / pxW);
      const winW = opts.donateWidth || WINDOW_WIDTH_M;
      const winH = winW * (PAGE_H / PAGE_W);
      const gap = 0.1;
      const side = opts.donateSide || 'right';
      const offset = opts.donateOffset || (side === 'above'
        ? [0, panelH / 2 + gap + winH / 2, -0.05]
        : [(side === 'left' ? -1 : 1) * (panelW / 2 + gap + winW / 2), 0, -0.05]);
      const k = winW / PAGE_M / s;
      let parent = opts.anchor;
      if (m) {
        // No mount.parent: the panel is at the top of the scene, and so is the holder.
        const holder = await new BS.GameObject({
          name: `${opts.game}_DonateHolder`,
          ...(m.parent ? { parent: m.parent } : {}),
          localPosition: new BS.Vector3(...(m.position || [0, 0, 0])),
          localEulerAngles: new BS.Vector3(0, 0, 0),
          localScale: new BS.Vector3(1, 1, 1),
        }).Async();
        // No billboard: the window sits beside the panel, so turning it to follow you swung it
        // away as you walked up to it. It takes the game panel's facing once, when it opens (the
        // panel itself turns to face whoever clicked), and then stays where it is.
        try {
          const panelT = opts.anchor && opts.anchor.GetComponent(BS.ComponentType.Transform);
          let holderT = holder.GetComponent(BS.ComponentType.Transform);
          if (!holderT) holderT = await holder.AddComponent(new BS.Transform());
          if (panelT && panelT.rotation) holderT.rotation = panelT.rotation;
        } catch (e) { step(`couldn't match the panel's facing: ${e && e.message || e}`); }
        parent = holder;
        step('holder made');
      }
      const go = await new BS.GameObject({
        name: `${opts.game}_DonateWindow`,
        parent,
        localPosition: new BS.Vector3(...offset.map((v) => v / s)),
        localEulerAngles: new BS.Vector3(0, 0, 0),
        localScale: new BS.Vector3(k, k, k),
      }).Async();
      go.On('browser-message', onDonateMessage);
      const browser = BS.Browser
        ? new BS.Browser({ url: DONATE_URL, pageWidth: PAGE_W, pageHeight: PAGE_H })
        : new BS.BanterBrowser(DONATE_URL, 0, PAGE_W, PAGE_H);
      await go.AddComponent(browser);
      step(`opening ${DONATE_URL} (it can take a few seconds to appear)`);
      // Closing removes the holder too, when there is one.
      donate = parent !== opts.anchor ? parent : go;
    } catch (err) {
      console.log(`${LOG}: couldn't open the donate window: ${err && err.message || err}`);
    } finally {
      donateOpening = false;
    }
  };

  const make = async (panel, kind, parent, text, styles) => {
    const el = kind === 'button' ? panel.CreateButton(parent) : kind === 'label' ? panel.CreateLabel(undefined, parent) : panel.CreateVisualElement(parent);
    await el.Async();
    if (kind === 'button' && el.parent && el.parent.SetStyles) el.parent.SetStyles({ backgroundColor: CLEAR, backgroundImage: 'none' });
    if (text !== undefined) el.text = text;
    el.SetStyles(Object.assign({ backgroundColor: CLEAR }, styles || {}));
    return el;
  };
  const onClick = (el, fn) => {
    if (typeof el.OnClick === 'function') el.OnClick(fn);
    else if (typeof el.On === 'function') el.On('click', fn);
  };

  const attach = async (opts) => {
    const { panel, root } = opts;
    const f = opts.fontScale || 1;
    const px = (n) => `${Math.round(n * f)}px`;
    // No header row: the button goes in the panel's top right corner.
    const header = opts.header || await make(panel, 'div', root, undefined, {
      position: 'absolute', top: px(12), right: px(12), flexDirection: 'row', alignItems: 'center',
    });
    const guideText = String(opts.guideUrl || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

    // The (i) button: the UI Kit's Material "info" icon, white on a transparent background (the
    // kit's ghost icon button, as Fire-V-Player's header has). An app without the kit gets a
    // white "i" in a white ring drawn the same way.
    let button;
    if (typeof panel.CreateKitIconButton === 'function') {
      button = panel.CreateKitIconButton(header);
      if (button && typeof button.Async === 'function') await button.Async();
      button.size = opts.iconSize || 'lg';
      button.variant = 'ghost';
      button.icon = 'info';
      button.SetStyles({ flexShrink: 0, marginLeft: px(4), marginRight: px(4) });
    } else {
      button = await make(panel, 'button', header, 'i', {
        color: 'white', fontSize: px(20), fontWeight: 'bold', textAlign: 'center',
        width: px(34), height: px(34), borderRadius: px(17), borderWidth: '2px', borderColor: 'white', backgroundImage: 'none',
        paddingTop: '0px', paddingBottom: '0px', paddingLeft: '0px', paddingRight: '0px',
        marginLeft: px(4), marginRight: px(4), flexShrink: 0,
      });
    }

    // The card is built the first time (i) is clicked, not now: the game adds the rest of its
    // panel after this, and whatever is added later is drawn on top, so a card made now would sit
    // under the game's own buttons. Made on demand it is always the panel's last element.
    let card = null, note = null, building = null, shown = false;
    const show = (on) => { shown = on; if (card) card.SetStyles({ display: on ? 'flex' : 'none' }); };

    const build = async () => {
      card = await make(panel, 'div', root, undefined, {
        display: 'none', position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
        // The game panel's own colours (opts.cardBackground / opts.cardBorder to change them).
        backgroundColor: opts.cardBackground || 'rgba(15, 18, 26, 1)', borderRadius: px(16), borderWidth: '3px',
        borderColor: opts.cardBorder || 'rgba(80, 95, 125, 0.85)',
        flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
        paddingTop: px(12), paddingBottom: px(12), paddingLeft: px(18), paddingRight: px(18),
      });
      const top = await make(panel, 'div', card, undefined, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' });
      const titles = await make(panel, 'div', top, undefined, { flexDirection: 'row', alignItems: 'flex-end' });
      await make(panel, 'label', titles, String(opts.game || 'This game').toUpperCase(), { color: '#f0f0f0', fontSize: px(26), fontWeight: 'bold' });
      await make(panel, 'label', titles, 'by FireRat', { color: ACCENT, fontSize: px(22), fontWeight: 'bold', marginLeft: px(10) });
      const close = await make(panel, 'button', top, '✕', {
        backgroundColor: '#37474f', color: 'white', fontSize: px(18), borderRadius: px(8), borderWidth: '0px', backgroundImage: 'none',
        paddingTop: px(4), paddingBottom: px(4), paddingLeft: px(12), paddingRight: px(12),
      });
      await make(panel, 'label', card, opts.blurb || 'Free to play, and free to add to your own world.', {
        color: '#c9d1cc', fontSize: px(18), textAlign: 'center',
      });
      const actions = await make(panel, 'div', card, undefined, { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%' });
      const bigButton = (text, bg, fg) => make(panel, 'button', actions, text, {
        backgroundColor: bg, color: fg || 'white', fontSize: px(19), fontWeight: 'bold', borderRadius: px(8), borderWidth: '0px', backgroundImage: 'none',
        paddingTop: px(9), paddingBottom: px(9), paddingLeft: px(16), paddingRight: px(16), marginLeft: px(6), marginRight: px(6), flexGrow: '1',
      });
      const guide = await bigButton(guideText ? `Setup guide: ${guideText}` : 'Setup guide', '#1e88e5');
      const give = await bigButton('♥ Donate', ACCENT, '#111111');
      note = await make(panel, 'label', card, 'The guide opens in your menu browser. Donate opens just for you.', {
        color: '#8a948f', fontSize: px(14), textAlign: 'center',
      });
      onClick(close, () => show(false));
      onClick(guide, () => {
        if (!openPage(opts.guideUrl)) note.text = `Go to ${guideText} in your browser.`;
      });
      onClick(give, () => openDonate(opts));
    };

    // console.log is what reaches the client's log, so a card that fails to build says why there.
    const ensure = () => {
      building = building || build().catch((err) => {
        console.log(`${LOG}: couldn't build the info card: ${err && err.message || err}`);
        building = null;
        throw err;
      });
      return building;
    };
    const open = () => ensure().then(() => show(true)).catch(() => {});
    onClick(button, () => (shown ? show(false) : open()));

    return { button, get card() { return card; }, open, close: () => show(false), closeDonate };
  };

  window.FireGameInfo = { attach, openDonate, closeDonate, openPage };
  console.log(`${LOG}: ready`);
})();
