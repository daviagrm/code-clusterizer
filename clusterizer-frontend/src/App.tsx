import { Link, Route, Routes } from 'react-router-dom'
import Agrupamento from './pages/Agrupamento'
import Comparacao from './pages/Comparacao'
import Exercicio from './pages/Exercicio'
import Exercicios from './pages/Exercicios'

export default function App() {
  return (
    <>
      <header className="topo">
        <Link to="/" className="marca">
          Agrupamentos de estratégias
        </Link>
      </header>
      <main className="conteudo">
        <Routes>
          <Route path="/" element={<Exercicios />} />
          <Route path="/exercicios/:id" element={<Exercicio />} />
          <Route path="/agrupamentos/:id" element={<Agrupamento />} />
          <Route path="/comparar" element={<Comparacao />} />
          <Route path="*" element={<p className="vazio">Página não encontrada.</p>} />
        </Routes>
      </main>
    </>
  )
}
