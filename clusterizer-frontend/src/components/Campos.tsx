import { Checkbox, Label } from 'radix-ui'
import { type ComponentProps, type ReactNode, useId } from 'react'

/*
 * Componentes de formulário: rótulo do Radix (Label) + controle nativo + mensagem de
 * erro. Repassam todas as props ao controle, inclusive `ref`, então funcionam direto
 * com o `register` do React Hook Form:
 *
 *   <CampoTexto rotulo="Título" erro={errors.titulo?.message} {...register('titulo')} />
 */

interface PropsCampo {
  rotulo: ReactNode
  /** Mensagem de erro do campo; também marca o controle como inválido. */
  erro?: string
  /** Classe do contêiner (o rótulo + controle + erro). */
  className?: string
}

/** Liga rótulo, controle e mensagem de erro pelos ids, para leitores de tela. */
function useIdsCampo(idInformado: string | undefined, erro: string | undefined) {
  const gerado = useId()
  const id = idInformado ?? gerado
  const idErro = `${id}-erro`
  return {
    id,
    idErro,
    aria: {
      'aria-invalid': erro ? true : undefined,
      'aria-describedby': erro ? idErro : undefined,
    },
  }
}

function Moldura({
  id,
  idErro,
  rotulo,
  erro,
  className,
  children,
}: PropsCampo & { id: string; idErro: string; children: ReactNode }) {
  return (
    <div className={['campo', className].filter(Boolean).join(' ')}>
      <Label.Root htmlFor={id}>{rotulo}</Label.Root>
      {children}
      {erro && (
        <p id={idErro} className="erro campo-erro" role="alert">
          {erro}
        </p>
      )}
    </div>
  )
}

export function CampoTexto({
  rotulo,
  erro,
  className,
  id: idInformado,
  ...props
}: PropsCampo & Omit<ComponentProps<'input'>, 'className'>) {
  const { id, idErro, aria } = useIdsCampo(idInformado, erro)
  return (
    <Moldura id={id} idErro={idErro} rotulo={rotulo} erro={erro} className={className}>
      <input id={id} {...aria} {...props} />
    </Moldura>
  )
}

export function CampoAreaTexto({
  rotulo,
  erro,
  className,
  id: idInformado,
  ...props
}: PropsCampo & Omit<ComponentProps<'textarea'>, 'className'>) {
  const { id, idErro, aria } = useIdsCampo(idInformado, erro)
  return (
    <Moldura id={id} idErro={idErro} rotulo={rotulo} erro={erro} className={className}>
      <textarea id={id} {...aria} {...props} />
    </Moldura>
  )
}

/** Caixa de seleção do Radix. Use `checked` + `onCheckedChange` (não `onChange`). */
export function CaixaSelecao({ className, ...props }: ComponentProps<typeof Checkbox.Root>) {
  return (
    <Checkbox.Root className={['caixa-selecao', className].filter(Boolean).join(' ')} {...props}>
      <Checkbox.Indicator className="caixa-selecao-marca">
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path
            d="M2.5 6.2 5 8.6 9.6 3.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Checkbox.Indicator>
    </Checkbox.Root>
  )
}
