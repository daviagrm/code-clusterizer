import { useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { buscar, textoDoErro, useBusca } from '../api'
import {
  type AgrupamentoLido,
  EXEMPLO_DESCRICOES,
  EXTENSOES_AGRUPAMENTO,
  type Leitura,
  lerCodigos,
  lerEntradaAgrupamento,
  lerEntradaDescricoes,
} from '../importacao'
import type {
  Agrupamento,
  AgrupamentoCriar,
  DescricaoEntrada,
  ImportacaoSaida,
  SubmissaoEntrada,
  SubmissaoResumo,
} from '../tipos'
import { CampoTexto } from './Campos'
import EntradaColavel from './EntradaColavel'

interface Props {
  exercicioId: string
  /** Recebe o agrupamento criado, ou null se só foram importados códigos. */
  aoConcluir: (criado: Agrupamento | null) => void
  aoCancelar: () => void
}

interface ValoresImportacao {
  codigos: SubmissaoEntrada[]
  agrupamento: Leitura<AgrupamentoLido> | null
  descricoes: Leitura<DescricaoEntrada[]> | null
  modelo: string
  observacao: string
}

const VALORES_INICIAIS: ValoresImportacao = {
  codigos: [],
  agrupamento: null,
  descricoes: null,
  modelo: '',
  observacao: '',
}

/**
 * Importa, para um exercício, os arquivos de código (viram submissões) e/ou um
 * agrupamento em JSON, CSV ou XLSX — ou colado direto de uma planilha —, junto com as
 * descrições individuais dos códigos feitas pela IA. Mostra uma prévia antes de gravar.
 */
export default function Importacao({ exercicioId, aoConcluir, aoCancelar }: Props) {
  const existentes = useBusca<SubmissaoResumo[]>(`/exercicios/${exercicioId}/submissoes`)
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ValoresImportacao>({ defaultValues: VALORES_INICIAIS })
  const [codigos, agr, desc] = useWatch({
    control,
    name: ['codigos', 'agrupamento', 'descricoes'],
  })

  async function escolherCodigos(lista: FileList | null) {
    clearErrors('root')
    // Ignora arquivos ocultos (ex.: .DS_Store) quando uma pasta inteira é escolhida.
    const arquivos = [...(lista ?? [])].filter((a) => !a.name.startsWith('.'))
    setValue('codigos', await lerCodigos(arquivos))
  }

  const agrupamento = agr?.dados
  const descricoes = desc?.dados

  const previa = useMemo(() => {
    const ids = new Set((existentes.dados ?? []).map((s) => s.identificador))
    const novas = codigos.filter((c) => !ids.has(c.identificador)).length
    const conhecidos = new Set([...ids, ...codigos.map((c) => c.identificador)])
    const grupos = agrupamento?.grupos ?? []
    const contagem = new Map<string, number>()
    grupos.forEach((g) =>
      new Set(g.submissoes).forEach((i) => contagem.set(i, (contagem.get(i) ?? 0) + 1)),
    )
    const descritas = new Set((descricoes ?? []).map((d) => d.identificador))
    return {
      descDesconhecidas: [...descritas].filter((i) => !conhecidos.has(i)).sort(),
      semDescricao: descricoes ? [...contagem.keys()].filter((i) => !descritas.has(i)).sort() : [],
      novas,
      atualizadas: codigos.length - novas,
      repetidosNoUpload: codigos.length - new Set(codigos.map((c) => c.identificador)).size,
      desconhecidos: [...contagem.keys()].filter((i) => !conhecidos.has(i)).sort(),
      duplicadas: [...contagem].filter(([, n]) => n > 1).map(([i]) => i).sort(),
      foraDosGrupos: [...conhecidos].filter((i) => !contagem.has(i)).sort(),
    }
  }, [existentes.dados, codigos, agrupamento, descricoes])

  // Bloqueios que já aparecem na prévia; o modelo é validado pelo próprio campo.
  const podeEnviar =
    !isSubmitting &&
    !existentes.carregando &&
    !agr?.erro &&
    !desc?.erro &&
    (codigos.length > 0 || Boolean(agrupamento)) &&
    (!agrupamento || previa.desconhecidos.length === 0) &&
    (!descricoes || (Boolean(agrupamento) && previa.descDesconhecidas.length === 0))

  async function enviar(valores: ValoresImportacao) {
    const lido = valores.agrupamento?.dados
    try {
      if (valores.codigos.length > 0) {
        await buscar<ImportacaoSaida>(`/exercicios/${exercicioId}/submissoes`, {
          metodo: 'POST',
          corpo: valores.codigos,
        })
      }
      let criado: Agrupamento | null = null
      if (lido) {
        const corpo: AgrupamentoCriar = {
          exercicio_id: Number(exercicioId),
          modelo: valores.modelo.trim(),
          observacao: valores.observacao.trim() || null,
          resposta_llm: lido.resposta_llm,
          grupos: lido.grupos,
          descricoes: valores.descricoes?.dados ?? [],
        }
        criado = await buscar<Agrupamento>('/agrupamentos', { metodo: 'POST', corpo })
      }
      aoConcluir(criado)
    } catch (e) {
      setError('root.servidor', { message: textoDoErro(e) })
      existentes.recarregar() // as submissões podem ter sido gravadas mesmo assim
    }
  }

  return (
    <form className="painel importacao" onSubmit={handleSubmit(enviar)} noValidate>
      <h2>Importar</h2>

      <fieldset>
        <legend>1. Códigos das submissões</legend>
        <p className="dica">
          Opcional se as submissões já estiverem cadastradas. O nome de cada arquivo vira o
          identificador (ex.: <code>5465_2840_4581.log</code>), que é o que o agrupamento
          referencia. Reenviar um arquivo com o mesmo nome atualiza o código.
        </p>
        <div className="botoes-arquivo">
          <label className="botao-secundario">
            Escolher arquivos…
            <input type="file" multiple hidden onChange={(e) => escolherCodigos(e.target.files)} />
          </label>
          <label className="botao-secundario">
            Escolher pasta…
            <input
              type="file"
              webkitdirectory=""
              hidden
              onChange={(e) => escolherCodigos(e.target.files)}
            />
          </label>
          {codigos.length > 0 && (
            <span className="secundario">
              {codigos.length} arquivo(s): {previa.novas} nova(s), {previa.atualizadas} já
              cadastrada(s){' '}
              <button type="button" className="link" onClick={() => setValue('codigos', [])}>
                limpar
              </button>
            </span>
          )}
        </div>
        {previa.repetidosNoUpload > 0 && (
          <p className="aviso">
            {previa.repetidosNoUpload} arquivo(s) com nome repetido (em subpastas diferentes).
            Só o último de cada nome será guardado.
          </p>
        )}
      </fieldset>

      <fieldset>
        <legend>2. Agrupamento</legend>
        <p className="dica">
          JSON no formato do LLM (<code>grupos</code> com <code>rotulo</code>,{' '}
          <code>descricao</code>, <code>atende_ao_enunciado</code> e <code>codigos</code>) ou
          planilha (.csv/.xlsx) com as colunas <code>grupo</code>, <code>codigo</code> e,
          opcionalmente, <code>descricao</code> e <code>atende_ao_enunciado</code>.
        </p>
        <Controller
          name="agrupamento"
          control={control}
          render={({ field }) => (
            <EntradaColavel
              accept={EXTENSOES_AGRUPAMENTO}
              rotulo={
                '…ou cole aqui o texto JSON (ex.: a resposta do LLM, mesmo com texto em volta) ou ' +
                'as células copiadas do Excel/Google Sheets, incluindo a linha de cabeçalho:'
              }
              placeholder={
                '{"grupos": [{"rotulo": "Grupo A", "descricao": "Usa laço for", ' +
                '"atende_ao_enunciado": true, "codigos": ["5465_2840_4581.log"]}]}\n\n' +
                'ou\n\ngrupo\tcodigo\tdescricao\nGrupo A\t5465_2840_4581.log\tUsa laço for'
              }
              erro={field.value?.erro}
              aoEscolher={async (entrada) => {
                clearErrors('root')
                const leitura = await lerEntradaAgrupamento(entrada)
                field.onChange(leitura)
                // O JSON pode trazer modelo e observação: preenche os campos com eles.
                if (leitura?.dados?.modelo) setValue('modelo', leitura.dados.modelo)
                if (leitura?.dados?.observacao) setValue('observacao', leitura.dados.observacao)
              }}
            />
          )}
        />

        {agrupamento && (
          <>
            <div className="campos">
              <CampoTexto
                rotulo="Modelo *"
                erro={errors.modelo?.message}
                placeholder="ex.: gpt-5-mini, humano"
                maxLength={100}
                {...register('modelo', {
                  validate: (v, valores) =>
                    !valores.agrupamento?.dados || v.trim() !== '' || 'Informe o modelo.',
                })}
              />
              <CampoTexto
                rotulo="Observação"
                placeholder="ex.: prompt v3, temperatura 0"
                {...register('observacao')}
              />
            </div>

            <table className="tabela compacta">
              <thead>
                <tr>
                  <th>Grupo</th>
                  <th>Atende ao enunciado</th>
                  <th className="num">Submissões</th>
                </tr>
              </thead>
              <tbody>
                {agrupamento.grupos.map((g, i) => (
                  <tr key={i}>
                    <td title={g.descricao ?? ''}>{g.nome}</td>
                    <td>
                      <Atende valor={g.atende_ao_enunciado} />
                    </td>
                    <td className="num">{g.submissoes.length}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {previa.desconhecidos.length > 0 && (
              <p className="erro">
                {previa.desconhecidos.length} identificador(es) não existem neste exercício.
                Escolha os arquivos de código acima ou corrija o agrupamento:{' '}
                {previa.desconhecidos.join(', ')}
              </p>
            )}
            {previa.duplicadas.length > 0 && (
              <p className="aviso">Em mais de um grupo: {previa.duplicadas.join(', ')}</p>
            )}
            {previa.desconhecidos.length === 0 && previa.foraDosGrupos.length > 0 && (
              <p className="aviso">
                {previa.foraDosGrupos.length} submissão(ões) do exercício ficarão fora dos
                grupos: {previa.foraDosGrupos.join(', ')}
              </p>
            )}
          </>
        )}
      </fieldset>

      <fieldset>
        <legend>3. Descrições da IA (opcional)</legend>
        <p className="dica">
          As descrições individuais de cada código que serviram de base para o agrupamento,
          em JSON: <code>codigo_id</code>, <code>descricao</code> e{' '}
          <code>atende_ao_enunciado</code> (aceita o formato{' '}
          <code>[{'{'}"data": [...]{'}'}]</code> como vem do LLM). Ficam guardadas junto
          com o agrupamento acima e aparecem ao lado de cada código.
        </p>
        <Controller
          name="descricoes"
          control={control}
          render={({ field }) => (
            <EntradaColavel
              accept=".json,.txt"
              rotulo="…ou cole aqui o JSON das descrições:"
              placeholder={EXEMPLO_DESCRICOES}
              erro={field.value?.erro}
              aoEscolher={async (entrada) => {
                clearErrors('root')
                field.onChange(await lerEntradaDescricoes(entrada))
              }}
            />
          )}
        />
        {descricoes && <p className="secundario">{descricoes.length} descrição(ões) lida(s).</p>}
        {descricoes && !agrupamento && (
          <p className="aviso">
            As descrições são guardadas junto com um agrupamento: informe o agrupamento acima.
            Para um agrupamento já importado, use “Importar descrições” na página dele.
          </p>
        )}
        {previa.descDesconhecidas.length > 0 && (
          <p className="erro">
            {previa.descDesconhecidas.length} descrição(ões) de códigos que não existem neste
            exercício: {previa.descDesconhecidas.join(', ')}
          </p>
        )}
        {agrupamento && previa.semDescricao.length > 0 && (
          <p className="aviso">
            {previa.semDescricao.length} submissão(ões) agrupada(s) sem descrição:{' '}
            {previa.semDescricao.join(', ')}
          </p>
        )}
      </fieldset>

      {errors.root?.servidor && <p className="erro">{errors.root.servidor.message}</p>}
      <div className="acoes">
        <button type="button" className="botao-secundario" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" disabled={!podeEnviar}>
          {isSubmitting ? 'Importando…' : 'Importar'}
        </button>
      </div>
    </form>
  )
}

export function Atende({ valor }: { valor: boolean | null }) {
  if (valor === true) return <span className="selo sim">atende</span>
  if (valor === false) return <span className="selo nao">não atende</span>
  return <span className="secundario">—</span>
}
