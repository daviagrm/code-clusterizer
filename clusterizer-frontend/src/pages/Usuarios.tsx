import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { buscar, formatarData, textoDoErro, useBusca } from '../api'
import { useAutenticacao } from '../autenticacao'
import { CampoTexto } from '../components/Campos'
import Estado from '../components/Estado'
import {
  acoes,
  botao,
  botaoLink,
  botaoSecundario,
  cabecalhoSecao,
  campos,
  cx,
  formulario,
  Tabela,
  Td,
  textoErro,
  Th,
  vazio,
} from '../components/ui'
import type { Usuario, UsuarioAlterar, UsuarioCriar } from '../tipos'

export default function Usuarios() {
  const { usuario: eu } = useAutenticacao()
  const { dados, erro, carregando, recarregar } = useBusca<Usuario[]>('/usuarios')
  const [criando, setCriando] = useState(false)
  const [erroAcao, setErroAcao] = useState<string | null>(null)

  if (!eu?.admin) return <p className={vazio}>Só administradores gerenciam usuários.</p>

  async function executar(acao: () => Promise<unknown>) {
    setErroAcao(null)
    try {
      await acao()
      recarregar()
    } catch (e) {
      setErroAcao(textoDoErro(e))
    }
  }

  const alterar = (u: Usuario, corpo: UsuarioAlterar) =>
    executar(() => buscar(`/usuarios/${u.id}`, { metodo: 'PATCH', corpo }))

  function redefinirSenha(u: Usuario) {
    const senha = window.prompt(
      `Senha nova para ${u.nome} (mínimo 8 caracteres). Os logins dele(a) serão encerrados.`,
    )
    if (senha === null) return
    if (senha.length < 8) return setErroAcao('A senha precisa ter pelo menos 8 caracteres.')
    void alterar(u, { senha })
  }

  function remover(u: Usuario) {
    if (!window.confirm(`Remover a conta de ${u.nome} (${u.email})? Isso não pode ser desfeito.`))
      return
    void executar(() => buscar(`/usuarios/${u.id}`, { metodo: 'DELETE' }))
  }

  return (
    <>
      <div className={cabecalhoSecao}>
        <h1>Usuários</h1>
        {!criando && (
          <button className={botao} onClick={() => setCriando(true)}>
            Novo usuário
          </button>
        )}
      </div>
      {criando && (
        <NovoUsuario
          aoConcluir={() => {
            setCriando(false)
            recarregar()
          }}
          aoCancelar={() => setCriando(false)}
        />
      )}
      <Estado erro={erro} carregando={carregando} />
      {erroAcao && <p className={textoErro}>{erroAcao}</p>}
      {dados && (
        <Tabela>
          <thead>
            <tr>
              <Th>Nome</Th>
              <Th>E-mail</Th>
              <Th>Papel</Th>
              <Th>Situação</Th>
              <Th>Desde</Th>
              <Th>Ações</Th>
            </tr>
          </thead>
          <tbody>
            {dados.map((u) => {
              const souEu = u.id === eu.id
              return (
                <tr key={u.id} className={cx(!u.ativo && 'text-secundario')}>
                  <Td>
                    {u.nome}
                    {souEu && <span className="text-secundario"> (você)</span>}
                  </Td>
                  <Td>{u.email}</Td>
                  <Td>{u.admin ? 'admin' : 'membro'}</Td>
                  <Td>{u.ativo ? 'ativo' : 'desativado'}</Td>
                  <Td className="text-secundario">{formatarData(u.criado_em)}</Td>
                  <Td className="text-[0.9rem]">
                    {!souEu && (
                      <span className="flex flex-wrap gap-x-3 gap-y-1">
                        <button className={botaoLink} onClick={() => alterar(u, { admin: !u.admin })}>
                          {u.admin ? 'tornar membro' : 'tornar admin'}
                        </button>
                        <button className={botaoLink} onClick={() => alterar(u, { ativo: !u.ativo })}>
                          {u.ativo ? 'desativar' : 'reativar'}
                        </button>
                        <button className={botaoLink} onClick={() => redefinirSenha(u)}>
                          redefinir senha
                        </button>
                        <button className={cx(botaoLink, 'text-erro')} onClick={() => remover(u)}>
                          remover
                        </button>
                      </span>
                    )}
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </Tabela>
      )}
    </>
  )
}

interface ValoresNovoUsuario {
  nome: string
  email: string
  senha: string
  admin: boolean
}

function NovoUsuario({ aoConcluir, aoCancelar }: { aoConcluir: () => void; aoCancelar: () => void }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ValoresNovoUsuario>({
    defaultValues: { nome: '', email: '', senha: '', admin: false },
  })

  async function enviar(valores: ValoresNovoUsuario) {
    try {
      const corpo: UsuarioCriar = { ...valores, nome: valores.nome.trim(), email: valores.email.trim() }
      await buscar<Usuario>('/usuarios', { metodo: 'POST', corpo })
      aoConcluir()
    } catch (e) {
      setError('root.servidor', { message: textoDoErro(e) })
    }
  }

  return (
    <form className={formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <h2>Novo usuário</h2>
      <div className={campos}>
        <CampoTexto
          rotulo="Nome *"
          maxLength={200}
          erro={errors.nome?.message}
          {...register('nome', { validate: (v) => v.trim() !== '' || 'Informe o nome.' })}
        />
        <CampoTexto
          rotulo="E-mail *"
          type="email"
          autoComplete="off"
          erro={errors.email?.message}
          {...register('email', {
            validate: (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()) || 'E-mail inválido.',
          })}
        />
        <CampoTexto
          rotulo="Senha inicial *"
          type="password"
          autoComplete="new-password"
          erro={errors.senha?.message}
          {...register('senha', { minLength: { value: 8, message: 'Use pelo menos 8 caracteres.' }, required: 'Informe a senha.' })}
        />
      </div>
      <label className="mb-[0.8rem] flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-destaque" {...register('admin')} />
        Administrador (pode gerenciar usuários)
      </label>
      <p className="mb-[0.8rem] text-[0.9rem] text-secundario">
        Passe a senha inicial para a pessoa; ela pode trocá-la em “Minha conta”.
      </p>
      {errors.root?.servidor && <p className={textoErro}>{errors.root.servidor.message}</p>}
      <div className={acoes}>
        <button type="button" className={botaoSecundario} onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" className={botao} disabled={isSubmitting}>
          {isSubmitting ? 'Criando…' : 'Criar'}
        </button>
      </div>
    </form>
  )
}
