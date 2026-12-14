import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CATEGORIAS, categoryBracket, GENEROS, groupMatches, grupoNome, groups, jogosNaQuadra, LOGO_MAX_MB, recemFinalizados, naipe, NIVEIS, NOME_MAX, ordemGrupo, partidaId, roundName, standings, TOURNAMENT,
  type Categoria, type Estado, type Genero, type Jogador, type JogoNaQuadra, type Match, type Nivel, type Quadra, type Result } from './data'
import { useEstado, useRodizio, useTheme, type Aviso } from './hooks'

const THEMES = { praia: 'Praia', noturno: 'Noturno', morango: 'Morango', light: 'Light', dark: 'Dark', dracula: 'Dracula', gruvbox: 'Gruvbox' }
const STATUS_LABEL = { agendado: 'Agendado', ao_vivo: 'Ao vivo', finalizado: 'Finalizado' }
const CATEGORIA_LABEL = { ouro: 'Ouro', prata: 'Prata' }
const GENERO_LABEL = { feminino: 'Feminino', masculino: 'Masculino' }
// Telas (abas): fase de grupos de cada naipe e uma por chave de duplas mistas (Ouro, Prata), alternando no rodízio.
// No admin há ainda a aba de identidade do torneio (nome e logo).
type Tela = Genero | Categoria | 'identidade'
const TELAS: Tela[] = [...GENEROS, ...CATEGORIAS]
const TELA_LABEL = { ...GENERO_LABEL, ouro: 'Chave Ouro', prata: 'Chave Prata', identidade: 'Identidade do torneio' }
const ehChave = (t: Tela): t is Categoria => (CATEGORIAS as Tela[]).includes(t)
const NIVEL_LABEL = { iniciante: 'Iniciante', intermediario: 'Intermediário', avancado: 'Avançado' }
const SAIDA_MS = 300 // igual à animação .troca.saindo do index.css
const VINHETA_MS = 1600 // tempo da logo na tela entre uma categoria e outra
const DESTAQUE_MS = 6000 // tempo de cada grupo em destaque na tela principal
const FESTA_MS = 6000 // tempo de cada aviso de fim de jogo
const AVISO_MS = 5_000 // tempo do aviso de ação feita (com "Desfazer") na tela
const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const RODIZIO = { 0: 'Sem rodízio', 15: 'Alternar a cada 15s', 20: 'Alternar a cada 20s', 30: 'Alternar a cada 30s', 60: 'Alternar a cada 1 min' }

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const [theme, setTheme] = useTheme()
  const api = useEstado()
  const [aba, setTela] = useState<Tela>('feminino')
  useEffect(() => {
    const onHash = () => setHash(location.hash)
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const admin = hash === '#/admin'
  // A aba de identidade só existe no admin; ao voltar para o torneio, mostra o Feminino.
  const tela: Tela = !admin && aba === 'identidade' ? 'feminino' : aba
  const telas = admin ? [...TELAS, 'identidade' as const] : TELAS
  const [rodizio, setRodizio] = useRodizio()
  const { estado } = api
  const logo = estado?.logo ? `/api/logo?v=${estado.logo}` : undefined
  const nomeTorneio = estado?.nome || TOURNAMENT
  useEffect(() => { document.title = nomeTorneio }, [nomeTorneio])
  // Na tela principal a troca anima: a categoria atual sai, a logo (se houver) aparece e só então a nova entra.
  // No admin troca direto.
  const [destino, setDestino] = useState<Tela>()
  const saida = useRef<ReturnType<typeof setTimeout>>(undefined)
  const trocar = (t: Tela) => {
    clearTimeout(saida.current)
    if (admin) return setTela(t)
    setDestino(t)
    saida.current = setTimeout(() => { setTela(t); setDestino(undefined) }, logo ? VINHETA_MS : SAIDA_MS)
  }
  useEffect(() => () => clearTimeout(saida.current), [])
  // Rodízio em pares: Feminino ↔ Masculino nos grupos, Ouro ↔ Prata nas chaves. Para passar dos grupos
  // às chaves (ou voltar), escolhe-se a tela no seletor. Depende de `tela`: trocar na mão reinicia a contagem.
  const sorteadas = !!estado?.duplas.length
  useEffect(() => {
    if (admin || !rodizio) return
    const par: Tela[] = ehChave(tela) ? CATEGORIAS : GENEROS
    const t = setTimeout(() => trocar(par[(par.indexOf(tela) + 1) % par.length]), rodizio * 1000)
    return () => clearTimeout(t)
  }, [admin, rodizio, tela]) // eslint-disable-line react-hooks/exhaustive-deps -- trocar muda a cada render
  const view = estado && (ehChave(tela) || tela === 'identidade' ? estado : naipe(estado, tela))
  // Comemoração: compara cada estado novo do polling com o anterior; fila de avisos, um por vez.
  const [festas, setFestas] = useState<(JogoNaQuadra & { id: number })[]>([])
  const anterior = useRef<Estado>(undefined)
  useEffect(() => {
    if (!estado) return
    const antes = anterior.current
    anterior.current = estado
    if (admin || !antes) return
    const novas = recemFinalizados(antes, estado)
    if (novas.length) setFestas((f) => [...f, ...novas.map((j, i) => ({ ...j, id: Date.now() + i }))])
  }, [estado, admin])
  const festa = festas[0]
  useEffect(() => {
    if (!festa) return
    const t = setTimeout(() => setFestas((f) => f.slice(1)), FESTA_MS)
    return () => clearTimeout(t)
  }, [festa])
  return (
    <>
      <header>
        <h1><img src={logo ?? '/favicon.svg'} alt="" className={logo ? 'logo propria' : 'logo'} />{admin && 'Admin · '}{nomeTorneio}</h1>
        <div className="side">
          {!admin && (
            <select value={tela} onChange={(e) => trocar(e.target.value as Tela)} aria-label="Categoria">
              {telas.map((t) => <option key={t} value={t}>{TELA_LABEL[t]}</option>)}
            </select>
          )}
          {!admin && (
            <select value={rodizio} onChange={(e) => setRodizio(Number(e.target.value))} aria-label="Alternar categoria automaticamente">
              {Object.entries(RODIZIO).map(([s, label]) => <option key={s} value={s}>{label}</option>)}
            </select>
          )}
          <ThemeSelect theme={theme} setTheme={setTheme} />
          {admin && view && <>
            <button className="primary" disabled={sorteadas} onClick={() => api.sortear()}
              title={sorteadas ? 'Chaves já sorteadas' : 'Sorteia as duplas mistas de Ouro (1º e 2º de cada grupo) e Prata (3º e 4º)'}>Sortear chaves</button>
            <button title="Volta à fase de grupos: apaga todos os resultados e desfaz o sorteio das duplas mistas"
              onClick={() => confirm('Zerar o torneio? Todos os resultados de todos os jogos (grupos e chaves) serão apagados e o sorteio '
                + 'das duplas mistas será desfeito. Jogadores, grupos e quadras continuam.') && api.zerar()}>Zerar</button>
            <button onClick={() => confirm('Apagar TODOS os jogadores, quadras e resultados? Não dá para desfazer.') && api.limpar()}>Esvaziar banco</button>
          </>}
          <a href={admin ? '#/' : '#/admin'}>{admin ? 'Ver torneio' : 'Admin'}</a>
        </div>
      </header>
      {/* Admin: abas visíveis em vez do seletor do topo. */}
      {admin && (
        <nav className="abas" aria-label="Seções do admin">
          {telas.map((t) => (
            <button key={t} aria-current={t === tela ? 'page' : undefined} onClick={() => trocar(t)}>{TELA_LABEL[t]}</button>
          ))}
        </nav>
      )}
      {api.erro && <p className="aviso">{api.erro}</p>}
      {api.msg && <Popup key={api.msg.id} aviso={api.msg} api={api} />}
      {!view ? <p className="aviso">Carregando…</p>
        : admin ? (ehChave(tela) ? <AdminChaves estado={view} categoria={tela} api={api} />
          : tela === 'identidade' ? <Identidade estado={view} api={api} />
          : <Admin estado={view} genero={tela} api={api} />)
        : <div key={tela} className={`troca ${destino ? 'saindo' : ''}`}>{ehChave(tela) ? <Chave estado={view} categoria={tela} /> : tela === 'identidade' ? null : <Home estado={view} genero={tela} />}</div>}
      {!admin && <FundoBolinhas />}
      {!admin && estado && <Letreiro estado={estado} />}
      {!admin && festa && <Festa key={festa.id} j={festa} />}
      {!admin && logo && (
        <div className={`vinheta ${destino ? 'visivel' : ''}`} aria-hidden>
          <img src={logo} alt="" />
          {destino && <p>{TELA_LABEL[destino]}</p>}
        </div>
      )}
    </>
  )
}

type ThemeProps = { theme: string; setTheme: (t: string) => void }

function ThemeSelect({ theme, setTheme }: ThemeProps) {
  return (
    <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Tema">
      {Object.entries(THEMES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
    </select>
  )
}

function Home({ estado, genero }: { estado: Estado; genero: Genero }) {
  const gs = groups(estado.jogadores)
  // Um grupo por vez em destaque, em rodízio, para o público ler grupo a grupo no telão.
  const [destaque, setDestaque] = useState(0)
  useEffect(() => {
    if (gs.length < 2) return
    const t = setInterval(() => setDestaque((d) => (d + 1) % gs.length), DESTAQUE_MS)
    return () => clearInterval(t)
  }, [gs.length])
  return (
    <>
      <h2 className="fase">{GENERO_LABEL[genero]} · Fase de grupos</h2>
      {!gs.length && <p className="aviso">Grupos ainda não sorteados.</p>}
      <main className="grupos">
        {gs.map(([g, js], i) => (
          <section className={`grupo ${gs.length > 1 && i === destaque % gs.length ? 'destaque' : ''}`} key={g}>
            <h3>Grupo {g}</h3>
            <Classificacao g={g} js={js} estado={estado} genero={genero} />
            {groupMatches(g, js, estado.resultados).map((m) => <MatchCard key={m.id} m={m} quadras={estado.quadras} />)}
          </section>
        ))}
      </main>
    </>
  )
}

// Chave de duplas mistas (uma jogadora + um jogador): Ouro com 1º e 2º de cada grupo, Prata com 3º e 4º.
function Chave({ estado, categoria }: { estado: Estado; categoria: Categoria }) {
  return (
    <section>
      <h2 className={`fase ${categoria}`}>Chave {CATEGORIA_LABEL[categoria]} · Duplas mistas</h2>
      <Bracket rounds={categoryBracket(categoria, estado)} quadras={estado.quadras} campeoes="Campeões" />
    </section>
  )
}

// Tabela de classificação; quando alguém troca de posição, as linhas deslizam até o novo lugar (técnica FLIP).
function Classificacao({ g, js, estado, genero }: { g: string; js: Estado['jogadores']; estado: Estado; genero: Genero }) {
  const corpo = useRef<HTMLTableSectionElement>(null)
  const posicoes = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const linhas = [...(corpo.current?.querySelectorAll<HTMLTableRowElement>('tr[data-id]') ?? [])]
    const anim = !semMovimento()
    for (const tr of linhas) {
      const antes = posicoes.current.get(tr.dataset.id!)
      const agora = tr.offsetTop
      posicoes.current.set(tr.dataset.id!, agora)
      if (!anim || antes === undefined || antes === agora) continue
      // Volta a linha para onde estava, sem transição, e no quadro seguinte a solta para deslizar até o lugar novo.
      tr.style.transition = 'none'
      tr.style.transform = `translateY(${antes - agora}px)`
      requestAnimationFrame(() => {
        tr.style.transition = 'transform 0.7s ease'
        tr.style.transform = ''
      })
    }
  })
  return (
    <table>
      <thead><tr><th>#</th><th>{genero === 'feminino' ? 'Jogadora' : 'Jogador'}</th><th title="Vitórias">V</th><th title="Saldo de games">SG</th><th title="Games feitos">GF</th></tr></thead>
      <tbody ref={corpo}>
        {standings(g, js, estado.resultados).map((l, i) => (
          <tr key={l.jogador.id} data-id={l.jogador.id} className={i < 2 ? 'ouro' : 'prata'}>
            <td>{i + 1}</td><td>{l.jogador.nome}</td><td>{l.v}</td><td>{l.saldo}</td><td>{l.games}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Aviso de fim de jogo que desce do topo; na final de uma chave vira anúncio de campeões com confete.
function Festa({ j }: { j: JogoNaQuadra }) {
  const { m, genero, fase, final } = j
  const placar = `${Math.max(m.a, m.b)} × ${Math.min(m.a, m.b)}`
  const campeoes = genero === 'feminino' ? 'campeãs' : 'campeões'
  const naipeLabel = genero ? GENERO_LABEL[genero] : 'Duplas mistas'
  return (
    <>
      {final && <Confete />}
      <div className={`festa ${final ? 'campea' : ''}`} role="status">
        {final ? <>
          <small>🏆 {naipeLabel} · Chave {CATEGORIA_LABEL[final]}</small>
          <strong>{m.winner} são {campeoes}!</strong>
          <span>Final: {placar}</span>
        </> : <>
          <small>🏁 Fim de jogo · {naipeLabel} · {fase}</small>
          <strong>{m.winner} venceram</strong>
          <span>{placar}</span>
        </>}
      </div>
    </>
  )
}

const CORES_CONFETE = ['var(--primary)', 'var(--live)', 'var(--winner)', '#d4a017', '#a8b0b8']
function Confete() {
  // Sorteado uma vez por comemoração: posição, atraso, duração, cor e giro de cada papelzinho.
  const [pecas] = useState(() => Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 1.5, dur: 3 + Math.random() * 2.5,
    cor: CORES_CONFETE[i % CORES_CONFETE.length], giro: 360 + Math.random() * 720, largura: 6 + Math.random() * 6,
  })))
  return (
    <div className="confete" aria-hidden>
      {pecas.map((p, i) => (
        <span key={i} style={{ left: `${p.left}%`, background: p.cor, width: p.largura, height: p.largura * 1.6,
          animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, '--giro': `${p.giro}deg` } as React.CSSProperties} />
      ))}
    </div>
  )
}

// Fundo da tela principal: bolinhas de tênis bem apagadas flutuando devagar atrás do conteúdo.
const BOLINHAS = [
  { x: 6, y: 12, t: 140, d: 70 }, { x: 78, y: 8, t: 90, d: 55 }, { x: 45, y: 40, t: 200, d: 95 },
  { x: 88, y: 55, t: 120, d: 65 }, { x: 15, y: 70, t: 170, d: 80 }, { x: 62, y: 82, t: 100, d: 60 },
]
function FundoBolinhas() {
  return (
    <div className="fundo" aria-hidden>
      {BOLINHAS.map((b, i) => (
        <svg key={i} viewBox="0 0 100 100" width={b.t} height={b.t}
          style={{ left: `${b.x}%`, top: `${b.y}%`, animationDuration: `${b.d}s`, animationDirection: i % 2 ? 'reverse' : 'normal' }}>
          <circle cx="50" cy="50" r="46" fill="currentColor" />
          <path d="M18 18 C40 38 40 62 18 82 M82 18 C60 38 60 62 82 82" fill="none" stroke="var(--bg)" strokeWidth="5" strokeLinecap="round" />
        </svg>
      ))}
    </div>
  )
}

// Conta as mudanças de um valor depois da montagem: 0 na carga da página, 1, 2… a cada mudança.
// Usado como `key` para reiniciar a animação do placar só quando ele muda de verdade.
function useMudancas(v: number) {
  const [ant, setAnt] = useState(v)
  const [n, setN] = useState(0)
  if (ant !== v) { setAnt(v); setN(n + 1) }
  return n
}

// Barra fixa no rodapé, estilo noticiário: onde cada jogo acontece, rolando sem parar.
function Letreiro({ estado }: { estado: Estado }) {
  const jogos = jogosNaQuadra(estado)
  if (!jogos.length) return null
  const itens = jogos.map((j) => {
    const { genero, fase, m } = j
    const quadra = estado.quadras.find((q) => q.id === m.quadra)?.nome
    const vivo = m.status === 'ao_vivo'
    return (
      <span className="item" key={partidaId(j)}>
        {vivo ? <b className="vivo"><span className="ponto">●</span> AO VIVO</b> : <b>A SEGUIR</b>}
        <b>{quadra}</b> · {genero ? GENERO_LABEL[genero] : 'Mistas'} · {fase} — {m.a_team} {vivo ? <b className="placar">{m.a} × {m.b}</b> : '×'} {m.b_team}
      </span>
    )
  })
  // Velocidade constante: quanto mais jogos, mais longa a volta (~7s por jogo).
  const duracao = Math.max(20, jogos.length * 7)
  return (
    <>
      <div className="letreiro-espaco" />
      <div className="letreiro" role="marquee" aria-label="Jogos nas quadras">
        <span className="rotulo">NAS QUADRAS</span>
        <div className="trilho">
          {/* Conteúdo duplicado: a animação anda metade da faixa e recomeça sem emenda visível. */}
          <div className="faixa" style={{ animationDuration: `${duracao}s` }}>
            <div>{itens}</div>
            <div aria-hidden>{itens}</div>
          </div>
        </div>
      </div>
    </>
  )
}

function Bracket({ rounds, quadras, campeoes }: { rounds: Match[][]; quadras: Quadra[]; campeoes: string }) {
  if (!rounds.length) return <p className="aviso">Aguardando o fim da fase de grupos e o sorteio das duplas mistas.</p>
  const champion = rounds.at(-1)![0].winner
  const last = rounds.length - 1
  // Metade de cima da chave à esquerda, de baixo à direita (rodadas espelhadas), final no centro.
  const half = (r: number, side: 0 | 1) => {
    const n = rounds[r].length / 2
    return { r, matches: rounds[r].slice(side * n, side * n + n) }
  }
  const columns = [
    ...rounds.slice(0, last).map((_, r) => half(r, 0)),
    { r: last, matches: rounds[last] },
    ...rounds.slice(0, last).map((_, r) => half(r, 1)).reverse(),
  ]
  return (
    <>
      {champion && <div className="champion">🏆 {campeoes}: {champion}</div>}
      <div className="bracket">
        {columns.map(({ r, matches }, i) => (
          <div className={`round ${r === last ? 'final' : ''}`} key={i}>
            <h3>{roundName(r, rounds.length)}</h3>
            <div className="round-matches">
              {matches.map((m) => <MatchCard key={m.id} m={m} quadras={quadras} />)}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

// Rótulo da quadra no card: "QUADRA 1" (maiúsculas pelo CSS); se o nome cadastrado já começa com "Quadra", não repete.
const rotuloQuadra = (nome: string) => /^quadra\b/i.test(nome) ? nome : `Quadra ${nome}`

function MatchCard({ m, quadras }: { m: Match; quadras: Quadra[] }) {
  const quadra = quadras.find((q) => q.id === m.quadra)?.nome
  const mudou = { a: useMudancas(m.a), b: useMudancas(m.b) }
  if (m.bye) return (
    <div className="match bye">
      <div className="team winner"><span>{m.winner}</span></div>
      <div className="team tbd"><span>Folga · avança direto</span></div>
    </div>
  )
  const row = (team: string | undefined, side: 'a' | 'b') => (
    <div className={`team ${!team ? 'tbd' : m.winner === team ? 'winner' : ''}`}>
      <span>{team ?? 'A definir'}</span>
      {m.status !== 'agendado' && <span key={mudou[side]} className={`score ${mudou[side] ? 'pulsa' : ''}`}>{m[side]}</span>}
    </div>
  )
  return (
    <div className={`match ${m.status}`}>
      {m.status === 'ao_vivo' && <span className="badge"><span className="ponto">●</span> AO VIVO</span>}
      {quadra && <span className="quadra">{rotuloQuadra(quadra)}</span>}
      {row(m.a_team, 'a')}
      {row(m.b_team, 'b')}
    </div>
  )
}

// Aviso de ação feita (ou de erro): fica AVISO_MS na tela e some sozinho; a barra listrada embaixo encolhe nesse tempo.
// "Desfazer" aparece quando o servidor devolveu um código de desfazer.
function Popup({ aviso, api }: { aviso: Aviso; api: Api }) {
  const { fecharMsg } = api
  useEffect(() => {
    const t = setTimeout(fecharMsg, AVISO_MS)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- um timer por aviso (key = id)
  return (
    <div className={`msg ${aviso.erro ? 'erro' : ''}`} role={aviso.erro ? 'alert' : 'status'}>
      <span>{aviso.texto}</span>
      {aviso.desfazer && <button className="primary" onClick={() => api.desfazer(aviso.desfazer!)}>Desfazer</button>}
      <button onClick={fecharMsg} aria-label="Fechar aviso">×</button>
      <div className="msg-tempo" style={{ animationDuration: `${AVISO_MS}ms` }} aria-hidden />
    </div>
  )
}

type Salvar = (id: string, res: Result, ok?: string) => void
type Api = ReturnType<typeof useEstado>

function Admin({ estado, genero, api }: { estado: Estado; genero: Genero; api: Api }) {
  const salvar: Salvar = (id, res, ok) => api.salvar(`${genero}:${id}`, res, ok)
  const match = (m: Match) => <AdminMatch key={m.id} m={m} salvar={salvar} quadras={estado.quadras} />
  return (
    <main className="admin">
      <Grupos estado={estado} genero={genero} api={api} />
      <Jogadores key={genero} estado={estado} genero={genero} api={api} />
      <Quadras quadras={estado.quadras} api={api} />
      <h2>Fase de grupos</h2>
      {groups(estado.jogadores).map(([g, js]) => (
        <section key={g}>
          <h3>Grupo {g}</h3>
          {js.length !== 4 && <p className="nota">Grupo incompleto ({js.length}/4): os jogos aparecem quando tiver 4 jogadores.</p>}
          {groupMatches(g, js, estado.resultados).some((m) => m.desempate) &&
            <p className="nota">Empate na classificação: os empatados jogam 1x1 entre si (jogos no fim do grupo).</p>}
          {groupMatches(g, js, estado.resultados).map(match)}
        </section>
      ))}
      <p className="nota">As chaves de duplas mistas ficam nas abas "Chave Ouro" e "Chave Prata".</p>
    </main>
  )
}

// Admin de uma chave mista: recebe o Estado completo (resultados `ouro:…`/`prata:…`, sem naipe). Folgas não têm jogo.
function AdminChaves({ estado, categoria, api }: { estado: Estado; categoria: Categoria; api: Api }) {
  const rounds = categoryBracket(categoria, estado)
  return (
    <main className="admin">
      <Quadras quadras={estado.quadras} api={api} />
      <p className="nota">Depois de todos os jogos de grupo do Feminino e do Masculino, "Sortear chaves" forma as duplas mistas
        (uma jogadora + um jogador): Ouro com o 1º e o 2º de cada grupo, Prata com o 3º e o 4º. Os dois naipes precisam ter o
        mesmo número de grupos; se as duplas não fecharem uma potência de 2 (ex.: 12), algumas avançam de folga na 1ª rodada.</p>
      <section>
        <h2>Chave {CATEGORIA_LABEL[categoria]}</h2>
        {!rounds.length && <p>Ainda não sorteada.</p>}
        {rounds.map((round, r) => (
          <section key={r}>
            <h3>{roundName(r, rounds.length)}</h3>
            {round.filter((m) => !m.bye).map((m) => <AdminMatch key={m.id} m={m} salvar={api.salvar} quadras={estado.quadras} />)}
          </section>
        ))}
      </section>
    </main>
  )
}

function Jogadores({ estado, genero, api }: { estado: Estado; genero: Genero; api: Api }) {
  const [nome, setNome] = useState('')
  const [nivel, setNivel] = useState<Nivel>('iniciante')
  const [cat, setCat] = useState<Genero>(genero)
  const [grupo, setGrupo] = useState('')
  const [editando, setEditando] = useState<Jogador>() // jogador carregado no formulário para edição
  const limpar = () => { setNome(''); setEditando(undefined) }
  // Grupos da categoria escolhida no formulário (pode ser outra que a do topo), com quantos jogadores já têm.
  const opcoes = api.estado ? naipe(api.estado, cat) : undefined
  const qtd = (g: string) => opcoes?.jogadores.filter((j) => j.grupo === g).length ?? 0
  return (
    <section>
      <h2>Jogadores · {GENERO_LABEL[genero]}</h2>
      <form className="cadastro" onSubmit={(e) => {
        e.preventDefault()
        const j = { nome, nivel, genero: cat, grupo: grupo || null }
        ;(editando ? api.editJogador(editando.id, j) : api.addJogador(j)).then((ok) => ok && limpar())
      }}>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome" aria-label="Nome" required maxLength={60} />
        <select value={nivel} onChange={(e) => setNivel(e.target.value as Nivel)} aria-label="Nível">
          {NIVEIS.map((n) => <option key={n} value={n}>{NIVEL_LABEL[n]}</option>)}
        </select>
        <select value={cat} onChange={(e) => { setCat(e.target.value as Genero); setGrupo('') }} aria-label="Categoria">
          {GENEROS.map((g) => <option key={g} value={g}>{GENERO_LABEL[g]}</option>)}
        </select>
        <select value={grupo} onChange={(e) => setGrupo(e.target.value)} aria-label="Grupo">
          <option value="">Sem grupo</option>
          {opcoes?.grupos.map((g) => (
            <option key={g.id} value={g.nome} disabled={qtd(g.nome) >= 4 && !(editando?.grupo === g.nome && editando.genero === cat)}>Grupo {g.nome} ({qtd(g.nome)}/4)</option>
          ))}
        </select>
        <button className="primary">{editando ? 'Salvar' : 'Cadastrar'}</button>
        {editando && <button type="button" onClick={limpar}>Cancelar</button>}
      </form>
      <table className="lista">
        <thead><tr><th>Nome</th><th>Nível</th><th>Grupo</th><th /></tr></thead>
        <tbody>
          {/* Por grupo (ordem natural: 2 antes de 10), sem grupo no fim; dentro do grupo, ordem de cadastro (sort estável). */}
          {[...estado.jogadores].sort((x, y) => !x.grupo || !y.grupo ? Number(!x.grupo) - Number(!y.grupo) : ordemGrupo(x.grupo, y.grupo)).map((j) => (
            <tr key={j.id}>
              <td>{j.nome}</td><td>{NIVEL_LABEL[j.nivel]}</td><td>{j.grupo ?? '—'}</td>
              <td><button onClick={() => { setEditando(j); setNome(j.nome); setNivel(j.nivel); setCat(j.genero); setGrupo(j.grupo ?? '') }}
                aria-label={`Editar ${j.nome}`}>Editar</button>{' '}
                <button onClick={() => api.delJogador(j.id)} aria-label={`Remover ${j.nome}`}>Remover</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota">{estado.jogadores.length} cadastrados. Mudar quem está num grupo só é permitido antes de algum jogo começar.</p>
    </section>
  )
}

// Aba "Identidade do torneio": nome exibido no topo (e na aba do navegador) e logo.
function Identidade({ estado, api }: { estado: Estado; api: Api }) {
  return (
    <main className="admin">
      <NomeTorneio key={estado.nome} nome={estado.nome} api={api} />
      <Logo logo={estado.logo} api={api} />
    </main>
  )
}

// `key` = nome salvo: quando ele muda (aqui ou em outra aba), o campo recomeça com o valor novo.
function NomeTorneio({ nome, api }: { nome: string | null; api: Api }) {
  const [valor, setValor] = useState(nome ?? '')
  return (
    <section>
      <h2>Nome do torneio</h2>
      <form className="cadastro" onSubmit={(e) => { e.preventDefault(); api.salvarNome(valor) }}>
        <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder={TOURNAMENT} aria-label="Nome do torneio" maxLength={NOME_MAX} />
        <button className="primary" disabled={valor.trim() === (nome ?? '')}>Salvar nome</button>
      </form>
      <p className="nota">Aparece no topo de todas as telas e na aba do navegador. Deixe vazio e salve para voltar ao padrão ({TOURNAMENT}).</p>
    </section>
  )
}

function Logo({ logo, api }: { logo: number | null; api: Api }) {
  return (
    <section>
      <h2>Logo do torneio</h2>
      {logo ? <img className="logo-preview" src={`/api/logo?v=${logo}`} alt="Logo atual do torneio" /> : <p className="nota">Nenhuma logo carregada.</p>}
      <div className="cadastro">
        <label className="arquivo">
          {logo ? 'Trocar logo' : 'Carregar logo'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = '' // permite escolher o mesmo arquivo de novo
            if (!f) return
            // Avisa antes de mandar um arquivo enorme só para o servidor recusar.
            if (f.size > LOGO_MAX_MB * 1024 * 1024) return api.avisar(`Imagem grande demais (máx. ${LOGO_MAX_MB} MB)`)
            api.enviarLogo(f)
          }} />
        </label>
        {logo && <button onClick={() => confirm('Remover a logo do torneio?') && api.removerLogo()}>Remover logo</button>}
      </div>
      <p className="nota">PNG, JPG, WebP, GIF ou SVG, até {LOGO_MAX_MB} MB. Aparece no topo e na troca de tela (Feminino/Masculino/Chave Ouro/Chave Prata) da tela principal.</p>
    </section>
  )
}

function Grupos({ estado, genero, api }: { estado: Estado; genero: Genero; api: Api }) {
  const [nome, setNome] = useState('')
  const usados = new Set(estado.grupos.map((g) => g.nome))
  const proximo = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !usados.has(l)) ?? ''
  const qtd = (g: string) => estado.jogadores.filter((j) => j.grupo === g).length
  return (
    <section>
      <h2>Grupos · {GENERO_LABEL[genero]}</h2>
      <form className="cadastro" onSubmit={(e) => {
        e.preventDefault()
        const n = grupoNome(nome) || proximo
        api.addGrupo(genero, n).then((ok) => ok && setNome(''))
      }}>
        <input value={nome} onChange={(e) => setNome(e.target.value.toUpperCase())} placeholder={proximo ? `Letra ou número do grupo (ex.: ${proximo})` : 'Letra ou número do grupo'}
          aria-label="Nome do grupo" maxLength={2} pattern="[A-Za-z]|0*[1-9][0-9]?" title="Uma letra de A a Z ou um número de 1 a 99" />
        <button className="primary" disabled={!nome && !proximo}>Cadastrar grupo</button>
      </form>
      <ul className="lista">
        {estado.grupos.map((g) => (
          <li key={g.id}>Grupo {g.nome} · {qtd(g.nome)}/4 jogadores
            <button onClick={() => (!qtd(g.nome) || confirm(`Remover o grupo ${g.nome}? Os jogadores dele ficarão sem grupo.`)) && api.delGrupo(g.id)}
              aria-label={`Remover grupo ${g.nome}`}>Remover</button>
          </li>
        ))}
      </ul>
      <p className="nota">Cadastre os grupos e escolha o grupo de cada jogador no cadastro abaixo. Ou sorteie automaticamente:
        grupos de 4 equilibrados por nível (8, 12, 16, 20, 24… jogadores), substituindo os grupos atuais.</p>
      <button onClick={() => (!estado.grupos.length || confirm(`Sortear substitui os grupos atuais de ${GENERO_LABEL[genero]}. Continuar?`))
        && api.sortearGrupos(genero)}>Sortear grupos automaticamente</button>
    </section>
  )
}

function Quadras({ quadras, api }: { quadras: Quadra[]; api: Api }) {
  const [nome, setNome] = useState('')
  return (
    <section>
      <h2>Quadras</h2>
      <form className="cadastro" onSubmit={(e) => { e.preventDefault(); api.addQuadra(nome).then((ok) => ok && setNome('')) }}>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da quadra" aria-label="Nome da quadra" required maxLength={60} />
        <button className="primary">Cadastrar</button>
      </form>
      <ul className="lista">
        {quadras.map((q) => (
          <li key={q.id}>{q.nome} <button onClick={() => api.delQuadra(q.id)} aria-label={`Remover ${q.nome}`}>Remover</button></li>
        ))}
      </ul>
    </section>
  )
}

function AdminMatch({ m, salvar, quadras }: { m: Match; salvar: Salvar; quadras: Quadra[] }) {
  const update = (patch: Partial<Result>, ok: string) => salvar(m.id, { a: m.a, b: m.b, status: m.status, quadra: m.quadra ?? null, ...patch }, ok)
  const placar = (p: Partial<Result>) => `${p.a ?? m.a} × ${p.b ?? m.b}`
  const games = (side: 'a' | 'b', delta: number) => {
    const p = { [side]: m[side] + delta }
    update(p, `Placar: ${m.a_team} ${placar(p)} ${m.b_team}`)
  }
  const ready = !!m.a_team && !!m.b_team
  const editable = ready && m.status === 'ao_vivo'
  const score = (side: 'a' | 'b') => (
    <>
      <button disabled={!editable || m[side] === 0} onClick={() => games(side, -1)} aria-label="Menos um game">−</button>
      <span className="score">{m[side]}</span>
      <button disabled={!editable} onClick={() => games(side, 1)} aria-label="Mais um game">+</button>
    </>
  )
  return (
    <div className={`admin-match ${m.status}`}>
      <div className="side">
        <strong>{m.a_team ?? 'A definir'}</strong>
        {score('a')}
      </div>
      <div className="controls">
        <span>{STATUS_LABEL[m.status]}</span>
        <select value={m.quadra ?? ''} onChange={(e) => {
          const q = quadras.find((x) => x.id === Number(e.target.value))
          update({ quadra: q?.id ?? null }, q ? `Jogo marcado na ${rotuloQuadra(q.nome)}` : 'Jogo sem quadra')
        }} aria-label="Quadra">
          <option value="">Sem quadra</option>
          {quadras.map((q) => <option key={q.id} value={q.id}>{q.nome}</option>)}
        </select>
        {m.status === 'agendado' && (
          <button className="primary" disabled={!ready} onClick={() => update({ status: 'ao_vivo' }, 'Jogo iniciado')}>Iniciar</button>
        )}
        {m.status === 'ao_vivo' && <>
          <button className="primary" disabled={m.a === m.b} title={m.a === m.b ? 'Empate: não é possível finalizar' : ''}
            onClick={() => update({ status: 'finalizado' }, `Resultado lançado: ${m.a_team} ${placar({})} ${m.b_team}`)}>Finalizar</button>
          {/* Volta ao estado de antes do "Iniciar": agendado e 0 a 0 (a quadra escolhida é mantida).
              Chamado "Cancelar início" para não confundir com o "Desfazer" do aviso. */}
          <button title="Voltar para agendado, zerando o placar"
            onClick={() => (m.a + m.b === 0 || confirm(`Cancelar o início do jogo? O placar ${m.a} × ${m.b} será apagado.`))
              && update({ status: 'agendado', a: 0, b: 0 }, 'Início do jogo cancelado')}>Cancelar início</button>
        </>}
        {m.status === 'finalizado' && (
          <button onClick={() => update({ status: 'ao_vivo' }, 'Jogo reaberto')}>Reabrir</button>
        )}
      </div>
      <div className="side">
        {score('b')}
        <strong>{m.b_team ?? 'A definir'}</strong>
      </div>
    </div>
  )
}
