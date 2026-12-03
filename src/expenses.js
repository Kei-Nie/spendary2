const legacyKey = 'spendary.expenses.v1'
const migrationKey = 'spendary.expenses.cloud-migration.v1'
const fields = 'id,day,cents,category,created_at'
const categories = new Set(['food', 'travel', 'shopping', 'leisure', 'other'])
const unconfirmed = '无法确认上次迁移是否写入云端。浏览器副本已保留，未重复上传。'
const rejected = { message: '迁移未完成。浏览器副本已保留。', retry: true }

function fromCloud(row) {
  return {
    id: row.id,
    date: row.day,
    cents: row.cents,
    category: categories.has(row.category) ? row.category : 'other',
  }
}

export async function readDay(client, day, signal) {
  const rows = []
  const pageSize = 500
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await client.from('expenses').select(fields)
      .eq('day', day).order('created_at').order('id')
      .range(start, start + pageSize - 1).abortSignal(signal)
    if (error) throw error
    rows.push(...data)
    if (data.length < pageSize) return rows.map(fromCloud)
  }
}

export async function insertExpense(client, day, cents, category) {
  const { data, error } = await client.from('expenses').insert({ day, cents, category })
    .select(fields).single()
  if (error) throw error
  return fromCloud(data)
}

export async function removeExpense(client, id) {
  const { error } = await client.from('expenses').delete().eq('id', id)
  if (error) throw error
}

function readLegacyExpenses() {
  const raw = localStorage.getItem(legacyKey)
  const rows = raw === null ? [] : JSON.parse(raw)
  if (!Array.isArray(rows) || !rows.every((row) => (
    typeof row?.id === 'string' &&
    Number.isSafeInteger(row.cents) && row.cents >= 1 && row.cents <= 999999999 &&
    categories.has(row.category) &&
    typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    Number.isFinite(Date.parse(row.date))
  ))) {
    throw new Error('Invalid legacy records')
  }
  return rows
}

function saveReceipt(owner, confirmed, status) {
  localStorage.setItem(migrationKey, JSON.stringify({ owner, confirmed, status }))
}

async function migrate(client, owner, retry) {
  const entries = readLegacyExpenses()
  const receipt = JSON.parse(localStorage.getItem(migrationKey) ?? 'null')
  if (!entries.length || (receipt && receipt.owner !== owner)) return null
  if (receipt?.status === 'pending' || receipt?.pending) return { message: unconfirmed }
  if (receipt?.status === 'rejected' && !retry) return rejected

  const confirmed = receipt?.confirmed ?? []
  const uploaded = new Set(confirmed)
  const remaining = entries.filter(({ id }) => !uploaded.has(id))

  if (remaining.length) {
    // A missing response may still mean the server committed. Persist intent
    // before sending, and only retry failures that explicitly reject the request.
    saveReceipt(owner, confirmed, 'pending')
    const { error, status } = await client.from('expenses').insert(
      remaining.map(({ date, cents, category }) => ({ day: date, cents, category })),
    )
    if (error) {
      if (status >= 400 && status < 500 && status !== 408 && error.code) {
        saveReceipt(owner, confirmed, 'rejected')
        return rejected
      }
      return { message: unconfirmed }
    }
    remaining.forEach(({ id }) => uploaded.add(id))
    saveReceipt(owner, [...uploaded], 'confirmed')
  }

  // A tab running the old app may have changed storage during the request.
  const leftovers = readLegacyExpenses().filter(({ id }) => !uploaded.has(id))
  if (leftovers.length) {
    localStorage.setItem(legacyKey, JSON.stringify(leftovers))
  } else {
    localStorage.removeItem(legacyKey)
  }
  return null
}

export async function migrateExpenses(client, owner, signal, retry) {
  try {
    if (!localStorage.getItem(legacyKey)) return null
    if (!navigator.locks) return { message: '此浏览器暂无法安全迁移。原有消费仍在本地。' }
    return await navigator.locks.request(migrationKey, { signal }, () => migrate(client, owner, retry))
  } catch {
    if (signal.aborted) return null
    return { message: '无法完成本地消费迁移。浏览器副本已保留。' }
  }
}
