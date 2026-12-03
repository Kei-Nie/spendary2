import { useRef, useState } from 'react'
import { supabase } from './supabase'

const authErrors = {
  email_address_invalid: '此邮箱目前无法注册，请确认地址后重试。',
  email_address_not_authorized: '当前项目无法向此邮箱发送验证邮件。',
  email_not_confirmed: '请先验证邮箱，再登录。',
  invalid_credentials: '邮箱或密码不正确。',
  over_email_send_rate_limit: '验证邮件发送过于频繁，请稍后再试。',
  over_request_rate_limit: '操作过于频繁，请稍后再试。',
  signup_disabled: '当前项目暂未开放注册。',
  user_already_exists: '该邮箱已注册，请直接登录。',
  weak_password: '密码强度不足，请使用更长且更复杂的密码。',
}

function Account({ ready, session, setSession, buttonRef }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const dialog = useRef(null)
  const emailInput = useRef(null)
  const registering = mode === 'signup'
  const mismatch = registering && confirmation !== '' && password !== confirmation

  function resetForm() {
    setPassword('')
    setConfirmation('')
    setError('')
    setMessage('')
  }

  function openAccount() {
    setMode('login')
    setEmail('')
    resetForm()
    dialog.current.showModal()
    emailInput.current?.focus()
  }

  function switchMode() {
    setMode(registering ? 'login' : 'signup')
    resetForm()
    emailInput.current?.focus()
  }

  async function submit(event) {
    event.preventDefault()
    if (!supabase || busy) return
    if (registering && password !== confirmation) {
      setError('两次密码不一致。')
      return
    }

    setBusy(true)
    setError('')
    setMessage('')
    try {
      const credentials = { email: email.trim(), password }
      const result = registering
        ? await supabase.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: window.location.origin + window.location.pathname },
        })
        : await supabase.auth.signInWithPassword(credentials)
      if (result.error) throw result.error

      setPassword('')
      setConfirmation('')
      if (result.data.session) {
        setSession(result.data.session)
        dialog.current.close()
      } else if (registering) {
        setMode('login')
        setMessage('请查看邮箱中的验证邮件。验证后即可回来登录。')
      }
    } catch (authError) {
      setError(authErrors[authError.code] ?? '暂时无法完成操作，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) throw signOutError
      setSession(null)
      dialog.current.close()
    } catch {
      setError('暂时无法退出登录，请稍后再试。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="account-button" type="button" ref={buttonRef} onClick={openAccount}
        disabled={!ready} aria-haspopup="dialog">{session ? '账号' : '登录'}</button>
      <dialog className="sheet" ref={dialog} aria-labelledby="account-title"
        onClose={resetForm}
        onCancel={(event) => {
          if (busy) event.preventDefault()
        }}>
        <div className="sheet-content">
          <div className="sheet-heading">
            <h2 id="account-title">{session ? '我的账号' : registering ? '创建账号' : '登录 Spendary'}</h2>
            <button className="close-button" type="button" aria-label="关闭账号面板"
              disabled={busy} onClick={() => dialog.current.close()}>×</button>
          </div>

          {!supabase ? (
            <p role="status">此环境暂未配置账号服务。</p>
          ) : session ? (
            <>
              <p className="account-email">{session.user.email}</p>
              {error && <p className="field-error" role="alert">{error}</p>}
              <button className="primary-button save-button" type="button" disabled={busy}
                onClick={signOut}>{busy ? '正在退出…' : '退出登录'}</button>
            </>
          ) : (
            <form className="account-form" onSubmit={submit}>
              {message && <p className="account-feedback" role="status">{message}</p>}
              <label>
                电子邮箱
                <input ref={emailInput} type="email" name="email" autoComplete="email" required
                  value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} />
              </label>
              <label>
                密码
                <input type="password" name="password" autoComplete={registering ? 'new-password' : 'current-password'}
                  minLength={registering ? 6 : undefined} required value={password}
                  onChange={(event) => setPassword(event.target.value)} disabled={busy} />
              </label>
              {registering && (
                <label>
                  再次输入密码
                  <input type="password" name="confirmation" autoComplete="new-password" required
                    value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={busy}
                    aria-invalid={mismatch} aria-describedby={mismatch ? 'account-password-mismatch' : undefined} />
                </label>
              )}
              {mismatch && <p className="field-error" id="account-password-mismatch" role="alert">两次密码不一致。</p>}
              {error && <p className="field-error" role="alert">{error}</p>}
              <button className="primary-button" type="submit" disabled={busy || mismatch}>
                {busy ? '正在提交…' : registering ? '创建账号' : '登录'}
              </button>
              <button className="account-switch" type="button" onClick={switchMode} disabled={busy}>
                {registering ? '已有账号？登录' : '还没有账号？创建账号'}
              </button>
            </form>
          )}
        </div>
      </dialog>
    </>
  )
}

export default Account
