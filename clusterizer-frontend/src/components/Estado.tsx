import { Link, useLocation } from 'react-router-dom'
import { linkEntrar, useAutenticacao } from '../autenticacao'
import { textoErro, vazio } from './ui'

interface Props {
  carregando: boolean
  erro: string | null
}

export default function Estado({ carregando, erro }: Props) {
  const { usuario } = useAutenticacao()
  const { pathname } = useLocation()
  if (erro)
    return (
      <p className={textoErro}>
        {erro}
        {!usuario && (
          <span className="text-secundario">
            {' '}
            Se for um conteúdo privado, <Link to={linkEntrar(pathname)}>entre</Link> para ver.
          </span>
        )}
      </p>
    )
  if (carregando) return <p className={vazio}>Carregando…</p>
  return null
}
