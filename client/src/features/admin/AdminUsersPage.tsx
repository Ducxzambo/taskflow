import { useEffect, useState } from 'react'
import { AccountLayout, UserAvatar } from '../auth/AccountLayout'
import { AuthIcon } from '../auth/AuthIcon'
import { useAuth } from '../auth/authContext'
import { AdminChangeDialog } from './AdminChangeDialog'
import { adminUserErrorMessage, listAdminUsers, updateAdminUser } from './adminUserApi'
import type { AdminUserChange, AdminUserList, AdminUserQuery } from './adminUserApi'
import './adminUsers.css'

const initialQuery: AdminUserQuery = { q: '', role: '', status: '', page: 1 }
const countFormat = new Intl.NumberFormat('vi-VN')
const statistics = [
  { key: 'totalUsers', label: 'Tổng người dùng', icon: 'user' },
  { key: 'activeUsers', label: 'Đang hoạt động', icon: 'check' },
  { key: 'lockedUsers', label: 'Đã khóa', icon: 'lock' },
  { key: 'adminUsers', label: 'Quản trị viên', icon: 'shield' },
] as const

export function AdminUsersPage() {
  const { session, requestWithSession } = useAuth()
  const [query, setQuery] = useState(initialQuery)
  const [result, setResult] = useState<AdminUserList | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [change, setChange] = useState<AdminUserChange | null>(null)
  const [saving, setSaving] = useState(false)
  const [changeError, setChangeError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void requestWithSession((token) => listAdminUsers(token, query, controller.signal)).then((result) => {
        if (controller.signal.aborted) return
        const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
        if (query.page > lastPage) {
          setQuery((current) => ({ ...current, page: lastPage }))
          return
        }
        setResult(result)
        setLoading(false)
      }).catch((error: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(adminUserErrorMessage(error))
        setLoading(false)
      })
    }, 200)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, reload, requestWithSession])

  function refresh() {
    setLoading(true)
    setLoadError('')
    setReload((value) => value + 1)
  }

  function changeQuery(update: Partial<AdminUserQuery>) {
    setLoading(true)
    setLoadError('')
    setQuery((query) => ({ ...query, page: 1, ...update }))
  }

  function askToChange(next: AdminUserChange) {
    setChangeError('')
    setFeedback('')
    setChange(next)
  }

  async function confirmChange() {
    if (!change || saving) return
    setChangeError('')
    setSaving(true)
    try {
      await requestWithSession((token) => updateAdminUser(token, change))
      setFeedback(change.kind === 'role' ? 'Đã cập nhật vai trò.' : change.value === 'LOCKED' ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.')
      setChange(null)
      refresh()
    } catch (error) {
      setChangeError(adminUserErrorMessage(error))
      refresh()
    } finally {
      setSaving(false)
    }
  }

  const ownId = session.status === 'signedIn' ? session.user.id : undefined
  const pageCount = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1

  return (
    <AccountLayout area="Quản trị" page="Người dùng">
      <main className="tf-account-main tf-admin-main">
        <div className="tf-account-title">
          <h1>Quản lý người dùng</h1>
          <p>Tìm kiếm tài khoản, kiểm tra trạng thái và quản lý vai trò.</p>
        </div>
        <div className="tf-admin-stats" role="group" aria-label="Thống kê người dùng">
          {statistics.map(({ key, label, icon }) => (
            <div className="tf-admin-stat" key={key}>
              <div className="tf-admin-stat-heading"><span>{label}</span><AuthIcon name={icon} size={17} /></div>
              <strong>{result ? countFormat.format(result.stats[key]) : '—'}</strong>
            </div>
          ))}
        </div>
        <section className="tf-admin-table-card" aria-labelledby="admin-users-title" aria-busy={loading}>
          <header className="tf-admin-table-header">
            <div className="tf-admin-heading-row">
              <h2 id="admin-users-title">Danh sách người dùng</h2>
              {result && !loading && !loadError && <span className="tf-badge">{countFormat.format(result.total)} kết quả</span>}
            </div>
            <div className="tf-admin-filters">
              <label className="tf-admin-search">
                <span>Tìm kiếm</span>
                <input type="search" maxLength={100} value={query.q} placeholder="Tìm theo tên hoặc email..."
                  onChange={(event) => changeQuery({ q: event.target.value })} />
              </label>
              <label>
                <span>Vai trò</span>
                <select value={query.role} onChange={(event) => changeQuery({ role: event.target.value as AdminUserQuery['role'] })}>
                  <option value="">Tất cả vai trò</option><option value="USER">Người dùng</option><option value="ADMIN">Quản trị viên</option>
                </select>
              </label>
              <label>
                <span>Trạng thái</span>
                <select value={query.status} onChange={(event) => changeQuery({ status: event.target.value as AdminUserQuery['status'] })}>
                  <option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="LOCKED">Đã khóa</option>
                </select>
              </label>
            </div>
            {feedback && <div className="tf-notice tf-notice-success tf-admin-feedback" role="status"><AuthIcon name="check" size={17} />{feedback}</div>}
          </header>
          {loading ? <div className="tf-admin-state" role="status"><span className="tf-spinner" />Đang tải người dùng...</div> : loadError ? (
            <div className="tf-admin-state tf-admin-empty">
              <div role="alert">{loadError}</div>
              <button className="tf-button tf-button-secondary" type="button" onClick={refresh}>Thử lại</button>
            </div>
          ) : !result?.users.length ? (
            <div className="tf-admin-state tf-admin-empty">
              <AuthIcon name="user" size={24} />
              <strong>Không tìm thấy người dùng</strong>
              {(query.q || query.role || query.status) && <button className="tf-button tf-button-secondary" type="button" onClick={() => changeQuery(initialQuery)}>Xóa bộ lọc</button>}
            </div>
          ) : (
            <div className="tf-admin-table-scroll">
              <table className="tf-admin-table">
                <thead><tr><th scope="col">Người dùng</th><th scope="col">Email</th><th scope="col">Vai trò</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
                <tbody>{result.users.map((user) => {
                  const isSelf = user.id === ownId
                  const isAdmin = user.role === 'ADMIN'
                  const isLocked = user.status === 'LOCKED'
                  const roleDisabled = isSelf || isAdmin || isLocked
                  const statusDisabled = isSelf || (isAdmin && !isLocked)
                  const restrictionId = `admin-user-${user.id}-restriction`
                  const restriction = isSelf ? 'Bạn không thể tự khóa hoặc tự hạ quyền.'
                    : isAdmin ? (isLocked ? 'Không thể hạ quyền quản trị viên.' : 'Không thể khóa hoặc hạ quyền quản trị viên.')
                    : isLocked ? 'Mở khóa tài khoản trước khi cấp quyền quản trị.' : null

                  return <tr key={user.id}>
                    <th scope="row"><div className="tf-admin-user"><UserAvatar fullName={user.fullName} /><span>{user.fullName}{isSelf && <small>Bạn</small>}</span></div></th>
                    <td className="tf-admin-email">{user.email}</td>
                    <td data-label="Vai trò"><span className={`tf-badge${user.role === 'USER' ? ' tf-admin-neutral' : ''}`}>
                      {user.role === 'ADMIN' ? 'Quản trị viên' : 'Người dùng'}
                    </span></td>
                    <td data-label="Trạng thái"><span className={`tf-badge ${user.status === 'ACTIVE' ? 'tf-badge-active' : 'tf-admin-locked'}`}>
                      {user.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}
                    </span></td>
                    <td>
                      <div className="tf-admin-actions">
                        <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={roleDisabled}
                          aria-describedby={roleDisabled ? restrictionId : undefined}
                          onClick={() => askToChange({ user, kind: 'role', value: 'ADMIN' })}>Cấp quyền quản trị</button>
                        <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={statusDisabled}
                          aria-describedby={statusDisabled ? restrictionId : undefined}
                          onClick={() => askToChange({ user, kind: 'status', value: isLocked ? 'ACTIVE' : 'LOCKED' })}>
                          {isLocked ? 'Mở khóa' : 'Khóa'}
                        </button>
                      </div>
                      {restriction && <p className="tf-admin-action-note" id={restrictionId}>{restriction}</p>}
                    </td>
                  </tr>
                })}</tbody>
              </table>
            </div>
          )}
          {result && !loadError && result.total > 0 && <nav className="tf-admin-pagination" aria-label="Phân trang người dùng">
            <span>Trang {query.page} / {pageCount}</span>
            <div>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={loading || query.page === 1}
                onClick={() => changeQuery({ page: query.page - 1 })}>Trang trước</button>
              <button type="button" className="tf-button tf-button-secondary tf-account-compact" disabled={loading || query.page >= pageCount}
                onClick={() => changeQuery({ page: query.page + 1 })}>Trang sau</button>
            </div>
          </nav>}
        </section>
        {change && <AdminChangeDialog change={change} pending={saving} error={changeError}
          onCancel={() => setChange(null)} onConfirm={() => void confirmChange()} />}
      </main>
    </AccountLayout>
  )
}
