import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const base = process.argv[2] ?? 'http://127.0.0.1:3461'
const target = process.argv[3] ?? '.data/browser-trial'
const mode = process.argv[4]
const deadline = Date.now() + 105_000
await mkdir(target, { recursive: true })
const port = Number(process.env.EDULENS_CHROME_DEBUG_PORT || 9462)
const chrome = spawn(process.env.EDULENS_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=' + port, '--user-data-dir=' + resolve('.data/chrome-' + Date.now()), 'about:blank'
], { windowsHide: true, stdio: 'ignore' })
const result = { checks: [], screenshots: [], errors: [] }
let ws
try {
  let tab
  for (let i = 0; !tab && i < 40; i++) {
    try { tab = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(t => t.type === 'page') } catch {}
    if (!tab) await sleep(250)
  }
  assert(tab, 'Chrome DevTools unavailable')
  ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((yes, no) => { ws.addEventListener('open', yes, { once: true }); ws.addEventListener('error', no, { once: true }) })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', e => {
    const message = JSON.parse(e.data)
    if (message.method === 'Runtime.exceptionThrown') result.errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    const slot = pending.get(message.id)
    if (slot) { pending.delete(message.id); message.error ? slot.reject(new Error(message.error.message)) : slot.resolve(message.result) }
  })
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => { pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
  }
  async function run(expression) {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  async function wait(expression, ms = 10000) {
    const stop = Math.min(deadline, Date.now() + ms)
    while (Date.now() < stop) {
      try { if (await run(expression)) return } catch {}
      await sleep(140)
    }
    throw new Error('Timed out waiting for ' + expression)
  }
  const select = (id, value) => run(`(() => { const e = document.querySelector(${JSON.stringify(id)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`)
  const click = (selector) => run(`document.querySelector(${JSON.stringify(selector)}).click()`)
  const scroll = (selector, align = 'start') => run(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: '${align}' })`)
  const nav = async (path, selector) => {
    await cdp('Page.navigate', { url: base + path })
    await wait(`location.pathname === ${JSON.stringify(path.split('?')[0])} && document.readyState === 'complete' && !!document.querySelector(${JSON.stringify(selector)})`)
    await sleep(360)
  }
  const viewport = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  const shot = async name => {
    await sleep(180)
    const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 92, fromSurface: true })
    await writeFile(target + '/' + name + '.jpg', Buffer.from(r.data, 'base64'))
    result.screenshots.push(name)
  }
  const locale = async lang => { await cdp('Network.setCookie', { url: base, name: 'lang', value: lang }) }
  const login = async (role, password) => {
    const response = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: role + '@edulens.demo', password })
    })
    assert.equal(response.status, 200)
    const raw = response.headers.getSetCookie()[0].match(/^edulens_session=([^;]+)/)[1]
    await cdp('Network.setCookie', { url: base, name: 'edulens_session', value: raw, httpOnly: true })
  }
  async function check(name, fn) {
    try { const detail = await fn(); result.checks.push({ name, ok: true, detail }) }
    catch (e) { result.checks.push({ name, ok: false, error: e.message }); process.exitCode = 1 }
  }
  await cdp('Page.enable')
  await cdp('Network.enable')
  await cdp('Runtime.enable')
  await viewport(1920, 1080)
  await locale('ru')
  await nav('/', 'main h1')
  if (mode === 'screens') await shot('01-home')
  await nav('/demo', 'main article')
  if (mode === 'screens') await shot('02-demo-75-vs-75')
  await viewport(1366, 768)
  await check('demo 1366x768, conclusions and priorities above the fold', async () => {
    const info = await run(`({
      verdict: document.querySelector('main p.text-brand').getBoundingClientRect().bottom,
      priorities: [...document.querySelectorAll('main article .border-l-4')].map(e => ({ y: e.getBoundingClientRect().bottom, text: e.innerText })),
      averages: [...document.querySelectorAll('main article .text-4xl')].map(e => e.innerText),
      noData: document.querySelectorAll('main .lv-nodata').length
    })`)
    assert(info.verdict <= 768, JSON.stringify(info))
    assert.deepEqual(info.averages, ['75%', '75%'])
    assert(info.priorities[0].text.includes('35%') && info.priorities[1].text.includes('45%'))
    assert(info.noData >= 2)
    return info
  })
  await login('teacher', 'Teacher2026!')
  await viewport(1920, 1080)
  await nav('/teacher', '#hm')
  if (mode === 'screens') {
    await shot('03-class-analytics')
    await scroll('#hm')
    await shot('04-heatmap')
    await click('main .cell')
    await wait("document.querySelector('[role=dialog] tbody tr')")
    await shot('05-cell-detail')
  }
  await viewport(390, 844)
  function fit() {
    return run(`({ page: document.documentElement.scrollWidth, viewport: innerWidth,
      overflowing: [...document.querySelectorAll('main section, main article, main .card')].filter(e => e.getBoundingClientRect().right > innerWidth).map(e => e.id || e.className) })`)
  }
  for (const [page, sel] of [['/teacher', '#hm'], ['/demo', 'main article'], ['/teacher/import', '#m-st'], ['/teacher/students/1', 'main h1'], ['/teacher/assistant', '#q']]) {
    await check(page + ' fits 390px', async () => {
      await nav(page, sel)
      const bounds = await fit()
      assert(bounds.page <= 390, JSON.stringify(bounds))
      if (page === '/teacher') {
        const width = await run("document.querySelector('#rank + ol li .rounded-full').getBoundingClientRect().width")
        assert(width >= 100, 'Ranking bar width ' + width)
      }
      return bounds
    })
  }
  await viewport(1920, 1080)
  await nav('/teacher/import', '#m-top')
  await check('manual subject change clears topic', async () => {
    assert(await run("document.querySelector('#m-top').value"))
    await select('#m-sub', 'Физика')
    await wait("document.querySelector('#m-top').value === ''")
  })
  if (mode === 'screens') {
    const downloaded = await fetch(base + '/api/import/template?format=xlsx', { headers: { cookie: 'edulens_session=' + (await cdp('Network.getCookies', { urls: [base] })).cookies.find(c => c.name === 'edulens_session').value } })
    const buffer = Buffer.from(await downloaded.arrayBuffer()).toString('base64')
    await run(`(() => { const el = document.querySelector('#file'); const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob('${buffer}'), x => x.charCodeAt(0))], 'edulens_template.xlsx'));
      el.files = dt.files; el.dispatchEvent(new Event('change', { bubbles: true })); })()`)
    await click('#file + button')
    await wait("document.querySelector('#pv')")
    await shot('10-import-xlsx')
  }
  await nav('/teacher/students/1', '#an')
  await check('late analyst response discarded after changing subject', async () => {
    await run(`(() => { const original = window.fetch; window.qaPending = false;
      window.fetch = (url, opts) => String(url).includes('/api/ai/analyze')
        ? new Promise(resolve => { window.qaPending = true; setTimeout(() => resolve(Response.json({
          mode: 'rules', observations: ['QA STALE OBSERVATION'], hypotheses: [],
          aiStatus: { enabled: false, provider: null, state: 'unconfigured' }
        })), 850) }) : original(url, opts); })()`)
    await click('#an + button')
    await wait('window.qaPending')
    await click('main [role=tablist] button:nth-child(2)')
    await sleep(1100)
    assert.equal(await run("document.body.innerText.includes('QA STALE OBSERVATION')"), false)
  })
  if (mode === 'screens') {
    await nav('/teacher/students/1', '#an')
    await shot('06-student-profile')
    await click('#an + button')
    await wait("document.querySelector('#an').parentElement.nextElementSibling?.innerText.toLowerCase().includes('openai')", 25000)
    await scroll('#an', 'center')
    await shot('07-ai-analyst')
    await wait("document.querySelector('#recs') && /openai/i.test(document.querySelector('#recs').closest('section').innerText)")
    await run(`([...document.querySelectorAll('#recs + * ~ article, #recs ~ article, section:has(#recs) article')]
      .find(e => /openai/i.test(e.innerText) && e.innerText.includes('«Проценты»')) ??
      document.querySelector('section:has(#recs) article'))?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80)`)
    await shot('08-openai-recommendation')
    await nav('/teacher/assistant', '#q')
    await run(`(() => { const e = document.querySelector('#q'); e.value = 'На что обратить внимание в классе?'; e.dispatchEvent(new Event('input', { bubbles: true })); })()`)
    await click('form button')
    await wait("document.querySelector('[aria-live=polite] .chip')?.innerText.includes('OpenAI')", 20000)
    await shot('09-ai-assistant')
    await locale('kk')
    await nav('/teacher', '#hm')
    await shot('11-kazakh')
    await locale('ru')
    await login('manager', 'Manager2026!')
    await nav('/manager', 'main h1')
    await check('same dates share an X coordinate on the institution chart', async () => {
      const points = await run(`[...document.querySelectorAll('main svg circle[cy]')].map(e => [
        e.querySelector('title')?.textContent.slice(0, 10), e.getAttribute('cx')
      ])`)
      const dates = new Map()
      for (const [date, x] of points) {
        assert(date)
        if (dates.has(date)) assert.equal(x, dates.get(date))
        dates.set(date, x)
      }
      assert(points.length > dates.size && dates.size > 1)
    })
    await shot('12-institution-overview')
  }
} catch (error) {
  result.fatal = error.message
  process.exitCode = 1
} finally {
  ws?.close()
  chrome.kill()
  await writeFile(target + '/checks.json', JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result, null, 2))
}
