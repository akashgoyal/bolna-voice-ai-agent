import { createRoot } from 'react-dom/client'
import App from './App'
import Support from './Support'
import './styles.css'
const isSupport = location.pathname.startsWith('/support')
createRoot(document.getElementById('root')!).render(isSupport ? <Support /> : <App />)
