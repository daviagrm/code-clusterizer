import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { buscar, textoDoErro, useBusca } from '../api'
import { useAutenticacao } from '../autenticacao'
import { CampoAreaTexto, CampoTexto } from '../components/Campos'
import Estado from '../components/Estado'
import {
  acoes,
  botao,
  botaoSecundario,
  cabecalhoSecao,
  campos,
  textoErro,
  formulario,
  Tabela,
  Td,
  Th,
  vazio,
  SeloPublico,
} from '../components/ui'
import type { Exercicio, ExercicioCriar } from '../tipos'

export default function Exercicios() {
  const { usuario } = useAutenticacao()
  const { dados, erro, carregando } = useBusca<Exercicio[]>('/exercicios')
  const [criando, setCriando] = useState(false)

  return (
    <>
      <div className={cabecalhoSecao}>
        <h1>{usuario ? 'Exercícios' : 'Exercícios públicos'}</h1>
        {usuario && !criando && (
          <button className={botao} onClick={() => setCriando(true)}>
            Novo exercício
          </button>
        )}
      </div>
      {criando && <NovoExercicio aoCancelar={() => setCriando(false)} />}
      <Estado erro={erro} carregando={carregando} />
      {dados?.length === 0 && !criando && (
        <p className={vazio}>
          {usuario
            ? 'Nenhum exercício ainda. Crie um em “Novo exercício” e importe os códigos e o agrupamento na página dele.'
            : 'Nenhum exercício público no momento. Entre para ver todos.'}
        </p>
      )}
      {dados && dados.length > 0 && (
        <Tabela>
          <thead>
            <tr>
              <Th>Exercício</Th>
              <Th num>Submissões</Th>
              <Th num>Agrupamentos</Th>
            </tr>
          </thead>
          <tbody>
            {dados.map((e) => (
              <tr key={e.id}>
                <Td>
                  <Link to={`/exercicios/${e.id}`}>{e.titulo}</Link>
                  {usuario && e.publico && <> <SeloPublico /></>}
                </Td>
                <Td num>{e.n_submissoes}</Td>
                <Td num>{e.n_agrupamentos}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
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
    <form className={formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <h2>Novo exercício</h2>
      <div className={campos}>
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
        className="mb-[0.8rem]"
        classeControle="w-full resize-none"
        rotulo="Enunciado"
        rows={4}
        {...register('enunciado')}
      />
      {errors.root?.servidor && <p className={textoErro}>{errors.root.servidor.message}</p>}
      <div className={acoes}>
        <button type="button" className={botaoSecundario} onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className={botao} disabled={isSubmitting}>
          {isSubmitting ? 'Criando…' : 'Criar'}
        </button>
      </div>
    </form>
  )
}
