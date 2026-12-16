import { useCallback, useEffect, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { buscar, formatarData, textoDoErro, useBusca } from '../api'
import { useAutenticacao } from '../autenticacao'
import Bolhas from '../components/Bolhas'
import CodigoFonte from '../components/CodigoFonte'
import EntradaColavel from '../components/EntradaColavel'
import Estado from '../components/Estado'
import {
  acoes,
  Atende,
  aviso,
  botao,
  botaoLink,
  botaoSecundario,
  cx,
  dica,
  textoErro,
  textoLivre,
  formulario,
  painel,
  trilha,
  vazio,
} from '../components/ui'
import { EXEMPLO_DESCRICOES, type Leitura, lerEntradaDescricoes } from '../importacao'
import type {
  Agrupamento as TipoAgrupamento,
  Descricao,
  DescricaoEntrada,
  Submissao as TipoSubmissao,
} from '../tipos'

export default function Agrupamento() {
  const { id } = useParams()
  const { usuario } = useAutenticacao()
  const { dados: agr, erro, carregando, recarregar } = useBusca<TipoAgrupamento>(
    `/agrupamentos/${id}`,
  )
  const [grupoSel, setGrupoSel] = useState(0)
  const [submissaoSel, setSubmissaoSel] = useState<string | null>(null)
  const [importandoDescricoes, setImportandoDescricoes] = useState(false)

  useEffect(() => {
    setGrupoSel(0)
    setSubmissaoSel(null)
  }, [id])

  const descricoes = useMemo(
    () => new Map<string, Descricao>((agr?.descricoes ?? []).map((d) => [d.submissao_id, d])),
    [agr],
  )

  const selecionarGrupo = useCallback((indice: number) => {
    setGrupoSel(indice)
    setSubmissaoSel(null)
  }, [])

  const selecionarSubmissao = useCallback((indiceGrupo: number, submissaoId: string) => {
    setGrupoSel(indiceGrupo)
    setSubmissaoSel(submissaoId)
  }, [])

  if (!agr) return <Estado erro={erro} carregando={carregando} />
  const grupo = agr.grupos[grupoSel] ?? agr.grupos[0]
  const submissaoAtual = grupo?.submissoes.some((s) => s.id === submissaoSel)
    ? submissaoSel
    : (grupo?.submissoes[0]?.id ?? null)
  const totalAgrupadas = new Set(agr.grupos.flatMap((g) => g.submissoes.map((s) => s.id))).size

  return (
    <>
      <nav className={trilha}>
        <Link to="/">Exercícios</Link> /{' '}
        <Link to={`/exercicios/${agr.exercicio_id}`}>{agr.exercicio_titulo}</Link> /{' '}
        <span>{agr.modelo}</span>
      </nav>
      <h1>{agr.modelo}</h1>
      <p className="my-4 text-secundario">
        {formatarData(agr.criado_em)} · {agr.grupos.length} grupos · {totalAgrupadas} submissões
        agrupadas
        {agr.observacao && <> · {agr.observacao}</>}
        {' · '}
        {agr.descricoes.length > 0
          ? `${agr.descricoes.length} descrições da IA`
          : 'sem descrições da IA'}
        {usuario && !importandoDescricoes && (
          <>
            {' '}
            <button className={botaoLink} onClick={() => setImportandoDescricoes(true)}>
              {agr.descricoes.length > 0 ? 'substituir descrições' : 'importar descrições'}
            </button>
          </>
        )}
      </p>

      {importandoDescricoes && (
        <ImportarDescricoes
          agrupamentoId={agr.id}
          substituindo={agr.descricoes.length > 0}
          aoConcluir={() => {
            setImportandoDescricoes(false)
            recarregar()
          }}
          aoCancelar={() => setImportandoDescricoes(false)}
        />
      )}

      {agr.nao_agrupadas.length > 0 && (
        <p className={aviso}>
          {contar(agr.nao_agrupadas.length)} em nenhum grupo:{' '}
          {agr.nao_agrupadas.map((s) => s.identificador).join(', ')}
        </p>
      )}
      {agr.duplicadas.length > 0 && (
        <p className={aviso}>
          {contar(agr.duplicadas.length)} em mais de um grupo:{' '}
          {agr.duplicadas.map((s) => s.identificador).join(', ')}
        </p>
      )}

      {agr.exercicio_enunciado && (
        <section className={painel}>
          <h2>Enunciado</h2>
          <p className={textoLivre}>{agr.exercicio_enunciado}</p>
        </section>
      )}

      <section className={painel}>
        <h2>Agrupamentos</h2>
        <p className={dica}>
          Cada bolha é um grupo e cada ponto dentro dela é um código. O tamanho da bolha
          acompanha o número de códigos. Clique numa bolha ou num ponto para abrir.
        </p>
        <Bolhas
          grupos={agr.grupos}
          descricoes={descricoes}
          grupoSel={grupoSel}
          submissaoSel={submissaoAtual}
          aoSelecionarGrupo={selecionarGrupo}
          aoSelecionarSubmissao={selecionarSubmissao}
        />
      </section>

      <section className={painel}>
          {grupo && (
            <>
              <h2>
                Rótulo: {grupo.nome}{' '}
                {grupo.atende_ao_enunciado != null && <Atende valor={grupo.atende_ao_enunciado} />}
              </h2>
              Descrição: {grupo.descricao && <p className="my-4">{grupo.descricao}</p>}
              <div className="mt-[0.6rem] mb-[0.8rem] flex flex-wrap gap-[0.4rem]">

                <h2>Códigos: </h2>
                {grupo.submissoes.map((s) => (
                  <button
                    key={s.id}
                    className={cx(
                      'cursor-pointer rounded-md border border-transparent px-[0.6rem] py-[0.2rem]',
                      'font-mono text-[0.85rem]',
                      s.id === submissaoAtual
                        ? 'bg-destaque text-white'
                        : 'bg-destaque-claro text-destaque',
                    )}
                    onClick={() => setSubmissaoSel(s.id)}
                    title={
                      descricoes.get(s.id)?.atende_ao_enunciado === false
                        ? 'A IA julgou que este código não atende ao enunciado'
                        : undefined
                    }
                  >
                    {s.identificador}
                    {descricoes.get(s.id)?.atende_ao_enunciado === false && ' ✗'}
                  </button>
                ))}
              </div>
              {submissaoAtual ? (
                <Submissao id={submissaoAtual} />
              ) : (
                <p className={vazio}>Grupo sem submissões.</p>
              )}
            </>
          )}
      </section>

      {agr.resposta_llm != null && (
        <details>
          <summary className="cursor-pointer text-secundario">Resposta bruta do LLM</summary>
          <pre className="my-4 max-h-[400px] overflow-auto rounded-md border border-borda bg-superficie p-[0.8rem] text-[0.8rem]">{JSON.stringify(agr.resposta_llm, null, 2)}</pre>
        </details>
      )}
    </>
  )
}

interface ValoresDescricoes {
  descricoes: Leitura<DescricaoEntrada[]> | null
}

const validarDescricoes = (v: Leitura<DescricaoEntrada[]> | null) =>
  Boolean(v?.dados) || (v?.erro ?? 'Escolha um arquivo ou cole o JSON das descrições.')

interface PropsImportarDescricoes {
  agrupamentoId: string
  substituindo: boolean
  aoConcluir: () => void
  aoCancelar: () => void
}

function ImportarDescricoes({
  agrupamentoId,
  substituindo,
  aoConcluir,
  aoCancelar,
}: PropsImportarDescricoes) {
  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ValoresDescricoes>({ defaultValues: { descricoes: null } })

  async function enviar({ descricoes }: ValoresDescricoes) {
    if (!descricoes?.dados) return
    try {
      await buscar<TipoAgrupamento>(`/agrupamentos/${agrupamentoId}/descricoes`, {
        metodo: 'PUT',
        corpo: { descricoes: descricoes.dados },
      })
      aoConcluir()
    } catch (e) {
      setError('root.servidor', { message: textoDoErro(e) })
    }
  }

  return (
    <form className={formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <h2>{substituindo ? 'Substituir' : 'Importar'} descrições da IA</h2>
      <p className={dica}>
        JSON com a descrição individual de cada código (<code>codigo_id</code>,{' '}
        <code>descricao</code> e <code>atende_ao_enunciado</code>), no formato em que o LLM
        devolve.
        {substituindo && ' As descrições atuais deste agrupamento serão substituídas.'}
      </p>
      <Controller
        name="descricoes"
        control={control}
        rules={{ validate: validarDescricoes }}
        render={({ field, fieldState }) => (
          <>
            <EntradaColavel
              accept=".json,.txt"
              rotulo="…ou cole aqui o JSON das descrições:"
              placeholder={EXEMPLO_DESCRICOES}
              erro={field.value?.erro ?? fieldState.error?.message}
              aoEscolher={async (entrada) => {
                clearErrors('root')
                field.onChange(await lerEntradaDescricoes(entrada))
              }}
            />
            {field.value?.dados && (
              <p className="my-4 text-secundario">{field.value.dados.length} descrição(ões) lida(s).</p>
            )}
          </>
        )}
      />
      {errors.root?.servidor && <p className={textoErro}>{errors.root.servidor.message}</p>}
      <div className={acoes}>
        <button type="button" className={botaoSecundario} onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className={botao} disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : 'Salvar descrições'}
        </button>
      </div>
    </form>
  )
}

const contar = (n: number) => (n === 1 ? '1 submissão aparece' : `${n} submissões aparecem`)

function Submissao({ id }: { id: string }) {
  const { dados, erro, carregando } = useBusca<TipoSubmissao>(`/submissoes/${id}`)
  if (!dados || dados.id !== id) return <Estado erro={erro} carregando={carregando} />
  const linguagem = dados.metadados?.linguagem
  return (
    <CodigoFonte
      codigo={dados.codigo}
      linguagem={typeof linguagem === 'string' ? linguagem : undefined}
    />
  )
}
