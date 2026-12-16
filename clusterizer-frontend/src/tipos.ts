


export interface Exercicio {
  id: string
  titulo: string
  enunciado: string | null
  publico: boolean
  criado_em: string
  n_submissoes: number
  n_agrupamentos: number
}

export interface ExercicioCriar {
  titulo: string
  enunciado: string | null
}


export interface SubmissaoResumo {
  id: string
  identificador: string
  codigo_publico: boolean
}

export interface Submissao extends SubmissaoResumo {
  exercicio_id: string
  codigo: string
  metadados: Record<string, unknown> | null
}

export interface SubmissaoEntrada {
  identificador: string
  codigo: string
  metadados?: Record<string, unknown> | null
}

export interface ImportacaoSaida {
  criadas: number
  atualizadas: number
}


export interface GrupoEntrada {
  nome: string
  descricao: string | null
  atende_ao_enunciado: boolean | null
  submissoes: string[]
}

export interface DescricaoEntrada {
  identificador: string
  descricao: string
  atende_ao_enunciado: boolean | null
}

export interface AgrupamentoCriar {
  exercicio_id: string
  modelo: string
  observacao: string | null
  resposta_llm: unknown
  grupos: GrupoEntrada[]
  descricoes: DescricaoEntrada[]
}

export interface Grupo {
  id: string
  nome: string
  descricao: string | null
  atende_ao_enunciado: boolean | null
  rotulo_publico: boolean
  submissoes: SubmissaoResumo[]
}

export interface Descricao {
  submissao_id: string
  identificador: string
  descricao: string
  atende_ao_enunciado: boolean | null
}

export interface AgrupamentoResumo {
  id: string
  exercicio_id: string
  modelo: string
  observacao: string | null
  criado_em: string
  n_grupos: number
  n_rotulos_publicos: number
  n_agrupadas: number
  n_descricoes: number
}

export interface Agrupamento {
  id: string
  exercicio_id: string
  exercicio_titulo: string
  exercicio_enunciado: string | null
  exercicio_publico: boolean
  modelo: string
  observacao: string | null
  criado_em: string
  resposta_llm: unknown
  grupos: Grupo[]
  descricoes: Descricao[]
  nao_agrupadas: SubmissaoResumo[]
  duplicadas: SubmissaoResumo[]
}



export interface Usuario {
  id: string
  email: string
  nome: string
  admin: boolean
  ativo: boolean
  criado_em: string
}

export interface UsuarioCriar {
  email: string
  nome: string
  senha: string
  admin: boolean
}

export interface UsuarioAlterar {
  nome?: string
  admin?: boolean
  ativo?: boolean
  senha?: string
}
