import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useBusca } from '../api'
import Estado from '../components/Estado'
import Grafico, { type OpcoesGrafico } from '../components/Grafico'
import type { Comparacao as TipoComparacao } from '../tipos'

/** [coluna (grupo de B), linha (grupo de A), nº de submissões em comum] */
type Celula = [number, number, number]

/** Célula do heatmap a partir dos parâmetros que o ECharts passa aos formatadores. */
const celulaDe = (parametros: unknown) => (parametros as { value: Celula }).value

export default function Comparacao() {
  const [parametros] = useSearchParams()
  const a = parametros.get('a')
  const b = parametros.get('b')
  const { dados, erro, carregando } = useBusca<TipoComparacao>(
    a && b ? `/agrupamentos/comparar?a=${a}&b=${b}` : null,
  )

  const opcoes = useMemo((): OpcoesGrafico => {
    if (!dados) return {}
    const celulas: Celula[] = []
    dados.matriz.forEach((linha, i) => linha.forEach((valor, j) => celulas.push([j, i, valor])))
    const maximo = Math.max(1, ...celulas.map((c) => c[2]))
    return {
      grid: { left: 230, right: 30, top: 10, bottom: 110 },
      tooltip: {
        formatter: (p) => {
          const [j, i, n] = celulaDe(p)
          return (
            `<b>${n}</b> submissões<br/>` +
            `A: ${dados.a.grupos[i].nome}<br/>B: ${dados.b.grupos[j].nome}`
          )
        },
      },
      xAxis: {
        type: 'category',
        data: dados.b.grupos.map((g) => g.nome),
        name: dados.b.modelo,
        nameLocation: 'middle',
        nameGap: 90,
        axisLabel: { rotate: 25, width: 130, overflow: 'truncate', interval: 0 },
        splitArea: { show: true },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: dados.a.grupos.map((g) => g.nome),
        axisLabel: { width: 210, overflow: 'truncate', interval: 0 },
        splitArea: { show: true },
      },
      visualMap: {
        show: false,
        min: 0,
        max: maximo,
        inRange: { color: ['#f4f6f6', '#2f6f73'] },
      },
      series: [
        {
          type: 'heatmap',
          data: celulas,
          label: {
            show: true,
            formatter: (p) => {
              const n = celulaDe(p)[2]
              return n ? String(n) : ''
            },
          },
          itemStyle: { borderColor: '#fff', borderWidth: 2 },
        },
      ],
    }
  }, [dados])

  if (!a || !b) return <p className="erro">Informe dois agrupamentos (?a=1&amp;b=2).</p>
  if (!dados) return <Estado erro={erro} carregando={carregando} />

  return (
    <>
      <nav className="trilha">
        <Link to="/">Exercícios</Link> / <span>Comparação</span>
      </nav>
      <h1>
        <Link to={`/agrupamentos/${dados.a.id}`}>{dados.a.modelo}</Link> ×{' '}
        <Link to={`/agrupamentos/${dados.b.id}`}>{dados.b.modelo}</Link>
      </h1>

      <div className="indicadores">
        <div className="indicador">
          <span className="valor">{dados.ari == null
              ? '—'
              : dados.ari.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</span>
          <span className="rotulo">Adjusted Rand Index</span>
        </div>
        <div className="indicador">
          <span className="valor">{dados.n_comparadas}</span>
          <span className="rotulo">submissões comparadas</span>
        </div>
      </div>
      <p className="dica">
        ARI = 1 quando os dois agrupamentos são idênticos e fica perto de 0 quando a
        concordância é a esperada ao acaso. Entram no cálculo só submissões que estão em
        exatamente um grupo nos dois lados.
      </p>

      <section className="painel">
        <h2>Onde cada grupo de um foi parar no outro</h2>
        <p className="dica">
          Linhas: {dados.a.modelo}. Colunas: {dados.b.modelo}. Cada célula conta as
          submissões em comum.
        </p>
        <Grafico
          opcoes={opcoes}
          altura={Math.max(240, dados.a.grupos.length * 48 + 130)}
        />
      </section>
    </>
  )
}
