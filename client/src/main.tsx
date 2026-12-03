import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ProjectWorkspace, handlesProjectPath } from './features/projects/ProjectWorkspace'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {handlesProjectPath(window.location.pathname) ? <ProjectWorkspace /> : <App />}
  </StrictMode>,
)
