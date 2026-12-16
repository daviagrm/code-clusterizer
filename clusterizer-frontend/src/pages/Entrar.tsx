import { useForm } from 'react-hook-form'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { textoDoErro } from '../api'
import { destinoSeguro, useAutenticacao } from '../autenticacao'
import { CampoTexto } from '../components/Campos'
import { botao, cx, formulario, textoErro } from '../components/ui'

interface Valores {
  email: string
  senha: string
}

export default function Entrar() {
  const { usuario, entrar } = useAutenticacao()
  const navegar = useNavigate()
  const [parametros] = useSearchParams()
  const destino = destinoSeguro(parametros.get('volta'))
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Valores>({ defaultValues: { email: '', senha: '' } })

  if (usuario) return <Navigate to={destino} replace />

  async function enviar({ email, senha }: Valores) {
    try {
      await entrar(email.trim(), senha)
      navegar(destino, { replace: true })
    } catch (e) {
      setError('root.servidor', { message: textoDoErro(e) })
    }
  }

  return (
    <form
      className={cx(formulario, 'mx-auto mt-12 max-w-sm')}
      onSubmit={handleSubmit(enviar)}
      noValidate
    >
      <h1>Entrar</h1>
      <div className="my-[0.8rem] flex flex-col gap-[0.8rem]">
        <CampoTexto
          rotulo="E-mail"
          type="email"
          autoComplete="username"
          autoFocus
          erro={errors.email?.message}
          {...register('email', { validate: (v) => v.trim() !== '' || 'Informe o e-mail.' })}
        />
        <CampoTexto
          rotulo="Senha"
          type="password"
          autoComplete="current-password"
          erro={errors.senha?.message}
          {...register('senha', { required: 'Informe a senha.' })}
        />
      </div>
      {errors.root?.servidor && <p className={textoErro}>{errors.root.servidor.message}</p>}
      <button type="submit" className={cx(botao, 'w-full')} disabled={isSubmitting}>
        {isSubmitting ? 'Entrando…' : 'Entrar'}
      </button>
      <p className="mt-4 mb-0 text-[0.9rem] text-secundario">
        Não tem conta? Peça a um administrador.
      </p>
    </form>
  )
}
