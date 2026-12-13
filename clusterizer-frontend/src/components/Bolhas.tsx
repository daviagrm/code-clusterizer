import {
  type PointerEvent as EventoPonteiro,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Descricao, Grupo } from '../tipos'

// Medidas em px na escala 1 (telas largas). Em telas estreitas tudo encolhe junto.
const PONTO = 6 // raio do ponto de cada código
const PASSO = 12.5 // espaçamento da espiral de pontos dentro da bolha
const FOLGA = 9 // espaço entre os pontos e a borda da bolha
const RAIO_MIN = 28
const LARGURA_LEGENDA = 150
const ALTURA_LEGENDA = 44
const DESLOC_COLISAO = 18 // centro do círculo de colisão desce para cobrir a legenda
const ANGULO_AUREO = Math.PI * (3 - Math.sqrt(5))

interface Ponto {
  x: number
  y: number
}

/** Estado da simulação de uma bolha. */
interface No extends Ponto {
  id: number
  vx: number
  vy: number
  fixo: boolean
}

/** Medidas fixas de uma bolha. */
interface ItemBolha {
  r: number
  /** Raio do círculo que cobre a bolha e a legenda abaixo dela (usado na colisão). */
  R: number
  meiaLargura: number
  pontos: Ponto[]
}

interface Arrasto {
  i: number
  sub: string | undefined
  inicio: Ponto
  dx: number
  dy: number
  movido: boolean
}

interface EstadoDica extends Ponto {
  grupo: number
  sub: number | null
}

const reduzMovimento = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Posição dos pontos numa espiral de girassol: cada ponto ocupa a mesma área. */
function espiral(n: number, passo: number): Ponto[] {
  if (n === 1) return [{ x: 0, y: 0 }]
  return Array.from({ length: n }, (_, i) => {
    const raio = passo * Math.sqrt(i + 0.5)
    return { x: Math.cos(i * ANGULO_AUREO) * raio, y: Math.sin(i * ANGULO_AUREO) * raio }
  })
}

const resumir = (texto: string, max: number) =>
  texto.length > max ? texto.slice(0, max).trimEnd() + '…' : texto

interface Props {
  grupos: Grupo[]
  /** Descrições da IA por id de submissão. */
  descricoes: Map<number, Descricao>
  /** Índice do grupo selecionado. */
  grupoSel: number
  /** Id da submissão selecionada. */
  submissaoSel: number | null
  aoSelecionarGrupo: (indice: number) => void
  aoSelecionarSubmissao: (indiceGrupo: number, submissaoId: number) => void
}

/**
 * Grupos de um agrupamento como bolhas: a área de cada bolha é proporcional ao número
 * de códigos e cada ponto dentro dela é um código. As bolhas se acomodam sozinhas
 * (uma física simples de atração ao centro + colisão) e podem ser arrastadas.
 */
export default function Bolhas({
  grupos,
  descricoes,
  grupoSel,
  submissaoSel,
  aoSelecionarGrupo,
  aoSelecionarSubmissao,
}: Props) {
  const caixa = useRef<HTMLDivElement>(null)
  const [largura, setLargura] = useState(0)
  const [, setQuadro] = useState(0)
  const [dica, setDica] = useState<EstadoDica | null>(null)
  const [arrastando, setArrastando] = useState<number | null>(null)

  const nos = useRef<No[]>([])
  const medidas = useRef<{ largura: number; altura: number; itens: ItemBolha[] }>({
    largura: 0,
    altura: 0,
    itens: [],
  })
  const alfa = useRef(0)
  const quadroPendente = useRef(0)
  const arrasto = useRef<Arrasto | null>(null)

  useLayoutEffect(() => {
    const el = caixa.current!
    setLargura(el.clientWidth)
    const observador = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)))
    observador.observe(el)
    return () => observador.disconnect()
  }, [])

  const total = useMemo(() => grupos.reduce((s, g) => s + g.submissoes.length, 0), [grupos])

  // Medidas fixas de cada bolha (raio, pontos) e a altura da área.
  const desenho = useMemo(() => {
    const escala = Math.min(1, Math.max(0.68, largura / 760))
    // Com poucos códigos as bolhas crescem, para não sobrar uma área vazia.
    const zoom = escala * Math.min(1.8, Math.max(1, Math.sqrt(40 / Math.max(total, 1))))
    const ponto = PONTO * zoom
    const larguraLegenda = LARGURA_LEGENDA * escala
    const itens = grupos.map((g): ItemBolha => {
      const n = g.submissoes.length
      const r = Math.max(
        RAIO_MIN * zoom,
        (n > 1 ? PASSO * zoom * Math.sqrt(n - 0.5) : 0) + ponto + FOLGA * zoom,
      )
      return {
        r,
        R: Math.max(r + 22 * escala, larguraLegenda / 2 + 6),
        meiaLargura: Math.max(r, larguraLegenda / 2),
        pontos: espiral(n, PASSO * zoom),
      }
    })
    const area = itens.reduce((s, it) => s + Math.PI * it.R * it.R, 0)
    const maior = Math.max(0, ...itens.map((it) => it.R))
    const altura = largura
      ? Math.max(300, 2 * maior + 20, Math.ceil((area * 1.55) / largura))
      : 300
    return { escala, ponto, larguraLegenda, itens, altura }
  }, [grupos, largura, total])

  // ---------- simulação ----------

  const passo = useCallback(() => {
    const { largura: W, altura: H, itens } = medidas.current
    const ns = nos.current
    const a = alfa.current
    const cx = W / 2
    const cy = H / 2 - DESLOC_COLISAO

    for (const n of ns) {
      if (n.fixo) continue
      n.vx = (n.vx + (cx - n.x) * 0.006 * a) * 0.6
      n.vy = (n.vy + (cy - n.y) * 0.02 * a) * 0.6
      n.x += n.vx
      n.y += n.vy
    }
    // Colisão: empurra os pares que se sobrepõem; o maior se move menos.
    for (let volta = 0; volta < 3; volta++) {
      for (let i = 0; i < ns.length; i++) {
        for (let j = i + 1; j < ns.length; j++) {
          const p = ns[i]
          const q = ns[j]
          const Rp = itens[i].R
          const Rq = itens[j].R
          let dx = q.x - p.x
          let dy = q.y - p.y
          let d = Math.hypot(dx, dy)
          if (d < 0.01) {
            dx = Math.random() - 0.5
            dy = Math.random() - 0.5
            d = Math.hypot(dx, dy)
          }
          const minimo = Rp + Rq
          if (d >= minimo) continue
          const k = (minimo - d) / d
          let wp = (Rq * Rq) / (Rp * Rp + Rq * Rq)
          let wq = 1 - wp
          if (p.fixo) [wp, wq] = [0, 1]
          if (q.fixo) [wp, wq] = [p.fixo ? 0 : 1, 0]
          p.x -= dx * k * wp
          p.y -= dy * k * wp
          q.x += dx * k * wq
          q.y += dy * k * wq
        }
      }
    }
    // Mantém dentro da área.
    ns.forEach((n, i) => {
      const { r, meiaLargura } = itens[i]
      n.x = Math.min(Math.max(n.x, meiaLargura + 4), W - meiaLargura - 4)
      n.y = Math.min(Math.max(n.y, r + 6), H - r - ALTURA_LEGENDA * 0.9)
    })
    alfa.current *= 0.985
  }, [])

  const animar = useCallback(() => {
    passo()
    setQuadro((q) => q + 1)
    if (alfa.current > 0.01 || arrasto.current?.movido) {
      quadroPendente.current = requestAnimationFrame(animar)
    } else {
      quadroPendente.current = 0
    }
  }, [passo])

  const aquecer = useCallback(
    (a: number) => {
      alfa.current = Math.max(alfa.current, a)
      if (reduzMovimento()) {
        // Sem animação: calcula a posição final de uma vez.
        for (let i = 0; i < 400 && alfa.current > 0.01; i++) passo()
        setQuadro((q) => q + 1)
      } else if (!quadroPendente.current) {
        quadroPendente.current = requestAnimationFrame(animar)
      }
    },
    [animar, passo],
  )

  useEffect(() => () => cancelAnimationFrame(quadroPendente.current), [])

  // (Re)inicia as posições quando os grupos ou o tamanho da área mudam.
  useLayoutEffect(() => {
    if (!largura) return
    const anterior = medidas.current
    const fator = anterior.largura ? largura / anterior.largura : 1
    const porId = new Map(nos.current.map((n) => [n.id, n]))
    medidas.current = { largura, altura: desenho.altura, itens: desenho.itens }

    // Os maiores começam no centro; os demais em espiral ao redor.
    const ordem = grupos
      .map((g, i) => [i, g.submissoes.length])
      .sort((a, b) => b[1] - a[1])
      .map(([i]) => i)
    const posicaoInicial = new Map<number, Ponto>(
      ordem.map((i, k) => [
        i,
        {
          x: largura / 2 + Math.cos(k * ANGULO_AUREO) * Math.sqrt(k) * 80 * desenho.escala,
          y: desenho.altura / 2 + Math.sin(k * ANGULO_AUREO) * Math.sqrt(k) * 50 * desenho.escala,
        },
      ]),
    )

    let reaproveitados = 0
    nos.current = grupos.map((g, i): No => {
      const velho = porId.get(g.id)
      if (velho) {
        reaproveitados++
        return { ...velho, x: velho.x * fator, fixo: false }
      }
      return { id: g.id, ...posicaoInicial.get(i)!, vx: 0, vy: 0, fixo: false }
    })
    aquecer(reaproveitados === grupos.length ? 0.35 : 1)
  }, [grupos, largura, desenho, aquecer])

  // ---------- interação ----------

  function pontoNaCaixa(e: EventoPonteiro): Ponto {
    const ret = caixa.current!.getBoundingClientRect()
    return { x: e.clientX - ret.left, y: e.clientY - ret.top }
  }

  function aoPressionar(e: EventoPonteiro<HTMLDivElement>, i: number) {
    if (e.button !== 0) return
    const p = pontoNaCaixa(e)
    const no = nos.current[i]
    arrasto.current = {
      i,
      sub: (e.target as Element).closest<HTMLElement>('[data-sub]')?.dataset.sub,
      inicio: p,
      dx: no.x - p.x,
      dy: no.y - p.y,
      movido: false,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function aoMover(e: EventoPonteiro<HTMLDivElement>) {
    const a = arrasto.current
    if (!a) return
    const p = pontoNaCaixa(e)
    if (!a.movido && Math.hypot(p.x - a.inicio.x, p.y - a.inicio.y) < 5) return
    if (!a.movido) {
      a.movido = true
      setArrastando(a.i)
      setDica(null)
    }
    const no = nos.current[a.i]
    no.fixo = true
    no.x = p.x + a.dx
    no.y = p.y + a.dy
    if (reduzMovimento()) {
      alfa.current = Math.max(alfa.current, 0.3)
      for (let k = 0; k < 20; k++) passo()
      setQuadro((q) => q + 1)
    } else {
      aquecer(0.3)
    }
  }

  function aoSoltar() {
    const a = arrasto.current
    if (!a) return
    arrasto.current = null
    nos.current[a.i].fixo = false
    setArrastando(null)
    if (a.movido) {
      aquecer(0.2)
    } else if (a.sub != null) {
      aoSelecionarSubmissao(a.i, Number(a.sub))
    } else {
      aoSelecionarGrupo(a.i)
    }
  }

  function atualizarDica(e: EventoPonteiro<HTMLDivElement>) {
    if (arrasto.current?.movido) return
    const alvo = e.target as Element
    const alvoSub = alvo.closest<HTMLElement>('[data-sub]')
    const alvoGrupo = alvo.closest<HTMLElement>('[data-grupo]')
    if (!alvoGrupo) return setDica(null)
    const p = pontoNaCaixa(e)
    setDica({
      x: p.x,
      y: p.y,
      grupo: Number(alvoGrupo.dataset.grupo),
      sub: alvoSub ? Number(alvoSub.dataset.sub) : null,
    })
  }

  // ---------- desenho ----------

  const { ponto, larguraLegenda, itens, altura } = desenho

  return (
    <div className="bolhas-quadro">
      <div
        ref={caixa}
        className="bolhas"
        style={{ height: altura }}
        onPointerMove={atualizarDica}
        onPointerLeave={() => setDica(null)}
      >
        {largura > 0 &&
          grupos.map((g, i) => {
            const no = nos.current[i]
            const it = itens[i]
            if (!no || !it || no.id !== g.id) return null
            const n = g.submissoes.length
            const pct = total ? Math.round((n / total) * 100) : 0
            const ativa = i === grupoSel
            return (
              <div
                key={g.id}
                data-grupo={i}
                role="button"
                tabIndex={0}
                aria-pressed={ativa}
                aria-label={`${g.nome}: ${n} código${n === 1 ? '' : 's'}`}
                className={[
                  'bolha',
                  ativa && 'ativa',
                  g.atende_ao_enunciado === false && 'nao-atende',
                  arrastando === i && 'arrastando',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={{ transform: `translate(${no.x}px, ${no.y}px)`, zIndex: arrastando === i ? 3 : ativa ? 2 : 1 }}
                onPointerDown={(e) => aoPressionar(e, i)}
                onPointerMove={aoMover}
                onPointerUp={aoSoltar}
                onPointerCancel={aoSoltar}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    aoSelecionarGrupo(i)
                  }
                }}
              >
                <div
                  className="bolha-circulo"
                  style={{
                    width: 2 * it.r,
                    height: 2 * it.r,
                    left: -it.r,
                    top: -it.r,
                    animationDelay: `${i * 70}ms`,
                  }}
                >
                  {g.submissoes.map((s, k) => {
                    const pt = it.pontos[k]
                    const naoAtende = descricoes.get(s.id)?.atende_ao_enunciado === false
                    return (
                      <span
                        key={s.id}
                        data-sub={s.id}
                        className={[
                          'ponto',
                          naoAtende && 'nao',
                          ativa && s.id === submissaoSel && 'ativo',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{
                          width: 2 * ponto,
                          height: 2 * ponto,
                          left: it.r + pt.x - ponto,
                          top: it.r + pt.y - ponto,
                          animationDelay: `${i * 70 + 200 + k * 25}ms`,
                        }}
                      />
                    )
                  })}
                </div>
                <div
                  className="bolha-legenda"
                  style={{ top: it.r + 6, width: larguraLegenda, left: -larguraLegenda / 2 }}
                >
                  <span className="bolha-nome">{g.nome}</span>
                  <span className="bolha-qtd">
                    {n} · {pct}%
                  </span>
                </div>
              </div>
            )
          })}

        {dica && (
          <Dica
            dica={dica}
            grupos={grupos}
            descricoes={descricoes}
            total={total}
            largura={largura}
            altura={altura}
          />
        )}
      </div>

      <ul className="bolhas-legenda" aria-label="Legenda">
        <li>
          <span className="amostra bolha-amostra" /> atende ao enunciado
        </li>
        <li>
          <span className="amostra bolha-amostra nao-atende" /> não atende
        </li>
        <li>
          <span className="amostra ponto-amostra" /> código
        </li>
        <li>
          <span className="amostra ponto-amostra nao" /> código que a IA julgou não atender
        </li>
        <li>
          <span className="amostra ponto-amostra ativo" /> selecionado
        </li>
      </ul>
    </div>
  )
}

interface PropsDica {
  dica: EstadoDica
  grupos: Grupo[]
  descricoes: Map<number, Descricao>
  total: number
  largura: number
  altura: number
}

function Dica({ dica, grupos, descricoes, total, largura, altura }: PropsDica) {
  const g = grupos[dica.grupo]
  if (!g) return null
  const largDica = Math.min(280, largura - 16)
  const esquerda = Math.min(Math.max(dica.x + 14, 8), largura - largDica - 8)
  // Na metade de baixo da área, a dica abre para cima do cursor.
  const acima = dica.y > altura * 0.55
  const posicao = acima
    ? { top: dica.y - 12, transform: 'translateY(-100%)' }
    : { top: dica.y + 16 }
  let conteudo
  if (dica.sub != null) {
    const s = g.submissoes.find((x) => x.id === dica.sub)
    const d = descricoes.get(dica.sub)
    conteudo = (
      <>
        <strong className="dica-codigo">{s?.identificador}</strong>
        {d?.atende_ao_enunciado != null && (
          <span className={`selo ${d.atende_ao_enunciado ? 'sim' : 'nao'}`}>
            {d.atende_ao_enunciado ? 'atende' : 'não atende'}
          </span>
        )}
      </>
    )
  } else {
    const n = g.submissoes.length
    conteudo = (
      <>
        <strong>{g.nome}</strong>
        <span className="dica-qtd">
          {n} código{n === 1 ? '' : 's'} · {total ? Math.round((n / total) * 100) : 0}%
        </span>
        {g.descricao && <p>{resumir(g.descricao, 200)}</p>}
      </>
    )
  }
  return (
    <div className="bolhas-dica" style={{ left: esquerda, width: largDica, ...posicao }}>
      {conteudo}
    </div>
  )
}
