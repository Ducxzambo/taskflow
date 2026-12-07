export function ProjectAvatar({ name, owner = false }: { name: string; owner?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase()
  return <span className="project-avatar" aria-hidden="true" data-owner={owner}>{initials}</span>
}
