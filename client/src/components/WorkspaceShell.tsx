import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { AccountLayout } from '../features/auth/AccountLayout'
import '../features/projects/projectWorkspace.css'

export function WorkspaceShell({ current, children }: { current?: string; children: ReactNode }) {
  const { pathname } = useLocation()
  const page = current ?? (pathname === '/dashboard' ? 'Dashboard' : 'Projects')
  return <AccountLayout area="Workspace" page={page}>
    <div className="project-workspace">
      <main className="project-content">{children}</main>
    </div>
  </AccountLayout>
}
