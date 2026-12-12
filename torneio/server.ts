// API do torneio: `npm run server` (precisa do Postgres do docker-compose rodando).
import { createServer, type IncomingMessage } from 'node:http'
import pg from 'pg'
import { GENEROS, MOCK_JOGADORES, MOCK_QUADRAS, MOCK_RESULTS, naipe, NIVEIS, sortear, sortearGrupos, STATUS,
  type Estado, type Genero } from './src/data.ts'

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://torneio:torneio@localhost:5432/torneio' })
const PORT = Number(process.env.PORT ?? 3000)

// Mock só na criação do banco, para um banco esvaziado de propósito continuar vazio após reiniciar.
const novo = (await db.query(`select to_regclass('jogadores') is null as novo`)).rows[0].novo
await db.query(`
  create table if not exists jogadores (
    id serial primary key,
    nome text not null,
    grupo text
  );
  create table if not exists quadras (
    id serial primary key,
    nome text not null
  );
  create table if not exists duplas (
    id serial primary key,
    jogador1 int not null references jogadores on delete cascade,
    jogador2 int not null references jogadores on delete cascade,
    categoria text not null check (categoria in ('ouro', 'prata')),
    posicao int not null
  );
  create table if not exists resultados (
    partida text primary key,
    a int not null check (a >= 0),
    b int not null check (b >= 0),
    status text not null check (status in ('agendado', 'ao_vivo', 'finalizado'))
  );
  -- Colunas novas; os "if exists/if not exists" também migram bancos criados pela versão anterior (só feminino).
  alter table jogadores
    add column if not exists nivel text not null default 'iniciante' check (nivel in ('iniciante', 'intermediario', 'avancado')),
    add column if not exists genero text not null default 'feminino' check (genero in ('feminino', 'masculino')),
    alter column grupo drop not null;
  alter table duplas add column if not exists genero text not null default 'feminino';
  alter table duplas drop constraint if exists duplas_categoria_posicao_key;
  create unique index if not exists duplas_posicao on duplas (genero, categoria, posicao);
  alter table resultados add column if not exists quadra int references quadras on delete set null;
  update resultados set partida = 'feminino:' || partida where partida !~ '^(feminino|masculino):';
`)

async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>) {
  const c = await db.connect()
  try {
    await c.query('begin')
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    c.release()
  }
}

const seed = (mock = true) => tx(async (c) => {
  await c.query('truncate duplas, resultados, jogadores, quadras restart identity')
  if (!mock) return
  for (const j of MOCK_JOGADORES)
    await c.query('insert into jogadores (nome, nivel, genero, grupo) values ($1, $2, $3, $4)', [j.nome, j.nivel, j.genero, j.grupo])
  for (const nome of MOCK_QUADRAS) await c.query('insert into quadras (nome) values ($1)', [nome])
  for (const [id, r] of Object.entries(MOCK_RESULTS))
    await c.query('insert into resultados (partida, a, b, status) values ($1, $2, $3, $4)', [`feminino:${id}`, r.a, r.b, r.status])
})

async function estado(c: pg.Pool | pg.PoolClient = db): Promise<Estado> {
  const jogadores = await c.query('select id, nome, nivel, genero, grupo from jogadores order by id')
  const duplas = await c.query('select * from duplas order by genero, categoria, posicao')
  const resultados = await c.query('select * from resultados')
  const quadras = await c.query('select * from quadras order by id')
  return {
    jogadores: jogadores.rows,
    duplas: duplas.rows,
    resultados: Object.fromEntries(resultados.rows.map(({ partida, ...r }) => [partida, r])),
    quadras: quadras.rows,
  }
}

if (novo) await seed()

class HttpError extends Error {
  status: number
  constructor(status: number, msg: string) { super(msg); this.status = status }
}

async function body(req: IncomingMessage) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 10_000) throw new HttpError(413, 'Corpo grande demais')
  }
  try { return JSON.parse(raw || '{}') } catch { throw new HttpError(400, 'JSON inválido') }
}

const genero = (g: unknown): Genero => {
  if (!GENEROS.includes(g as Genero)) throw new HttpError(400, 'Categoria inválida')
  return g as Genero
}
const nome = (n: unknown) => {
  const s = typeof n === 'string' ? n.trim() : ''
  if (!s || s.length > 60) throw new HttpError(400, 'Nome inválido')
  return s
}

// Mudar os jogadores de um naipe desfaz os grupos dele; só é permitido antes de começar algum jogo.
async function liberarNaipe(c: pg.PoolClient, g: Genero) {
  await c.query('lock table jogadores, duplas, resultados in exclusive mode')
  const iniciados = await c.query(`select 1 from resultados where partida like $1 and status <> 'agendado' limit 1`, [`${g}:%`])
  if (iniciados.rowCount) throw new HttpError(409, 'Os jogos desta categoria já começaram; use "Restaurar mock" para recomeçar')
  await c.query('delete from resultados where partida like $1', [`${g}:%`])
  await c.query('delete from duplas where genero = $1', [g])
  await c.query('update jogadores set grupo = null where genero = $1', [g])
}

// Naipe:grupo-jogo (ex.: feminino:A-2) ou naipe:categoria:rodada-jogo (ex.: masculino:ouro:0-1).
const PARTIDA = /^(feminino|masculino):([A-Z]-[0-2]|(ouro|prata):\d{1,2}-\d{1,3})$/
const isScore = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99

// shortcut: sem login; qualquer um que alcance a API pode editar. Pôr autenticação antes de expor na internet.
createServer(async (req, res) => {
  const send = (status: number, data: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(data))
  }
  try {
    const url = new URL(req.url ?? '/', 'http://x')
    const route = `${req.method} ${url.pathname.replace(/\/[^/]+$/, (m) => /^\/\d{1,9}$/.test(m) ? '/:id' : m)}`
    const id = Number(url.pathname.split('/').at(-1))
    const partida = url.pathname.match(/^\/api\/resultados\/([^/]+)$/)
    if (route === 'GET /api/estado') return send(200, await estado())
    if (req.method === 'PUT' && partida) {
      const pid = decodeURIComponent(partida[1])
      const { a, b, status, quadra = null } = await body(req)
      if (!PARTIDA.test(pid) || !isScore(a) || !isScore(b) || !STATUS.includes(status) || !(quadra === null || Number.isInteger(quadra)))
        throw new HttpError(400, 'Resultado inválido')
      await db.query(`insert into resultados values ($1, $2, $3, $4, $5)
        on conflict (partida) do update set a = excluded.a, b = excluded.b, status = excluded.status, quadra = excluded.quadra`,
      [pid, a, b, status, quadra])
      return send(200, { ok: true })
    }
    if (route === 'POST /api/jogadores') {
      const j = await body(req)
      const g = genero(j.genero)
      if (!NIVEIS.includes(j.nivel)) throw new HttpError(400, 'Nível inválido')
      const n = nome(j.nome)
      await tx(async (c) => {
        await liberarNaipe(c, g)
        await c.query('insert into jogadores (nome, nivel, genero) values ($1, $2, $3)', [n, j.nivel, g])
      })
      return send(201, { ok: true })
    }
    if (route === 'DELETE /api/jogadores/:id') {
      await tx(async (c) => {
        const j = await c.query('select genero from jogadores where id = $1', [id])
        if (!j.rowCount) throw new HttpError(404, 'Jogador não encontrado')
        await liberarNaipe(c, j.rows[0].genero)
        await c.query('delete from jogadores where id = $1', [id])
      })
      return send(200, { ok: true })
    }
    if (route === 'POST /api/grupos') {
      const g = genero((await body(req)).genero)
      await tx(async (c) => {
        await liberarNaipe(c, g)
        const js = (await c.query('select id, nome, nivel, genero, grupo from jogadores where genero = $1', [g])).rows
        let grupos
        try { grupos = sortearGrupos(js) } catch (err) { throw new HttpError(409, (err as Error).message) }
        for (const x of grupos) await c.query('update jogadores set grupo = $1 where id = $2', [x.grupo, x.id])
      })
      return send(200, { ok: true })
    }
    if (route === 'POST /api/sorteio') {
      const g = genero((await body(req)).genero)
      await tx(async (c) => {
        await c.query('lock table duplas in exclusive mode') // evita dois sorteios simultâneos
        const e = naipe(await estado(c), g)
        if (e.duplas.length) throw new HttpError(409, 'As chaves já foram sorteadas')
        let duplas
        try { duplas = sortear(e.jogadores, e.resultados) } catch (err) { throw new HttpError(409, (err as Error).message) }
        for (const d of duplas)
          await c.query('insert into duplas (jogador1, jogador2, genero, categoria, posicao) values ($1, $2, $3, $4, $5)',
            [d.jogador1, d.jogador2, g, d.categoria, d.posicao])
      })
      return send(200, { ok: true })
    }
    if (route === 'POST /api/quadras') {
      await db.query('insert into quadras (nome) values ($1)', [nome((await body(req)).nome)])
      return send(201, { ok: true })
    }
    if (route === 'DELETE /api/quadras/:id') {
      const r = await db.query('delete from quadras where id = $1', [id])
      return r.rowCount ? send(200, { ok: true }) : send(404, { erro: 'Quadra não encontrada' })
    }
    if (route === 'POST /api/limpar') {
      await seed(false)
      return send(200, { ok: true })
    }
    if (route === 'POST /api/reset') {
      await seed()
      return send(200, { ok: true })
    }
    send(404, { erro: 'Não encontrado' })
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { erro: e.message })
    if ((e as { code?: string }).code === '23503') return send(400, { erro: 'Quadra inexistente' }) // FK de resultados.quadra
    console.error(e)
    send(500, { erro: 'Erro interno' })
  }
}).listen(PORT, () => console.log(`API em http://localhost:${PORT}`))
