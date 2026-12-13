import { useCallback, useEffect, useState } from 'react'

// Em produção, defina VITE_API_URL (ex.: https://servidor/api) no .env do front.
const BASE = import.meta.env.VITE_API_URL ?? '/api'

// Só se a API tiver API_KEY definida. Atenção: o valor fica visível no bundle do front.
const CHAVE = import.meta.env.VITE_API_KEY

const SEM_CONEXAO = 'Não foi possível conectar à API. Ela está rodando?'

type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE'

interface OpcoesBusca {
  signal?: AbortSignal
  metodo?: Metodo
  corpo?: unknown
}

/**
 * Chama a API e devolve o JSON da resposta (null em 204). `T` é o formato esperado:
 * não há validação em tempo de execução, então ele precisa bater com o schema da API.
 */
export async function buscar<T>(
  caminho: string,
  { signal, metodo = 'GET', corpo }: OpcoesBusca = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  const opcoes: RequestInit = { signal, method: metodo, headers }
  if (corpo !== undefined) {
    headers['Content-Type'] = 'application/json'
    opcoes.body = JSON.stringify(corpo)
  }
  if (CHAVE && metodo !== 'GET') headers['X-API-Key'] = CHAVE

  let resposta: Response
  try {
    resposta = await fetch(BASE + caminho, opcoes)
  } catch (erro) {
    if (eAbortado(erro)) throw erro
    throw new Error(SEM_CONEXAO)
  }
  // 502–504: o proxy (Vite ou servidor web) não alcançou a API.
  if ([502, 503, 504].includes(resposta.status)) throw new Error(SEM_CONEXAO)
  if (!resposta.ok) {
    let mensagem = `Erro ${resposta.status}`
    try {
      mensagem = mensagemDeErro(await resposta.json()) ?? mensagem
    } catch {
      /* resposta sem JSON */
    }
    throw new Error(mensagem)
  }
  return (resposta.status === 204 ? null : await resposta.json()) as T
}

/** Formatos de `detail` que o FastAPI devolve. */
interface CorpoErro {
  detail?:
    | string
    | { mensagem?: string; identificadores?: string[] }
    | { loc?: (string | number)[]; msg: string }[]
}

/** Extrai uma mensagem legível do `detail` do FastAPI. */
function mensagemDeErro({ detail }: CorpoErro): string | null {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    // Erros de validação do Pydantic
    return detail.map((e) => `${e.loc?.slice(1).join('.')}: ${e.msg}`).join('; ')
  }
  if (detail?.mensagem) {
    const ids = detail.identificadores?.join(', ')
    return ids ? `${detail.mensagem} ${ids}` : detail.mensagem
  }
  return null
}

const eAbortado = (erro: unknown) => (erro as { name?: unknown } | null)?.name === 'AbortError'

/** Mensagem de um erro capturado em `catch` (que o TypeScript tipa como `unknown`). */
export const textoDoErro = (erro: unknown) =>
  erro instanceof Error ? erro.message : String(erro)

interface EstadoBusca<T> {
  dados: T | null
  erro: string | null
  carregando: boolean
}

export interface ResultadoBusca<T> extends EstadoBusca<T> {
  recarregar: () => void
}

/** Busca `caminho` na API e devolve { dados, erro, carregando, recarregar }. */
export function useBusca<T>(caminho: string | null): ResultadoBusca<T> {
  const [estado, setEstado] = useState<EstadoBusca<T>>({
    dados: null,
    erro: null,
    carregando: true,
  })
  const [versao, setVersao] = useState(0)
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])

  useEffect(() => {
    if (!caminho) return
    const controle = new AbortController()
    setEstado((e) => ({ ...e, erro: null, carregando: true }))
    buscar<T>(caminho, { signal: controle.signal })
      .then((dados) => setEstado({ dados, erro: null, carregando: false }))
      .catch((erro: unknown) => {
        if (!eAbortado(erro)) {
          setEstado({ dados: null, erro: textoDoErro(erro), carregando: false })
        }
      })
    return () => controle.abort()
  }, [caminho, versao])

  return { ...estado, recarregar }
}

const formatoData = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

export const formatarData = (iso: string) => formatoData.format(new Date(iso))
