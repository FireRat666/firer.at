/*
 * FireR.at consent + analytics loader (replaces Cookie Chimp).
 *
 * - Cloudflare Web Analytics is cookieless and always loads (set CF_BEACON_TOKEN below).
 * - Google Analytics only loads after the visitor accepts. Pages mark consent-gated
 *   scripts like this and this file activates them:
 *     <script type="text/plain" data-category="analytics" data-src="https://..."></script>
 *     <script type="text/plain" data-category="analytics"> inline code </script>
 * - Load it from https://firer.at/scripts/consent.js on any firer.at subdomain. The choice is
 *   saved in a firerat_consent cookie on .firer.at, so one answer covers every subdomain
 *   (plus localStorage as a fallback). Any element with data-consent-open reopens the banner,
 *   as does window.fireConsent.open().
 * - Inside a VR space (window.isBanter / window.BS / bs-loaded) the banner is never shown.
 */
(function () {
  "use strict";

  // Cloudflare dashboard -> Analytics & Logs -> Web Analytics -> firer.at -> "Manage site" -> JS snippet token.
  var CF_BEACON_TOKEN = "076c975234df474d838856538ef48afa";

  var STORAGE_KEY = "firerat-consent";
  var CONSENT_VERSION = 1; // bump to ask everyone again (e.g. when adding a new tracker)
  var COOKIE_NAME = "firerat_consent";
  var COOKIE_DAYS = 365;
  var PRIVACY_URL = "https://firer.at/privacy.html";

  // Share the choice across firer.at and all its subdomains.
  function cookieDomain() {
    var h = location.hostname;
    return (h === "firer.at" || /\.firer\.at$/.test(h)) ? "; domain=.firer.at" : "";
  }

  function parseChoice(raw) {
    try {
      var c = JSON.parse(raw);
      return c && c.v === CONSENT_VERSION && typeof c.analytics === "boolean" ? c : null;
    } catch (e) { return null; }
  }

  function readChoice() {
    var m = document.cookie.match(new RegExp("(?:^|; )" + COOKIE_NAME + "=([^;]*)"));
    var c = m ? parseChoice(decodeURIComponent(m[1])) : null;
    if (c) return c;
    try { return parseChoice(localStorage.getItem(STORAGE_KEY)); } catch (e) { return null; }
  }

  function saveChoice(analytics) {
    var c = { v: CONSENT_VERSION, analytics: !!analytics, ts: new Date().toISOString() };
    var raw = JSON.stringify(c);
    document.cookie = COOKIE_NAME + "=" + encodeURIComponent(raw) + "; max-age=" + (COOKIE_DAYS * 86400) +
      "; path=/" + cookieDomain() + "; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    try { localStorage.setItem(STORAGE_KEY, raw); } catch (e) {}
    return c;
  }

  function inVRSpace() {
    return !!(window.isBanter || window.BS || document.documentElement.classList.contains("in-space"));
  }

  function loadCloudflare() {
    if (!CF_BEACON_TOKEN || document.querySelector("script[data-cf-beacon]")) return;
    var s = document.createElement("script");
    s.defer = true;
    s.src = "https://static.cloudflareinsights.com/beacon.min.js";
    s.setAttribute("data-cf-beacon", JSON.stringify({ token: CF_BEACON_TOKEN }));
    document.head.appendChild(s);
  }

  var analyticsActive = false;
  function activate(category) {
    if (category === "analytics") {
      if (analyticsActive) return;
      analyticsActive = true;
    }
    var nodes = document.querySelectorAll('script[type="text/plain"][data-category="' + category + '"]');
    Array.prototype.forEach.call(nodes, function (old) {
      var s = document.createElement("script");
      Array.prototype.forEach.call(old.attributes, function (a) {
        if (a.name !== "type" && a.name !== "data-src") s.setAttribute(a.name, a.value);
      });
      var src = old.getAttribute("data-src");
      if (src) { s.src = src; s.async = true; } else { s.text = old.text; }
      old.parentNode.replaceChild(s, old);
    });
  }

  // Remove Google Analytics cookies after a visitor withdraws consent.
  function clearAnalyticsCookies() {
    var host = location.hostname;
    var domains = ["", host, "." + host];
    var parts = host.split(".");
    if (parts.length > 2) domains.push("." + parts.slice(-2).join("."));
    document.cookie.split(";").forEach(function (c) {
      var name = c.split("=")[0].trim();
      if (name === "_ga" || name.indexOf("_ga_") === 0 || name === "_gid" || name === "_gat") {
        domains.forEach(function (d) {
          document.cookie = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + (d ? "; domain=" + d : "");
        });
      }
    });
  }

  var CSS = [
    "#fr-consent{position:fixed;z-index:2147483000;left:16px;bottom:16px;max-width:380px;width:calc(100% - 32px);box-sizing:border-box;",
    "padding:18px 18px 16px;border-radius:18px;background:rgba(6,9,8,.88);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);",
    "border:1px solid rgba(0,255,68,.28);box-shadow:0 18px 50px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.03) inset,0 0 40px rgba(0,255,68,.08);",
    "color:#c9cfcc;font:400 14px/1.5 Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;",
    "transform:translateY(12px);opacity:0;transition:transform .45s cubic-bezier(.16,1,.3,1),opacity .45s cubic-bezier(.16,1,.3,1)}",
    "#fr-consent.fr-in{transform:none;opacity:1}",
    "#fr-consent *{box-sizing:border-box}",
    "#fr-consent h2{margin:0 0 6px;font:700 16px/1.3 Outfit,Inter,sans-serif;color:#f5f7f6;letter-spacing:.01em;display:flex;align-items:center;gap:8px}",
    "#fr-consent h2 span{display:inline-block;width:8px;height:8px;border-radius:50%;background:#00ff44;box-shadow:0 0 10px #00ff44}",
    "#fr-consent p{margin:0 0 14px}",
    "#fr-consent a{color:#00ffaa;text-decoration:underline;text-underline-offset:2px}",
    "#fr-consent .fr-btns{display:flex;gap:8px}",
    "#fr-consent button{flex:1;cursor:pointer;border-radius:10px;padding:10px 12px;font:600 14px/1 Inter,sans-serif;transition:background .2s,border-color .2s,transform .15s}",
    "#fr-consent button:active{transform:scale(.97)}",
    "#fr-consent button:focus-visible{outline:2px solid #00ffaa;outline-offset:2px}",
    "#fr-consent .fr-yes{border:0;color:#021a08;background:linear-gradient(135deg,#00ff44 0%,#00ffaa 100%)}",
    "#fr-consent .fr-yes:hover{background:linear-gradient(135deg,#3bff6d 0%,#4dffc0 100%)}",
    "#fr-consent .fr-no{color:#f5f7f6;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14)}",
    "#fr-consent .fr-no:hover{background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.25)}",
    "#fr-consent .fr-x{position:absolute;top:10px;right:10px;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:#8f9894;font-size:18px}",
    "#fr-consent .fr-x:hover{color:#f5f7f6;background:rgba(255,255,255,.06)}",
    "@media (max-width:480px){#fr-consent{left:12px;bottom:12px;width:calc(100% - 24px);max-width:none}}",
    "@media (prefers-reduced-motion:reduce){#fr-consent{transition:none}}"
  ].join("");

  var banner = null;

  function closeBanner() {
    if (!banner) return;
    var b = banner;
    banner = null;
    b.classList.remove("fr-in");
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 450);
  }

  function choose(analytics) {
    var before = readChoice();
    saveChoice(analytics);
    closeBanner();
    if (analytics) {
      activate("analytics");
    } else if (before && before.analytics) {
      // Withdrawing: GA is already running on this page, so clear its cookies and reload without it.
      clearAnalyticsCookies();
      location.reload();
    }
  }

  function openBanner() {
    if (banner || !document.body) return;
    if (!document.getElementById("fr-consent-css")) {
      var st = document.createElement("style");
      st.id = "fr-consent-css";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var current = readChoice();
    banner = document.createElement("section");
    banner.id = "fr-consent";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-labelledby", "fr-consent-title");
    banner.innerHTML =
      '<h2 id="fr-consent-title"><span aria-hidden="true"></span>Analytics cookies?</h2>' +
      "<p>I'd like to use Google Analytics to see which pages people visit. It sets cookies, so it only runs if you say yes. " +
      'Basic cookie-free visit counts are collected either way. <a href="' + PRIVACY_URL + '">Privacy policy</a></p>' +
      '<div class="fr-btns"><button type="button" class="fr-no">No thanks</button>' +
      '<button type="button" class="fr-yes">Allow</button></div>' +
      (current ? '<button type="button" class="fr-x" aria-label="Close">&times;</button>' : "");
    banner.querySelector(".fr-yes").addEventListener("click", function () { choose(true); });
    banner.querySelector(".fr-no").addEventListener("click", function () { choose(false); });
    var x = banner.querySelector(".fr-x");
    if (x) x.addEventListener("click", closeBanner);
    document.body.appendChild(banner);
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (banner) banner.classList.add("fr-in"); }); });
  }

  window.fireConsent = {
    open: openBanner,
    get: readChoice,
    reset: function () {
      document.cookie = COOKIE_NAME + "=; max-age=0; path=/" + cookieDomain();
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      openBanner();
    }
  };

  function init() {
    loadCloudflare();

    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-consent-open]");
      if (t) { e.preventDefault(); openBanner(); }
    });

    var choice = readChoice();
    if (choice) {
      if (choice.analytics) activate("analytics");
      return;
    }
    // Inside a VR space (Banter/Altspace): no banner, analytics stays off.
    window.addEventListener("bs-loaded", closeBanner);
    if (inVRSpace()) return;
    // Global Privacy Control means "don't track me": treat it as a no without asking.
    if (navigator.globalPrivacyControl === true) return;
    openBanner();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
