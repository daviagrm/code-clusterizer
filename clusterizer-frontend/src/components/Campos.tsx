import { Label } from 'radix-ui'
import { type ComponentProps, type ReactNode, useId } from 'react'
import { cx } from './ui'


interface PropsCampo {
  rotulo: ReactNode
  erro?: string
  className?: string
  classeControle?: string
}

const estiloControle = (erro: string | undefined, extra: string | undefined) =>
  cx(
    'rounded-md border bg-superficie px-[0.6rem] py-[0.4rem] text-texto focus:outline-2',
    erro
      ? 'border-erro focus:outline-nao-fundo'
      : 'border-borda focus:border-destaque focus:outline-destaque-claro',
    extra,
  )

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
}: Omit<PropsCampo, 'classeControle'> & { id: string; idErro: string; children: ReactNode }) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-1', className)}>
      <Label.Root htmlFor={id} className="text-[0.9rem] text-secundario">
        {rotulo}
      </Label.Root>
      {children}
      {erro && (
        <p id={idErro} className="m-0 text-[0.85rem] text-erro" role="alert">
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
  classeControle: extra,
  id: idInformado,
  ...props
}: PropsCampo & Omit<ComponentProps<'input'>, 'className'>) {
  const { id, idErro, aria } = useIdsCampo(idInformado, erro)
  return (
    <Moldura id={id} idErro={idErro} rotulo={rotulo} erro={erro} className={className}>
      <input id={id} className={estiloControle(erro, extra)} {...aria} {...props} />
    </Moldura>
  )
}

export function CampoAreaTexto({
  rotulo,
  erro,
  className,
  classeControle: extra,
  id: idInformado,
  ...props
}: PropsCampo & Omit<ComponentProps<'textarea'>, 'className'>) {
  const { id, idErro, aria } = useIdsCampo(idInformado, erro)
  return (
    <Moldura id={id} idErro={idErro} rotulo={rotulo} erro={erro} className={className}>
      <textarea id={id} className={estiloControle(erro, extra)} {...aria} {...props} />
    </Moldura>
  )
}
