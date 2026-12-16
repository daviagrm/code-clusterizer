import type { ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { textoDoErro } from './api'
import { linkEntrar, useAutenticacao } from './autenticacao'
import { botaoLink, vazio } from './components/ui'
import Agrupamento from './pages/Agrupamento'
import Conta from './pages/Conta'
import Entrar from './pages/Entrar'
import Exercicio from './pages/Exercicio'
import Exercicios from './pages/Exercicios'
import Usuarios from './pages/Usuarios'

export default function App() {
  const { usuario, verificando } = useAutenticacao()

  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b border-borda bg-superficie px-6 py-[0.8rem]">
        <Link to="/" className="font-[650] text-texto">
          Agrupamentos de estratégias
        </Link>
        {!verificando && <MenuConta />}
      </header>
      <main className="mx-auto max-w-[1200px] p-6">
        {verificando ? (
          <p className={vazio}>Carregando…</p>
        ) : (
          <Routes key={usuario?.id ?? 'visitante'}>
            <Route path="/" element={<Exercicios />} />
            <Route path="/exercicios/:id" element={<Exercicio />} />
            <Route path="/agrupamentos/:id" element={<Agrupamento />} />
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/conta" element={<SoLogado><Conta /></SoLogado>} />
            <Route path="/usuarios" element={<SoLogado><Usuarios /></SoLogado>} />
            <Route path="*" element={<p className={vazio}>Página não encontrada.</p>} />
          </Routes>
        )}
      </main>
    </>
  )
}

function MenuConta() {
  const { usuario, sair } = useAutenticacao()
  const { pathname } = useLocation()
  const navegar = useNavigate()

  if (!usuario) {
    if (pathname === '/entrar') return null
    return <Link to={linkEntrar(pathname)}>Entrar</Link>
  }

  async function aoSair() {
    try {
      await sair()
      navegar('/')
    } catch (e) {
      window.alert(textoDoErro(e))
    }
  }

  return (
    <nav className="flex items-center gap-4 text-[0.95rem]">
      {usuario.admin && <Link to="/usuarios">Usuários</Link>}
      <Link to="/conta" title={usuario.email}>
        {usuario.nome}
      </Link>
      <button className={botaoLink} onClick={aoSair}>
        Sair
      </button>
    </nav>
  )
}

function SoLogado({ children }: { children: ReactNode }) {
  const { usuario } = useAutenticacao()
  const { pathname } = useLocation()
  return usuario ? children : <Navigate to={linkEntrar(pathname)} replace />
}
