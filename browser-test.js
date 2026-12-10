/*
 * ブラウザで実際に動かして確かめるテスト。
 *
 *   npm i -D playwright && npm run test:ui
 *
 * 画面まわりの不具合は node のテストでは捕まらない。ここでは本物の
 * ブラウザを立ち上げ、指の操作をそのまま再現して確かめる。
 *
 * ★ アプリを作ったら「ここにアプリごとの確認を足す」に書き足すこと。
 *   直した不具合には、かならず見張り役をここに置く。
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');

const PORT = Number(process.env.PORT || 8123);
const URL = `http://localhost:${PORT}/`;
const ROOT = __dirname;
const CHROMIUM = process.env.CHROMIUM_PATH;   // 手元の Chromium を使いたいとき

let passed = 0;
let failed = 0;

function ok(condition, message) {
  if (condition) {
    passed++;
    console.log('  \x1b[32m✓\x1b[0m ' + message);
  } else {
    failed++;
    console.log('  \x1b[31m✗ FAIL\x1b[0m ' + message);
  }
}

function skip(message) {
  console.log('  \x1b[90m- とばした: ' + message + '\x1b[0m');
}

function section(name) {
  console.log('\n' + name);
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      http.get(URL, (res) => { res.resume(); resolve(); })
        .on('error', () => {
          if (Date.now() - started > 10000) reject(new Error('サーバーが起動しない'));
          else setTimeout(tick, 100);
        });
    };
    tick();
  });
}

/**
 * 何かした直後に、その要素が本来の場所からどれだけずれるかを
 * 1 フレームずつ測る。「置いた瞬間に一瞬とぶ」たぐいの不具合はこれで見つかる。
 *
 * @returns {Promise<number>} 最大のずれ (px)
 */
function measureJump(page, selector, act) {
  return page.evaluate(async ({ sel, code }) => {
    const before = document.querySelector(sel).getBoundingClientRect();
    // eslint-disable-next-line no-new-func
    new Function(code)();
    let worst = 0;
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const el = document.querySelector(sel);
      if (!el) { worst = Infinity; break; }
      const now = el.getBoundingClientRect();
      worst = Math.max(worst, Math.abs(now.left - before.left), Math.abs(now.top - before.top));
    }
    return Math.round(worst);
  }, { sel: selector, code: act });
}

async function run() {
  let chromium;
  let devices;
  try {
    ({ chromium, devices } = require('playwright'));
  } catch (e) {
    console.error('playwright が必要です:  npm i -D playwright');
    process.exit(1);
  }

  const server = spawn(process.execPath, [path.join(ROOT, 'serve.js'), String(PORT)], {
    stdio: 'ignore'
  });
  await waitForServer();

  const browser = await chromium.launch(CHROMIUM ? { executablePath: CHROMIUM } : {});
  const errors = [];

  try {
    // ------------------------------------------------ スマホで開く
    section('スマホで開く');
    const context = await browser.newContext({ ...devices['iPhone 13'] });
    const phone = await context.newPage();
    phone.on('pageerror', (e) => errors.push('スマホ: ' + e.message));
    phone.on('console', (m) => { if (m.type() === 'error') errors.push('スマホ: ' + m.text()); });
    await phone.goto(URL, { waitUntil: 'load' });
    ok(true, 'ページが開く');

    const fit = await phone.evaluate(() => ({
      wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      title: document.title.trim(),
      painted: document.body.innerText.trim().length + document.querySelectorAll('canvas, svg, img').length
    }));
    ok(fit.wide <= 1, 'スマホ幅で横スクロールが出ない');
    ok(fit.title.length > 0, `ページの名前 (title) がある (${fit.title})`);
    ok(fit.painted > 0, '画面に何か出ている (真っ白ではない)');

    // ホーム画面から開いたとき、時計や電池の帯の下まで描く指定がそろっている
    // (無いと、画面のいちばん上が theme-color の板になる。帯そのものは実機でしか見られない)
    const bar = await phone.evaluate(() => {
      const meta = (n) => (document.querySelector(`meta[name="${n}"]`) || {}).content || '';
      return {
        capable: meta('apple-mobile-web-app-capable'),
        style: meta('apple-mobile-web-app-status-bar-style'),
        cover: /viewport-fit=cover/.test(meta('viewport')),
        theme: meta('theme-color')
      };
    });
    ok(bar.capable === 'yes' && bar.style === 'black-translucent' && bar.cover,
      `ホーム画面から開くと帯の下まで描く指定がある (${JSON.stringify(bar)})`);
    ok(/^#[0-9a-f]{6}$/i.test(bar.theme), `帯の色 (theme-color) が決めてある (${bar.theme})`);

    // ------------------------------------------------ ここにアプリごとの確認を足す
    section('えのぐまぜまぜ (iPhone 16 Plus の幅 430pt)');
    {
      const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push('430pt: ' + e.message));
      await p.goto(URL, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 8000 });
      // 安全域 (上 59・下 34) を入れても、ボードと下の道具が画面に収まる
      const fit = await p.evaluate(() => { document.body.style.paddingTop = '59px'; document.body.style.paddingBottom = '34px';
        const r = (q) => document.querySelector(q).getBoundingClientRect(), nav = r('#navF'), st = r('#stage');
        const o = { nav: Math.round(nav.bottom), stage: Math.round(st.height), w: Math.round(st.width), top: Math.round(r('header').top) };
        document.body.style.paddingTop = ''; document.body.style.paddingBottom = ''; return o; });
      ok(fit.nav <= 932 - 34 && fit.stage > 300 && fit.top >= 59, `安全域を入れても 下の道具まで 収まる (道具の下 ${fit.nav}・ボード ${fit.w}x${fit.stage})`);
      await p.waitForTimeout(400);
      // 指で なぞると まざりぐあい が あがる
      const st = await p.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      const m0 = await p.evaluate(() => window.__app.mix());
      await p.mouse.move(st.x + st.w * .3, st.y + st.h * .35); await p.mouse.down();
      for (let k = 0; k < 6; k++) for (let i = 0; i <= 20; i++) { const a = i / 20 * Math.PI * 2; await p.mouse.move(st.x + st.w * (.5 + .25 * Math.cos(a)), st.y + st.h * (.5 + .22 * Math.sin(a))); }
      await p.mouse.up(); await p.waitForTimeout(700);
      const m1 = await p.evaluate(() => window.__app.mix());
      ok(m1 > m0, `ゆびで なぞると まざりぐあい が あがる (${m0}% → ${m1}%)`);
      // おだい: えらぶと 目あての いろが 出て、「できた!」で 点数が 出る
      await p.locator('#mOdai').tap(); await p.waitForTimeout(600);
      const o0 = await p.evaluate(() => ({ odai: document.body.classList.contains('odai'), name: document.getElementById('tgName').textContent, done: getComputedStyle(document.getElementById('bDone')).display !== 'none' }));
      ok(o0.odai && o0.name.length > 0 && o0.done, `「おだい」で 目あての いろ (${o0.name}) と「できた!」が 出る`);
      // 何も のせずに「できた!」を押すと、のせてと 言われる
      await p.locator('#bDone').tap(); await p.waitForTimeout(300);
      ok(await p.evaluate(() => /のせて/.test(document.getElementById('toast').textContent) && !document.getElementById('result').classList.contains('open')), '何も のせずに「できた!」を 押すと「えのぐを のせてね」');
      await p.locator('.tube').first().tap(); await p.waitForTimeout(400);
      await p.locator('#bDone').tap(); await p.waitForTimeout(600);
      const o1 = await p.evaluate(() => ({ open: document.getElementById('result').classList.contains('open'), score: document.getElementById('rScore').textContent }));
      ok(o1.open && o1.score.length > 0, `「できた!」で 結果が 出る (${o1.score})`);
      await p.locator('#rNext').tap(); await p.waitForTimeout(400);
      ok(await p.evaluate(() => !document.getElementById('result').classList.contains('open')), '「つぎのおだい」で 結果が とじる');
      // 開き直すと えらんだ あそびかた を おぼえている
      await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(800);
      ok(await p.evaluate(() => window.__app.S().mode === 'odai' && document.body.classList.contains('odai')), '開き直しても「おだい」のまま');
      await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 8000 }); await p.waitForTimeout(300);

      // ---- おだい帳: 17 だい ならび、さっきの 点数が のっている。押すと その おだいが はじまる
      await p.locator('#bBook').tap(); await p.waitForTimeout(300);
      const bk = await p.evaluate(() => ({ open: document.getElementById('book').classList.contains('open'), n: document.querySelectorAll('.bk').length,
        done: [...document.querySelectorAll('.bk small')].filter((e) => e.textContent !== 'まだ').length }));
      ok(bk.open && bk.n === 17 && bk.done >= 1, `おだい帳に 17 だい ならび、あそんだ おだいの 点数が のる (${JSON.stringify(bk)})`);
      await p.locator('.bk').nth(4).tap(); await p.waitForTimeout(300);
      ok(await p.evaluate(() => !document.getElementById('book').classList.contains('open') && document.getElementById('tgName').textContent === window.__app.ODAI[4][0]),
        'おだい帳で えらぶと その おだいが はじまる');

      // ---- むずかしさ: 絵の具の数が かわり、どの段でも 答えの 絵の具は ぜんぶ 入っている (解ける)
      const lvOk = await p.evaluate(() => { const a = window.__app, S = a.S(), keep = S.lv, bad = [], n = {};
        for (const lv of ['e', 'n', 'h']) { S.lv = lv; for (let k = 0; k < a.ODAI.length; k++) for (let t = 0; t < 5; t++) { a.startOdai(k);
          const tb = a.OD().tubes; n[lv] = tb.length; if (!a.ODAI[k][1].every(([i]) => tb.includes(i)) || new Set(tb).size !== tb.length) bad.push(lv + k); } }
        S.lv = keep; a.startOdai(4); return { bad, n }; });
      ok(lvOk.bad.length === 0 && lvOk.n.e === 4 && lvOk.n.n === 6 && lvOk.n.h === 8,
        `やさしい 4本・ふつう 6本・むずかしい 8本で、どの おだいも 答えの 絵の具が そろう (17 だい x 5 回 x 3 段。${JSON.stringify(lvOk)})`);
      await p.locator('#bBook').tap(); await p.waitForTimeout(200);
      await p.locator('#lvSeg [data-lv="h"]').tap(); await p.waitForTimeout(200); await p.locator('#bBookClose').tap(); await p.waitForTimeout(200);
      await p.locator('.tube').first().tap(); await p.waitForTimeout(700);
      const hd = await p.evaluate(() => ({ tubes: document.querySelectorAll('.tube').length, close: document.getElementById('closeP').textContent, lab: document.getElementById('tgSmall').textContent }));
      ok(hd.tubes === 8 && hd.close === '?' && /むずかしい/.test(hd.lab), `むずかしい は 8 本で、ちかさは できた まで ひみつ (${JSON.stringify(hd)})`);
      await p.locator('#bDone').tap(); await p.waitForTimeout(500);
      const hb = await p.evaluate(() => { const a = window.__app, n = a.ODAI[4][0]; return { h: a.S().best[n + '@h'], extra: document.getElementById('rExtra').textContent }; });
      ok(hb.h != null && /むずかしい/.test(hb.extra), `むずかしい の 点数は 段ごとに のこる (${JSON.stringify(hb)})`);
      await p.locator('#rRetry').tap(); await p.waitForTimeout(300);
      await p.evaluate(() => { window.__app.S().lv = 'n'; });

      // ---- 今日の一色: 日付で きまった 色。開き直しても 同じ 色・同じ 絵の具の ならび
      await p.locator('#mDaily').tap(); await p.waitForTimeout(600);
      const d0 = await p.evaluate(() => { const a = window.__app, od = a.OD(); return { mode: a.S().mode, t: od.target, want: a.recipeHex(a.dailyRecipe(a.dayKey())), tubes: od.tubes.join(),
        book: getComputedStyle(document.getElementById('bBook')).display, name: getComputedStyle(document.getElementById('name')).display }; });
      ok(d0.mode === 'daily' && d0.t === d0.want && d0.book === 'none', `「きょうの いろ」で 日付の 色が おだいに なる (${d0.t})`);
      ok(d0.name === 'none', `じゆうモードの 色の名前は、おだい・きょうのいろ では 出さない (${d0.name})`);
      await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__app && window.__app.ready()); await p.waitForTimeout(500);
      const d1 = await p.evaluate(() => ({ mode: window.__app.S().mode, t: window.__app.OD().target, tubes: window.__app.OD().tubes.join() }));
      ok(d1.mode === 'daily' && d1.t === d0.t && d1.tubes === d0.tubes, '開き直しても 今日の色と 絵の具の ならびは 同じ');
      const yr = await p.evaluate(() => { const a = window.__app, d = new Date(2026, 0, 1), bad = [], seen = new Set(); let need = 0;
        for (let i = 0; i < 365; i++) { const k = a.dayKey(d), rec = a.dailyRecipe(k), h = a.recipeHex(rec), L = a.lab(h)[0];
          if (rec === a.ODAI[0][1] || L < 28 || L > 88 || a.PIG.some((q) => a.closeness(h, q[2]) >= 80)) bad.push(k); seen.add(h); need = Math.max(need, rec.reduce((s, r) => s + r[1], 0)); d.setDate(d.getDate() + 1); }
        return { bad: bad.length, kinds: seen.size, need }; });
      ok(yr.bad === 0 && yr.kinds >= 300 && yr.need <= 16, `1 年ぶんの 今日の色が どれも 作れて (16 てき以内)、明るすぎ・暗すぎ・絵の具そのまま が 無い (${JSON.stringify(yr)})`);
      await p.locator('.tube').first().tap(); await p.waitForTimeout(400);
      await p.locator('#bDone').tap(); await p.waitForTimeout(500);
      const dr = await p.evaluate(() => ({ rec: window.__app.S().daily[window.__app.dayKey()], extra: document.getElementById('rExtra').textContent, next: document.getElementById('rNext').textContent }));
      ok(dr.rec && dr.rec.drops === 1 && /1てき/.test(dr.extra) && /おだい/.test(dr.next), `今日の色は 点数と てき数が きろく される (${JSON.stringify(dr.rec)})`);
      await p.locator('#rNext').tap(); await p.waitForTimeout(500);
      ok(await p.evaluate(() => window.__app.S().mode === 'odai'), '今日の色の あと「おだいで あそぶ」で おだいへ');

      // ---- パレット: じゆうモードで できた色を 名前つきで のこし、色えらびで つかえる・けせる
      await p.locator('#mFree').tap(); await p.waitForTimeout(600);
      ok(await p.evaluate(() => getComputedStyle(document.getElementById('bSave')).display === 'none'), 'まだ 色を 見ていない ときは「パレットに いれる」を 出さない');
      await p.locator('#res').tap(); await p.waitForTimeout(300);
      p.once('dialog', (d) => d.accept('ゆうやけ'));
      await p.locator('#bSave').tap(); await p.waitForTimeout(300);
      const pal = await p.evaluate(() => ({ pal: window.__app.S().palette, h: window.__app.total() }));
      ok(pal.pal.length === 1 && pal.pal[0].n === 'ゆうやけ' && pal.pal[0].h === pal.h, `できた色を 名前つきで パレットに のこす (${JSON.stringify(pal.pal)})`);
      await p.locator('.slot[data-i="1"]').tap(); await p.waitForTimeout(300);
      await p.locator('.pg.mine').first().tap(); await p.waitForTimeout(400);
      ok(await p.evaluate(() => { const s = window.__app.S(); return s.slots[1][0] === 'ゆうやけ' && s.slots[1][2] === s.palette[0].h; }), 'のこした色を 絵の具として えらべる');
      await p.locator('.slot[data-i="1"]').tap(); await p.waitForTimeout(300);
      await p.locator('.del').first().tap(); await p.waitForTimeout(300);
      ok(await p.evaluate(() => window.__app.S().palette.length === 0 && !document.querySelector('.pg.mine')), 'のこした色は × で けせる');
      await p.locator('#bClose').tap();

      // ---- 前の版の きろく (新しい欄が 無い) で 開いても こわれない
      await p.evaluate(() => localStorage.setItem('enogu-maze2', JSON.stringify({ mode: 'odai', n: 3, shape: 'maru', sound: true, odai: 1, best: { みどり: 91 } })));
      await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.__app && window.__app.ready()); await p.waitForTimeout(400);
      await p.locator('#bBook').tap(); await p.waitForTimeout(300);
      const old = await p.evaluate(() => { const s = window.__app.S(); return { lv: s.lv, pal: Array.isArray(s.palette), daily: typeof s.daily, mid: document.querySelectorAll('.bk small')[1].textContent }; });
      ok(old.lv === 'n' && old.pal && old.daily === 'object' && old.mid === '91%', `前の版の きろくで 開いても、新しい欄が 足され、点数が のこる (${JSON.stringify(old)})`);
      await p.locator('#bBookClose').tap();
      // 広告と見なされる名前を class / id に使わない (ちいさなゆうしゃ で 十字キーの下が消えた)
      const bad = await p.evaluate(() => { const re = /^(ad|ads|adv|advert|advertisement|banner|sponsor|promo|popup)$/i, hit = [];
        document.querySelectorAll('*').forEach((e) => [...e.classList, e.id].forEach((n) => { if (n && re.test(n)) hit.push(n); })); return hit; });
      ok(bad.length === 0, `広告と見なされる名前を使っていない (${JSON.stringify(bad)})`);
      await p.screenshot({ path: path.join(require('node:os').tmpdir(), 'enogu-430.png') }).catch(() => {});
      await ctx.close();
    }

    // ------------------------------------------------ 明るい画面・暗い画面
    section('明るい画面と暗い画面');
    for (const scheme of ['light', 'dark']) {
      const themed = await browser.newContext({ ...devices['iPhone 13'], colorScheme: scheme });
      const page = await themed.newPage();
      page.on('pageerror', (e) => errors.push(scheme + ': ' + e.message));
      await page.goto(URL, { waitUntil: 'load' });
      const colors = await page.evaluate(() => ({
        bg: getComputedStyle(document.body).backgroundColor,
        fg: getComputedStyle(document.body).color
      }));
      ok(colors.bg !== colors.fg, `${scheme}: 文字と背景の色が違う (${colors.bg} / ${colors.fg})`);
      await themed.close();
    }

    // ------------------------------------------------ アイコン (用意していれば)
    section('アイコン');
    const desk = await browser.newPage();
    await desk.goto(URL);
    const apple = await desk.evaluate(() =>
      document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'));
    // 対象は iPhone のホーム画面から開く使い方なので、無ければとばさずに落とす
    // (とばしにしていたら、れんだメーターでアイコンが無いまま公開した。CLAUDE.md の落とし穴)
    ok(!!apple, 'ホーム画面用のアイコン (apple-touch-icon) の指定がある');
    if (apple) {
      // iOS は SVG のアイコンを使えない
      ok(apple.endsWith('.png'), `ホーム画面用アイコンが PNG (${apple})`);
      const res = await desk.request.get(URL + apple.replace('./', ''));
      ok(res.ok(), `${apple} が配信される`);
    }

    // ------------------------------------------------ 更新とオフライン (sw.js があれば)
    section('更新とオフライン');
    if (!fs.existsSync(path.join(ROOT, 'sw.js'))) {
      skip('サービスワーカーはまだ無い (オフライン対応するときに用意する)');
    } else {
      const swCtx = await browser.newContext();
      const swPage = await swCtx.newPage();
      await swPage.goto(URL, { waitUntil: 'load' });
      ok(await swPage.evaluate(() => navigator.serviceWorker.ready.then((r) => !!r.active).catch(() => false)),
        'サービスワーカーが動く');
      await swPage.waitForTimeout(800);

      // 直したものが 1 回のリロードで出るか (キャッシュ優先だと古い画面が出る)
      const indexPath = path.join(ROOT, 'index.html');
      const original = fs.readFileSync(indexPath, 'utf8');
      // 画面を JS で描くアプリもあるので、<h1> ではなく <title> を書き換えて見る
      const marker = original.match(/<title[^>]*>([^<]*)<\/title>/);
      fs.writeFileSync(indexPath, original.replace(marker[0], '<title>こうしんかくにん</title>'));
      await swPage.reload();
      await swPage.waitForTimeout(400);
      const title = await swPage.title();
      fs.writeFileSync(indexPath, original);
      ok(title.trim() === 'こうしんかくにん', `直したものが 1 回のリロードで出る (${title.trim()})`);

      await swPage.reload();
      await swPage.waitForTimeout(500);
      await swCtx.setOffline(true);
      await swPage.reload().catch(() => {});
      await swPage.waitForTimeout(400);
      // 画面が絵だけで字が無いアプリもあるので、字の量ではなくページの名前で見る (はんにんダンスで踏んだ)
      ok(await swPage.evaluate(() => document.title.length > 0 && document.body.children.length > 0).catch(() => false),
        'ネットにつながらなくても開ける');
      await swCtx.setOffline(false);
    }

    section('エラー');
    ok(errors.length === 0, errors.length ? '画面のエラー: ' + errors.join(' / ') : 'JS エラーなし');
  } finally {
    await browser.close();
    server.kill();
  }

  console.log(`\n${passed} 件合格 / ${failed} 件失敗`);
  process.exit(failed ? 1 : 0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
