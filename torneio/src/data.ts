export type Status = 'agendado' | 'ao_vivo' | 'finalizado'
export type Result = { a: number; b: number; status: Status; quadra?: number | null }
export type Match = Result & { id: string; a_team?: string; b_team?: string; winner?: string }
export type Categoria = 'ouro' | 'prata'
export type Genero = 'feminino' | 'masculino'
export type Nivel = 'iniciante' | 'intermediario' | 'avancado'
export type Jogador = { id: number; nome: string; nivel: Nivel; genero: Genero; grupo: string | null }
export type Dupla = { id: number; jogador1: number; jogador2: number; genero: Genero; categoria: Categoria; posicao: number }
export type Quadra = { id: number; nome: string }
export type Estado = { jogadores: Jogador[]; duplas: Dupla[]; resultados: Record<string, Result>; quadras: Quadra[] }

export const TOURNAMENT = 'Torneio de Beach Tennis'
export const CATEGORIAS: Categoria[] = ['ouro', 'prata']
export const STATUS = ['agendado', 'ao_vivo', 'finalizado'] as const
export const GENEROS: Genero[] = ['feminino', 'masculino']
export const NIVEIS: Nivel[] = ['iniciante', 'intermediario', 'avancado']

// Mock: 16 jogadoras em 4 grupos (ordem = grupo A, B, C, D) e 8 jogadores ainda sem grupo.
export const MOCK_JOGADORES: Omit<Jogador, 'id'>[] = [
  ...['Ana', 'Bia', 'Carla', 'Duda', 'Fê', 'Gabi', 'Helô', 'Iara',
    'Júlia', 'Lara', 'Mari', 'Nina', 'Paula', 'Rafa', 'Sofia', 'Tati',
  ].map((nome, i) => ({ nome, nivel: NIVEIS[i % 3], genero: 'feminino' as const, grupo: 'ABCD'[Math.floor(i / 4)] })),
  ...['Bruno', 'Caio', 'Davi', 'Edu', 'Fábio', 'Gui', 'Hugo', 'Igor']
    .map((nome, i) => ({ nome, nivel: NIVEIS[i % 3], genero: 'masculino' as const, grupo: null })),
]
export const MOCK_QUADRAS = ['Quadra 1', 'Quadra 2']

// Resultados do naipe feminino (o servidor grava com o prefixo `feminino:`).

export const MOCK_RESULTS: Record<string, Result> = {
  'A-0': { a: 6, b: 3, status: 'finalizado' }, 'A-1': { a: 4, b: 6, status: 'finalizado' }, 'A-2': { a: 6, b: 5, status: 'finalizado' },
  'B-0': { a: 6, b: 2, status: 'finalizado' }, 'B-1': { a: 6, b: 4, status: 'finalizado' }, 'B-2': { a: 3, b: 6, status: 'finalizado' },
  'C-0': { a: 5, b: 6, status: 'finalizado' }, 'C-1': { a: 6, b: 1, status: 'finalizado' }, 'C-2': { a: 6, b: 4, status: 'finalizado' },
  'D-0': { a: 6, b: 4, status: 'finalizado' }, 'D-1': { a: 2, b: 6, status: 'finalizado' }, 'D-2': { a: 4, b: 3, status: 'ao_vivo' },
}

const EMPTY: Result = { a: 0, b: 0, status: 'agendado' }
const winnerOf = (r: Result, a?: string, b?: string) =>
  r.status === 'finalizado' && r.a !== r.b ? (r.a > r.b ? a : b) : undefined

export const roundName = (r: number, total: number) =>
  ['Final', 'Semifinal', 'Quartas de final', 'Oitavas de final'][total - 1 - r] ?? `Rodada ${r + 1}`

// Chaves derivadas dos resultados: o vencedor da partida i vai para a partida i/2 da rodada seguinte.
export function buildBracket(teams: (string | undefined)[], results: Record<string, Result>, prefix = ''): Match[][] {
  const rounds: Match[][] = []
  let entrants = teams
  for (let r = 0; entrants.length > 1; r++) {
    const round: Match[] = []
    for (let i = 0; i < entrants.length; i += 2) {
      const id = `${prefix}${r}-${i / 2}`
      const res = results[id] ?? EMPTY
      const [a_team, b_team] = [entrants[i], entrants[i + 1]]
      round.push({ id, a_team, b_team, ...res, winner: winnerOf(res, a_team, b_team) })
    }
    rounds.push(round)
    entrants = round.map((m) => m.winner)
  }
  return rounds
}

// Visão de um naipe: só os jogadores e duplas dele, e resultados sem o prefixo `${genero}:`.
export function naipe(e: Estado, genero: Genero): Estado {
  const p = `${genero}:`
  return { ...e,
    jogadores: e.jogadores.filter((j) => j.genero === genero),
    duplas: e.duplas.filter((d) => d.genero === genero),
    resultados: Object.fromEntries(Object.entries(e.resultados).filter(([k]) => k.startsWith(p)).map(([k, r]) => [k.slice(p.length), r])) }
}

function shuffle<T>(p: T[], random: () => number) {
  for (let i = p.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1))
    ;[p[i], p[k]] = [p[k], p[i]]
  }
  return p
}

const NIVEL_ORDEM: Record<Nivel, number> = { avancado: 0, intermediario: 1, iniciante: 2 }

// Grupos de 4 equilibrados: embaralha, ordena por nível (sort estável) e distribui em serpentina (A B C D D C B A ...).
export function sortearGrupos(js: Jogador[], random = Math.random): { id: number; grupo: string }[] {
  const n = js.length / 4
  if (!Number.isInteger(n) || n < 2 || n > 16 || n & (n - 1)) throw new Error('São necessários 8, 16, 32 ou 64 jogadores para formar os grupos')
  return shuffle([...js], random).sort((x, y) => NIVEL_ORDEM[x.nivel] - NIVEL_ORDEM[y.nivel]).map((j, i) => {
    const k = i % n
    return { id: j.id, grupo: String.fromCharCode(65 + (Math.floor(i / n) % 2 ? n - 1 - k : k)) }
  })
}

export function groups(jogadores: Jogador[]): [string, Jogador[]][] {
  const map = new Map<string, Jogador[]>()
  for (const j of [...jogadores].sort((x, y) => x.id - y.id)) if (j.grupo) map.set(j.grupo, [...(map.get(j.grupo) ?? []), j])
  return [...map].sort(([x], [y]) => x.localeCompare(y))
}

// Grupo de 4: as 3 formas de dividir em duas duplas, todas contra todas.
const PAIRS = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]]

export type GroupMatch = Match & { a_ids: number[]; b_ids: number[] }

export function groupMatches(grupo: string, js: Jogador[], results: Record<string, Result>): GroupMatch[] {
  return PAIRS.map(([pa, pb], i) => {
    const id = `${grupo}-${i}`
    const res = results[id] ?? EMPTY
    const [a_team, b_team] = [pa, pb].map((p) => p.map((k) => js[k].nome).join(' & '))
    return { id, ...res, a_team, b_team, winner: winnerOf(res, a_team, b_team),
      a_ids: pa.map((k) => js[k].id), b_ids: pb.map((k) => js[k].id) }
  })
}

export type Linha = { jogador: Jogador; v: number; saldo: number; games: number }

// Classificação individual: vitórias, depois saldo de games, depois games feitos.
export function standings(grupo: string, js: Jogador[], results: Record<string, Result>): Linha[] {
  const rows = new Map(js.map((j) => [j.id, { jogador: j, v: 0, saldo: 0, games: 0 }]))
  for (const m of groupMatches(grupo, js, results)) {
    if (m.status !== 'finalizado') continue
    for (const [ids, feitos, sofridos] of [[m.a_ids, m.a, m.b], [m.b_ids, m.b, m.a]] as const) {
      for (const id of ids) {
        const row = rows.get(id)!
        row.v += feitos > sofridos ? 1 : 0
        row.saldo += feitos - sofridos
        row.games += feitos
      }
    }
  }
  return [...rows.values()].sort((x, y) => y.v - x.v || y.saldo - x.saldo || y.games - x.games)
}

// 2 melhores de cada grupo vão para a Ouro, 2 últimos para a Prata; duplas sorteadas dentro de cada categoria.
export function sortear(jogadores: Jogador[], results: Record<string, Result>, random = Math.random): Omit<Dupla, 'id' | 'genero'>[] {
  if (jogadores.some((j) => !j.grupo)) throw new Error('Há jogadores sem grupo: sorteie os grupos primeiro')
  const gs = groups(jogadores)
  // shortcut: sem byes, então nº de grupos tem que ser potência de 2; aceitar outros exige byes no buildBracket.
  if (gs.length < 2 || gs.length & (gs.length - 1)) throw new Error('O número de grupos precisa ser 2, 4, 8...')
  const pools: Record<Categoria, number[]> = { ouro: [], prata: [] }
  for (const [g, js] of gs) {
    if (js.length !== 4) throw new Error(`Grupo ${g} precisa ter 4 jogadores`)
    if (groupMatches(g, js, results).some((m) => m.status !== 'finalizado')) throw new Error(`Grupo ${g} ainda tem jogos em aberto`)
    const st = standings(g, js, results).map((l) => l.jogador.id)
    pools.ouro.push(st[0], st[1])
    pools.prata.push(st[2], st[3])
  }
  return CATEGORIAS.flatMap((categoria) => {
    const p = shuffle(pools[categoria], random)
    return Array.from({ length: p.length / 2 }, (_, i) => ({ jogador1: p[2 * i], jogador2: p[2 * i + 1], categoria, posicao: i }))
  })
}

export function categoryBracket(categoria: Categoria, { jogadores, duplas, resultados }: Pick<Estado, 'jogadores' | 'duplas' | 'resultados'>) {
  const nome = (id: number) => jogadores.find((j) => j.id === id)?.nome
  const teams = duplas.filter((d) => d.categoria === categoria).sort((x, y) => x.posicao - y.posicao)
    .map((d) => `${nome(d.jogador1)} & ${nome(d.jogador2)}`)
  return teams.length > 1 ? buildBracket(teams, resultados, `${categoria}:`) : []
}
