/* শুধু Android অ্যাপের ভেতরে চালু হয়: ফাইল সংরক্ষণ, শেয়ার, ব্যাক বোতাম */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = C.Plugins || {};

  function b64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1]); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }
  function safeName(name) { return 'hisab-' + String(name).replace(/[^A-Za-z0-9._-]/g, ''); }
  function note(name, msg) {
    var el = document.getElementById(/\.csv$/i.test(name) ? 'kmsg' : 'slipm');
    if (el) el.textContent = msg;
  }

  /* শেয়ার-মেনু (Drive, Files, WhatsApp ...) */
  async function share(blob, name) {
    var safe = safeName(name);
    var w = await P.Filesystem.writeFile({ path: safe, data: await b64(blob), directory: 'CACHE' });
    await P.Share.share({ title: safe, url: w.uri, dialogTitle: 'সংরক্ষণ বা শেয়ার করুন' });
  }

  /* সরাসরি ফোনে সংরক্ষণ: ছবি -> Pictures/HisabSathi, বাকি সব -> Download/HisabSathi */
  async function save(blob, name) {
    var safe = safeName(name), img = /\.(png|jpe?g)$/i.test(name);
    var rel = (img ? 'Pictures/HisabSathi/' : 'Download/HisabSathi/') + safe;
    try {
      await P.Filesystem.writeFile({
        path: rel, data: await b64(blob), directory: 'EXTERNAL_STORAGE', recursive: true
      });
      note(name, '✓ সংরক্ষিত হয়েছে: ' + rel + (img
        ? ' — গ্যালারিতে "HisabSathi" অ্যালবামে দেখুন (দু-এক মিনিট লাগতে পারে)।'
        : ' — ফাইল ম্যানেজারে Download → HisabSathi ফোল্ডারে দেখুন।'));
    } catch (e) {
      note(name, 'সরাসরি সংরক্ষণ হয়নি (' + ((e && e.message) || e) + ')। শেয়ার-মেনু খুলছে, সেখান থেকে Drive বা Files বেছে নিন।');
      try { await share(blob, name); } catch (e2) { note(name, 'সংরক্ষণ করা যায়নি: ' + ((e2 && e2.message) || e2)); }
    }
  }

  /* অ্যাপের "সংরক্ষণ" বাটন (blob লিংকে ক্লিক) -> সরাসরি সংরক্ষণ */
  var oc = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && /^blob:/.test(this.href)) {
      var n = this.download, h = this.href;
      fetch(h).then(function (r) { return r.blob(); })
        .then(function (b) { return save(b, n); })
        .catch(function (e) { note(n, 'সংরক্ষণ করা যায়নি: ' + e); });
      return;
    }
    return oc.apply(this, arguments);
  };

  /* "শেয়ার করুন" বাটন -> শেয়ার-মেনু */
  navigator.canShare = function () { return true; };
  navigator.share = function (d) {
    var f = d && d.files && d.files[0];
    return f ? share(f, f.name) : Promise.reject(new Error('no file'));
  };

  /* নতুন সংস্করণের ব্যানার: ওয়েবসাইটের announcements.json পড়ে (শুধু Android অ্যাপে) */
  var PLAY = 'https://play.google.com/store/apps/details?id=io.github.hisabsathiapp.hisabsathi';
  var AURL = 'https://hisabsathi-app.github.io/announcements.json';
  var bn = null, bnForced = false, bnCode = 0, lastCheck = 0;
  var UCSS = '#updbn{position:fixed;left:0;right:0;top:0;z-index:70;box-sizing:border-box;font-family:inherit;padding:calc(var(--safe-area-inset-top,env(safe-area-inset-top,0px)) + 10px) 12px 0}' +
    '#updbn.f{bottom:0;display:flex;align-items:center;background:rgba(0,0,0,.55);padding:16px}' +
    '#updbn .uc{background:var(--card,#fff);color:var(--tx,#14261f);border:2px solid var(--pr,#0f7a5c);border-radius:16px;box-shadow:0 8px 28px rgba(0,0,0,.28);padding:16px;width:100%;max-width:520px;margin:0 auto;box-sizing:border-box}' +
    '#updbn .uh{font-size:1.15rem;font-weight:800;color:var(--pr,#0f7a5c);margin-bottom:6px}' +
    '#updbn p{margin:0 0 12px;line-height:1.5;font-size:1rem}' +
    '#updbn .ub{display:flex;gap:10px}' +
    '#updbn button{flex:1;width:auto;margin:0;padding:12px;border-radius:10px;font-size:1rem;font-family:inherit;cursor:pointer;border:1px solid var(--pr,#0f7a5c);background:var(--pr,#0f7a5c);color:var(--prt,#fff)}' +
    '#updbn button.g{background:transparent;color:var(--pr,#0f7a5c)}';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function clean(t, n) { return String(t == null ? '' : t).replace(/[\u0000-\u001f]/g, ' ').slice(0, n); }
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function closeBn() { if (bn && bn.parentNode) bn.parentNode.removeChild(bn); bn = null; bnForced = false; }
  function snoozeBn() { lsSet('hs_upd_snooze', bnCode + '|' + dayKey()); }
  function showBn(title, msg, force, code) {
    closeBn();
    if (!document.getElementById('updcss')) {
      var st = document.createElement('style'); st.id = 'updcss'; st.textContent = UCSS; document.head.appendChild(st);
    }
    var el = document.createElement('div'); el.id = 'updbn'; if (force) el.className = 'f';
    var c = document.createElement('div'); c.className = 'uc';
    var h = document.createElement('div'); h.className = 'uh'; h.textContent = '🔔 ' + clean(title, 80);
    var p = document.createElement('p'); p.textContent = clean(msg, 300);
    var b = document.createElement('div'); b.className = 'ub';
    var go = document.createElement('button'); go.textContent = 'আপডেট করুন';
    go.onclick = function () { window.open(PLAY, '_blank'); };
    b.appendChild(go);
    bnCode = code;
    if (!force) {
      var lt = document.createElement('button'); lt.className = 'g'; lt.textContent = 'পরে';
      lt.onclick = function () { snoozeBn(); closeBn(); };
      b.appendChild(lt);
    }
    c.appendChild(h); c.appendChild(p); c.appendChild(b); el.appendChild(c);
    document.body.appendChild(el); bn = el; bnForced = !!force;
  }
  function checkUpdate() {
    var now = Date.now();
    if (bn || now - lastCheck < 30 * 60 * 1000) return;
    lastCheck = now;
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var tm = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    var info = P.App && P.App.getInfo ? P.App.getInfo() : Promise.reject(0);
    Promise.all([info, fetch(AURL + '?t=' + now, { cache: 'no-store', signal: ctl ? ctl.signal : undefined })])
      .then(function (r) {
        clearTimeout(tm);
        if (!r[1] || !r[1].ok) throw 0;
        return r[1].json().then(function (d) { return [r[0], d]; });
      })
      .then(function (r) {
        var build = parseInt(r[0] && r[0].build, 10), d = r[1] || {};
        var latest = parseInt(d.latest_version_code, 10), min = parseInt(d.min_version_code, 10) || 0;
        if (!(build > 0) || !(latest > 0)) return;
        if (min > build) {
          showBn(d.title || 'আপডেট জরুরি', d.message || 'এই সংস্করণ আর চলবে না। চালিয়ে যেতে অ্যাপ আপডেট করুন।', true, latest);
        } else if (latest > build && lsGet('hs_upd_snooze') !== latest + '|' + dayKey()) {
          showBn(d.title || 'নতুন সংস্করণ এসেছে', d.message || 'অ্যাপের নতুন সংস্করণ এসেছে। নতুন সুবিধা পেতে এখনই আপডেট করুন।', false, latest);
        }
      })
      .catch(function () { clearTimeout(tm); lastCheck = 0; });
  }
  window.__hsUpd = { back: function () {
    if (!bn) return false;
    if (bnForced) { if (P.App) P.App.exitApp(); return true; }
    snoozeBn(); closeBn(); return true;
  } };

  /* ব্যাক বোতাম ও "বন্ধ করুন" বাটন */
  var A = P.App;
  if (A) {
    A.addListener('backButton', function () {
      if (window.__hsUpd && window.__hsUpd.back()) return;
      /* আগে খোলা স্লিপ বা নিচের শিট বন্ধ করুন (একবারে একটা) */
      var layers = ['slip', 'shQ', 'shO', 'shT', 'shE', 'shS'];
      for (var i = 0; i < layers.length; i++) {
        var L = document.getElementById(layers[i]);
        if (L && !L.hidden) { L.hidden = true; return; }
      }
      var h = (location.hash || '').replace('#', '');
      if (h && h !== 'home') {
        if (typeof goBack === 'function') goBack(); else history.back();
      } else {
        A.exitApp();
      }
    });
    A.addListener('appStateChange', function (st) { if (st && st.isActive) checkUpdate(); });
    setTimeout(checkUpdate, 2000);
    var ex = document.getElementById('exit');
    if (ex) ex.onclick = function () { A.exitApp(); };
  }
})();
