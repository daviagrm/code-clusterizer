import { useRef, useState } from 'react'
import type { Entrada } from '../importacao'
import { CampoAreaTexto } from './Campos'

interface Props {
  accept: string
  rotulo: string
  placeholder: string
  aoEscolher: (entrada: Entrada) => void
  /** Erro de leitura ou de validação, mostrado abaixo da caixa de texto. */
  erro?: string
}

/**
 * Escolha de arquivo ou caixa para colar texto. Vale a última origem usada:
 * escolher um arquivo limpa o texto colado e colar texto limpa o arquivo escolhido.
 * `aoEscolher` recebe { arquivo } ou { texto } (texto vazio = nada escolhido).
 * Nos formulários, use dentro de um <Controller> do React Hook Form.
 */
export default function EntradaColavel({ accept, rotulo, placeholder, aoEscolher, erro }: Props) {
  const [colado, setColado] = useState('')
  const entradaArquivo = useRef<HTMLInputElement>(null)

  function escolherArquivo(arquivo: File | undefined) {
    setColado('')
    aoEscolher(arquivo ? { arquivo } : { texto: '' })
  }

  function colar(texto: string) {
    setColado(texto)
    if (entradaArquivo.current) entradaArquivo.current.value = ''
    aoEscolher({ texto })
  }

  return (
    <>
      <input
        ref={entradaArquivo}
        type="file"
        accept={accept}
        aria-label="Escolher arquivo"
        onChange={(e) => escolherArquivo(e.target.files?.[0])}
      />
      <CampoAreaTexto
        className="area-colar"
        rotulo={rotulo}
        erro={erro}
        value={colado}
        onChange={(e) => colar(e.target.value)}
        rows={7}
        spellCheck={false}
        placeholder={placeholder}
      />
    </>
  )
}
