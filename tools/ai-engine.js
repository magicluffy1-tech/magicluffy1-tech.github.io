/* 한울타리 공용 AI 엔진 선택 (Gemini API · 내 구독 모델)
 * 구독 모델(Claude·GPT/Codex·Gemini Antigravity)은 이 PC에서 켠 '연결 도우미'(127.0.0.1)를 거쳐 호출합니다.
 * 사용: AIEngine.init({app:'앱이름'}); AIEngine.mount(컨테이너, [API 전용 요소들]);
 *       AIEngine.isCli() 이면 AIEngine.call({prompt, system, json, schema}) 로 호출, 아니면 기존 API 키 방식.
 * 연결 정보(토큰·포트)는 생활기록부 도우미와 같은 곳에 저장되어, 한 번 연결하면 모든 앱이 같이 씁니다. */
(function () {
  'use strict';
  var NAMES = { gemini: 'Gemini API', claude_cli: 'Claude 구독', codex_cli: 'GPT/Codex 구독', agy_cli: 'Gemini 구독(Antigravity)' };
  var TK = 'haengbal-bridge-token', PT = 'haengbal-bridge-port', BAT = 'AI연결도우미_실행.bat';
  var cfg = { app: 'app' }, eng = 'gemini', ui = null, apiBoxes = [], listeners = [];
  var bridge = { alive: false, expired: false, running: false, providers: {} };
  var IMG_MSG = '이미지·PDF 첨부가 있는 요청은 구독 모델로 처리할 수 없습니다. AI 엔진을 Gemini API로 바꾸거나 첨부를 빼 주세요.';

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { } return null; }
  function mkErr(status, msg) { var e = new Error(msg); e.status = status; return e; }
  function cancelled() { return mkErr('cancel', '중지했습니다.'); }
  function brPort() { return ls(PT) || '3847'; }
  function brBase() { return 'http://127.0.0.1:' + brPort(); }
  function brToken() { return ls(TK) || ''; }
  function isInst(x) { return !!(bridge.providers[x] && bridge.providers[x].installed); }
  function tell(msg, isErr) { if (ui) { ui.stat.textContent = msg; ui.stat.className = 'aie-stat' + (isErr ? ' warn' : ''); } }

  var LNA_DENIED = '크롬이 이 사이트의 로컬 네트워크 접근을 막고 있습니다. 주소창 왼쪽 아이콘 → [사이트 설정]에서 ‘로컬 네트워크’ 관련 항목(로컬 네트워크 액세스)을 ‘허용’으로 바꾸고 새로고침한 뒤 [연결하기]를 눌러 주세요.';

  async function brFetch(path, opt, ms, outer) {
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, ms || 5000);
    var onAb = function () { ctrl.abort(); };
    if (outer) { if (outer.aborted) ctrl.abort(); else outer.addEventListener('abort', onAb); }
    try {
      var init = Object.assign({ cache: 'no-store', signal: ctrl.signal }, opt || {});
      init.headers = Object.assign({ 'X-Bridge-Token': brToken() }, (opt && opt.headers) || {});
      return await fetch(brBase() + path, init);
    } catch (e) {
      if (e && e.name === 'AbortError') { if (outer && outer.aborted) throw cancelled(); throw mkErr('timeout', '구독 모델의 응답이 너무 늦습니다.'); }
      throw mkErr('bridge-down', '구독 연결 도우미에 닿지 않습니다. 폴더의 ' + BAT + '을 실행한 뒤 AI 엔진 칸의 [연결하기]를 눌러 주세요.');
    } finally { clearTimeout(timer); if (outer) outer.removeEventListener('abort', onAb); }
  }
  /* 크롬은 https 사이트가 이 PC(127.0.0.1)에 요청하려면 ‘로컬 네트워크 접근’ 허용이 필요하다 */
  async function lnaState() {
    if (location.protocol !== 'https:') return '';
    try { return (await navigator.permissions.query({ name: 'local-network-access' })).state; } catch (e) { return ''; }
  }
  async function probe() {
    try { await fetch(brBase() + '/api/ping', { mode: 'no-cors', cache: 'no-store' }); }
    catch (e) { var ls2 = await lnaState(); return ls2 && ls2 !== 'granted' ? 'blocked' : 'down'; }
    try { var r = await fetch(brBase() + '/api/ping', { cache: 'no-store' }), d = await r.json(); return d && d.app === 'munhang-bridge' ? 'ok' : 'old'; } catch (e) { return 'old'; }
  }
  async function check() {
    if (eng === 'gemini') { render(); return; }
    try {
      var r = await brFetch('/api/status', {}, 4000), d = await r.json().catch(function () { return null; });
      if (r.status === 401) bridge = { alive: false, expired: true, running: true, providers: {} };
      else bridge = { alive: !!(d && d.ok && d.app === 'munhang-bridge'), expired: false, running: true, providers: (d && d.providers) || {} };
    } catch (e) { bridge = { alive: false, expired: false, running: false, providers: {}, lna: await lnaState() }; }
    render();
  }
  function render() {
    var cli = eng !== 'gemini';
    apiBoxes.forEach(function (el) { if (el) el.hidden = cli; });       // API 키·모델 칸은 Gemini API일 때만
    if (!ui) return;
    ui.box.hidden = !cli;
    if (!cli) return;
    var txt, cls = 'aie-stat', inst = isInst(eng);
    if (bridge.alive) {
      if (!inst) { txt = NAMES[eng] + ' 도구가 설치되어 있지 않습니다. [설치]를 눌러 주세요.'; cls += ' warn'; }
      else { txt = '연결됨 · ' + NAMES[eng] + ' 사용 가능(처음이면 [로그인])'; cls += ' ok'; }
    } else if (bridge.running) txt = '도우미는 켜져 있지만 이 창과 연결되지 않았습니다. [연결하기]를 눌러 주세요.';
    else if (bridge.lna === 'denied') txt = LNA_DENIED;
    else if (bridge.lna === 'prompt') txt = '연결 도우미(' + BAT + ')가 꺼져 있거나, 크롬의 로컬 네트워크 접근 허용이 필요합니다. 도우미를 켠 뒤 크롬이 묻는 창에서 [허용]을 누르고 [연결하기]를 눌러 주세요.';
    else txt = '연결 도우미가 꺼져 있습니다. 폴더의 ' + BAT + '을 실행한 뒤 [연결하기]를 눌러 주세요.';
    ui.stat.textContent = txt; ui.stat.className = cls;
    var canInstall = bridge.alive && !inst, canLogin = bridge.alive && inst;
    ui.install.disabled = !canInstall; ui.login.disabled = !canLogin;
    ui.install.classList.toggle('on', canInstall); ui.login.classList.toggle('on', canLogin);
    ui.login.title = canLogin ? '구독 계정에 로그인하는 창을 엽니다' : '먼저 [설치]를 끝내 주세요';
  }
  var instTimer = null;
  function watchInstall() {   // [설치] 뒤 설치가 끝났는지 몇 초마다 확인해 [로그인] 단계로 자동 전환
    clearInterval(instTimer); var n = 0;
    instTimer = setInterval(async function () {
      n++; await check();
      if (!bridge.alive || isInst(eng) || n > 45) { clearInterval(instTimer); if (bridge.alive && isInst(eng)) tell('설치가 확인되었습니다. 이제 [로그인]을 눌러 구독 계정에 로그인해 주세요.'); }
    }, 4000);
  }
  async function action(ep) {
    var inst = ep === '/api/install';
    try {
      var r = await brFetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: eng }) }, 8000), d = await r.json().catch(function () { return null; });
      if (r.status === 401) { bridge = { alive: false, expired: true, running: true, providers: {} }; render(); tell('연결이 만료되었습니다. ' + BAT + '을 다시 실행하고 [연결하기]를 눌러 주세요.', true); return; }
      tell((d && (d.message || d.error)) || '요청을 보냈습니다.', !(d && d.ok));
      if (inst && d && d.ok) watchInstall();
    } catch (e) { tell(e.message, true); }
  }
  async function pair() {
    if (await lnaState() === 'prompt') tell('크롬이 묻는 ‘로컬 네트워크 접근’ 창에서 [허용]을 눌러 주세요…');
    var st = await probe();
    if (st === 'blocked') { tell(LNA_DENIED, true); if (ui) ui.help.open = true; return; }
    if (st === 'down') { tell('연결 도우미가 켜져 있지 않습니다. 받은 압축을 푼 폴더의 ' + BAT + '을 먼저 더블클릭해 켠 다음 [연결하기]를 눌러 주세요. (Node.js가 설치되어 있어야 켜집니다)', true); if (ui) ui.help.open = true; return; }
    if (st === 'old') { tell('켜져 있는 연결 도우미가 구버전이라 이 사이트와 연결되지 않습니다. [연결 도우미 받기]로 받은 새 파일로 바꿔 다시 실행해 주세요.', true); if (ui) ui.help.open = true; return; }
    var w = window.open(brBase() + '/pair', 'haengbal-pair', 'width=480,height=320');
    if (!w) tell('팝업이 막혔습니다. 주소창 오른쪽의 팝업 허용을 누른 뒤 다시 눌러 주세요.', true);
  }
  window.addEventListener('message', function (ev) {
    var d = ev.data && ev.data.munhangBridge;
    if (!d || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(ev.origin) || typeof d.token !== 'string' || !/^[0-9a-f]{20,64}$/.test(d.token)) return;
    ls(TK, d.token); ls(PT, String(parseInt(d.port, 10) || 3847));
    tell('구독 연결 정보를 받았습니다.'); check();
  });

  function jsonLoose(t) {
    var s = String(t || '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi, '').trim();
    var a = s.search(/[\[{]/), b = Math.max(s.lastIndexOf(']'), s.lastIndexOf('}'));
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
    function ok(x) { try { JSON.parse(x); return true; } catch (e) { return false; } }
    if (ok(s)) return s;
    var s2 = s.replace(/,\s*([}\]])/g, '$1'); if (ok(s2)) return s2;
    var s3 = s2.replace(/[\u0000-\u001f]+/g, ' '); if (ok(s3)) return s3;
    return s;
  }
  /* 사용할 수 없는 상태면 안내 문구, 아니면 ''. (Gemini API는 키 확인을 각 앱이 하므로 여기서는 '') */
  function problem() {
    if (eng === 'gemini') return '';
    if (!bridge.alive) return '구독 연결 도우미에 연결되어 있지 않습니다. 폴더의 ' + BAT + '을 실행한 뒤 AI 엔진 칸의 [연결하기]를 눌러 주세요.';
    if (!isInst(eng)) return NAMES[eng] + ' 도구가 설치되어 있지 않습니다. AI 엔진 칸의 [설치]를 눌러 주세요.';
    return '';
  }
  /* o: {prompt, system, json, schema, signal, onProgress}  → 글(json이면 복구된 JSON 문자열) */
  async function call(o) {
    if (eng === 'gemini') throw new Error('Gemini API는 각 앱의 기존 호출을 사용합니다.');
    if (!bridge.alive) await check();
    var pr = problem(); if (pr) throw mkErr(bridge.expired ? 'bridge-exp' : 'bridge-down', pr);
    var outer = o.signal || null; if (outer && outer.aborted) throw cancelled();
    var json = !!o.json, system = o.system || '';
    if (json && o.schema) system += (system ? '\n\n' : '') + '[출력 형식]\n다음 JSON 스키마를 따르는 JSON만 출력하세요(코드펜스·설명 금지): ' + JSON.stringify(o.schema).replace(/"(ARRAY|OBJECT|STRING|NUMBER|INTEGER|BOOLEAN)"/g, function (m) { return m.toLowerCase(); });
    var t0 = Date.now(), name = NAMES[eng];
    var tick = setInterval(function () { var m = name + ' 응답 대기 ' + Math.round((Date.now() - t0) / 1000) + '초'; if (o.onProgress) o.onProgress(m); tell(m); }, 1000);
    try {
      var r = await brFetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: eng, system: system, format: json ? 'json' : 'text', contents: [{ role: 'user', parts: [{ text: String(o.prompt || '') }].concat((o.files || []).map(function (f) { return { inline_data: { mime_type: f.mime, data: f.data } }; })) }] }) }, 380000, outer);
      var d = await r.json().catch(function () { return null; });
      if (r.status === 401) { bridge = { alive: false, expired: true, running: true, providers: {} }; throw mkErr('bridge-exp', '연결이 만료되었습니다. ' + BAT + '을 다시 실행하고 AI 엔진 칸의 [연결하기]를 눌러 주세요.'); }
      if (!r.ok || !d || !d.ok) {
        var m = (d && d.error) || ('도우미 오류(HTTP ' + r.status + ')');
        if (/log ?in|auth|sign ?in|credential|로그인|인증/i.test(m)) throw mkErr('bridge-login', NAMES[eng] + ' 로그인이 필요합니다. AI 엔진 칸의 [로그인]을 눌러 로그인한 뒤 다시 시도해 주세요. (' + m.slice(0, 120) + ')');
        throw mkErr('bridge', m);
      }
      var text = String(d.text || '').trim();
      if (!text) throw mkErr('empty', name + '가 빈 답을 돌려주었습니다. 다시 시도해 주세요.');
      return json ? jsonLoose(text) : text;
    } finally { clearInterval(tick); render(); }
  }

  var CSS = '.aie{display:flex;flex-direction:column;gap:8px;align-items:flex-start;margin:0 0 12px}' +
    '.aie-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.aie-row select{width:auto;max-width:100%}' +
    '.aie-bridge{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center}.aie-bridge[hidden]{display:none}' +
    '.aie-b{cursor:pointer}.aie-b:disabled{opacity:.5;cursor:not-allowed}.aie-b.on{font-weight:700;outline:2px solid #2f6fed;outline-offset:1px}' +
    '.aie-stat{font-size:12px;opacity:.85}.aie-stat.ok{color:#1a7f4b;opacity:1}.aie-stat.warn{color:#c0392b;opacity:1}' +
    '.aie-help{flex-basis:100%;font-size:12px;opacity:.9}.aie-help summary{cursor:pointer}.aie-help ol{margin:4px 0 0;padding-left:20px;line-height:1.6}';
  var HTML = '<div class="aie-row"><label>AI 엔진 <select class="aie-sel" title="Gemini API는 아래 키를 쓰고, 구독 모델은 이 PC에서 ‘구독 연결 도우미’를 켜 두어야 합니다.">' +
    '<option value="gemini">Gemini API</option><option value="claude_cli">Claude 구독</option><option value="codex_cli">GPT/Codex 구독</option><option value="agy_cli">Gemini 구독(Antigravity)</option></select></label></div>' +
    '<div class="aie-bridge" hidden><button type="button" class="aie-b aie-pair">연결하기</button><button type="button" class="aie-b aie-login">로그인</button><button type="button" class="aie-b aie-install">설치</button>' +
    '<span class="aie-stat" role="status"></span>' +
    '<a class="aie-dl" href="bridge/ai-bridge.zip" download="AI연결도우미.zip">연결 도우미 받기</a>' +
    '<details class="aie-help"><summary>처음 설정 방법</summary><ol>' +
    '<li>[연결 도우미 받기]로 받은 압축 파일을 <b>풀어서</b> 원하는 폴더에 둡니다. 이 도우미 하나만 켜 두면 생활기록부 도우미·가정통신문·현장체험에서 모두 쓸 수 있습니다. (파일 3개)</li>' +
    '<li>이 PC에 <a href="https://nodejs.org" target="_blank" rel="noopener">Node.js</a>가 필요합니다. 없으면 실행할 때 자동으로 설치를 시도합니다(한 번만).</li>' +
    '<li><b>' + BAT + '</b>을 더블클릭합니다. 검은 창이 잠깐 떴다가 사라지면 도우미가 보이지 않게 켜진 것입니다(정상). 끄려면 <b>AI연결도우미_끄기.bat</b>을 실행하세요. 컴퓨터를 다시 켜면 꺼지므로 그때는 다시 실행해야 합니다.</li>' +
    '<li>[연결하기]를 누릅니다. 크롬이 ‘로컬 네트워크의 기기에 연결’을 물으면 <b>[허용]</b>을 누르세요(한 번만). 한 번 연결하면 생활기록부 도우미 등 다른 앱에서도 같이 쓰입니다.</li>' +
    '<li>처음이면 [설치]·[로그인]을 눌러 구독 계정에 로그인합니다.</li></ol>' +
    '<p>구독 모델은 입력 내용이 각 서비스로 전송되니 학생 이름·연락처 같은 개인정보는 넣지 마세요. 사진·PDF는 앱에 따라 Claude·GPT/Codex·Gemini 구독으로도 읽을 수 있습니다(연결 도우미를 최신 버전으로 쓸 때).</p></details></div>';

  function setEngine(v) {
    if (!NAMES[v]) v = 'gemini';
    eng = v; ls('aie-' + cfg.app, v);
    if (ui && ui.sel.value !== v) ui.sel.value = v;
    check();
    listeners.forEach(function (f) { try { f(v); } catch (e) { } });
  }
  window.AIEngine = {
    names: NAMES, IMG_MSG: IMG_MSG,
    init: function (o) {
      cfg = Object.assign(cfg, o || {});
      var v = ls('aie-' + cfg.app); eng = NAMES[v] ? v : 'gemini';
      if (!document.getElementById('aie-css')) { var st = document.createElement('style'); st.id = 'aie-css'; st.textContent = CSS; document.head.appendChild(st); }
      if (eng !== 'gemini') check();
    },
    /* container 맨 앞에 엔진 선택 UI를 넣는다. hideBoxes: Gemini API가 아닐 때 숨길 API 키·모델 요소들 */
    mount: function (container, hideBoxes) {
      var root = document.createElement('div'); root.className = 'aie'; root.innerHTML = HTML;
      var h = container.querySelector('h2');                 // 제목이 있으면 그 아래, 없으면 맨 앞
      if (h && h.parentNode === container) h.after(root); else container.insertBefore(root, container.firstChild);
      ui = { root: root, sel: root.querySelector('.aie-sel'), box: root.querySelector('.aie-bridge'), stat: root.querySelector('.aie-stat'),
        pair: root.querySelector('.aie-pair'), login: root.querySelector('.aie-login'), install: root.querySelector('.aie-install'), help: root.querySelector('.aie-help') };
      apiBoxes = hideBoxes || [];
      ui.sel.value = eng;
      ui.sel.addEventListener('change', function () { setEngine(ui.sel.value); });
      ui.pair.addEventListener('click', pair);
      ui.login.addEventListener('click', function () { action('/api/login'); });
      ui.install.addEventListener('click', function () { action('/api/install'); });
      render(); if (eng !== 'gemini') check();
    },
    engine: function () { return eng; },
    isCli: function () { return eng !== 'gemini'; },
    name: function () { return NAMES[eng]; },
    problem: problem,
    /* 이 구독 모델이 사진·PDF를 읽을 수 있는지(연결 도우미가 새 버전일 때만 알려 줌). mime 예: 'image/png', 'application/pdf' */
    canSee: function (mime) {
      if (eng === 'gemini') return true;
      var v = (bridge.providers[eng] && bridge.providers[eng].vision) || '';
      mime = String(mime || '').toLowerCase();
      if (mime === 'application/pdf') return v === 'image+pdf';
      return /^image\/(png|jpe?g|webp|gif)$/.test(mime) && (v === 'image' || v === 'image+pdf');
    },
    /* PDF 본문 글자를 뽑는다(글자가 들어 있는 PDF용). 반환: { text, pages, perPage } — 스캔본이면 perPage가 아주 작다 */
    pdfToText: function (b64) {
      return AIEngine._pdfDoc(b64).then(function (doc) {
        var out = [], p = Promise.resolve();
        function page(k) {
          return doc.getPage(k).then(function (pg) { return pg.getTextContent({ disableCombineTextItems: true }); }).then(function (tc) {
            var rows = [], y = null, row = null;
            tc.items.forEach(function (it) {
              if (!it.str) return;
              var yy = Math.round(it.transform[5]), h = Math.abs(it.transform[3]) || 10;
              if (y === null || Math.abs(yy - y) > h * 0.6) { row = []; rows.push(row); }
              y = yy; row.push({ s: it.str, x: it.transform[4] });
            });
            /* 글자마다 따로 오는 PDF는 띄어쓰기 글자가 없고 간격만 넓다 → 글자 간격의 중앙값보다 1.3배 넓으면 띄어쓰기로 본다 */
            var lines = rows.map(function (r) {
              var dxs = [];
              for (var i = 1; i < r.length; i++) if (r[i - 1].s.length === 1 && r[i].s.length === 1) dxs.push(r[i].x - r[i - 1].x);
              dxs.sort(function (a, b) { return a - b; });
              var med = dxs.length ? dxs[Math.floor(dxs.length / 2)] : 0, s = '';
              for (var j = 0; j < r.length; j++) {
                if (j && med > 0 && r[j - 1].s.length === 1 && r[j].s.length === 1 && r[j].x - r[j - 1].x > med * 1.3 && !/\s$/.test(s) && !/^\s/.test(r[j].s)) s += ' ';
                s += r[j].s;
              }
              return s;
            });
            out.push('[' + k + '쪽]\n' + lines.filter(function (l) { return l.trim(); }).join('\n').replace(/[ \t]+/g, ' ').trim());
          });
        }
        for (var k = 1; k <= doc.numPages; k++) (function (kk) { p = p.then(function () { return page(kk); }); })(k);
        return p.then(function () { var txt = out.join('\n\n'); return { text: txt, pages: doc.numPages, perPage: txt.replace(/\[\d+쪽\]|\s/g, '').length / doc.numPages }; });
      });
    },
    _pdfDoc: function (b64) {
      var V = '3.11.174', base = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/' + V + '/';
      function load() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        return new Promise(function (res, rej) {
          var s = document.createElement('script'); s.src = base + 'pdf.min.js';
          s.onload = function () { window.pdfjsLib ? res(window.pdfjsLib) : rej(new Error('pdf.js 로드 실패')); };
          s.onerror = function () { rej(new Error('PDF를 사진으로 바꾸는 도구(pdf.js)를 내려받지 못했습니다. 인터넷 연결을 확인해 주세요.')); };
          document.head.appendChild(s);
        });
      }
      return load().then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js';
        var bin = atob(b64), u8 = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return lib.getDocument({ data: u8 }).promise;
      });
    },
    /* PDF를 쪽마다 PNG 사진으로 바꾼다(PDF를 못 읽는 구독 모델용). 브라우저에서 처리하며 pdf.js를 처음 한 번 내려받는다. */
    pdfToImages: function (b64, opt) {
      opt = opt || {};
      return AIEngine._pdfDoc(b64).then(function (doc) {
        var max = opt.maxPages || 20, n = doc.numPages, out = [], p = Promise.resolve(), jpeg = opt.format === 'jpeg';
        if (n > max) throw new Error('PDF가 ' + n + '쪽입니다. 구독 모델로는 ' + max + '쪽까지만 보낼 수 있어요. 쪽을 나눠 올려 주세요.');
        function blank(cv) { // 거의 흰 면(뒷면 등)인지: 작게 줄여 어두운 점 비율을 본다
          var s = document.createElement('canvas'); s.width = 120; s.height = Math.max(1, Math.round(120 * cv.height / cv.width));
          var g = s.getContext('2d'); g.drawImage(cv, 0, 0, s.width, s.height);
          var d = g.getImageData(0, 0, s.width, s.height).data, dark = 0;
          for (var i = 0; i < d.length; i += 4) if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 170) dark++;
          return dark / (s.width * s.height) < 0.002;
        }
        function page(k) {
          return doc.getPage(k).then(function (pg) {
            var vp = pg.getViewport({ scale: opt.scale || 1.6 }), cv = document.createElement('canvas');
            cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
            var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
            return pg.render({ canvasContext: g, viewport: vp }).promise.then(function () {
              if (opt.skipBlank && blank(cv)) return;
              out.push(jpeg ? { mime: 'image/jpeg', data: cv.toDataURL('image/jpeg', opt.quality || 0.82).split(',')[1], page: k }
                            : { mime: 'image/png', data: cv.toDataURL('image/png').split(',')[1], page: k });
            });
          });
        }
        for (var k = 1; k <= n; k++) (function (kk) { p = p.then(function () { return page(kk); }); })(k);
        return p.then(function () { return out; });
      });
    },
    ready: function () { return eng !== 'gemini' && !problem(); },
    call: call,
    check: check,
    onChange: function (f) { listeners.push(f); }
  };
})();
