import { useCallback, useEffect, useState } from 'react'

const BASE = import.meta.env.VITE_API_URL ?? '/api'

const SEM_CONEXAO = 'Não foi possível conectar à API. Ela está rodando?'

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly status: number,
  ) {
    super(mensagem)
  }
}

interface OpcoesBusca {
  signal?: AbortSignal
  metodo?: Metodo
  corpo?: unknown
}

export async function buscar<T>(
  caminho: string,
  { signal, metodo = 'GET', corpo }: OpcoesBusca = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  const opcoes: RequestInit = { signal, method: metodo, headers, credentials: 'include' }
  if (corpo !== undefined) {
    headers['Content-Type'] = 'application/json'
    opcoes.body = JSON.stringify(corpo)
  }

  let resposta: Response
  try {
    resposta = await fetch(BASE + caminho, opcoes)
  } catch (erro) {
    if (eAbortado(erro)) throw erro
    throw new Error(SEM_CONEXAO)
  }
  if ([502, 503, 504].includes(resposta.status)) throw new Error(SEM_CONEXAO)
  if (!resposta.ok) {
    let mensagem = `Erro ${resposta.status}`
    try {
      mensagem = mensagemDeErro(await resposta.json()) ?? mensagem
    } catch {
    }
    throw new ErroApi(mensagem, resposta.status)
  }
  return (resposta.status === 204 ? null : await resposta.json()) as T
}

interface CorpoErro {
  detail?:
    | string
    | { mensagem?: string; identificadores?: string[] }
    | { loc?: (string | number)[]; msg: string }[]
}

function mensagemDeErro({ detail }: CorpoErro): string | null {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((e) => `${e.loc?.slice(1).join('.')}: ${e.msg}`).join('; ')
  }
  if (detail?.mensagem) {
    const ids = detail.identificadores?.join(', ')
    return ids ? `${detail.mensagem} ${ids}` : detail.mensagem
  }
  return null
}

const eAbortado = (erro: unknown) => (erro as { name?: unknown } | null)?.name === 'AbortError'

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

export function useAlteracao() {
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const alterar = useCallback(async (caminho: string, corpo: unknown, depois: () => void) => {
    setSalvando(true)
    setErro(null)
    try {
      await buscar(caminho, { metodo: 'PATCH', corpo })
      depois()
    } catch (e) {
      setErro(textoDoErro(e))
    } finally {
      setSalvando(false)
    }
  }, [])
  return { salvando, erro, alterar }
}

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
