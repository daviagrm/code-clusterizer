import { strFromU8, unzipSync } from 'fflate'
import type { DescricaoEntrada, GrupoEntrada, SubmissaoEntrada } from './tipos'

/*
 * Leitura dos arquivos de importação, toda feita no navegador.
 *
 * Agrupamento → { grupos: [{ nome, descricao, atende_ao_enunciado, submissoes }],
 *                 modelo?, observacao?, resposta_llm }
 *
 * JSON: o formato devolvido pelo LLM ({"grupos": [{"rotulo", "descricao",
 *   "atende_ao_enunciado", "codigos"}]}), uma lista de grupos, ou o corpo completo
 *   de POST /api/agrupamentos (nome/submissoes, com modelo e observacao).
 *
 * Planilha (CSV ou XLSX, 1ª aba): primeira linha com os cabeçalhos. Colunas
 *   reconhecidas (sem diferenciar maiúsculas/acentos):
 *     grupo | rotulo | nome            → nome do grupo (obrigatória)
 *     codigo | codigos | submissao ... → identificador(es) (obrigatória)
 *     descricao                        → descrição do grupo
 *     atende_ao_enunciado | atende     → sim/não
 *   Pode ser uma linha por submissão (repetindo o grupo) ou uma linha por grupo com
 *   vários identificadores na mesma célula, separados por vírgula, ";" ou quebra de linha.
 *
 * Também é possível colar as células da planilha (ou o JSON) direto na página.
 *
 * Descrições → ver lerDescricoes.
 */

/** Agrupamento lido de um arquivo ou de texto colado, pronto para a prévia. */
export interface AgrupamentoLido {
  grupos: GrupoEntrada[]
  modelo: string | null
  observacao: string | null
  resposta_llm: unknown
}

/** O que o usuário escolheu numa EntradaColavel: um arquivo ou um texto colado. */
export interface Entrada {
  arquivo?: File
  texto?: string
}

/** Resultado de uma leitura que pode falhar: { dados } ou { erro }. */
export type Leitura<T> = { dados: T; erro?: never } | { erro: string; dados?: never }

/** Valor de uma célula de planilha. */
type Celula = string | boolean

type ObjetoJson = Record<string, unknown>

export const EXTENSOES_AGRUPAMENTO = '.json,.csv,.xlsx'

export async function lerAgrupamento(arquivo: File): Promise<AgrupamentoLido> {
  const extensao = arquivo.name.split('.').pop()?.toLowerCase()
  if (extensao === 'json') return deJson(await lerTexto(arquivo))
  if (extensao === 'csv' || extensao === 'tsv' || extensao === 'txt') {
    return deLinhas(lerCsv(await lerTexto(arquivo)))
  }
  if (extensao === 'xlsx') return deLinhas(lerXlsx(new Uint8Array(await arquivo.arrayBuffer())))
  throw new Error('Formato não suportado. Use .json, .csv ou .xlsx (salve .xls como .xlsx).')
}

/**
 * Texto colado na página: células copiadas do Excel/Google Sheets/LibreOffice (chegam
 * separadas por tab, com a linha de cabeçalho), um CSV ou um JSON — este pode vir
 * dentro de um bloco ```json``` ou com texto em volta (como na resposta de um LLM).
 */
export function lerAgrupamentoColado(texto: string): AgrupamentoLido {
  const conteudo = texto.replace(/^﻿/, '').trim()
  if (!conteudo) throw new Error('Nada foi colado.')
  const json = extrairJson(conteudo)
  if (json !== null) return deJson(json)
  return deLinhas(lerCsv(conteudo))
}

/** Lê o agrupamento de { arquivo } ou { texto }: devolve { dados }, { erro } ou null. */
export async function lerEntradaAgrupamento({
  arquivo,
  texto,
}: Entrada): Promise<Leitura<AgrupamentoLido> | null> {
  if (!arquivo && !texto?.trim()) return null
  try {
    return { dados: arquivo ? await lerAgrupamento(arquivo) : lerAgrupamentoColado(texto ?? '') }
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) }
  }
}

/** Trecho JSON do texto colado, ou null se o texto parecer uma planilha. */
function extrairJson(texto: string): string | null {
  const bloco = texto.match(/```(?:json)?\s*\n?([\s\S]*?)```/i)
  if (bloco) return bloco[1].trim()
  if (texto.startsWith('{') || texto.startsWith('[')) return texto
  // Células copiadas de planilha têm tab já na primeira linha.
  if (texto.split('\n', 1)[0].includes('\t')) return null
  const inicio = texto.search(/[{[]/)
  const fim = Math.max(texto.lastIndexOf('}'), texto.lastIndexOf(']'))
  return inicio >= 0 && fim > inicio ? texto.slice(inicio, fim + 1) : null
}

/**
 * Descrições individuais dos códigos feitas pela IA (base do agrupamento), em JSON:
 *   [{"data": [{"codigo_id", "descricao", "atende_ao_enunciado"}, ...]}, ...]
 * Aceita também {"data": [...]}, {"descricoes": [...]} ou a lista de itens direto, e
 * `identificador` no lugar de `codigo_id`. Devolve [{ identificador, descricao,
 * atende_ao_enunciado }], sem repetições (vale a última descrição de cada código).
 */
export async function lerDescricoes(arquivo: File): Promise<DescricaoEntrada[]> {
  return deJsonDescricoes(await lerTexto(arquivo))
}

export function lerDescricoesColadas(texto: string): DescricaoEntrada[] {
  const conteudo = texto.replace(/^﻿/, '').trim()
  if (!conteudo) throw new Error('Nada foi colado.')
  const json = extrairJson(conteudo)
  if (json === null) throw new Error('Não encontrei um JSON no texto colado.')
  return deJsonDescricoes(json)
}

export const EXEMPLO_DESCRICOES =
  '[{"data": [{"codigo_id": "4815_2879_4638.log", "descricao": "Implementa uma ABB ' +
  'manualmente...", "atende_ao_enunciado": true}]}]'

/** Lê as descrições de { arquivo } ou { texto }: devolve { dados }, { erro } ou null. */
export async function lerEntradaDescricoes({
  arquivo,
  texto,
}: Entrada): Promise<Leitura<DescricaoEntrada[]> | null> {
  if (!arquivo && !texto?.trim()) return null
  try {
    return { dados: arquivo ? await lerDescricoes(arquivo) : lerDescricoesColadas(texto ?? '') }
  } catch (e) {
    return { erro: e instanceof Error ? e.message : String(e) }
  }
}

function deJsonDescricoes(texto: string): DescricaoEntrada[] {
  let dados = analisarJson(texto)
  if (dados && !Array.isArray(dados)) dados = objeto(dados)?.descricoes ?? [dados]
  if (!Array.isArray(dados)) throw new Error('O JSON precisa ser uma lista de descrições.')
  const itens: unknown[] = dados.flatMap((d: unknown) => {
    const data = objeto(d)?.data
    return Array.isArray(data) ? data : [d]
  })
  if (
    itens.some((item) => {
      const d = objeto(item)
      return Array.isArray(d?.grupos) || d?.rotulo != null || Boolean(d?.codigos)
    })
  ) {
    throw new Error('Isto parece um agrupamento, não as descrições individuais dos códigos.')
  }

  const porId = new Map<string, DescricaoEntrada>()
  itens.forEach((item, i) => {
    const d = objeto(item)
    const identificador = limpar(d?.codigo_id ?? d?.identificador ?? d?.submissao)
    const descricao = limpar(d?.descricao)
    if (!identificador) throw new Error(`Descrição ${i + 1} sem "codigo_id".`)
    if (!descricao) throw new Error(`"${identificador}" está sem "descricao".`)
    porId.set(identificador, {
      identificador,
      descricao,
      atende_ao_enunciado: booleano(d?.atende_ao_enunciado),
    })
  })
  if (porId.size === 0) throw new Error('Nenhuma descrição encontrada.')
  return [...porId.values()]
}

/** Arquivos de código → submissões, usando o nome do arquivo como identificador. */
export async function lerCodigos(arquivos: Iterable<File>): Promise<SubmissaoEntrada[]> {
  return Promise.all(
    [...arquivos].map(async (a) => ({ identificador: a.name, codigo: await lerTexto(a) })),
  )
}

// ---------- JSON ----------

function deJson(texto: string): AgrupamentoLido {
  const dados = analisarJson(texto)
  const raiz = objeto(dados)
  const lista = Array.isArray(dados) ? dados : raiz?.grupos
  const primeiro = objeto(Array.isArray(dados) ? dados[0] : dados)
  if (Array.isArray(primeiro?.data) || primeiro?.codigo_id) {
    throw new Error(
      'Isto parece o JSON de descrições individuais dos códigos. Use o campo "Descrições da IA".',
    )
  }
  if (!Array.isArray(lista)) throw new Error('O JSON precisa ter uma lista "grupos".')

  const grupos = lista.map((item: unknown, i): GrupoEntrada => {
    const g = objeto(item)
    const nome = limpar(g?.rotulo ?? g?.nome ?? g?.grupo)
    const ids = g?.codigos ?? g?.submissoes ?? g?.identificadores
    if (!nome) throw new Error(`Grupo ${i + 1} sem "rotulo" (ou "nome").`)
    if (!Array.isArray(ids)) throw new Error(`Grupo "${nome}" sem a lista "codigos".`)
    return {
      nome,
      descricao: limpar(g?.descricao) || null,
      atende_ao_enunciado: booleano(g?.atende_ao_enunciado),
      submissoes: ids.map(limpar).filter(Boolean),
    }
  })
  return {
    grupos,
    modelo: limpar(raiz?.modelo) || null,
    observacao: limpar(raiz?.observacao) || null,
    // Guarda o arquivo original como resposta bruta do LLM (ou a que já vier nele).
    resposta_llm: raiz?.resposta_llm ?? dados,
  }
}

function analisarJson(texto: string): unknown {
  try {
    return JSON.parse(texto)
  } catch (erro) {
    throw new Error(`JSON inválido: ${erro instanceof Error ? erro.message : erro}`)
  }
}

/** O valor como objeto JSON (sem ser lista), ou undefined. */
function objeto(valor: unknown): ObjetoJson | undefined {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
    ? (valor as ObjetoJson)
    : undefined
}

// ---------- planilhas ----------

const COLUNAS = {
  nome: ['grupo', 'rotulo', 'nome', 'nome_grupo', 'nome_do_grupo', 'estrategia'],
  submissoes: ['codigo', 'codigos', 'submissao', 'submissoes', 'identificador', 'identificadores', 'arquivo', 'id'],
  descricao: ['descricao', 'descricao_grupo', 'descricao_do_grupo'],
  atende: ['atende_ao_enunciado', 'atende', 'atende_enunciado'],
}

function deLinhas(linhas: Celula[][]): AgrupamentoLido {
  const [cabecalho, ...dados] = linhas.filter((l) => l.some((c) => limpar(c)))
  if (!cabecalho) throw new Error('A planilha está vazia.')
  const normalizado = cabecalho.map(normalizar)
  const indice = Object.fromEntries(
    Object.entries(COLUNAS).map(([campo, nomes]) => [
      campo,
      normalizado.findIndex((c) => nomes.includes(c)),
    ]),
  ) as Record<keyof typeof COLUNAS, number>
  if (indice.nome < 0 || indice.submissoes < 0) {
    throw new Error(
      'A planilha precisa das colunas "grupo" (ou "rotulo") e "codigo" (ou "codigos"). ' +
        `Cabeçalhos encontrados: ${cabecalho.join(', ')}`,
    )
  }

  const porNome = new Map<string, GrupoEntrada>()
  for (const linha of dados) {
    const nome = limpar(linha[indice.nome])
    const ids = limpar(linha[indice.submissoes]).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)
    if (!nome) {
      if (ids.length) throw new Error(`Há submissões sem grupo na planilha: ${ids.join(', ')}`)
      continue
    }
    let grupo = porNome.get(nome)
    if (!grupo) {
      grupo = { nome, descricao: null, atende_ao_enunciado: null, submissoes: [] }
      porNome.set(nome, grupo)
    }
    grupo.submissoes.push(...ids)
    if (indice.descricao >= 0 && !grupo.descricao) {
      grupo.descricao = limpar(linha[indice.descricao]) || null
    }
    if (indice.atende >= 0 && grupo.atende_ao_enunciado === null) {
      grupo.atende_ao_enunciado = booleano(linha[indice.atende])
    }
  }
  if (porNome.size === 0) throw new Error('Nenhum grupo encontrado na planilha.')
  return { grupos: [...porNome.values()], modelo: null, observacao: null, resposta_llm: null }
}

/** CSV com aspas; detecta o separador (";" do Excel em português, "," ou tab). */
function lerCsv(texto: string): string[][] {
  const primeira = texto.slice(0, texto.indexOf('\n') >>> 0)
  const separador = [';', ',', '\t'].reduce((a, b) =>
    primeira.split(b).length > primeira.split(a).length ? b : a,
  )
  let linha: string[] = []
  const linhas = [linha]
  let campo = ''
  let aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"'
        i++
      } else if (c === '"') aspas = false
      else campo += c
    } else if (c === '"') aspas = true
    else if (c === separador) {
      linha.push(campo)
      campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      linha.push(campo)
      campo = ''
      linha = []
      linhas.push(linha)
    } else campo += c
  }
  linha.push(campo)
  return linhas
}

/** Lê a 1ª aba de um .xlsx (um zip de XMLs) como lista de linhas. */
function lerXlsx(bytes: Uint8Array): Celula[][] {
  let arquivos: Record<string, Uint8Array>
  try {
    arquivos = unzipSync(bytes)
  } catch {
    throw new Error('Não foi possível abrir o .xlsx (arquivo corrompido ou em outro formato).')
  }
  const xml = (caminho: string): Document | null => {
    const conteudo = arquivos[caminho]
    return conteudo
      ? new DOMParser().parseFromString(strFromU8(conteudo), 'application/xml')
      : null
  }
  const filhos = (no: Document | Element, nome: string): Element[] =>
    [...no.getElementsByTagName('*')].filter((e) => e.localName === nome)

  // Caminho da 1ª aba: workbook.xml → relacionamento → arquivo da planilha.
  let caminhoAba = 'xl/worksheets/sheet1.xml'
  const livro = xml('xl/workbook.xml')
  const rels = xml('xl/_rels/workbook.xml.rels')
  const primeiraAba = livro && filhos(livro, 'sheet')[0]
  if (primeiraAba && rels) {
    const rid = [...primeiraAba.attributes].find((a) => a.localName === 'id')?.value
    const alvo = filhos(rels, 'Relationship')
      .find((r) => r.getAttribute('Id') === rid)
      ?.getAttribute('Target')
    if (alvo) caminhoAba = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`
  }
  const aba = xml(caminhoAba)
  if (!aba) throw new Error('Não encontrei a primeira aba do .xlsx.')

  const compartilhadas = xml('xl/sharedStrings.xml')
  const textos = compartilhadas
    ? filhos(compartilhadas, 'si').map((si) => filhos(si, 't').map((t) => t.textContent).join(''))
    : []

  const linhas: Celula[][] = []
  for (const linha of filhos(aba, 'row')) {
    const valores: Celula[] = []
    filhos(linha, 'c').forEach((celula, i) => {
      const ref = celula.getAttribute('r')
      const coluna = (ref ? indiceColuna(ref) : null) ?? i
      const tipo = celula.getAttribute('t')
      const v = filhos(celula, 'v')[0]?.textContent ?? ''
      let valor: Celula
      if (tipo === 's') valor = textos[Number(v)] ?? ''
      else if (tipo === 'inlineStr') valor = filhos(celula, 't').map((t) => t.textContent).join('')
      else if (tipo === 'b') valor = v === '1'
      else valor = v
      valores[coluna] = valor
    })
    linhas.push(Array.from(valores, (x) => x ?? ''))
  }
  return linhas
}

/** "C12" → 2 (null se a referência não começar por letras). */
function indiceColuna(ref: string): number | null {
  const letras = ref.match(/^[A-Z]+/i)?.[0]
  if (!letras) return null
  let n = 0
  for (const letra of letras.toUpperCase()) n = n * 26 + letra.charCodeAt(0) - 64
  return n - 1
}

// ---------- utilitários ----------

/** Texto em UTF-8; se não for UTF-8 válido, lê como Windows-1252 (comum em arquivos antigos). */
async function lerTexto(arquivo: Blob): Promise<string> {
  const bytes = await arquivo.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function limpar(valor: unknown): string {
  return valor == null ? '' : String(valor).trim()
}

function normalizar(texto: unknown): string {
  return limpar(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

function booleano(valor: unknown): boolean | null {
  if (typeof valor === 'boolean') return valor
  const t = normalizar(valor)
  if (['sim', 's', 'true', 'verdadeiro', 'v', '1', 'x', 'yes', 'y'].includes(t)) return true
  if (['nao', 'n', 'false', 'falso', 'f', '0', 'no'].includes(t)) return false
  return null
}
