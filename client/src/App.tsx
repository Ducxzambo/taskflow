import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AccountPage } from './features/auth/AccountPage'
import { AdminUsersPage } from './features/admin/AdminUsersPage'
import { AdminProjectsPage } from './features/admin/AdminProjectsPage'
import { AdminProjectDetailPage } from './features/admin/AdminProjectDetailPage'
import { AuthIcon } from './features/auth/AuthIcon'
import { AuthPage, TaskFlowBrand } from './features/auth/AuthPage'
import { AuthProvider } from './features/auth/AuthProvider'
import { GoogleCallbackPage } from './features/auth/GoogleCallbackPage'
import { ForgotPasswordPage, ResetPasswordPage } from './features/auth/PasswordRecoveryPage'
import { VerifyEmailPage } from './features/auth/VerifyEmailPage'
import { RequireAdmin } from './features/auth/RequireAdmin'
import { useAuth } from './features/auth/authContext'
import { TaskWorkspace } from './features/tasks/TaskWorkspace'
import { taskReturnPath } from './features/tasks/projectTasksApi'
import { ProjectDetailPage, ProjectListPage, WorkspaceDashboardPage } from './features/projects/ProjectWorkspace'
import './features/auth/auth.css'

function ProtectedRoutes() {
  const { session } = useAuth()
  const location = useLocation()
  return session.status === 'signedIn' ? <Outlet key={session.user.id} /> : <Navigate to="/login" state={{ returnTo: location.pathname }} replace />
}

function GuestRoutes() {
  const { session } = useAuth()
  const { state } = useLocation()
  return session.status === 'signedIn' ? <Navigate to={taskReturnPath(state?.returnTo)} replace /> : <Outlet />
}

function LoginRoute() {
  const { state } = useLocation()
  return <AuthPage key="login" mode="login" returnTo={taskReturnPath(state?.returnTo)} />
}

function AuthenticationRoutes() {
  const { session, retryRestore, signOut } = useAuth()

  if (session.status === 'checking' || session.status === 'unavailable') {
    return (
      <main className="tf-session-screen">
        <section className="tf-form-card tf-session-card" aria-labelledby="session-heading">
          <TaskFlowBrand />
          {session.status === 'checking' ? <div role="status" className="tf-session-content">
            <span className="tf-spinner" /><h1 id="session-heading">Restoring your session...</h1>
          </div> : <div className="tf-session-content">
            <h1 id="session-heading">Unable to restore your session</h1>
            <div role="alert" className="tf-notice tf-notice-error"><AuthIcon name="alert" size={18} />{session.message}</div>
            <button type="button" className="tf-button tf-button-primary" onClick={retryRestore}>Retry</button>
            <button type="button" className="tf-button tf-button-secondary" onClick={() => void signOut()}>Back to sign in</button>
          </div>}
        </section>
      </main>
    )
  }

  return (
    <Routes>
      <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route element={<GuestRoutes />}>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/register" element={<AuthPage key="register" mode="register" />} />
      </Route>
      <Route element={<ProtectedRoutes />}>
        <Route path="/tasks" element={<TaskWorkspace />} />
        <Route path="/tasks/me" element={<TaskWorkspace />} />
        <Route path="/projects/:projectId/tasks/:taskId?" element={<TaskWorkspace />} />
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
