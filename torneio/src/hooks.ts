import { useCallback, useEffect, useState } from 'react'
import type { Estado, Genero, Jogador, Result } from './data'

export type Aviso = { texto: string; id: number; desfazer?: string; erro?: boolean }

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
  // Aviso na página em vez de alert() (o navegador pode ter bloqueado os diálogos). `desfazer` = código que o servidor
  // devolve em cada alteração; `id` novo a cada aviso reinicia o tempo dele na tela.
  const [msg, setAviso] = useState<Aviso>()
  const setMsg = (texto?: string, extra?: Partial<Aviso>) => setAviso(texto ? { texto, id: Date.now() + Math.random(), ...extra } : undefined)
  // Arquivo (Blob) vai cru, com o tipo dele; o resto vai como JSON.
  const call = async (method: string, path: string, body?: unknown, ok?: string) => {
    try {
      const r = await fetch(`/api/${path}`, body instanceof Blob
        ? { method, headers: { 'content-type': body.type }, body }
        : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const data = await r.json().catch(() => ({}))
      if (r.ok) setMsg(ok, { desfazer: data.desfazer })
      else setMsg(data.erro ?? 'Erro no servidor', { erro: true })
      await refresh()
      return r.ok
    } catch {
      setMsg('Sem conexão com o servidor', { erro: true })
      return false
    }
  }
  const salvar = (id: string, res: Result, ok?: string) => {
    setEstado((e) => e && { ...e, resultados: { ...e.resultados, [id]: res } }) // otimista: cliques rápidos no +/−
    return call('PUT', `resultados/${encodeURIComponent(id)}`, res, ok)
  }
  return {
    estado, erro, msg, avisar: (texto: string) => setMsg(texto, { erro: true }), fecharMsg: () => setMsg(), salvar,
    desfazer: (codigo: string) => call('POST', 'desfazer', { codigo }, 'Ação desfeita'),
    sortear: () => call('POST', 'sorteio', {}, 'Duplas mistas sorteadas'),
    sortearGrupos: (genero: Genero) => call('POST', 'grupos/sorteio', { genero }, 'Grupos sorteados'),
    addGrupo: (genero: Genero, nome: string) => call('POST', 'grupos', { genero, nome }, `Grupo ${nome} cadastrado`),
    delGrupo: (id: number) => call('DELETE', `grupos/${id}`, undefined, 'Grupo removido'),
    addJogador: (j: Pick<Jogador, 'nome' | 'nivel' | 'genero' | 'grupo'>) => call('POST', 'jogadores', j, `${j.nome} cadastrado(a)`),
    editJogador: (id: number, j: Pick<Jogador, 'nome' | 'nivel' | 'genero' | 'grupo'>) => call('PUT', `jogadores/${id}`, j, `${j.nome} atualizado(a)`),
    delJogador: (id: number) => call('DELETE', `jogadores/${id}`, undefined, 'Jogador removido'),
    addQuadra: (nome: string) => call('POST', 'quadras', { nome }, `${nome} cadastrada`),
    delQuadra: (id: number) => call('DELETE', `quadras/${id}`, undefined, 'Quadra removida'),
    enviarLogo: (f: File) => call('PUT', 'logo', f, 'Logo atualizada'),
    removerLogo: () => call('DELETE', 'logo', undefined, 'Logo removida'),
    salvarNome: (nome: string) => call('PUT', 'nome', { nome }, nome.trim() ? 'Nome do torneio atualizado' : 'Nome padrão restaurado'),
    zerar: () => call('POST', 'zerar', undefined, 'Torneio zerado: de volta à fase de grupos'),
    limpar: () => call('POST', 'limpar', undefined, 'Banco esvaziado'),
  }
}

// Rodízio Feminino/Masculino na tela principal (telão): segundos entre trocas, 0 = desligado. Salvo só no navegador.
export function useRodizio() {
  const [seg, setSeg] = useState<number>(() => { try { return Number(localStorage.getItem('torneio:rodizio')) || 0 } catch { return 0 } })
  const save = (s: number) => { try { localStorage.setItem('torneio:rodizio', String(s)) } catch { /* sem storage: vale só nesta aba */ } setSeg(s) }
  return [seg, save] as const
}

// shortcut: tema salvo só no navegador (preferência pessoal, não vai para o banco).
export function useTheme() {
  // Guardado como JSON, igual à versão anterior, para manter o tema já escolhido.
  const [theme, setTheme] = useState<string>(() => { try { return JSON.parse(localStorage.getItem('torneio:tema')!) ?? 'praia' } catch { return 'praia' } })
  const save = (t: string) => { localStorage.setItem('torneio:tema', JSON.stringify(t)); setTheme(t) }
  return [theme, save] as const
}
