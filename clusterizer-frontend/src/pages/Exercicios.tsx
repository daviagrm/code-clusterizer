import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { buscar, textoDoErro, useBusca } from '../api'
import { CampoAreaTexto, CampoTexto } from '../components/Campos'
import Estado from '../components/Estado'
import type { Exercicio, ExercicioCriar } from '../tipos'

export default function Exercicios() {
  const { dados, erro, carregando } = useBusca<Exercicio[]>('/exercicios')
  const [criando, setCriando] = useState(false)

  return (
    <>
      <div className="cabecalho-secao topo-pagina">
        <h1>Exercícios</h1>
        {!criando && <button onClick={() => setCriando(true)}>Novo exercício</button>}
      </div>
      {criando && <NovoExercicio aoCancelar={() => setCriando(false)} />}
      <Estado erro={erro} carregando={carregando} />
      {dados?.length === 0 && !criando && (
        <p className="vazio">
          Nenhum exercício ainda. Crie um em “Novo exercício” e importe os códigos e o
          agrupamento na página dele.
        </p>
      )}
      {dados && dados.length > 0 && (
        <table className="tabela">
          <thead>
            <tr>
              <th>Exercício</th>
              <th className="num">Submissões</th>
              <th className="num">Agrupamentos</th>
            </tr>
          </thead>
          <tbody>
            {dados.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link to={`/exercicios/${e.id}`}>{e.titulo}</Link>
                </td>
                <td className="num">{e.n_submissoes}</td>
                <td className="num">{e.n_agrupamentos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

interface ValoresNovoExercicio {
  titulo: string
  enunciado: string
}

function NovoExercicio({ aoCancelar }: { aoCancelar: () => void }) {
  const navegar = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ValoresNovoExercicio>({ defaultValues: { titulo: '', enunciado: '' } })

  async function enviar({ titulo, enunciado }: ValoresNovoExercicio) {
    try {
      const corpo: ExercicioCriar = { titulo: titulo.trim(), enunciado: enunciado.trim() || null }
      const criado = await buscar<Exercicio>('/exercicios', { metodo: 'POST', corpo })
      navegar(`/exercicios/${criado.id}`)
    } catch (e) {
      setError('root.servidor', { message: textoDoErro(e) })
    }
  }

  return (
    <form className="painel importacao" onSubmit={handleSubmit(enviar)} noValidate>
      <h2>Novo exercício</h2>
      <div className="campos">
        <CampoTexto
          rotulo="Título *"
          erro={errors.titulo?.message}
          maxLength={200}
          {...register('titulo', {
            validate: (v) => v.trim() !== '' || 'Informe o título.',
          })}
        />
      </div>
      <CampoAreaTexto
        className="campo-largo"
        rotulo="Enunciado"
        rows={4}
        {...register('enunciado')}
      />
      {errors.root?.servidor && <p className="erro">{errors.root.servidor.message}</p>}
      <div className="acoes">
        <button type="button" className="botao-secundario" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Criando…' : 'Criar'}
        </button>
      </div>
    </form>
  )
}
