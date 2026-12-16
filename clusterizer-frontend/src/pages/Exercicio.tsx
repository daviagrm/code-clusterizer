import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { buscar, formatarData, textoDoErro, useBusca } from '../api'
import { useAutenticacao } from '../autenticacao'
import Estado from '../components/Estado'
import Importacao from '../components/Importacao'
import {
  aviso,
  botao,
  botaoLink,
  botaoSecundario,
  cabecalhoSecao,
  cx,
  Tabela,
  Td,
  textoErro,
  textoLivre,
  Th,
  trilha,
  vazio,
} from '../components/ui'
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
  const { usuario } = useAutenticacao()
  const [importando, setImportando] = useState(false)

  const aoImportar = (criado: Agrupamento | null) => {
    if (criado) return navegar(`/agrupamentos/${criado.id}`)
    setImportando(false)
    exercicio.recarregar()
    agrupamentos.recarregar()
  }

  if (!exercicio.dados) return <Estado erro={exercicio.erro} carregando={exercicio.carregando} />
  const ex = exercicio.dados
  const lista = agrupamentos.dados

  return (
    <>
      <nav className={trilha}>
        <Link to="/">Exercícios</Link> / <span>{ex.titulo}</span>
      </nav>
      <h1>{ex.titulo}</h1>
      {usuario && <Visibilidade exercicio={ex} aoMudar={exercicio.recarregar} />}
      {ex.enunciado && <p className={cx(textoLivre, 'my-4')}>{ex.enunciado}</p>}
      <div className={cx(cabecalhoSecao, 'mt-6')}>
        <p className="m-0 text-secundario">{ex.n_submissoes} submissões</p>
        {usuario && !importando && (
          <button className={botao} onClick={() => setImportando(true)}>Importar códigos / agrupamento</button>
        )}
      </div>
      {importando && (
        <Importacao
          exercicioId={id}
          aoConcluir={aoImportar}
          aoCancelar={() => setImportando(false)}
        />
      )}

      <h2 className="mt-6">Agrupamentos</h2>

      <Estado erro={agrupamentos.erro} carregando={agrupamentos.carregando} />
      {lista?.length === 0 && (
        <p className={vazio}>Nenhum agrupamento recebido para este exercício.</p>
      )}
      {lista && lista.length > 0 && (
        <Tabela>
          <thead>
            <tr>
              <Th>Modelo</Th>
              <Th>Observação</Th>
              <Th>Data</Th>
              <Th num>Grupos</Th>
              <Th num>Agrupadas</Th>
              <Th num>Descrições</Th>
            </tr>
          </thead>
          <tbody>
            {lista.map((a) => (
              <tr key={a.id}>
                <Td>
                  <Link to={`/agrupamentos/${a.id}`}>{a.modelo}</Link>
                </Td>
                <Td className="text-secundario">{a.observacao ?? '—'}</Td>
                <Td className="text-secundario">{formatarData(a.criado_em)}</Td>
                <Td num>{a.n_grupos}</Td>
                <Td num>
                  {a.n_agrupadas}/{ex.n_submissoes}
                </Td>
                <Td num>{a.n_descricoes || '—'}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </>
  )
}

function Visibilidade({ exercicio, aoMudar }: { exercicio: TipoExercicio; aoMudar: () => void }) {
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function mudar(publico: boolean) {
    if (
      publico &&
      !window.confirm(
        'Qualquer pessoa com o link vai poder ver o enunciado, os códigos dos alunos e os ' +
          'agrupamentos deste exercício, sem login. Tornar público?',
      )
    )
      return
    setSalvando(true)
    setErro(null)
    try {
      await buscar(`/exercicios/${exercicio.id}`, { metodo: 'PATCH', corpo: { publico } })
      aoMudar()
    } catch (e) {
      setErro(textoDoErro(e))
    } finally {
      setSalvando(false)
    }
  }

  async function copiarLink() {
    await navigator.clipboard.writeText(window.location.href)
    setCopiado(true)
  }

  if (!exercicio.publico)
    return (
      <>
        <p className="my-4 text-secundario">
          Privado: só quem entra no site vê.{' '}
          <button className={botaoLink} disabled={salvando} onClick={() => mudar(true)}>
            tornar público
          </button>
        </p>
        {erro && <p className={textoErro}>{erro}</p>}
      </>
    )

  return (
    <div className={cx(aviso, 'flex flex-wrap items-center justify-between gap-3')}>
      <span>
        <strong>Público:</strong> qualquer pessoa com o link vê esta página e os agrupamentos,
        sem login.
      </span>
      <span className="flex gap-2">
        <button className={botaoSecundario} onClick={copiarLink}>
          {copiado ? 'Link copiado' : 'Copiar link'}
        </button>
        <button className={botaoSecundario} disabled={salvando} onClick={() => mudar(false)}>
          Tornar privado
        </button>
      </span>
      {erro && <p className={cx(textoErro, 'basis-full')}>{erro}</p>}
    </div>
  )
}
