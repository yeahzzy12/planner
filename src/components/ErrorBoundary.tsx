import { Component, type ReactNode } from 'react'

interface State {
  error: Error | null
}

/** 화면 하나에서 오류가 나도 앱 전체가 하얗게 멈추지 않게 */
/** 다른 화면으로 이동하면 key 를 바꿔 다시 시도한다 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page">
        <div className="empty" role="alert">
          <p style={{ fontWeight: 700, color: 'var(--text)' }}>화면을 그리다 문제가 생겼어요.</p>
          <p style={{ marginTop: 6 }}>{this.state.error.message}</p>
          <button className="btn" style={{ marginTop: 16 }} onClick={() => window.location.reload()}>새로고침</button>
        </div>
      </div>
    )
  }
}
