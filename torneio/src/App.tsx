import { useEffect, useState } from 'react'
import { buildBracket, ROUND_NAMES, TEAMS, TOURNAMENT, MOCK_RESULTS, useResults, useTheme, type Match, type Result } from './data'

const THEMES = { praia: 'Praia', noturno: 'Noturno', morango: 'Morango', light: 'Light', dark: 'Dark', dracula: 'Dracula', gruvbox: 'Gruvbox' }
const STATUS_LABEL = { agendado: 'Agendado', ao_vivo: 'Ao vivo', finalizado: 'Finalizado' }

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const [theme, setTheme] = useTheme()
  useEffect(() => {
    const onHash = () => setHash(location.hash)
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  return hash === '#/admin' ? <Admin theme={theme} setTheme={setTheme} /> : <Bracket theme={theme} setTheme={setTheme} />
}

type ThemeProps = { theme: string; setTheme: (t: string) => void }

function ThemeSelect({ theme, setTheme }: ThemeProps) {
  return (
    <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="Tema">
      {Object.entries(THEMES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
    </select>
  )
}

function Bracket({ theme, setTheme }: ThemeProps) {
  const [results] = useResults()
  const rounds = buildBracket(TEAMS, results)
  const champion = rounds.at(-1)![0].winner
  return (
    <>
      <header>
        <h1>{TOURNAMENT}</h1>
        <ThemeSelect theme={theme} setTheme={setTheme} />
      </header>
      {champion && <div className="champion">🏆 Campeãs: {champion}</div>}
      <main className="bracket">
        {rounds.map((round, r) => (
          <section className="round" key={r}>
            <h2>{ROUND_NAMES[r]}</h2>
            <div className="round-matches">
              {round.map((m) => <MatchCard key={m.id} m={m} />)}
            </div>
          </section>
        ))}
      </main>
    </>
  )
}

function MatchCard({ m }: { m: Match }) {
  const row = (team: string | undefined, score: number) => (
    <div className={`team ${!team ? 'tbd' : m.winner === team ? 'winner' : ''}`}>
      <span>{team ?? 'A definir'}</span>
      {m.status !== 'agendado' && <span className="score">{score}</span>}
    </div>
  )
  return (
    <div className={`match ${m.status}`}>
      {m.status === 'ao_vivo' && <span className="badge">● AO VIVO</span>}
      {row(m.a_team, m.a)}
      {row(m.b_team, m.b)}
    </div>
  )
}

function Admin({ theme, setTheme }: ThemeProps) {
  const [results, setResults] = useResults()
  const rounds = buildBracket(TEAMS, results)
  const update = (m: Match, patch: Partial<Result>) =>
    setResults({ ...results, [m.id]: { a: m.a, b: m.b, status: m.status, ...patch } })

  return (
    <>
      <header>
        <h1>Admin · {TOURNAMENT}</h1>
        <div className="side">
          <ThemeSelect theme={theme} setTheme={setTheme} />
          <button onClick={() => confirm('Restaurar dados de exemplo?') && setResults(MOCK_RESULTS)}>Restaurar mock</button>
          <a href="#/">Ver chaveamento</a>
        </div>
      </header>
      <main className="admin">
        {rounds.map((round, r) => (
          <section key={r}>
            <h2>{ROUND_NAMES[r]}</h2>
            {round.map((m) => {
              const ready = !!m.a_team && !!m.b_team
              const editable = ready && m.status === 'ao_vivo'
              const score = (side: 'a' | 'b') => (
                <>
                  <button disabled={!editable || m[side] === 0} onClick={() => update(m, { [side]: m[side] - 1 })} aria-label="Menos um game">−</button>
                  <span className="score">{m[side]}</span>
                  <button disabled={!editable} onClick={() => update(m, { [side]: m[side] + 1 })} aria-label="Mais um game">+</button>
                </>
              )
              return (
                <div key={m.id} className={`admin-match ${m.status}`}>
                  <div className="side">
                    <strong>{m.a_team ?? 'A definir'}</strong>
                    {score('a')}
                  </div>
                  <div className="controls">
                    <span>{STATUS_LABEL[m.status]}</span>
                    {m.status === 'agendado' && (
                      <button className="primary" disabled={!ready} onClick={() => update(m, { status: 'ao_vivo' })}>Iniciar</button>
                    )}
                    {m.status === 'ao_vivo' && (
                      <button className="primary" disabled={m.a === m.b} title={m.a === m.b ? 'Empate: não é possível finalizar' : ''}
                        onClick={() => update(m, { status: 'finalizado' })}>Finalizar</button>
                    )}
                    {m.status === 'finalizado' && (
                      <button onClick={() => update(m, { status: 'ao_vivo' })}>Reabrir</button>
                    )}
                  </div>
                  <div className="side">
                    {score('b')}
                    <strong>{m.b_team ?? 'A definir'}</strong>
                  </div>
                </div>
              )
            })}
          </section>
        ))}
      </main>
    </>
  )
}
