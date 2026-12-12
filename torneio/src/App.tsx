import { useEffect, useState } from 'react'
import { CATEGORIAS, categoryBracket, GENEROS, groupMatches, groups, naipe, NIVEIS, roundName, standings, TOURNAMENT,
  type Estado, type Genero, type Match, type Nivel, type Quadra, type Result } from './data'
import { useEstado, useTheme } from './hooks'

const THEMES = { praia: 'Praia', noturno: 'Noturno', morango: 'Morango', light: 'Light', dark: 'Dark', dracula: 'Dracula', gruvbox: 'Gruvbox' }
const STATUS_LABEL = { agendado: 'Agendado', ao_vivo: 'Ao vivo', finalizado: 'Finalizado' }
const CATEGORIA_LABEL = { ouro: 'Ouro', prata: 'Prata' }
const GENERO_LABEL = { feminino: 'Feminino', masculino: 'Masculino' }
const NIVEL_LABEL = { iniciante: 'Iniciante', intermediario: 'Intermediário', avancado: 'Avançado' }

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const [theme, setTheme] = useTheme()
  const api = useEstado()
  const [genero, setGenero] = useState<Genero>('feminino')
  useEffect(() => {
    const onHash = () => setHash(location.hash)
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const admin = hash === '#/admin'
  const { estado } = api
  const view = estado && naipe(estado, genero)
  return (
    <>
      <header>
        <h1><img src="/favicon.svg" alt="" className="logo" />{admin && 'Admin · '}{TOURNAMENT}</h1>
        <div className="side">
          <select value={genero} onChange={(e) => setGenero(e.target.value as Genero)} aria-label="Categoria">
            {GENEROS.map((g) => <option key={g} value={g}>{GENERO_LABEL[g]}</option>)}
          </select>
          <ThemeSelect theme={theme} setTheme={setTheme} />
          {admin && view && <>
            <button className="primary" disabled={view.duplas.length > 0} onClick={() => api.sortear(genero)}
              title={view.duplas.length ? 'Chaves já sorteadas' : 'Sorteia as duplas de Ouro e Prata'}>Sortear chaves</button>
            <button onClick={() => confirm('Apagar tudo e restaurar dados de exemplo?') && api.reset()}>Restaurar mock</button>
            <button onClick={() => confirm('Apagar TODOS os jogadores, quadras e resultados? Não dá para desfazer.') && api.limpar()}>Esvaziar banco</button>
          </>}
          <a href={admin ? '#/' : '#/admin'}>{admin ? 'Ver torneio' : 'Admin'}</a>
        </div>
      </header>
      {api.erro && <p className="aviso">{api.erro}</p>}
      {api.msg && <p className="msg" role="status">{api.msg} <button onClick={api.fecharMsg} aria-label="Fechar aviso">×</button></p>}
      {!view ? <p className="aviso">Carregando…</p>
        : admin ? <Admin estado={view} genero={genero} api={api} /> : <Home estado={view} genero={genero} />}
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
  return (
    <>
      <h2 className="fase">{GENERO_LABEL[genero]} · Fase de grupos</h2>
      {!gs.length && <p className="aviso">Grupos ainda não sorteados.</p>}
      <main className="grupos">
        {gs.map(([g, js]) => (
          <section className="grupo" key={g}>
            <h3>Grupo {g}</h3>
            <table>
              <thead><tr><th>#</th><th>{genero === 'feminino' ? 'Jogadora' : 'Jogador'}</th><th title="Vitórias">V</th><th title="Saldo de games">SG</th><th title="Games feitos">GF</th></tr></thead>
              <tbody>
                {standings(g, js, estado.resultados).map((l, i) => (
                  <tr key={l.jogador.id} className={i < 2 ? 'ouro' : 'prata'}>
                    <td>{i + 1}</td><td>{l.jogador.nome}</td><td>{l.v}</td><td>{l.saldo}</td><td>{l.games}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {groupMatches(g, js, estado.resultados).map((m) => <MatchCard key={m.id} m={m} quadras={estado.quadras} />)}
          </section>
        ))}
      </main>
      {CATEGORIAS.map((c) => (
        <section key={c}>
          <h2 className={`fase ${c}`}>Chave {CATEGORIA_LABEL[c]}</h2>
          <Bracket rounds={categoryBracket(c, estado)} quadras={estado.quadras} campeoes={genero === 'feminino' ? 'Campeãs' : 'Campeões'} />
        </section>
      ))}
    </>
  )
}

function Bracket({ rounds, quadras, campeoes }: { rounds: Match[][]; quadras: Quadra[]; campeoes: string }) {
  if (!rounds.length) return <p className="aviso">Aguardando o fim da fase de grupos e o sorteio das duplas.</p>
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

function MatchCard({ m, quadras }: { m: Match; quadras: Quadra[] }) {
  const quadra = quadras.find((q) => q.id === m.quadra)?.nome
  const row = (team: string | undefined, score: number) => (
    <div className={`team ${!team ? 'tbd' : m.winner === team ? 'winner' : ''}`}>
      <span>{team ?? 'A definir'}</span>
      {m.status !== 'agendado' && <span className="score">{score}</span>}
    </div>
  )
  return (
    <div className={`match ${m.status}`}>
      {m.status === 'ao_vivo' && <span className="badge">● AO VIVO</span>}
      {quadra && <span className="quadra">{quadra}</span>}
      {row(m.a_team, m.a)}
      {row(m.b_team, m.b)}
    </div>
  )
}

type Salvar = (id: string, res: Result) => void
type Api = ReturnType<typeof useEstado>

function Admin({ estado, genero, api }: { estado: Estado; genero: Genero; api: Api }) {
  const salvar: Salvar = (id, res) => api.salvar(`${genero}:${id}`, res)
  const match = (m: Match) => <AdminMatch key={m.id} m={m} salvar={salvar} quadras={estado.quadras} />
  return (
    <main className="admin">
      <Jogadores key={genero} estado={estado} genero={genero} api={api} />
      <Quadras quadras={estado.quadras} api={api} />
      <h2>Fase de grupos</h2>
      {groups(estado.jogadores).map(([g, js]) => (
        <section key={g}>
          <h3>Grupo {g}</h3>
          {groupMatches(g, js, estado.resultados).map(match)}
        </section>
      ))}
      {CATEGORIAS.map((c) => {
        const rounds = categoryBracket(c, estado)
        return (
          <section key={c}>
            <h2>Chave {CATEGORIA_LABEL[c]}</h2>
            {!rounds.length && <p>Ainda não sorteada.</p>}
            {rounds.map((round, r) => (
              <section key={r}>
                <h3>{roundName(r, rounds.length)}</h3>
                {round.map(match)}
              </section>
            ))}
          </section>
        )
      })}
    </main>
  )
}

function Jogadores({ estado, genero, api }: { estado: Estado; genero: Genero; api: Api }) {
  const [nome, setNome] = useState('')
  const [nivel, setNivel] = useState<Nivel>('iniciante')
  const [cat, setCat] = useState<Genero>(genero)
  const desfaz = (acao: string, g = genero) => !api.estado?.jogadores.some((j) => j.genero === g && j.grupo)
    || confirm(`${acao} desfaz os grupos de ${GENERO_LABEL[g]}, que precisarão ser sorteados de novo. Continuar?`)
  return (
    <section>
      <h2>Jogadores · {GENERO_LABEL[genero]}</h2>
      <form className="cadastro" onSubmit={(e) => {
        e.preventDefault()
        if (desfaz('Cadastrar', cat)) api.addJogador({ nome, nivel, genero: cat }).then((ok) => ok && setNome(''))
      }}>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome" aria-label="Nome" required maxLength={60} />
        <select value={nivel} onChange={(e) => setNivel(e.target.value as Nivel)} aria-label="Nível">
          {NIVEIS.map((n) => <option key={n} value={n}>{NIVEL_LABEL[n]}</option>)}
        </select>
        <select value={cat} onChange={(e) => setCat(e.target.value as Genero)} aria-label="Categoria">
          {GENEROS.map((g) => <option key={g} value={g}>{GENERO_LABEL[g]}</option>)}
        </select>
        <button className="primary">Cadastrar</button>
      </form>
      <table className="lista">
        <thead><tr><th>Nome</th><th>Nível</th><th>Grupo</th><th /></tr></thead>
        <tbody>
          {estado.jogadores.map((j) => (
            <tr key={j.id}>
              <td>{j.nome}</td><td>{NIVEL_LABEL[j.nivel]}</td><td>{j.grupo ?? '—'}</td>
              <td><button onClick={() => desfaz(`Remover ${j.nome}`) && api.delJogador(j.id)} aria-label={`Remover ${j.nome}`}>Remover</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota">{estado.jogadores.length} cadastrados. Os grupos de 4 são formados equilibrando os níveis (8, 16, 32… jogadores).</p>
      <button className="primary" onClick={() => desfaz('Sortear de novo') && api.sortearGrupos(genero)}>Sortear grupos</button>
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
  const update = (patch: Partial<Result>) => salvar(m.id, { a: m.a, b: m.b, status: m.status, quadra: m.quadra ?? null, ...patch })
  const ready = !!m.a_team && !!m.b_team
  const editable = ready && m.status === 'ao_vivo'
  const score = (side: 'a' | 'b') => (
    <>
      <button disabled={!editable || m[side] === 0} onClick={() => update({ [side]: m[side] - 1 })} aria-label="Menos um game">−</button>
      <span className="score">{m[side]}</span>
      <button disabled={!editable} onClick={() => update({ [side]: m[side] + 1 })} aria-label="Mais um game">+</button>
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
        <select value={m.quadra ?? ''} onChange={(e) => update({ quadra: e.target.value ? Number(e.target.value) : null })} aria-label="Quadra">
          <option value="">Sem quadra</option>
          {quadras.map((q) => <option key={q.id} value={q.id}>{q.nome}</option>)}
        </select>
        {m.status === 'agendado' && (
          <button className="primary" disabled={!ready} onClick={() => update({ status: 'ao_vivo' })}>Iniciar</button>
        )}
        {m.status === 'ao_vivo' && (
          <button className="primary" disabled={m.a === m.b} title={m.a === m.b ? 'Empate: não é possível finalizar' : ''}
            onClick={() => update({ status: 'finalizado' })}>Finalizar</button>
        )}
        {m.status === 'finalizado' && (
          <button onClick={() => update({ status: 'ao_vivo' })}>Reabrir</button>
        )}
      </div>
      <div className="side">
        {score('b')}
        <strong>{m.b_team ?? 'A definir'}</strong>
      </div>
    </div>
  )
}
