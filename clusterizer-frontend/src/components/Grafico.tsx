import { HeatmapChart, type HeatmapSeriesOption } from 'echarts/charts'
import {
  GridComponent,
  type GridComponentOption,
  TooltipComponent,
  type TooltipComponentOption,
  VisualMapComponent,
  type VisualMapComponentOption,
} from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'

// Importa só o que o site usa (deixa o bundle bem menor).
// Para outro tipo de gráfico, adicione aqui (ex.: ScatterChart, SankeyChart) e inclua
// o tipo de opção correspondente em OpcoesGrafico.
echarts.use([
  HeatmapChart,
  GridComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
])

/** Opções aceitas, restritas aos componentes registrados acima. */
export type OpcoesGrafico = echarts.ComposeOption<
  HeatmapSeriesOption | GridComponentOption | TooltipComponentOption | VisualMapComponentOption
>

interface Props {
  /** Deve vir de um useMemo para o gráfico não ser redesenhado a cada render. */
  opcoes: OpcoesGrafico
  altura?: number
  aoClicar?: (parametros: echarts.ECElementEvent) => void
}

/**
 * Envolve um gráfico do ECharts.
 * `opcoes` deve vir de um useMemo para o gráfico não ser redesenhado a cada render.
 */
export default function Grafico({ opcoes, altura = 300, aoClicar }: Props) {
  const elemento = useRef<HTMLDivElement>(null)
  const grafico = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    const el = elemento.current!
    const g = echarts.init(el)
    grafico.current = g
    const observador = new ResizeObserver(() => g.resize())
    observador.observe(el)
    return () => {
      observador.disconnect()
      g.dispose()
      grafico.current = null
    }
  }, [])

  useEffect(() => {
    grafico.current?.setOption(opcoes, true)
  }, [opcoes])

  useEffect(() => {
    const g = grafico.current
    if (!g || !aoClicar) return
    g.on('click', aoClicar)
    return () => {
      if (!g.isDisposed()) g.off('click', aoClicar)
    }
  }, [aoClicar])

  return <div ref={elemento} style={{ width: '100%', height: altura }} />
}
