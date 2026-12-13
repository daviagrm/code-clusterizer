interface Props {
  carregando: boolean
  erro: string | null
}

/** Mostra "carregando" ou erro; devolve null quando os dados já chegaram. */
export default function Estado({ carregando, erro }: Props) {
  if (erro) return <p className="erro">{erro}</p>
  if (carregando) return <p className="vazio">Carregando…</p>
  return null
}
