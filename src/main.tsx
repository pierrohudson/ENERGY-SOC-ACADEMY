import React from 'react'
import ReactDOM from 'react-dom/client'
import './lib/monaco'
import './styles.css'

const root = ReactDOM.createRoot(document.getElementById('root')!)

if (import.meta.env.PROD) {
  void import('./features/auth/FirebasePortal').then(({ default: FirebasePortal }) => {
    root.render(
      <React.StrictMode>
        <FirebasePortal />
      </React.StrictMode>,
    )
  })
} else {
  void import('./app/App').then(({ default: App }) => {
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    )
  })
}
