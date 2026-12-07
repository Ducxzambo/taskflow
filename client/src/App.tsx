import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AccountPage } from './features/auth/AccountPage'
import { AdminUsersPage } from './features/admin/AdminUsersPage'
import { AdminProjectsPage } from './features/admin/AdminProjectsPage'
import { AdminProjectDetailPage } from './features/admin/AdminProjectDetailPage'
import { AuthIcon } from './features/auth/AuthIcon'
import { AuthPage, TaskFlowBrand } from './features/auth/AuthPage'
import { AuthProvider } from './features/auth/AuthProvider'
import { RequireAdmin } from './features/auth/RequireAdmin'
import { useAuth } from './features/auth/authContext'
import { ProjectDetailPage, ProjectListPage, WorkspaceDashboardPage } from './features/projects/ProjectWorkspace'
import './features/auth/auth.css'

function ProtectedRoutes() {
  const { session } = useAuth()
  return session.status === 'signedIn' ? <Outlet /> : <Navigate to="/login" replace />
}

function GuestRoutes() {
  const { session } = useAuth()
  return session.status === 'signedIn' ? <Navigate to="/account" replace /> : <Outlet />
}

function AuthenticationRoutes() {
  const { session, retryRestore, signOut } = useAuth()

  if (session.status === 'checking' || session.status === 'unavailable') {
    return (
      <main className="tf-session-screen">
        <section className="tf-form-card tf-session-card" aria-labelledby="session-heading">
          <TaskFlowBrand />
          {session.status === 'checking' ? <div role="status" className="tf-session-content">
            <span className="tf-spinner" /><h1 id="session-heading">Đang khôi phục phiên đăng nhập...</h1>
          </div> : <div className="tf-session-content">
            <h1 id="session-heading">Không thể khôi phục phiên</h1>
            <div role="alert" className="tf-notice tf-notice-error"><AuthIcon name="alert" size={18} />{session.message}</div>
            <button type="button" className="tf-button tf-button-primary" onClick={retryRestore}>Thử lại</button>
            <button type="button" className="tf-button tf-button-secondary" onClick={() => void signOut()}>Về trang đăng nhập</button>
          </div>}
        </section>
      </main>
    )
  }

  return (
    <Routes>
      <Route element={<GuestRoutes />}>
        <Route path="/login" element={<AuthPage key="login" mode="login" />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<ProtectedRoutes />}>
        <Route path="/account" element={<AccountPage />} />
        <Route path="/dashboard" element={<WorkspaceDashboardPage />} />
        <Route path="/projects" element={<ProjectListPage />} />
        <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
        <Route path="/projects/:projectId/members" element={<ProjectDetailPage section="members" />} />
        <Route element={<RequireAdmin />}>
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/projects" element={<AdminProjectsPage />} />
          <Route path="/admin/projects/:id" element={<AdminProjectDetailPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to={session.status === 'signedIn' ? '/account' : '/login'} replace />} />
    </Routes>
  )
}

export default function App() {
  return <BrowserRouter><AuthProvider><AuthenticationRoutes /></AuthProvider></BrowserRouter>
}
