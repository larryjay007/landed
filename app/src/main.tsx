import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { contractLink, findDeploymentLedger, syncClock } from './chain'
import { Home } from './pages/Home'
import { NewOrder } from './pages/NewOrder'
import { OrderPage } from './pages/OrderPage'
import { WalletOrder } from './pages/WalletOrder'
import './styles.css'
import { reconnectWallet } from './wallet'

function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const onChange = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', onChange)
    return () => removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

function App() {
  const hash = useHash()
  const order = /^#\/order\/(\d+)$/.exec(hash)
  return (
    <>
      <header className="top">
        <a className="brand" href="#/">
          <img src="./icon.svg" alt="" width="24" height="24" />
          Landed
        </a>
        <span className="badge">Testnet demo</span>
        <nav>
          <a href={contractLink} target="_blank" rel="noreferrer">
            Contract
          </a>
          <a href="https://github.com/larryjay007/landed" target="_blank" rel="noreferrer">
            Code
          </a>
        </nav>
      </header>
      <main>
        {order ? <OrderPage key={order[1]} id={Number(order[1])} /> : hash === '#/try' ? <NewOrder /> : hash === '#/wallet' ? <WalletOrder /> : <Home />}
      </main>
    </>
  )
}

void syncClock()
void reconnectWallet()
void findDeploymentLedger().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
