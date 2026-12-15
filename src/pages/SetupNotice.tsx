export default function SetupNotice() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand"><span className="brand-mark" aria-hidden>●</span> 플래너</div>
        <h1>Supabase 연결이 필요해요</h1>
        <ol className="setup-steps">
          <li>supabase.com 에서 새 프로젝트를 만드세요.</li>
          <li>SQL Editor 에서 <code>supabase/migrations</code> 폴더의 SQL 파일을 번호 순서대로(0001 → 0002) 실행하세요.</li>
          <li><code>.env.example</code> 을 복사해 <code>.env</code> 를 만들고, Project URL 과 Publishable key 를 넣으세요.</li>
          <li>개발 서버를 다시 시작하세요.</li>
        </ol>
      </div>
    </div>
  )
}
