import { useCallback, useEffect, useState } from 'react'
import type { Estado, Genero, Jogador, Result } from './data'

// shortcut: polling a cada 3s; trocar por SSE/WebSocket se a demora incomodar no telão.
export function useEstado() {
  const [estado, setEstado] = useState<Estado>()
  const [erro, setErro] = useState<string>()
  const refresh = useCallback(() =>
    fetch('/api/estado').then((r) => r.json()).then((e: Estado) => { setEstado(e); setErro(undefined) }, () => setErro('Sem conexão com o servidor')), [])
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 3000)
    return () => clearInterval(t)
  }, [refresh])
  // Mensagem na página em vez de alert(): o navegador pode ter bloqueado os diálogos.
  const [msg, setMsg] = useState<string>()
  const call = async (method: string, path: string, body?: unknown, ok?: string) => {
    try {
      const r = await fetch(`/api/${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      setMsg(r.ok ? ok : (await r.json().catch(() => ({}))).erro ?? 'Erro no servidor')
      await refresh()
      return r.ok
    } catch {
      setMsg('Sem conexão com o servidor')
      return false
    }
  }
  const salvar = (id: string, res: Result) => {
    setEstado((e) => e && { ...e, resultados: { ...e.resultados, [id]: res } }) // otimista: cliques rápidos no +/−
    return call('PUT', `resultados/${encodeURIComponent(id)}`, res)
  }
  return {
    estado, erro, msg, fecharMsg: () => setMsg(undefined), salvar,
    sortear: (genero: Genero) => call('POST', 'sorteio', { genero }, 'Chaves sorteadas'),
    sortearGrupos: (genero: Genero) => call('POST', 'grupos', { genero }, 'Grupos sorteados'),
    addJogador: (j: Pick<Jogador, 'nome' | 'nivel' | 'genero'>) => call('POST', 'jogadores', j, `${j.nome} cadastrado(a)`),
    delJogador: (id: number) => call('DELETE', `jogadores/${id}`, undefined, 'Jogador removido'),
    addQuadra: (nome: string) => call('POST', 'quadras', { nome }, `${nome} cadastrada`),
    delQuadra: (id: number) => call('DELETE', `quadras/${id}`, undefined, 'Quadra removida'),
    reset: () => call('POST', 'reset', undefined, 'Dados de exemplo restaurados'),
    limpar: () => call('POST', 'limpar', undefined, 'Banco esvaziado'),
  }
}

// shortcut: tema salvo só no navegador (preferência pessoal, não vai para o banco).
export function useTheme() {
  // Guardado como JSON, igual à versão anterior, para manter o tema já escolhido.
  const [theme, setTheme] = useState<string>(() => { try { return JSON.parse(localStorage.getItem('torneio:tema')!) ?? 'praia' } catch { return 'praia' } })
  const save = (t: string) => { localStorage.setItem('torneio:tema', JSON.stringify(t)); setTheme(t) }
  return [theme, save] as const
}
