import { useEffect, useState } from 'react'

export type Status = 'agendado' | 'ao_vivo' | 'finalizado'
export type Result = { a: number; b: number; status: Status }
export type Match = Result & { id: string; a_team?: string; b_team?: string; winner?: string }

export const TOURNAMENT = 'Torneio de Beach Tennis'

// Mock: 8 duplas em chave eliminatória simples. Ordem = posição no chaveamento.
export const TEAMS = [
  'Ana & Bia', 'Carla & Duda', 'Fê & Gabi', 'Helô & Iara',
  'Júlia & Lara', 'Mari & Nina', 'Paula & Rafa', 'Sofia & Tati',
]

export const ROUND_NAMES = ['Quartas de final', 'Semifinal', 'Final']

export const MOCK_RESULTS: Record<string, Result> = {
  '0-0': { a: 6, b: 3, status: 'finalizado' },
  '0-1': { a: 4, b: 6, status: 'finalizado' },
  '0-2': { a: 5, b: 4, status: 'ao_vivo' },
  '0-3': { a: 0, b: 0, status: 'agendado' },
}

const EMPTY: Result = { a: 0, b: 0, status: 'agendado' }

// Chaves derivadas dos resultados: o vencedor da partida i vai para a partida i/2 da rodada seguinte.
export function buildBracket(teams: (string | undefined)[], results: Record<string, Result>): Match[][] {
  const rounds: Match[][] = []
  let entrants = teams
  for (let r = 0; entrants.length > 1; r++) {
    const round: Match[] = []
    for (let i = 0; i < entrants.length; i += 2) {
      const id = `${r}-${i / 2}`
      const res = results[id] ?? EMPTY
      const [a_team, b_team] = [entrants[i], entrants[i + 1]]
      const winner = res.status === 'finalizado' && res.a !== res.b ? (res.a > res.b ? a_team : b_team) : undefined
      round.push({ id, a_team, b_team, ...res, winner })
    }
    rounds.push(round)
    entrants = round.map((m) => m.winner)
  }
  return rounds
}

// shortcut: estado em localStorage, sincroniza só entre abas do mesmo navegador; trocar pela API do backend.
function parse<T>(raw: string | null, fallback: T): T {
  try {
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function useStored<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => parse(localStorage.getItem(key), fallback))
  useEffect(() => {
    const onStorage = (e: StorageEvent) => e.key === key && setValue(parse(e.newValue, fallback))
    addEventListener('storage', onStorage)
    return () => removeEventListener('storage', onStorage)
  }, [key, fallback])
  const save = (next: T) => {
    localStorage.setItem(key, JSON.stringify(next))
    setValue(next)
  }
  return [value, save] as const
}

export const useResults = () => useStored('torneio:resultados', MOCK_RESULTS)
export const useTheme = () => useStored('torneio:tema', 'praia')
