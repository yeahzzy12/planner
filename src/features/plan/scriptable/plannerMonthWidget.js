// 플래너 달력 — Scriptable 위젯 (한 달 보기, 할일만)
// 앱의 알림 화면에서 "Scriptable 스크립트 복사"로 받은 그대로 붙여 넣으면 된다.
// 홈 화면에 Scriptable 위젯을 "큰" 크기로 추가하고, 위젯 편집 → Script 에서 이 스크립트를 고른다.

const FEED_URL = '__FEED_URL__'
const APP_URL = '__APP_URL__'

const MAX_TITLE_LEN = 40
const fm = FileManager.local()
const cachePath = fm.joinPath(fm.documentsDirectory(), 'planner-month-cache.json')

// ---------- 데이터 ----------
async function loadData() {
  try {
    const req = new Request(FEED_URL)
    req.timeoutInterval = 15
    const data = await req.loadJSON()
    if (!data || !Array.isArray(data.items)) throw new Error('bad data')
    fm.writeString(cachePath, JSON.stringify(data))
    return { data, stale: false }
  } catch {
    if (fm.fileExists(cachePath)) return { data: JSON.parse(fm.readString(cachePath)), stale: true }
    return { data: null, stale: true }
  }
}

// ---------- 날짜 ----------
const pad = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

// ---------- 위젯 크기 (포인트) ----------
function widgetSize(family) {
  const w = Device.screenSize().width
  const table = {
    430: [364, 170, 382],
    428: [364, 170, 382],
    414: [360, 169, 379],
    402: [338, 158, 354],
    393: [338, 158, 354],
    390: [338, 158, 354],
    375: [329, 155, 345],
    360: [329, 155, 345],
  }
  const row = table[w] || (w > 400 ? table[430] : table[375])
  return new Size(row[0], family === 'medium' ? row[1] : row[2])
}

// ---------- 그리기 도우미 ----------
function hexColor(hex, alpha = 1) {
  return new Color(hex, alpha)
}
function isLight(hex) {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.299 * r + 0.587 * g + 0.114 * b > 160
}
/** 대략적인 글자 폭으로 칸에 맞게 자른다 (한글은 글자 크기만큼, 영문·숫자는 그 0.6배) */
function fitText(text, width, size) {
  let w = 0
  let out = ''
  for (const ch of text.slice(0, MAX_TITLE_LEN)) {
    const cw = /[ᄀ-ᇿ㄰-㆏가-힯一-鿿]/.test(ch) ? size * 0.86 : size * 0.56
    if (w + cw > width) break
    w += cw
    out += ch
  }
  return out
}
function text(ctx, str, rect, font, color, align = 'left') {
  ctx.setFont(font)
  ctx.setTextColor(color)
  if (align === 'center') ctx.setTextAlignedCenter()
  else if (align === 'right') ctx.setTextAlignedRight()
  else ctx.setTextAlignedLeft()
  ctx.drawTextInRect(str, rect)
}
function roundRect(ctx, rect, radius, color) {
  const p = new Path()
  p.addRoundedRect(rect, radius, radius)
  ctx.addPath(p)
  ctx.setFillColor(color)
  ctx.fillPath()
}

// ---------- 달력 ----------
function draw(data, stale, size) {
  const dark = Device.isUsingDarkAppearance()
  const C = {
    bg: new Color(dark ? '#0B0B0D' : '#FFFFFF'),
    text: new Color(dark ? '#F2F2F5' : '#1C1C1E'),
    dim: new Color(dark ? '#5A5A60' : '#B8B8BE'),
    sub: new Color(dark ? '#8E8E93' : '#8E8E93'),
    line: new Color(dark ? '#232327' : '#ECECEF'),
    sun: new Color('#FF5B4F'),
    today: new Color('#3B82F6'),
  }

  const W = size.width
  const H = size.height
  const ctx = new DrawContext()
  ctx.size = size
  ctx.opaque = true
  ctx.respectScreenScale = true
  ctx.setFillColor(C.bg)
  ctx.fillRect(new Rect(0, 0, W, H))

  const now = new Date()
  const todayStr = (data && data.today) || iso(now)
  const today = parse(todayStr)
  const first = new Date(today.getFullYear(), today.getMonth(), 1)
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const offset = first.getDay()
  const weeks = Math.ceil((offset + daysInMonth) / 7)
  const gridStart = addDays(first, -offset)

  // 머리
  const padX = 10
  text(ctx, `${today.getMonth() + 1}월`, new Rect(padX + 2, 8, 120, 22), Font.boldSystemFont(17), C.text)
  const note = !data ? '불러오지 못했어요' : stale ? '오프라인 · 이전 데이터' : '플래너 할일'
  text(ctx, note, new Rect(W - padX - 160, 13, 158, 14), Font.systemFont(10), C.sub, 'right')

  // 요일
  const colW = (W - padX * 2) / 7
  const dowY = 32
  ;['일', '월', '화', '수', '목', '금', '토'].forEach((d, i) => {
    text(ctx, d, new Rect(padX + i * colW, dowY, colW, 13), Font.mediumSystemFont(10), i === 0 ? C.sun : C.sub, 'center')
  })

  const gridTop = dowY + 16
  const gridBottom = H - 6
  const rowH = (gridBottom - gridTop) / weeks
  const numH = 14
  const barH = Math.min(13, Math.max(10, rowH / 4))
  const barGap = 1.5
  const maxLanes = Math.max(0, Math.floor((rowH - numH - 2) / (barH + barGap)))
  const items = (data && data.items) || []
  // 국가공휴일: 날짜 숫자와 이름을 빨갛게 (네모 없이)
  const holidays = new Map(((data && data.holidays) || []).map((h) => [h.date, h.name]))

  for (let w = 0; w < weeks; w++) {
    const y = gridTop + w * rowH
    // 구분선
    ctx.setFillColor(C.line)
    ctx.fillRect(new Rect(padX, y, W - padX * 2, 0.6))

    const ws = addDays(gridStart, w * 7)
    const wsStr = iso(ws)
    const weStr = iso(addDays(ws, 6))

    // 날짜 숫자
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i)
      const inMonth = d.getMonth() === today.getMonth()
      const x = padX + i * colW
      const isToday = iso(d) === todayStr
      if (isToday) {
        const r = 8
        const cx = x + colW / 2
        const cy = y + 2 + numH / 2
        ctx.setFillColor(C.today)
        ctx.fillEllipse(new Rect(cx - r, cy - r, r * 2, r * 2))
      }
      const color = isToday ? Color.white() : !inMonth ? C.dim : i === 0 || holidays.has(iso(d)) ? C.sun : C.text
      text(ctx, String(d.getDate()), new Rect(x, y + 2.5, colW, numH), isToday ? Font.boldSystemFont(10.5) : Font.mediumSystemFont(10.5), color, 'center')
    }

    // 이번 주에 걸친 할일 → 막대
    const segs = items
      .filter((it) => it.start <= weStr && it.end >= wsStr)
      .map((it) => {
        const s = it.start < wsStr ? 0 : parse(it.start).getDay()
        const e = it.end > weStr ? 6 : parse(it.end).getDay()
        return { it, s, e }
      })
      .sort((a, b) => a.s - b.s || b.e - b.s - (a.e - a.s) || (a.it.start_time || '').localeCompare(b.it.start_time || ''))
    // 공휴일은 그 날 맨 위 줄에 먼저 자리를 잡는다
    const holidaySegs = []
    for (let i = 0; i < 7; i++) {
      const name = holidays.get(iso(addDays(ws, i)))
      if (name) holidaySegs.push({ it: { title: name }, s: i, e: i, holiday: true })
    }

    // 줄마다 그 날이 차 있는지 — 비어 있는 가장 위 줄에 넣는다
    const used = []
    const hidden = [0, 0, 0, 0, 0, 0, 0]
    for (const seg of [...holidaySegs, ...segs]) {
      let lane = 0
      while (used[lane] && used[lane].slice(seg.s, seg.e + 1).some(Boolean)) lane++
      if (lane >= maxLanes) {
        for (let i = seg.s; i <= seg.e; i++) hidden[i]++
        continue
      }
      used[lane] = used[lane] || [false, false, false, false, false, false, false]
      for (let i = seg.s; i <= seg.e; i++) used[lane][i] = true
      const bx = padX + seg.s * colW + 1
      const bw = (seg.e - seg.s + 1) * colW - 2
      const by = y + numH + 3 + lane * (barH + barGap)
      if (seg.holiday) {
        const fs = barH <= 11 ? 8 : 9
        const inMonth = addDays(ws, seg.s).getMonth() === today.getMonth()
        text(ctx, fitText(seg.it.title, bw, fs), new Rect(bx, by + (barH - fs * 1.2) / 2, bw, barH), Font.semiboldSystemFont(fs), inMonth ? C.sun : C.dim, 'center')
        continue
      }
      const col = seg.it.color || '#9B9BA0'
      roundRect(ctx, new Rect(bx, by, bw, barH), 3, hexColor(col, 0.92))
      const fs = barH <= 11 ? 8.5 : 9.5
      const label = fitText(seg.it.title, bw - 4, fs)
      text(ctx, label, new Rect(bx + 3, by + (barH - fs * 1.2) / 2, bw - 3, barH), Font.mediumSystemFont(fs), new Color(isLight(col) ? '#1C1C1E' : '#FFFFFF'))
    }

    // 넘친 개수
    for (let i = 0; i < 7; i++) {
      if (!hidden[i]) continue
      const x = padX + i * colW
      text(ctx, `+${hidden[i]}`, new Rect(x + colW - 18, y + 3, 16, 11), Font.boldSystemFont(8), C.sub, 'right')
    }
  }

  return ctx.getImage()
}

// ---------- 실행 ----------
const family = config.widgetFamily || 'large'
const widget = new ListWidget()
widget.setPadding(0, 0, 0, 0)
widget.url = `${APP_URL}/calendar`
widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000)

if (family === 'small') {
  widget.backgroundColor = new Color('#0B0B0D')
  const t = widget.addText('위젯을 "큰" 크기로 추가해 주세요')
  t.font = Font.mediumSystemFont(12)
  t.textColor = Color.white()
} else {
  const { data, stale } = await loadData()
  widget.backgroundImage = draw(data, stale, widgetSize(family))
}

if (config.runsInWidget) Script.setWidget(widget)
else await widget.presentLarge()
Script.complete()
