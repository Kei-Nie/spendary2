import { useEffect, useRef, useState } from 'react'
import './App.css'

const storageKey = 'spendary.expenses.v1'
const categories = [
  { id: 'food', label: '餐饮', color: '#ce6346' },
  { id: 'travel', label: '交通', color: '#63856d' },
  { id: 'shopping', label: '购物', color: '#d49942' },
  { id: 'leisure', label: '休闲', color: '#8a769f' },
  { id: 'other', label: '其他', color: '#80959e' },
]

const moneyFormat = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
})

function dateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDate(key) {
  return new Date(`${key}T12:00:00`)
}

function amountInCents(value) {
  const normalized = value.trim().replace(',', '.')
  if (!/^(?:\d{1,6}(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized)) return 0
  const [whole, fraction = ''] = normalized.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

function categoryFor(id) {
  return categories.find((category) => category.id === id)
}

function formatMoney(cents) {
  return moneyFormat.format(cents / 100)
}

function readExpenses() {
  const entries = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
  if (!Array.isArray(entries) || !entries.every((entry) => (
    typeof entry?.id === 'string' &&
    Number.isSafeInteger(entry.cents) && entry.cents > 0 &&
    categoryFor(entry.category) &&
    /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && Number.isFinite(parseDate(entry.date).getTime())
  ))) {
    throw new Error('Invalid expense records')
  }
  return entries
}

function loadExpenses() {
  try {
    return readExpenses()
  } catch {
    return []
  }
}

function App() {
  const today = dateKey()
  const [selectedDate, setSelectedDate] = useState(today)
  const [expenses, setExpenses] = useState(loadExpenses)
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [detailId, setDetailId] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [storageError, setStorageError] = useState('')
  const addDialog = useRef(null)
  const detailDialog = useRef(null)
  const amountInput = useRef(null)
  const mapTitle = useRef(null)

  useEffect(() => {
    function syncExpenses(event) {
      if (event.key === storageKey || event.key === null) setExpenses(loadExpenses())
    }
    window.addEventListener('storage', syncExpenses)
    return () => window.removeEventListener('storage', syncExpenses)
  }, [])

  const detail = expenses.find((expense) => expense.id === detailId)
  const dayExpenses = expenses.filter((expense) => expense.date === selectedDate)
  const total = dayExpenses.reduce((sum, expense) => sum + expense.cents, 0)
  const counts = dayExpenses.reduce((result, expense) => {
    result[expense.category] = (result[expense.category] ?? 0) + 1
    return result
  }, {})
  const isToday = selectedDate === today
  const cents = amountInCents(amount)

  function changeDay(offset) {
    const next = parseDate(selectedDate)
    next.setDate(next.getDate() + offset)
    const nextKey = dateKey(next)
    if (nextKey <= today) setSelectedDate(nextKey)
  }

  function openAdd() {
    setAmount('')
    setCategory('')
    setStorageError('')
    addDialog.current.showModal()
    amountInput.current.focus()
  }

  function updateExpenses(update) {
    try {
      const next = update(readExpenses())
      localStorage.setItem(storageKey, JSON.stringify(next))
      setExpenses(next)
      return true
    } catch {
      setStorageError('无法保存更改，请检查浏览器的本地存储设置后重试。')
      return false
    }
  }

  function saveExpense(event) {
    event.preventDefault()
    if (!cents || !categoryFor(category)) return

    const date = dateKey()
    const id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
    if (!updateExpenses((previous) => [...previous, { id, cents, category, date }])) return

    setSelectedDate(date)
    setAnnouncement(`已添加${categoryFor(category).label}消费 ¥${formatMoney(cents)}。`)
    addDialog.current.close()
  }

  function openDetail(id) {
    setStorageError('')
    setDetailId(id)
    detailDialog.current.showModal()
  }

  function deleteExpense() {
    if (!detail || !updateExpenses((previous) => previous.filter(({ id }) => id !== detailId))) return
    detailDialog.current.close()
    setDetailId(null)
    setAnnouncement(`已删除${categoryFor(detail.category).label}消费 ¥${formatMoney(detail.cents)}。`)
    mapTitle.current.focus()
  }

  return (
    <>
      <header className="site-header">
        <div className="header-content">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
            <span>Spendary<span className="brand-period">.</span></span>
          </div>
          <div className="add-action">
            <button className="primary-button" onClick={openAdd}>
              <span className="plus" aria-hidden="true">+</span> 添加消费
            </button>
          </div>
        </div>
      </header>

      <main className="journal">
        <section className="day-heading" aria-labelledby="page-title">
          <div>
            <h1 id="page-title">消费日记</h1>
            <div className="day-date">
              <time dateTime={selectedDate}>{dateFormat.format(parseDate(selectedDate))}</time>
              {isToday && <span className="today-tag">今天</span>}
            </div>
          </div>
          <div className="day-controls" aria-label="回看日期">
            <button type="button" className="date-step" aria-label="前一天" onClick={() => changeDay(-1)}>
              <span className="chevron previous" aria-hidden="true" />
            </button>
            <input className="date-pick" type="date" aria-label="选择日期"
              value={selectedDate} max={today}
              onInput={(event) => {
                const input = event.currentTarget
                if (input.value && input.validity.valid) setSelectedDate(input.value)
              }} />
            <button type="button" className="date-step" aria-label="后一天" disabled={isToday} onClick={() => changeDay(1)}>
              <span className="chevron next" aria-hidden="true" />
            </button>
          </div>
        </section>

        <div className="dashboard">
          <section className="total-card" aria-labelledby="total-title">
            <div className="total-rings" aria-hidden="true" />
            <h2 id="total-title">{isToday ? '今日支出' : '当日支出'}</h2>
            <p className="total-value"><span className="currency">¥</span>{formatMoney(total)}</p>
            <p className="total-count">共 {dayExpenses.length} 笔消费</p>
          </section>

          <section className="map-card" aria-labelledby="map-title">
            <div className="map-heading">
              <h2 id="map-title" ref={mapTitle} tabIndex={-1}>消费地图</h2>
              <p>{dayExpenses.length ? '点按圆点查看消费详情。' : '每颗圆点代表一笔消费。'}</p>
            </div>
            <div className="map-field">
              {dayExpenses.length > 0 ? (
                <ol className="dot-list" aria-label="按记录顺序排列的消费">
                  {dayExpenses.map((expense) => {
                    const itemCategory = categoryFor(expense.category)
                    return (
                      <li key={expense.id}>
                        <button className="dot-button" onClick={() => openDetail(expense.id)}
                          aria-label={`${itemCategory.label} ¥${formatMoney(expense.cents)}，查看详情`}>
                          <span className="map-dot" style={{ '--dot-color': itemCategory.color }} />
                        </button>
                      </li>
                    )
                  })}
                </ol>
              ) : (
                <div className="empty-map">
                  <p>{isToday ? '今天还没有消费记录' : '这一天没有消费记录'}</p>
                  {isToday && <p>添加第一笔消费，开始绘制今天的地图。</p>}
                </div>
              )}
            </div>
          </section>

          <section className="legend-card" aria-labelledby="legend-title">
            <h2 id="legend-title">消费分类</h2>
            <ul className="legend-list">
              {categories.map((item) => (
                <li key={item.id}>
                  <span className="legend-label">
                    <span className="legend-dot" style={{ backgroundColor: item.color }} />
                    {item.label}
                  </span>
                  <span className="legend-count">{counts[item.id] ?? 0} 笔</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <footer className="site-footer">
          消费记录保存在此浏览器中。
        </footer>
      </main>

      <div className="sr-only" role="status">{announcement}</div>

      <dialog className="sheet" ref={addDialog} aria-labelledby="add-title">
        <form className="sheet-content" onSubmit={saveExpense}>
          <div className="sheet-heading">
            <div>
              <h2 id="add-title">添加消费</h2>
              <p>{dateFormat.format(parseDate(today))}</p>
            </div>
            <button className="close-button" type="button" aria-label="关闭添加面板" onClick={() => addDialog.current.close()}>×</button>
          </div>
          <label className="amount-label" htmlFor="expense-amount">金额</label>
          <div className="amount-field">
            <span aria-hidden="true">¥</span>
            <input id="expense-amount" ref={amountInput} type="text" inputMode="decimal"
              autoComplete="off" enterKeyHint="done" placeholder="0.00" maxLength={9}
              value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          {amount.trim() && !cents && <p className="field-error">请输入 0.01 到 999,999.99 之间的金额，最多两位小数。</p>}
          <fieldset className="category-field">
            <legend>分类</legend>
            <div className="category-options">
              {categories.map((item) => (
                <label className="category-option" key={item.id}>
                  <input type="radio" name="category" value={item.id} checked={category === item.id}
                    onChange={() => setCategory(item.id)} />
                  <span className="category-chip">
                    <span className="legend-dot" style={{ backgroundColor: item.color }} />{item.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {storageError && <p className="field-error" role="alert">{storageError}</p>}
          <button type="submit" className="primary-button save-button" disabled={!cents || !category}>保存消费</button>
        </form>
      </dialog>

      <dialog className="sheet detail-sheet" ref={detailDialog} aria-labelledby="detail-title">
        <div className="sheet-content">
          <div className="sheet-heading">
            <h2 id="detail-title">消费详情</h2>
            <button className="close-button" type="button" aria-label="关闭详情" onClick={() => detailDialog.current.close()}>×</button>
          </div>
          {detail ? (
            <div className="detail-content">
              <span className="legend-label">
                <span className="legend-dot" style={{ backgroundColor: categoryFor(detail.category).color }} />
                {categoryFor(detail.category).label}
              </span>
              <p className="detail-amount">¥{formatMoney(detail.cents)}</p>
              <time dateTime={detail.date}>{dateFormat.format(parseDate(detail.date))}</time>
              {storageError && <p className="field-error" role="alert">{storageError}</p>}
              <button className="delete-button" type="button" onClick={deleteExpense}>删除消费</button>
            </div>
          ) : <p>这笔消费已删除。</p>}
        </div>
      </dialog>
    </>
  )
}

export default App
