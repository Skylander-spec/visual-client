import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { installMockApi } from './mock'
import { loadAppearance, applyAppearance } from './lib/appearance'
import './theme.css'
import './profile-design.css'
import './play.css'
import './collection.css'

if (location.protocol !== 'file:') installMockApi()
applyAppearance(loadAppearance())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
