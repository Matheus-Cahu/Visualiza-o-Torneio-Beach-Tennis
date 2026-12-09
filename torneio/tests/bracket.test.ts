import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBracket, MOCK_RESULTS, TEAMS } from '../src/data.ts'

test('vencedores avançam e empates/jogos abertos não avançam', () => {
  const rounds = buildBracket(TEAMS, MOCK_RESULTS)
  assert.equal(rounds.length, 3)
  assert.deepEqual(rounds.map((r) => r.length), [4, 2, 1])
  assert.equal(rounds[1][0].a_team, 'Ana & Bia') // 6x3 finalizado
  assert.equal(rounds[1][0].b_team, 'Helô & Iara') // 4x6 finalizado
  assert.equal(rounds[1][1].a_team, undefined) // ao vivo, ainda sem vencedor
  const tie = buildBracket(TEAMS, { '0-0': { a: 3, b: 3, status: 'finalizado' } })
  assert.equal(tie[0][0].winner, undefined)
})
