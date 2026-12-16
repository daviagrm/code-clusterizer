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
import { cx, Selo } from './ui'

const PONTO = 6
const PASSO = 12.5
const FOLGA = 9
const RAIO_MIN = 28
const LARGURA_LEGENDA = 150
const ALTURA_LEGENDA = 44
const DESLOC_COLISAO = 18
const ANGULO_AUREO = Math.PI * (3 - Math.sqrt(5))

interface Ponto {
  x: number
  y: number
}

interface No extends Ponto {
  id: string
  vx: number
  vy: number
  fixo: boolean
}

interface ItemBolha {
  r: number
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
  sub: string | null
}

const reduzMovimento = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function espiral(n: number, passo: number): Ponto[] {
  if (n === 1) return [{ x: 0, y: 0 }]
  return Array.from({ length: n }, (_, i) => {
    const raio = passo * Math.sqrt(i + 0.5)
    return { x: Math.cos(i * ANGULO_AUREO) * raio, y: Math.sin(i * ANGULO_AUREO) * raio }
  })
}

const resumir = (texto: string, max: number) =>
  texto.length > max ? texto.slice(0, max).trimEnd() + '…' : texto


const SOMBRA_BOLHA = 'shadow-[0_1px_3px_rgb(29_37_38/0.08)]'
const SOMBRA_FOCO =
  'group-hover:shadow-[0_4px_14px_rgb(29_37_38/0.14)] group-focus-visible:shadow-[0_4px_14px_rgb(29_37_38/0.14)]'
const CRESCE_NO_FOCO = 'group-hover:scale-105 group-focus-visible:scale-105'

function classesCirculo(ativa: boolean, naoAtende: boolean, arrastando: boolean) {
  return cx(
    'absolute rounded-full transition duration-200 animate-surgir motion-reduce:animate-none',
    'group-focus-visible:outline-2 group-focus-visible:outline-offset-3 group-focus-visible:outline-destaque',
    naoAtende
      ? 'bg-[radial-gradient(circle_at_35%_30%,#fff7f6,var(--color-nao-fundo)_70%)]'
      : 'bg-[radial-gradient(circle_at_35%_30%,#f2f8f8,var(--color-destaque-claro)_70%)]',
    ativa ? 'border-3 border-laranja' : cx('border-2', naoAtende ? 'border-nao-borda' : 'border-bolha-borda'),
    arrastando
      ? 'scale-108 shadow-[0_10px_24px_rgb(29_37_38/0.2)]'
      : ativa
        ? cx(CRESCE_NO_FOCO, 'shadow-[0_0_0_6px_rgb(224_122_47/0.15)]')
        : cx(CRESCE_NO_FOCO, SOMBRA_BOLHA, SOMBRA_FOCO),
  )
}

function classesPonto(naoAtende: boolean, ativo: boolean) {
  return cx(
    'absolute cursor-pointer rounded-full transition duration-150',
    'animate-surgir-rapido motion-reduce:animate-none',
    ativo
      ? 'scale-145 bg-laranja shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-laranja)]'
      : cx('hover:scale-150', naoAtende ? 'bg-erro' : 'bg-destaque'),
  )
}

interface Props {
  grupos: Grupo[]
  descricoes: Map<string, Descricao>
  grupoSel: number
  submissaoSel: string | null
  aoSelecionarGrupo: (indice: number) => void
  aoSelecionarSubmissao: (indiceGrupo: number, submissaoId: string) => void
}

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

  const desenho = useMemo(() => {
    const escala = Math.min(1, Math.max(0.68, largura / 760))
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
        for (let i = 0; i < 400 && alfa.current > 0.01; i++) passo()
        setQuadro((q) => q + 1)
      } else if (!quadroPendente.current) {
        quadroPendente.current = requestAnimationFrame(animar)
      }
    },
    [animar, passo],
  )

  useEffect(() => () => cancelAnimationFrame(quadroPendente.current), [])

  useLayoutEffect(() => {
    if (!largura) return
    const anterior = medidas.current
    const fator = anterior.largura ? largura / anterior.largura : 1
    const porId = new Map(nos.current.map((n) => [n.id, n]))
    medidas.current = { largura, altura: desenho.altura, itens: desenho.itens }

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
      aoSelecionarSubmissao(a.i, a.sub)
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
      sub: alvoSub?.dataset.sub ?? null,
    })
  }


  const { ponto, larguraLegenda, itens, altura } = desenho

  return (
    <div>
      <div
        ref={caixa}
        className={cx(
          'relative overflow-hidden rounded-md bg-[#fafbfb] bg-size-[18px_18px]',
          'bg-[radial-gradient(circle,#e4e9e9_1px,transparent_1.2px)]',
          'transition-[height] duration-300 ease-in-out motion-reduce:transition-none',
        )}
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
                className={cx(
                  'group absolute top-0 left-0 size-0 touch-none outline-none select-none',
                  arrastando === i ? 'cursor-grabbing' : 'cursor-grab',
                )}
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
                  className={classesCirculo(ativa, g.atende_ao_enunciado === false, arrastando === i)}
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
                        className={classesPonto(naoAtende, ativa && s.id === submissaoSel)}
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
                  className="pointer-events-none absolute flex flex-col items-center text-center leading-[1.2]"
                  style={{ top: it.r + 6, width: larguraLegenda, left: -larguraLegenda / 2 }}
                >
                  <span
                    className={cx(
                      'line-clamp-2 text-[0.82rem] font-semibold',
                      ativa && 'text-[#b5571a]',
                    )}
                  >
                    {g.nome}
                  </span>
                  <span className="text-[0.75rem] text-secundario tabular-nums">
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

      <ul
        className="mt-[0.6rem] flex flex-wrap gap-x-[1.1rem] gap-y-[0.3rem] text-[0.8rem] text-secundario"
        aria-label="Legenda"
      >
        <li className="flex items-center gap-[0.35rem]">
          <span className="inline-block size-3.5 rounded-full border-2 border-bolha-borda bg-destaque-claro" />{' '}
          atende ao enunciado 
        </li>
        <li className="flex items-center gap-[0.35rem]">
          <span className="inline-block size-3.5 rounded-full border-2 border-nao-borda bg-nao-fundo" />{' '}
          não atende ao enunciado
        </li>
      </ul>
    </div>
  )
}

interface PropsDica {
  dica: EstadoDica
  grupos: Grupo[]
  descricoes: Map<string, Descricao>
  total: number
  largura: number
  altura: number
}

function Dica({ dica, grupos, descricoes, total, largura, altura }: PropsDica) {
  const g = grupos[dica.grupo]
  if (!g) return null
  const largDica = Math.min(280, largura - 16)
  const esquerda = Math.min(Math.max(dica.x + 14, 8), largura - largDica - 8)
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
        <strong className="font-mono text-[0.82rem]">{s?.identificador}</strong>
        {d?.atende_ao_enunciado != null && <Selo atende={d.atende_ao_enunciado} />}
      </>
    )
  } else {
    const n = g.submissoes.length
    conteudo = (
      <>
        <strong>{g.nome}</strong>
        <span className="text-secundario tabular-nums">
          {n} código{n === 1 ? '' : 's'} · {total ? Math.round((n / total) * 100) : 0}%
        </span>
        {g.descricao && (
          <p className="mt-[0.2rem] basis-full text-secundario">{resumir(g.descricao, 200)}</p>
        )}
      </>
    )
  }
  return (
    <div
      className={cx(
        'pointer-events-none absolute z-10 flex flex-wrap items-center gap-x-2 gap-y-[0.2rem]',
        'rounded-lg border border-borda bg-superficie px-3 py-[0.55rem] text-[0.85rem] leading-[1.4]',
        'shadow-[0_6px_20px_rgb(29_37_38/0.15)]',
      )}
      style={{ left: esquerda, width: largDica, ...posicao }}
    >
      {conteudo}
    </div>
  )
}
