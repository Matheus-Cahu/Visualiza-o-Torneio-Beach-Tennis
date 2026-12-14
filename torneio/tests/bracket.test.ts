import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBracket, categoryBracket, groupMatches, jogosNaQuadra, recemFinalizados, groups, GRUPO_NOME, grupoNome, MOCK_JOGADORES, MOCK_RESULTS, naipe, sortear, sortearGrupos, standings,
  todosJogos, vagas, type Genero, type Jogador, type Result } from '../src/data.ts'

const TEAMS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2']
const fin = (a: number, b: number): Result => ({ a, b, status: 'finalizado' })
const todos: Jogador[] = MOCK_JOGADORES.map((j, i) => ({ ...j, id: i + 1 }))
const jogadores = todos.filter((j) => j.genero === 'feminino')

test('vencedores avançam e empates/jogos abertos não avançam', () => {
  const rounds = buildBracket(TEAMS, { '0-0': fin(6, 3), '0-1': fin(4, 6), '0-2': { a: 5, b: 4, status: 'ao_vivo' } })
  assert.deepEqual(rounds.map((r) => r.length), [4, 2, 1])
  assert.equal(rounds[1][0].a_team, 'A1')
  assert.equal(rounds[1][0].b_team, 'B2')
  assert.equal(rounds[1][1].a_team, undefined) // ao vivo, ainda sem vencedor
  assert.equal(buildBracket(TEAMS, { '0-0': fin(3, 3) })[0][0].winner, undefined)
})

test('grupo de 4: 3 jogos, cada jogadora joga uma vez com cada parceira', () => {
  const ms = groupMatches('A', jogadores.slice(0, 4), {})
  assert.deepEqual(ms.map((m) => [m.a_team, m.b_team]), [
    ['Ana & Bia', 'Carla & Duda'], ['Ana & Carla', 'Bia & Duda'], ['Ana & Duda', 'Bia & Carla']])
})

test('classificação: vitórias, depois saldo, depois games', () => {
  // Ana vence os 3; as outras vencem 1 cada e desempatam no saldo.
  const st = standings('A', jogadores.slice(0, 4), { 'A-0': fin(6, 2), 'A-1': fin(6, 5), 'A-2': fin(6, 3) })
  assert.deepEqual(st.map((l) => [l.jogador.nome, l.v, l.saldo]), [['Ana', 3, 8], ['Bia', 1, 0], ['Duda', 1, -2], ['Carla', 1, -6]])
})

test('desempate: 2 empatados jogam 1 jogo 1x1, 3 empatados jogam entre si', () => {
  const js = jogadores.slice(0, 4) // Ana, Bia, Carla, Duda
  // Ana vence os 3; Bia fica com saldo -2; Carla e Duda empatam em tudo (1V, -4, 11 GF).
  const r2: Record<string, Result> = { 'A-0': fin(6, 2), 'A-1': fin(6, 3), 'A-2': fin(6, 3) }
  const des2 = groupMatches('A', js, r2).filter((m) => m.desempate)
  assert.deepEqual(des2.map((m) => [m.a_team, m.b_team]), [['Carla', 'Duda']])
  assert.deepEqual(standings('A', js, r2).map((l) => l.jogador.nome), ['Ana', 'Bia', 'Carla', 'Duda']) // sem resultado: ordem atual
  assert.deepEqual(standings('A', js, { ...r2, [des2[0].id]: fin(2, 6) }).map((l) => l.jogador.nome), ['Ana', 'Bia', 'Duda', 'Carla'])
  // Ana vence os 3 por 6x3: as outras 3 ficam empatadas em tudo → 3 jogos entre elas.
  const r3: Record<string, Result> = { 'A-0': fin(6, 3), 'A-1': fin(6, 3), 'A-2': fin(6, 3) }
  const des3 = groupMatches('A', js, r3).filter((m) => m.desempate)
  assert.deepEqual(des3.map((m) => [m.a_team, m.b_team]), [['Bia', 'Carla'], ['Bia', 'Duda'], ['Carla', 'Duda']])
  const r3b = { ...r3, [des3[0].id]: fin(2, 6), [des3[1].id]: fin(2, 6), [des3[2].id]: fin(6, 1) }
  assert.deepEqual(standings('A', js, r3b).map((l) => l.jogador.nome), ['Ana', 'Carla', 'Duda', 'Bia'])
  assert.equal(groupMatches('A', js, { 'A-0': fin(6, 2), 'A-1': fin(6, 5), 'A-2': fin(6, 3) }).length, 3) // sem empate, sem jogo extra
})

// Torneio completo: `grupos` grupos de 4 por naipe, todos os jogos de grupo finalizados (resultados com prefixo de naipe).
function torneio(grupos: number) {
  const js: Jogador[] = (['feminino', 'masculino'] as Genero[]).flatMap((genero, gi) => Array.from({ length: grupos * 4 }, (_, i) => ({
    id: gi * 1000 + i + 1, nome: `${genero[0]}${i}`, nivel: 'iniciante' as const, genero, grupo: String.fromCharCode(65 + Math.floor(i / 4)) })))
  const resultados: Record<string, Result> = {}
  for (const genero of ['feminino', 'masculino'])
    for (let g = 0; g < grupos; g++) for (let k = 0; k < 3; k++) resultados[`${genero}:${String.fromCharCode(65 + g)}-${k}`] = fin(6, k + 1)
  return { jogadores: js, resultados }
}

test('sorteio misto: Ouro com 1º e 2º, Prata com 3º e 4º, cada dupla com uma jogadora e um jogador', () => {
  const { jogadores: js, resultados } = torneio(6)
  const duplas = sortear(js, resultados)
  const genero = (id: number) => js.find((j) => j.id === id)!.genero
  for (const c of ['ouro', 'prata'] as const) {
    const ds = duplas.filter((d) => d.categoria === c)
    assert.equal(ds.length, 12)
    assert.ok(ds.every((d) => genero(d.jogador1) === 'feminino' && genero(d.jogador2) === 'masculino'))
    assert.deepEqual(ds.map((d) => d.posicao).sort((x, y) => x - y), vagas(12).sort((x, y) => x - y))
  }
  const ouro = duplas.filter((d) => d.categoria === 'ouro').flatMap((d) => [d.jogador1, d.jogador2])
  const prata = duplas.filter((d) => d.categoria === 'prata').flatMap((d) => [d.jogador1, d.jogador2])
  assert.equal(new Set([...ouro, ...prata]).size, 48)
  for (const g of ['feminino', 'masculino'] as Genero[]) {
    const v = naipe({ jogadores: js, resultados, duplas: [], quadras: [], grupos: [], logo: null }, g)
    for (const [nome, membros] of groups(v.jogadores)) {
      const st = standings(nome, membros, v.resultados).map((l) => l.jogador.id)
      assert.ok(ouro.includes(st[0]) && ouro.includes(st[1]) && prata.includes(st[2]) && prata.includes(st[3]))
    }
  }
})

test('chave de 12 duplas: 16 vagas, 4 folgas que avançam direto e nenhum jogo de folga contra folga', () => {
  const { jogadores: js, resultados } = torneio(6)
  const estado = { jogadores: js, duplas: sortear(js, resultados).map((d, i) => ({ ...d, id: i + 1 })), resultados: {},
    quadras: [], grupos: [], logo: null }
  const rounds = categoryBracket('ouro', estado)
  assert.deepEqual(rounds.map((r) => r.length), [8, 4, 2, 1])
  assert.equal(rounds[0].filter((m) => m.bye).length, 4)
  assert.ok(rounds[0].every((m) => m.a_team && (m.bye ? m.winner === m.a_team : m.b_team)))
  // Cada jogo das quartas: um que folgou contra o vencedor de um jogo (ainda a definir).
  assert.ok(rounds[1].every((m) => m.a_team && !m.b_team))
  // Folgas não aparecem como jogos; ids das chaves mistas não têm naipe.
  const chaves = todosJogos(estado).filter((j) => !j.genero)
  assert.equal(chaves.length, 2 * (4 + 4 + 2 + 1))
  assert.ok(chaves.every((j) => /^(ouro|prata):\d-\d$/.test(j.m.id)))
})

test('folgas ficam com as duplas de melhor média na fase de grupos, 1ª e 2ª em metades opostas', () => {
  // 6 grupos por naipe com campanhas diferentes: no grupo g, o placar dos jogos é 6 × g (quanto maior g, menor o saldo).
  const { jogadores: js } = torneio(6)
  const resultados: Record<string, Result> = {}
  for (const genero of ['feminino', 'masculino'])
    for (let g = 0; g < 6; g++) for (let k = 0; k < 3; k++) resultados[`${genero}:${String.fromCharCode(65 + g)}-${k}`] = fin(6, g)
  // Bia, Carla e Duda empatam em tudo em cada grupo: desempates com vitória de quem está à esquerda.
  for (const genero of ['feminino', 'masculino'] as Genero[]) {
    const v = naipe({ jogadores: js, resultados, duplas: [], quadras: [], grupos: [], logo: null }, genero)
    for (const [g, membros] of groups(v.jogadores))
      for (const m of groupMatches(g, membros, v.resultados)) if (m.desempate) resultados[`${genero}:${m.id}`] = fin(6, 0)
  }
  assert.throws(() => sortear(js, { ...resultados, 'feminino:A-d2x3': { a: 0, b: 0, status: 'agendado' } }), /em aberto/)
  const linhas = new Map<number, { v: number; saldo: number; games: number }>()
  for (const genero of ['feminino', 'masculino'] as Genero[]) {
    const v = naipe({ jogadores: js, resultados, duplas: [], quadras: [], grupos: [], logo: null }, genero)
    for (const [g, membros] of groups(v.jogadores)) for (const l of standings(g, membros, v.resultados)) linhas.set(l.jogador.id, l)
  }
  for (let rodada = 0; rodada < 20; rodada++) {
    const ds = sortear(js, resultados).filter((d) => d.categoria === 'ouro')
    const nota = (d: typeof ds[number]) => [linhas.get(d.jogador1)!, linhas.get(d.jogador2)!]
      .reduce((t, l) => [t[0] + l.v, t[1] + l.saldo, t[2] + l.games], [0, 0, 0])
    const cmp = (x: number[], y: number[]) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2]
    const ranking = [...ds].sort((x, y) => cmp(nota(x), nota(y)))
    const folga = (d: typeof ds[number]) => !ds.some((o) => o.posicao === d.posicao + 1) && d.posicao % 2 === 0
    const comFolga = ds.filter(folga)
    assert.equal(comFolga.length, 4)
    // Nenhuma dupla sem folga tem média melhor que uma com folga.
    const piorComFolga = comFolga.map(nota).sort(cmp).at(-1)!
    assert.ok(ds.filter((d) => !folga(d)).every((d) => cmp(nota(d), piorComFolga) >= 0))
    // A melhor fica na metade de cima (vagas 0–7) e a 2ª na de baixo (8–15); só confere sem empate entre 1ª, 2ª e 3ª.
    const [n0, n1, n2] = ranking.slice(0, 3).map(nota)
    if (cmp(n0, n1) < 0 && cmp(n1, n2) < 0) assert.ok(ranking[0].posicao < 8 && ranking[1].posicao >= 8)
  }
})

test('folgas: potência de 2 não tem folga; 6 duplas em 8 vagas', () => {
  assert.deepEqual(vagas(8), [0, 1, 2, 3, 4, 5, 6, 7])
  assert.deepEqual(vagas(6), [0, 2, 3, 4, 6, 7])
  assert.deepEqual(vagas(2), [0, 1])
})

test('sorteio misto exige grupos fechados e o mesmo número de grupos nos dois naipes', () => {
  const { jogadores: js, resultados } = torneio(4)
  assert.throws(() => sortear(js, { ...resultados, 'masculino:D-2': { a: 3, b: 2, status: 'ao_vivo' } }), /Masculino: grupo D/)
  const menos = js.filter((j) => !(j.genero === 'masculino' && j.grupo === 'D'))
  assert.throws(() => sortear(menos, resultados), /mesmo número/)
  assert.throws(() => sortear(js.filter((j) => j.genero === 'feminino'), resultados), /Masculino: nenhum grupo/)
})

test('sorteio exige que todos tenham grupo', () => {
  assert.throws(() => sortear(todos, { ...MOCK_RESULTS, 'D-2': fin(6, 3) }), /sem grupo/)
})

test('grupo incompleto não tem jogos e não quebra a classificação', () => {
  assert.deepEqual(groupMatches('A', jogadores.slice(0, 3), {}), [])
  assert.equal(standings('A', jogadores.slice(0, 3), {}).length, 3)
})

test('nome de grupo: letra ou número, normalizado e em ordem natural', () => {
  assert.deepEqual(['a', ' 07 ', '12'].map(grupoNome), ['A', '7', '12'])
  assert.ok(['A', '1', '99'].every((n) => GRUPO_NOME.test(n)))
  assert.ok(!['AB', '0', '100', '1A', ''].some((n) => GRUPO_NOME.test(n)))
  const js = ['10', '2', 'B'].map((grupo, i) => ({ ...jogadores[i], grupo }))
  assert.deepEqual(groups(js).map(([g]) => g), ['2', '10', 'B'])
})

test('letreiro: só jogos com quadra e não finalizados, das duas categorias, ao vivo primeiro', () => {
  const masc = todos.filter((j) => j.genero === 'masculino').slice(0, 4).map((j) => ({ ...j, grupo: 'A' }))
  const e = { jogadores: [...jogadores, ...masc], duplas: [], quadras: [], grupos: [], logo: null, resultados: {
    'feminino:A-0': { ...fin(6, 1), quadra: 1 }, // finalizado: fica de fora
    'feminino:B-1': { a: 0, b: 0, status: 'agendado' as const, quadra: 2 },
    'feminino:C-0': { a: 0, b: 0, status: 'agendado' as const }, // sem quadra: fica de fora
    'masculino:A-2': { a: 3, b: 2, status: 'ao_vivo' as const, quadra: 1 },
  } }
  assert.deepEqual(jogosNaQuadra(e).map((j) => [j.genero, j.fase, j.m.id]), [['masculino', 'Grupo A', 'A-2'], ['feminino', 'Grupo B', 'B-1']])
})

test('comemoração: só jogos que estavam ao vivo e terminaram com vencedor', () => {
  const base = { jogadores, duplas: [], quadras: [], grupos: [], logo: null }
  const antes = { ...base, resultados: { 'feminino:A-0': { a: 5, b: 3, status: 'ao_vivo' as const }, 'feminino:A-1': fin(6, 2) } }
  const depois = { ...base, resultados: { 'feminino:A-0': fin(6, 3), 'feminino:A-1': fin(6, 2), 'feminino:B-0': fin(6, 1) } }
  assert.deepEqual(recemFinalizados(antes, depois).map((j) => [j.m.id, j.m.winner]), [['A-0', 'Ana & Bia']])
})

test('naipe separa jogadores, duplas e resultados pelo prefixo', () => {
  const e = { jogadores: todos, duplas: [], quadras: [], grupos: [], logo: null, resultados: { 'feminino:A-0': fin(6, 1), 'masculino:A-0': fin(2, 6) } }
  assert.deepEqual(naipe(e, 'masculino').resultados, { 'A-0': fin(2, 6) })
  assert.equal(naipe(e, 'masculino').jogadores.length, 16)
})

test('sorteio de grupos: grupos de 4, cada grupo com um jogador de cada faixa de nível', () => {
  const niveis = ['avancado', 'intermediario', 'intermediario', 'iniciante'] as const
  const js: Jogador[] = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, nome: `J${i}`, nivel: niveis[i % 4], genero: 'masculino', grupo: null }))
  const gs = sortearGrupos(js)
  const por = Map.groupBy(gs, (x) => x.grupo)
  assert.deepEqual([...por.keys()].sort(), ['A', 'B', 'C', 'D'])
  for (const membros of por.values()) {
    assert.equal(membros.length, 4)
    assert.deepEqual(membros.map((m) => js[m.id - 1].nivel).sort(), ['avancado', 'iniciante', 'intermediario', 'intermediario'])
  }
  assert.equal(new Set(sortearGrupos(js.slice(0, 12)).map((x) => x.grupo)).size, 3) // 12 jogadores: 3 grupos
  assert.throws(() => sortearGrupos(js.slice(0, 10)), /múltiplo de 4/)
  assert.throws(() => sortearGrupos(js.slice(0, 4)), /múltiplo de 4/)
})
