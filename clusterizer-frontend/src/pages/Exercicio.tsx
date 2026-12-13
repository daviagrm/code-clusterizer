import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { formatarData, useBusca } from '../api'
import { CaixaSelecao } from '../components/Campos'
import Estado from '../components/Estado'
import Importacao from '../components/Importacao'
import type {
  Agrupamento,
  AgrupamentoResumo,
  Exercicio as TipoExercicio,
} from '../tipos'

export default function Exercicio() {
  const { id = '' } = useParams()
  const navegar = useNavigate()
  const exercicio = useBusca<TipoExercicio>(`/exercicios/${id}`)
  const agrupamentos = useBusca<AgrupamentoResumo[]>(`/exercicios/${id}/agrupamentos`)
  const [selecionados, setSelecionados] = useState<number[]>([])
  const [importando, setImportando] = useState(false)

  const aoImportar = (criado: Agrupamento | null) => {
    if (criado) return navegar(`/agrupamentos/${criado.id}`)
    setImportando(false)
    exercicio.recarregar()
    agrupamentos.recarregar()
  }

  const alternar = (agrId: number) =>
    setSelecionados((atual) =>
      atual.includes(agrId)
        ? atual.filter((x) => x !== agrId)
        : [...atual, agrId].slice(-2), // no máximo dois
    )

  if (!exercicio.dados) return <Estado erro={exercicio.erro} carregando={exercicio.carregando} />
  const ex = exercicio.dados
  const lista = agrupamentos.dados

  return (
    <>
      <nav className="trilha">
        <Link to="/">Exercícios</Link> / <span>{ex.titulo}</span>
      </nav>
      <h1>{ex.titulo}</h1>
      {ex.enunciado && <p className="enunciado">{ex.enunciado}</p>}
      <div className="cabecalho-secao">
        <p className="meta">{ex.n_submissoes} submissões</p>
        {!importando && (
          <button onClick={() => setImportando(true)}>Importar códigos / agrupamento</button>
        )}
      </div>
      {importando && (
        <Importacao
          exercicioId={id}
          aoConcluir={aoImportar}
          aoCancelar={() => setImportando(false)}
        />
      )}

      <div className="cabecalho-secao">
        <h2>Agrupamentos</h2>
        <button
          disabled={selecionados.length !== 2}
          onClick={() => {
            const [a, b] = [...selecionados].sort((x, y) => x - y) // mais antigo primeiro
            navegar(`/comparar?a=${a}&b=${b}`)
          }}
        >
          Comparar selecionados ({selecionados.length}/2)
        </button>
      </div>

      <Estado erro={agrupamentos.erro} carregando={agrupamentos.carregando} />
      {lista?.length === 0 && (
        <p className="vazio">Nenhum agrupamento recebido para este exercício.</p>
      )}
      {lista && lista.length > 0 && (
        <table className="tabela">
          <thead>
            <tr>
              <th className="caixa"></th>
              <th>Modelo</th>
              <th>Observação</th>
              <th>Data</th>
              <th className="num">Grupos</th>
              <th className="num">Agrupadas</th>
              <th className="num">Descrições</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((a) => (
              <tr key={a.id}>
                <td className="caixa">
                  <CaixaSelecao
                    aria-label={`Selecionar ${a.modelo} para comparar`}
                    checked={selecionados.includes(a.id)}
                    onCheckedChange={() => alternar(a.id)}
                  />
                </td>
                <td>
                  <Link to={`/agrupamentos/${a.id}`}>{a.modelo}</Link>
                </td>
                <td className="secundario">{a.observacao ?? '—'}</td>
                <td className="secundario">{formatarData(a.criado_em)}</td>
                <td className="num">{a.n_grupos}</td>
                <td className="num">
                  {a.n_agrupadas}/{ex.n_submissoes}
                </td>
                <td className="num">{a.n_descricoes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
