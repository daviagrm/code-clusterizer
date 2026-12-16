import { useRef, useState } from 'react'
import type { Entrada } from '../importacao'
import { CampoAreaTexto } from './Campos'

interface Props {
  accept: string
  rotulo: string
  placeholder: string
  aoEscolher: (entrada: Entrada) => void
  erro?: string
}

const FILE_BOTAO =
  'file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-destaque ' +
  'file:bg-superficie file:px-[0.9rem] file:py-[0.4rem] file:text-destaque'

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
        className={FILE_BOTAO}
        aria-label="Escolher arquivo"
        onChange={(e) => escolherArquivo(e.target.files?.[0])}
      />
      <CampoAreaTexto
        className="mt-[0.8rem]"
        classeControle="resize-y overflow-x-auto font-mono text-[0.85rem] whitespace-pre [tab-size:12]"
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
