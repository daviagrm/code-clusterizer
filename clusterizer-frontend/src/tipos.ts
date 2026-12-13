/*
 * Tipos das respostas e corpos da API. Espelham os schemas do Pydantic em
 * agrupamentos-api/app/schemas.py: ao mudar um lado, atualize o outro.
 * Datas chegam como texto ISO 8601.
 */

// ---------- Exercícios ----------

export interface Exercicio {
  id: number
  titulo: string
  enunciado: string | null
  criado_em: string
  n_submissoes: number
  n_agrupamentos: number
}

export interface ExercicioCriar {
  titulo: string
  enunciado: string | null
}

// ---------- Submissões ----------

export interface SubmissaoResumo {
  id: number
  identificador: string
}

export interface Submissao extends SubmissaoResumo {
  exercicio_id: number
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

// ---------- Agrupamentos ----------

export interface GrupoEntrada {
  nome: string
  descricao: string | null
  atende_ao_enunciado: boolean | null
  /** Identificadores das submissões. */
  submissoes: string[]
}

export interface DescricaoEntrada {
  identificador: string
  descricao: string
  atende_ao_enunciado: boolean | null
}

export interface AgrupamentoCriar {
  exercicio_id: number
  modelo: string
  observacao: string | null
  resposta_llm: unknown
  grupos: GrupoEntrada[]
  descricoes: DescricaoEntrada[]
}

export interface Grupo {
  id: number
  nome: string
  descricao: string | null
  atende_ao_enunciado: boolean | null
  submissoes: SubmissaoResumo[]
}

export interface Descricao {
  submissao_id: number
  identificador: string
  descricao: string
  atende_ao_enunciado: boolean | null
}

export interface AgrupamentoResumo {
  id: number
  exercicio_id: number
  modelo: string
  observacao: string | null
  criado_em: string
  n_grupos: number
  n_agrupadas: number
  n_descricoes: number
}

export interface Agrupamento {
  id: number
  exercicio_id: number
  exercicio_titulo: string
  modelo: string
  observacao: string | null
  criado_em: string
  resposta_llm: unknown
  grupos: Grupo[]
  descricoes: Descricao[]
  /** Submissões do exercício que não aparecem em nenhum grupo. */
  nao_agrupadas: SubmissaoResumo[]
  /** Submissões que aparecem em mais de um grupo. */
  duplicadas: SubmissaoResumo[]
}

// ---------- Comparação ----------

export interface LadoComparacao {
  id: number
  modelo: string
  criado_em: string
  grupos: { id: number; nome: string }[]
}

export interface Comparacao {
  a: LadoComparacao
  b: LadoComparacao
  /** matriz[i][j] = nº de submissões no grupo i de A e no grupo j de B. */
  matriz: number[][]
  /** Adjusted Rand Index (1 = idênticos, ~0 = acaso); null se não der para calcular. */
  ari: number | null
  n_comparadas: number
}
