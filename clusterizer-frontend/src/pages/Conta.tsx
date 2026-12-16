import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { buscar, textoDoErro } from '../api'
import { useAutenticacao } from '../autenticacao'
import { CampoTexto } from '../components/Campos'
import { acoes, botao, campos, dica, formulario, textoErro } from '../components/ui'

interface Valores {
  senha_atual: string
  senha_nova: string
  repetir: string
}

export default function Conta() {
  const { usuario } = useAutenticacao()
  const [trocada, setTrocada] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<Valores>({ defaultValues: { senha_atual: '', senha_nova: '', repetir: '' } })

  if (!usuario) return null

  async function enviar({ senha_atual, senha_nova }: Valores) {
    setTrocada(false)
    try {
      await buscar('/auth/senha', { metodo: 'PUT', corpo: { senha_atual, senha_nova } })
      reset()
      setTrocada(true)
    } catch (e) {
      setError('root.servidor', { message: textoDoErro(e) })
    }
  }

  return (
    <>
      <h1>Minha conta</h1>
      <p className="my-4 text-secundario">
        {usuario.nome} · {usuario.email}
        {usuario.admin && ' · administrador'}
      </p>
      <form className={formulario} onSubmit={handleSubmit(enviar)} noValidate>
        <h2>Trocar senha</h2>
        <p className={dica}>Os logins em outros navegadores serão encerrados.</p>
        <div className={campos}>
          <CampoTexto
            rotulo="Senha atual"
            type="password"
            autoComplete="current-password"
            erro={errors.senha_atual?.message}
            {...register('senha_atual', { required: 'Informe a senha atual.' })}
          />
          <CampoTexto
            rotulo="Senha nova"
            type="password"
            autoComplete="new-password"
            erro={errors.senha_nova?.message}
            {...register('senha_nova', {
              minLength: { value: 8, message: 'Use pelo menos 8 caracteres.' },
              required: 'Informe a senha nova.',
            })}
          />
          <CampoTexto
            rotulo="Repita a senha nova"
            type="password"
            autoComplete="new-password"
            erro={errors.repetir?.message}
            {...register('repetir', {
              validate: (v) => v === getValues('senha_nova') || 'As senhas não conferem.',
            })}
          />
        </div>
        {errors.root?.servidor && <p className={textoErro}>{errors.root.servidor.message}</p>}
        {trocada && <p className="my-4 text-destaque">Senha trocada.</p>}
        <div className={acoes}>
          <button type="submit" className={botao} disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Trocar senha'}
          </button>
        </div>
      </form>
    </>
  )
}
