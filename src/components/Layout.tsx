import { Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import ErrorBoundary from './ErrorBoundary'
import Dialog from './Dialog'
import { disablePush } from '../lib/push'
import { useAuth } from '../auth/authContext'
import Icon, { type IconName } from './Icon'

const mainNav: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: '데일리', icon: 'daily' },
  { to: '/calendar', label: '달력', icon: 'calendar' },
  { to: '/todos', label: '할일', icon: 'todo' },
  { to: '/habits', label: '습관', icon: 'habit' },
  { to: '/goals', label: '목표', icon: 'goal' },
]

const subNav: { to: string; label: string; icon: IconName }[] = [
  { to: '/search', label: '검색', icon: 'search' },
  { to: '/tags', label: '태그 관리', icon: 'tag' },
  { to: '/notifications', label: '알림', icon: 'bell' },
]

export default function Layout() {
  const { user, signOut } = useAuth()
  // 로그아웃하면 이 기기의 알림도 끈다 (다른 사람이 같은 기기로 로그인할 수 있으니)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const logout = async () => {
    setLoggingOut(true)
    await disablePush().catch(() => {})
    await signOut()
  }
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  return (
    <div className="app-shell">
      {/* 데스크톱: 왼쪽 사이드바 */}
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark" aria-hidden>●</span> 플래너</div>
        <nav className="side-nav">
          {mainNav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className="side-link">
              <Icon name={n.icon} /> {n.label}
            </NavLink>
          ))}
          <div className="side-divider" />
          {subNav.map((n) => (
            <NavLink key={n.to} to={n.to} className="side-link">
              <Icon name={n.icon} /> {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="side-footer">
          <div className="user-email" title={user?.email}>{user?.email}</div>
          <button className="side-link" onClick={() => setConfirmLogout(true)}>
            <Icon name="logout" /> 로그아웃
          </button>
        </div>
      </aside>

      {/* 모바일: 상단 바 */}
      <header className="topbar">
        <div className="brand"><span className="brand-mark" aria-hidden>●</span> 플래너</div>
        <div className="topbar-actions">
          <NavLink to="/search" className="icon-btn" aria-label="검색"><Icon name="search" /></NavLink>
          <div className="menu-wrap" ref={menuRef}>
            <button className="icon-btn" aria-label="메뉴" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
              <Icon name="more" />
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <div className="menu-email">{user?.email}</div>
                <NavLink to="/tags" className="menu-item" role="menuitem" onClick={() => setMenuOpen(false)}><Icon name="tag" size={18} /> 태그 관리</NavLink>
                <NavLink to="/notifications" className="menu-item" role="menuitem" onClick={() => setMenuOpen(false)}><Icon name="bell" size={18} /> 알림</NavLink>
                <button className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); setConfirmLogout(true) }}><Icon name="logout" size={18} /> 로그아웃</button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="content">
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<div className="empty">불러오는 중…</div>}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      {/* 모바일: 하단 탭 */}
      <nav className="tabbar">
        {mainNav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className="tab">
            <Icon name={n.icon} size={22} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>

      {confirmLogout && (
        <Dialog title="로그아웃" onClose={() => !loggingOut && setConfirmLogout(false)}>
          <p>로그아웃 하시겠습니까?</p>
          <p className="hint" style={{ marginTop: 6 }}>이 기기의 알림도 함께 꺼져요.</p>
          <div className="dialog-actions">
            <span className="spacer" />
            <button type="button" className="btn" onClick={() => setConfirmLogout(false)} disabled={loggingOut}>취소</button>
            <button type="button" className="btn btn-primary" onClick={logout} disabled={loggingOut} autoFocus>
              {loggingOut ? '로그아웃 중…' : '로그아웃'}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
