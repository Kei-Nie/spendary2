import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = url && publishableKey?.startsWith('sb_publishable_')
  ? createClient(url, publishableKey)
  : null

export function expenseClient(accessToken) {
  return createClient(url, publishableKey, { accessToken: async () => accessToken })
}
