export type Status = 'agendado' | 'ao_vivo' | 'finalizado'
export type Result = { a: number; b: number; status: Status; quadra?: number | null }
// `bye`: folga na 1ª rodada da chave (uma dupla sem adversária, que avança direto).
export type Match = Result & { id: string; a_team?: string; b_team?: string; winner?: string; bye?: boolean }
export type Categoria = 'ouro' | 'prata'
export type Genero = 'feminino' | 'masculino'
export type Nivel = 'iniciante' | 'intermediario' | 'avancado'
export type Jogador = { id: number; nome: string; nivel: Nivel; genero: Genero; grupo: string | null }
// Dupla mista das chaves: jogador1 é a jogadora, jogador2 o jogador; posicao = vaga na 1ª rodada da chave (vagas vazias são folgas).
export type Dupla = { id: number; jogador1: number; jogador2: number; categoria: Categoria; posicao: number }
export type Quadra = { id: number; nome: string }
// Nome do grupo é uma letra (A–Z) ou um número (1–99), guardado como string: ele entra no id das partidas (ex.: A-2, 12-0).
export const GRUPO_NOME = /^([A-Z]|[1-9]\d?)$/
// Normaliza o que o admin digitou: maiúscula e sem zeros à esquerda ("a" → "A", "07" → "7").
export const grupoNome = (s: string) => { const t = s.trim().toUpperCase(); return /^\d+$/.test(t) ? String(Number(t)) : t }
// Ordem natural: 2 antes de 10.
export const ordemGrupo = (x: string, y: string) => x.localeCompare(y, undefined, { numeric: true })
export type Grupo = { id: number; nome: string; genero: Genero }
export type Estado = { jogadores: Jogador[]; duplas: Dupla[]; resultados: Record<string, Result>; quadras: Quadra[]; grupos: Grupo[]; logo: number | null; nome: string | null }

export const TOURNAMENT = 'Torneio de Beach Tennis' // nome padrão, enquanto o admin não define outro
export const NOME_MAX = 80
export const LOGO_MAX_MB = 10 // tamanho máximo da logo do torneio
export const CATEGORIAS: Categoria[] = ['ouro', 'prata']
export const STATUS = ['agendado', 'ao_vivo', 'finalizado'] as const
export const GENEROS: Genero[] = ['feminino', 'masculino']
export const NIVEIS: Nivel[] = ['iniciante', 'intermediario', 'avancado']

// Mock: 16 jogadoras em 4 grupos (ordem = grupo A, B, C, D) e 16 jogadores ainda sem grupo (dá para sortear 4 grupos).
export const MOCK_JOGADORES: Omit<Jogador, 'id'>[] = [
  ...['Ana', 'Bia', 'Carla', 'Duda', 'Fê', 'Gabi', 'Helô', 'Iara',
    'Júlia', 'Lara', 'Mari', 'Nina', 'Paula', 'Rafa', 'Sofia', 'Tati',
  ].map((nome, i) => ({ nome, nivel: NIVEIS[i % 3], genero: 'feminino' as const, grupo: 'ABCD'[Math.floor(i / 4)] })),
  ...['Bruno', 'Caio', 'Davi', 'Edu', 'Fábio', 'Gui', 'Hugo', 'Igor', 'João', 'Leo', 'Mateus', 'Nico', 'Otto', 'Pedro', 'Rui', 'Téo']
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
// Na 1ª rodada, `null` é vaga vazia (folga): a outra dupla avança sem jogar. `undefined` é "a definir".
export function buildBracket(teams: (string | null | undefined)[], results: Record<string, Result>, prefix = ''): Match[][] {
  const rounds: Match[][] = []
  let entrants = teams
  for (let r = 0; entrants.length > 1; r++) {
    const round: Match[] = []
    for (let i = 0; i < entrants.length; i += 2) {
      const id = `${prefix}${r}-${i / 2}`
      const res = results[id] ?? EMPTY
      const [a, b] = [entrants[i], entrants[i + 1]]
      if (a === null || b === null) {
        round.push({ id, ...EMPTY, a_team: a ?? undefined, b_team: b ?? undefined, winner: a ?? b ?? undefined, bye: true })
        continue
      }
      round.push({ id, a_team: a, b_team: b, ...res, winner: winnerOf(res, a, b) })
    }
    rounds.push(round)
    entrants = round.map((m) => m.winner)
  }
  return rounds
}

// Visão de um naipe: só os jogadores e grupos dele, e resultados sem o prefixo `${genero}:` (as duplas mistas não mudam).
export function naipe(e: Estado, genero: Genero): Estado {
  const p = `${genero}:`
  return { ...e,
    jogadores: e.jogadores.filter((j) => j.genero === genero),
    grupos: e.grupos.filter((g) => g.genero === genero).sort((x, y) => ordemGrupo(x.nome, y.nome)),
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
  if (!Number.isInteger(n) || n < 2 || n > 26) throw new Error('São necessários de 8 a 104 jogadores, em múltiplo de 4 (8, 12, 16, 20, 24…), para formar os grupos')
  return shuffle([...js], random).sort((x, y) => NIVEL_ORDEM[x.nivel] - NIVEL_ORDEM[y.nivel]).map((j, i) => {
    const k = i % n
    return { id: j.id, grupo: String.fromCharCode(65 + (Math.floor(i / n) % 2 ? n - 1 - k : k)) }
  })
}

export function groups(jogadores: Jogador[]): [string, Jogador[]][] {
  const map = new Map<string, Jogador[]>()
  for (const j of [...jogadores].sort((x, y) => x.id - y.id)) if (j.grupo) map.set(j.grupo, [...(map.get(j.grupo) ?? []), j])
  return [...map].sort(([x], [y]) => ordemGrupo(x, y))
}

// Grupo de 4: as 3 formas de dividir em duas duplas, todas contra todas. Grupo incompleto ainda não tem jogos.
const PAIRS = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]]

// `desempate`: jogo simples (1x1) entre jogadores empatados no grupo; não conta em V/SG/GF, só decide a ordem dos empatados.
export type GroupMatch = Match & { a_ids: number[]; b_ids: number[]; desempate?: boolean }

export function groupMatches(grupo: string, js: Jogador[], results: Record<string, Result>): GroupMatch[] {
  if (js.length !== 4) return []
  const base: GroupMatch[] = PAIRS.map(([pa, pb], i) => {
    const id = `${grupo}-${i}`
    const res = results[id] ?? EMPTY
    const [a_team, b_team] = [pa, pb].map((p) => p.map((k) => js[k].nome).join(' & '))
    return { id, ...res, a_team, b_team, winner: winnerOf(res, a_team, b_team),
      a_ids: pa.map((k) => js[k].id), b_ids: pb.map((k) => js[k].id) }
  })
  if (base.some((m) => m.status !== 'finalizado')) return base
  // Com os 3 jogos encerrados, quem ficou empatado em tudo (V, SG e GF) joga 1x1 contra cada outro empatado:
  // 2 empatados = 1 jogo, 3 empatados = 3 jogos. O id leva os ids dos jogadores, para um resultado não valer para outro empate.
  // shortcut: 4 empatados (só com jogos terminados empatados) não geram desempate; tratar se o torneio permitir empate.
  const linhas = [...pontos(js, base).values()].sort(cmp)
  const extra: GroupMatch[] = []
  for (const l of linhas) {
    const empatados = linhas.filter((o) => cmp(l, o) === 0)
    if (empatados[0] !== l || empatados.length < 2 || empatados.length > 3) continue
    empatados.forEach((x, i) => empatados.slice(i + 1).forEach((y) => {
      const id = `${grupo}-d${x.jogador.id}x${y.jogador.id}`
      const res = results[id] ?? EMPTY
      extra.push({ id, ...res, a_team: x.jogador.nome, b_team: y.jogador.nome, winner: winnerOf(res, x.jogador.nome, y.jogador.nome),
        a_ids: [x.jogador.id], b_ids: [y.jogador.id], desempate: true })
    }))
  }
  return [...base, ...extra]
}

export type Linha = { jogador: Jogador; v: number; saldo: number; games: number }

const cmp = (x: Linha, y: Linha) => y.v - x.v || y.saldo - x.saldo || y.games - x.games

function pontos(js: Jogador[], ms: GroupMatch[]) {
  const rows = new Map(js.map((j) => [j.id, { jogador: j, v: 0, saldo: 0, games: 0 }]))
  for (const m of ms) {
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
  return rows
}

// Classificação individual: vitórias, depois saldo de games, depois games feitos; empate em tudo vai para os jogos de desempate
// (vitórias neles, depois saldo, depois games).
export function standings(grupo: string, js: Jogador[], results: Record<string, Result>): Linha[] {
  const ms = groupMatches(grupo, js, results)
  const des = pontos(js, ms.filter((m) => m.desempate))
  return [...pontos(js, ms.filter((m) => !m.desempate)).values()]
    .sort((x, y) => cmp(x, y) || cmp(des.get(x.jogador.id)!, des.get(y.jogador.id)!))
}

// Vagas da 1ª rodada de uma chave com n duplas: a chave tem o tamanho da próxima potência de 2 e as folgas
// ficam espalhadas, uma por jogo (ex.: 12 duplas → 16 vagas, folga nos jogos 0, 2, 4 e 6; nas quartas, cada folga pega um vencedor).
export function vagas(n: number): number[] {
  const total = 2 ** Math.ceil(Math.log2(Math.max(n, 2)))
  const jogos = total / 2
  const folgas = total - n
  const comFolga = new Set(Array.from({ length: folgas }, (_, k) => Math.floor((k * jogos) / folgas)))
  return Array.from({ length: jogos }, (_, i) => comFolga.has(i) ? [2 * i] : [2 * i, 2 * i + 1]).flat()
}

// Ouro: 1º e 2º de cada grupo; Prata: 3º e 4º; em cada categoria, sorteia duplas mistas (uma jogadora + um jogador).
// Folgas (quando o nº de duplas não é potência de 2) vão para as duplas com a melhor média da fase de grupos
// (vitórias, depois saldo, depois games, como na classificação; empate exato fica com a ordem do sorteio),
// alternando as metades da chave (1ª e 2ª melhores só se cruzam na final). As demais ocupam as outras vagas na ordem do sorteio.
// Recebe todos os jogadores e os resultados com prefixo de naipe (Estado completo).
export function sortear(jogadores: Jogador[], resultados: Record<string, Result>, random = Math.random): Omit<Dupla, 'id'>[] {
  if (jogadores.some((j) => !j.grupo)) throw new Error('Há jogadores sem grupo: sorteie os grupos primeiro')
  const pools = {} as Record<Genero, Record<Categoria, number[]>>
  const fase1 = new Map<number, Linha>()
  for (const genero of GENEROS) {
    const v = naipe({ jogadores, resultados, duplas: [], quadras: [], grupos: [], logo: null, nome: null }, genero)
    const gs = groups(v.jogadores)
    const label = genero === 'feminino' ? 'Feminino' : 'Masculino'
    if (!gs.length) throw new Error(`${label}: nenhum grupo formado`)
    pools[genero] = { ouro: [], prata: [] }
    for (const [g, js] of gs) {
      if (js.length !== 4) throw new Error(`${label}: grupo ${g} precisa ter 4 jogadores`)
      if (groupMatches(g, js, v.resultados).some((m) => m.status !== 'finalizado')) throw new Error(`${label}: grupo ${g} ainda tem jogos em aberto`)
      const linhas = standings(g, js, v.resultados)
      for (const l of linhas) fase1.set(l.jogador.id, l)
      const st = linhas.map((l) => l.jogador.id)
      pools[genero].ouro.push(st[0], st[1])
      pools[genero].prata.push(st[2], st[3])
    }
  }
  const [f, m] = [pools.feminino.ouro.length / 2, pools.masculino.ouro.length / 2]
  if (f !== m) throw new Error(`Feminino tem ${f} grupo(s) e Masculino tem ${m}: é preciso o mesmo número para formar as duplas mistas`)
  return CATEGORIAS.flatMap((categoria) => {
    const mulheres = shuffle([...pools.feminino[categoria]], random)
    const homens = shuffle([...pools.masculino[categoria]], random)
    const duplas = mulheres.map((jogador1, i) => ({ jogador1, jogador2: homens[i] }))
    // Média dos dois = soma / 2: comparar somas dá a mesma ordem.
    const soma = (d: { jogador1: number; jogador2: number }, k: 'v' | 'saldo' | 'games') => fase1.get(d.jogador1)![k] + fase1.get(d.jogador2)![k]
    const ranking = [...duplas].sort((x, y) => soma(y, 'v') - soma(x, 'v') || soma(y, 'saldo') - soma(x, 'saldo') || soma(y, 'games') - soma(x, 'games'))
    const pos = vagas(duplas.length)
    const folgas = pos.filter((p) => p % 2 === 0 && !pos.includes(p + 1))
    // Ordem das vagas de folga para os cabeças: 1ª, última, penúltima… (ex.: 4 folgas → jogos 0, 6, 4, 2).
    const ordem = folgas.map((_, k) => folgas[k === 0 ? 0 : folgas.length - k])
    const cabecas = ranking.slice(0, folgas.length)
    const resto = pos.filter((p) => !folgas.includes(p))
    return [
      ...cabecas.map((d, k) => ({ ...d, categoria, posicao: ordem[k] })),
      ...duplas.filter((d) => !cabecas.includes(d)).map((d, i) => ({ ...d, categoria, posicao: resto[i] })),
    ]
  })
}

// Chave mista de uma categoria. Recebe o Estado completo (resultados com prefixo `ouro:`/`prata:`, sem naipe).
export function categoryBracket(categoria: Categoria, { jogadores, duplas, resultados }: Pick<Estado, 'jogadores' | 'duplas' | 'resultados'>) {
  const nome = (id: number) => jogadores.find((j) => j.id === id)?.nome
  const ds = duplas.filter((d) => d.categoria === categoria)
  if (ds.length < 2) return []
  const teams: (string | null)[] = Array(2 ** Math.ceil(Math.log2(ds.length))).fill(null)
  for (const d of ds) teams[d.posicao] = `${nome(d.jogador1)} & ${nome(d.jogador2)}`
  return buildBracket(teams, resultados, `${categoria}:`)
}

// Todos os jogos do torneio (grupos e chaves das duas categorias), com a fase por extenso.
// `genero` só nos jogos de grupo (as chaves são mistas). `final` = jogo que decide o campeão de uma chave.
// Folgas não são jogos e ficam de fora.
export type JogoNaQuadra = { genero?: Genero; fase: string; m: Match; final?: Categoria }
// Chave do jogo em `Estado.resultados`: `feminino:A-2` ou `ouro:0-1`.
export const partidaId = ({ genero, m }: JogoNaQuadra) => genero ? `${genero}:${m.id}` : m.id
export function todosJogos(e: Estado): JogoNaQuadra[] {
  const out: JogoNaQuadra[] = []
  for (const genero of GENEROS) {
    const v = naipe(e, genero)
    for (const [g, js] of groups(v.jogadores))
      for (const m of groupMatches(g, js, v.resultados)) out.push({ genero, fase: `Grupo ${g}${m.desempate ? ' · Desempate' : ''}`, m })
  }
  for (const c of CATEGORIAS) {
    const rounds = categoryBracket(c, e)
    rounds.forEach((round, r) => round.forEach((m) => m.bye || out.push({ m,
      fase: `${c === 'ouro' ? 'Ouro' : 'Prata'} · ${roundName(r, rounds.length)}`, final: r === rounds.length - 1 ? c : undefined })))
  }
  return out
}

// Jogos que estavam ao vivo e passaram a finalizados com vencedor entre dois estados (comemoração na tela principal).
// Exigir "estava ao vivo" evita festa em massa ao restaurar o mock ou ao abrir a página.
export function recemFinalizados(antes: Estado, depois: Estado): JogoNaQuadra[] {
  return todosJogos(depois).filter((j) =>
    j.m.status === 'finalizado' && j.m.winner && antes.resultados[partidaId(j)]?.status === 'ao_vivo')
}

// Letreiro da tela principal: jogos não finalizados com quadra e duplas definidas, das duas categorias; ao vivo primeiro.
export function jogosNaQuadra(e: Estado): JogoNaQuadra[] {
  return todosJogos(e).filter(({ m }) => m.status !== 'finalizado' && m.quadra != null && m.a_team && m.b_team)
    .sort((x, y) => Number(y.m.status === 'ao_vivo') - Number(x.m.status === 'ao_vivo'))
}
