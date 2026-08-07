import { Eye, EyeOff, LockKeyhole, Power, Terminal } from 'lucide-react';
import { lazy, Suspense, type FormEvent, useState } from 'react';
import { useAppStore } from '../store/useAppStore';

const ModelScene = lazy(() => import('../three/ModelScene').then((module) => ({ default: module.ModelScene })));

export default function LoginPage() {
  const authenticate = useAppStore((state) => state.authenticate);
  const authError = useAppStore((state) => state.authError);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    authenticate(username, password);
  }

  return (
    <main className="login-screen" data-testid="login-screen">
      <section className="login-panel">
        <div className="entry-kicker">LOCAL SIMULATION // FIXED ACCESS</div>
        <h1><span>SEK//</span>OS</h1>
        <p className="login-intro">Command Deck secure local session. No external targets, lookup services, or public network data.</p>

        <div className="login-status terminal-border" aria-label="本地模拟状态">
          <span>$ boundary --verify</span>
          <strong>[OK] LOCAL-ONLY EXECUTION</strong>
          <span>$ session --account test</span>
          <strong>[READY] PERSISTED WORLD STANDBY</strong>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="entry-username">
            <span><Terminal size={14} aria-hidden="true" /> 用户名 // USERNAME</span>
            <div className="login-input-shell">
              <b>$&gt;</b>
              <input
                id="entry-username"
                aria-label="用户名"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoFocus
                spellCheck={false}
                placeholder="test"
              />
            </div>
          </label>

          <label htmlFor="entry-password">
            <span><LockKeyhole size={14} aria-hidden="true" /> 密码 // PASSWORD</span>
            <div className={`login-input-shell ${authError ? 'is-invalid' : ''}`}>
              <b>$&gt;</b>
              <input
                id="entry-password"
                aria-label="密码"
                aria-describedby={authError ? 'entry-auth-error' : undefined}
                aria-invalid={authError ? true : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="123"
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? '隐藏凭证' : '显示凭证'}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          {authError ? <p id="entry-auth-error" className="login-error" role="alert">{authError}</p> : null}

          <div className="login-actions">
            <button className="login-submit" type="submit">
              <Power size={18} aria-hidden="true" />
              <span>进入</span>
              <small>ENTER</small>
            </button>
            <p>FIXED ACCOUNT<br /><strong>test / 123</strong></p>
          </div>
        </form>
      </section>

      <section className="login-visual" aria-label="SEK 粒子实体">
        <Suspense fallback={<div className="model-scene-fallback" role="img" aria-label="SEK 静态粒子剪影"><span>SEK</span></div>}>
          <ModelScene />
        </Suspense>
      </section>

      <footer className="login-footer">
        <span>MODE // <strong>LOCAL SIMULATION</strong></span>
        <span>NETWORK // <strong>EXTERNAL DISABLED</strong></span>
        <span>STATE // <strong>READY</strong></span>
      </footer>
    </main>
  );
}
