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
