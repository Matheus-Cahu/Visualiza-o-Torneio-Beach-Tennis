import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBracket, categoryBracket, groupMatches, MOCK_JOGADORES, MOCK_RESULTS, naipe, sortear, sortearGrupos, standings,
  type Jogador, type Result } from '../src/data.ts'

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

test('sorteio: top 2 de cada grupo na Ouro, últimas 2 na Prata, e exige grupos fechados', () => {
  assert.throws(() => sortear(jogadores, MOCK_RESULTS), /Grupo D/)
  const results = { ...MOCK_RESULTS, 'D-2': fin(6, 3) }
  const duplas = sortear(jogadores, results, () => 0.5)
  const ouro = duplas.filter((d) => d.categoria === 'ouro').flatMap((d) => [d.jogador1, d.jogador2])
  const prata = duplas.filter((d) => d.categoria === 'prata').flatMap((d) => [d.jogador1, d.jogador2])
  assert.equal(new Set([...ouro, ...prata]).size, 16)
  for (const g of 'ABCD') {
    const st = standings(g, jogadores.filter((j) => j.grupo === g), results).map((l) => l.jogador.id)
    assert.ok(ouro.includes(st[0]) && ouro.includes(st[1]) && prata.includes(st[2]) && prata.includes(st[3]))
  }
  const estado = { jogadores, duplas: duplas.map((d, i) => ({ ...d, id: i + 1, genero: 'feminino' as const })), resultados: {} }
  assert.deepEqual(categoryBracket('ouro', estado).map((r) => r.length), [2, 1])
  assert.throws(() => sortear(jogadores.slice(0, 12), results), /2, 4, 8/)
})

test('sorteio exige que todos tenham grupo', () => {
  assert.throws(() => sortear(todos, { ...MOCK_RESULTS, 'D-2': fin(6, 3) }), /sem grupo/)
})

test('naipe separa jogadores, duplas e resultados pelo prefixo', () => {
  const e = { jogadores: todos, duplas: [], quadras: [], resultados: { 'feminino:A-0': fin(6, 1), 'masculino:A-0': fin(2, 6) } }
  assert.deepEqual(naipe(e, 'masculino').resultados, { 'A-0': fin(2, 6) })
  assert.equal(naipe(e, 'masculino').jogadores.length, 8)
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
  assert.throws(() => sortearGrupos(js.slice(0, 12)), /8, 16/)
})
