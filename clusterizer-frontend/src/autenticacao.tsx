import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'
import { buscar, ErroApi } from './api'
import type { Usuario } from './tipos'


interface Autenticacao {
  usuario: Usuario | null
  verificando: boolean
  entrar: (email: string, senha: string) => Promise<void>
  sair: () => Promise<void>
}

const Contexto = createContext<Autenticacao | null>(null)

export function ProvedorAutenticacao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [verificando, setVerificando] = useState(true)

  useEffect(() => {
    const controle = new AbortController()
    buscar<Usuario>('/auth/eu', { signal: controle.signal })
      .then(setUsuario)
      .catch((erro: unknown) => {
        if (erro instanceof ErroApi) setUsuario(null)
      })
      .finally(() => {
        if (!controle.signal.aborted) setVerificando(false)
      })
    return () => controle.abort()
  }, [])

  const entrar = useCallback(async (email: string, senha: string) => {
    setUsuario(await buscar<Usuario>('/auth/login', { metodo: 'POST', corpo: { email, senha } }))
  }, [])

  const sair = useCallback(async () => {
    await buscar('/auth/logout', { metodo: 'POST' })
    setUsuario(null)
  }, [])

  return (
    <Contexto value={{ usuario, verificando, entrar, sair }}>{children}</Contexto>
  )
}

export function useAutenticacao(): Autenticacao {
  const contexto = useContext(Contexto)
  if (!contexto) throw new Error('useAutenticacao precisa estar dentro de ProvedorAutenticacao')
  return contexto
}

export const linkEntrar = (caminho: string) =>
  caminho === '/' ? '/entrar' : `/entrar?volta=${encodeURIComponent(caminho)}`

export const destinoSeguro = (volta: string | null) =>
  volta && /^\/(?![/\\])/.test(volta) ? volta : '/'
