import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/authContext'
import { isSupabaseConfigured } from './lib/supabase'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import SetupNotice from './pages/SetupNotice'
import { TagsProvider } from './features/tags/TagsProvider'

// 페이지별로 나눠 불러온다 (처음 화면을 빠르게)
const TagsPage = lazy(() => import('./pages/TagsPage'))
const TodosPage = lazy(() => import('./pages/TodosPage'))
const HabitsPage = lazy(() => import('./pages/HabitsPage'))
const GoalsPage = lazy(() => import('./pages/GoalsPage'))
const CalendarPage = lazy(() => import('./pages/CalendarPage'))
const DailyPage = lazy(() => import('./pages/DailyPage'))
const SearchPage = lazy(() => import('./pages/SearchPage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))

export default function App() {
  const { session, loading } = useAuth()

  if (!isSupabaseConfigured) return <SetupNotice />
  if (loading) return <div className="splash" aria-busy>불러오는 중…</div>
  if (!session) return <LoginPage />

  return (
    <Routes>
      <Route element={<TagsProvider><Layout /></TagsProvider>}>
        <Route index element={<DailyPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="todos" element={<TodosPage />} />
        <Route path="habits" element={<HabitsPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="tags" element={<TagsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
