import type { ComponentProps, ReactNode } from 'react'


export const cx = (...classes: (string | false | null | undefined)[]) =>
  classes.filter(Boolean).join(' ')

const baseBotao =
  'inline-block cursor-pointer rounded-md border border-destaque px-[0.9rem] py-[0.4rem] ' +
  'disabled:cursor-not-allowed disabled:opacity-45'

export const botao = `${baseBotao} bg-destaque text-white`
export const botaoSecundario = `${baseBotao} bg-superficie text-destaque`
export const botaoLink = 'cursor-pointer text-destaque underline'

export const painel = 'my-4 min-w-0 rounded-lg border border-borda bg-superficie p-4'
export const formulario = cx(
  painel,
  '[&_code]:rounded-[3px] [&_code]:bg-destaque-claro [&_code]:px-[0.25em] [&_code]:text-[0.85em]',
)

export const aviso = 'my-4 rounded-md border border-aviso-borda bg-aviso-fundo px-[0.8rem] py-2'
export const textoErro = 'my-4 text-erro'
export const vazio = 'my-4 text-secundario'
export const dica = 'mb-2 text-[0.9rem] text-secundario'
export const textoLivre = 'max-w-[75ch] wrap-break-word whitespace-pre-wrap'
export const trilha = 'text-[0.9rem] text-secundario'
export const cabecalhoSecao = 'flex items-center justify-between gap-4'
export const acoes = 'flex justify-end gap-[0.6rem]'
export const campos = 'my-[0.8rem] grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-[0.8rem]'

export function Tabela({
  compacta,
  className,
  ...props
}: ComponentProps<'table'> & { compacta?: boolean }) {
  return (
    <table
      data-compacta={compacta || undefined}
      className={cx(
        'group/tabela w-full overflow-hidden rounded-lg border border-borda bg-superficie',
        compacta && 'mt-[0.4rem] mb-[0.8rem]',
        className,
      )}
      {...props}
    />
  )
}

const celula =
  'border-b border-borda px-[0.8rem] py-[0.6rem] ' +
  'group-data-compacta/tabela:px-[0.7rem] group-data-compacta/tabela:py-[0.35rem]'

interface PropsCelula {
  num?: boolean
}

export function Th({ num, className, ...props }: ComponentProps<'th'> & PropsCelula) {
  return (
    <th
      className={cx(
        celula,
        'text-[0.85rem] font-semibold text-secundario',
        num ? 'text-right tabular-nums' : 'text-left',
        className,
      )}
      {...props}
    />
  )
}

export function Td({ num, className, ...props }: ComponentProps<'td'> & PropsCelula) {
  return (
    <td
      className={cx(
        celula,
        '[tr:last-child>&]:border-b-0',
        num && 'text-right tabular-nums',
        className,
      )}
      {...props}
    />
  )
}

export function Selo({ atende }: { atende: boolean }) {
  return (
    <span
      className={cx(
        'inline-block rounded-full px-[0.55rem] py-[0.05rem] align-middle text-[0.75rem] font-semibold',
        atende ? 'bg-destaque-claro text-destaque' : 'bg-nao-fundo text-erro',
      )}
    >
      {atende ? 'atende ao enunciado' : 'não atende ao enunciado'}
    </span>
  )
}

export function SeloPublico() {
  return (
    <span className="inline-block rounded-full border border-aviso-borda bg-aviso-fundo px-[0.55rem] py-[0.05rem] align-middle text-[0.75rem] font-semibold text-texto">
      público
    </span>
  )
}

export function Atende({ valor }: { valor: boolean | null }) {
  if (valor == null) return <span className="text-secundario">—</span>
  return <Selo atende={valor} />
}

interface PropsMarcaPublico {
  publico: boolean
  desativado?: boolean
  aoMudar: (publico: boolean) => void
  children: ReactNode
}

export function MarcaPublico({ publico, desativado, aoMudar, children }: PropsMarcaPublico) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-[0.4rem] text-[0.9rem] font-normal text-secundario">
      <input
        type="checkbox"
        checked={publico}
        disabled={desativado}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      {children}
    </label>
  )
}
