// API do torneio: `npm run server` (precisa do Postgres do docker-compose rodando).
import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import pg from 'pg'
import { GENEROS, GRUPO_NOME, grupoNome, LOGO_MAX_MB, NOME_MAX, MOCK_JOGADORES, ordemGrupo, MOCK_QUADRAS, MOCK_RESULTS, NIVEIS, sortear, sortearGrupos, STATUS,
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
  alter table duplas drop constraint if exists duplas_categoria_posicao_key;
  alter table resultados add column if not exists quadra int references quadras on delete set null;
  update resultados set partida = 'feminino:' || partida where partida !~ '^(feminino|masculino):';
  create table if not exists grupos (
    id serial primary key,
    genero text not null check (genero in ('feminino', 'masculino')),
    nome text not null,
    unique (genero, nome)
  );
  -- Logo do torneio: uma linha só; versao muda a cada upload para o navegador não usar a imagem antiga do cache.
  create table if not exists logo (
    id int primary key default 1 check (id = 1),
    tipo text not null,
    dados bytea not null,
    versao bigint not null
  );
  -- Nome do torneio exibido no topo: uma linha só; sem linha = nome padrão.
  create table if not exists identidade (
    id int primary key default 1 check (id = 1),
    nome text not null
  );
  -- Recria a regra do nome (antes só letras; agora letra ou número de 1 a 99).
  alter table grupos drop constraint if exists grupos_nome_check,
    add constraint grupos_nome_check check (nome ~ '^([A-Z]|[1-9][0-9]?)$');
`)
// Versões anteriores sorteavam duplas do mesmo naipe (coluna genero); agora as chaves são mistas.
// As duplas e os jogos de chave antigos não servem mais: apaga, e o admin sorteia de novo.
if ((await db.query(`select 1 from information_schema.columns where table_name = 'duplas' and column_name = 'genero'`)).rowCount) {
  await db.query(`delete from duplas; delete from resultados where partida ~ '^(feminino|masculino):(ouro|prata):';
    alter table duplas drop column genero`)
}
await db.query('create unique index if not exists duplas_categoria_posicao on duplas (categoria, posicao)')
// Grupos usados por jogadores mas ainda sem cadastro (bancos antigos, mock e sorteio automático).
const syncGrupos = (c: pg.Pool | pg.PoolClient) => c.query(`insert into grupos (genero, nome)
  select distinct genero, grupo from jogadores where grupo is not null on conflict do nothing`)
await syncGrupos(db)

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
  await c.query('truncate duplas, resultados, jogadores, quadras, grupos restart identity')
  if (!mock) return
  for (const j of MOCK_JOGADORES)
    await c.query('insert into jogadores (nome, nivel, genero, grupo) values ($1, $2, $3, $4)', [j.nome, j.nivel, j.genero, j.grupo])
  await syncGrupos(c)
  for (const nome of MOCK_QUADRAS) await c.query('insert into quadras (nome) values ($1)', [nome])
  for (const [id, r] of Object.entries(MOCK_RESULTS))
    await c.query('insert into resultados (partida, a, b, status) values ($1, $2, $3, $4)', [`feminino:${id}`, r.a, r.b, r.status])
})

async function estado(c: pg.Pool | pg.PoolClient = db): Promise<Estado> {
  const jogadores = await c.query('select id, nome, nivel, genero, grupo from jogadores order by id')
  const duplas = await c.query('select * from duplas order by categoria, posicao')
  const resultados = await c.query('select * from resultados')
  const quadras = await c.query('select * from quadras order by id')
  const grupos = await c.query('select * from grupos order by genero, nome')
  const logo = await c.query('select versao from logo')
  const identidade = await c.query('select nome from identidade')
  return {
    jogadores: jogadores.rows,
    duplas: duplas.rows,
    resultados: Object.fromEntries(resultados.rows.map(({ partida, ...r }) => [partida, r])),
    // Por nome, em ordem natural ("Quadra 2" antes de "Quadra 10"); vale para a lista do admin e os seletores de quadra.
    quadras: quadras.rows.sort((x, y) => ordemGrupo(x.nome, y.nome)),
    grupos: grupos.rows,
    logo: logo.rowCount ? Number(logo.rows[0].versao) : null,
    nome: identidade.rowCount ? identidade.rows[0].nome : null,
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

// Corpo binário (upload da logo), com limite próprio maior que o do JSON.
async function bytes(req: IncomingMessage, max: number) {
  const partes: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > max) throw new HttpError(413, `Imagem grande demais (máx. ${LOGO_MAX_MB} MB)`)
    partes.push(chunk)
  }
  return Buffer.concat(partes)
}
const TIPOS_LOGO = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']

const genero = (g: unknown): Genero => {
  if (!GENEROS.includes(g as Genero)) throw new HttpError(400, 'Categoria inválida')
  return g as Genero
}
const nome = (n: unknown) => {
  const s = typeof n === 'string' ? n.trim() : ''
  if (!s || s.length > 60) throw new HttpError(400, 'Nome inválido')
  return s
}

// Mudar a composição dos grupos de um naipe zera os jogos dele; só é permitido antes de começar algum jogo.
// As duplas mistas dependem dos dois naipes: também são apagadas (na prática só existem com os grupos já jogados).
async function liberarNaipe(c: pg.PoolClient, g: Genero) {
  await c.query('lock table jogadores, grupos, duplas, resultados in exclusive mode')
  const iniciados = await c.query(`select 1 from resultados where partida like $1 and status <> 'agendado' limit 1`, [`${g}:%`])
  if (iniciados.rowCount) throw new HttpError(409, 'Os jogos desta categoria já começaram; use "Zerar" para voltar ao início da fase de grupos')
  await c.query('delete from resultados where partida like $1', [`${g}:%`])
  await c.query(`delete from resultados where partida ~ '^(ouro|prata):'`)
  await c.query('delete from duplas')
}

// Naipe:grupo-jogo (ex.: feminino:A-2), desempate 1x1 com os ids dos jogadores (ex.: feminino:A-d3x7) ou categoria:rodada-jogo da chave mista (ex.: ouro:0-1).
const PARTIDA = /^((feminino|masculino):([A-Z]|[1-9]\d?)-([0-2]|d\d{1,9}x\d{1,9})|(ouro|prata):\d{1,2}-\d{1,3})$/
const isScore = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99

// ---- Desfazer ----
// Antes de cada alteração o servidor guarda uma foto das tabelas (em JSON) e devolve um código; POST /api/desfazer com
// esse código restaura a foto. Só a última alteração pode ser desfeita: se houve outra depois (de qualquer pessoa),
// desfazer a anterior apagaria a nova, então é recusado. A logo (até 10 MB) só entra na foto das ações da logo.
const TABELAS = ['quadras', 'grupos', 'jogadores', 'duplas', 'resultados', 'identidade'] // ordem de inserção (chaves estrangeiras)
type Foto = Record<string, string>
let ultima: { codigo: string; foto: Foto } | undefined

async function fotografar(comLogo: boolean): Promise<Foto> {
  const foto: Foto = {}
  for (const t of comLogo ? [...TABELAS, 'logo'] : TABELAS)
    foto[t] = (await db.query(`select coalesce(json_agg(t), '[]')::text as j from ${t} t`)).rows[0].j
  return foto
}

const restaurar = (foto: Foto) => tx(async (c) => {
  await c.query(`truncate ${Object.keys(foto).join(', ')} restart identity`)
  for (const [t, j] of Object.entries(foto)) {
    await c.query(`insert into ${t} select * from json_populate_recordset(null::${t}, $1::json)`, [j])
    if (t !== 'resultados' && t !== 'identidade' && t !== 'logo') // tabelas com id serial: o próximo id continua depois do maior
      await c.query(`select setval(pg_get_serial_sequence('${t}', 'id'), coalesce((select max(id) from ${t}), 0) + 1, false)`)
  }
})

// Alterações em fila, uma por vez: a foto tirada antes de uma ação nunca inclui metade de outra.
let fila: Promise<unknown> = Promise.resolve()
const emFila = <T>(fn: () => Promise<T>) => {
  const p = fila.then(fn)
  fila = p.catch(() => {})
  return p
}

// shortcut: sem login; qualquer um que alcance a API pode editar. Pôr autenticação antes de expor na internet.
createServer(async (req, res) => {
  let desfazer: string | undefined // código devolvido na resposta de sucesso de uma alteração
  const send = (status: number, data: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(status < 300 && desfazer ? { ...(data as object), desfazer } : data))
  }
  try {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    if (req.method === 'GET') return await rotas(req, res, send)
    await emFila(async () => {
      if (req.method === 'POST' && path === '/api/desfazer') {
        const { codigo } = await body(req)
        if (!ultima || ultima.codigo !== codigo)
          throw new HttpError(409, 'Não dá mais para desfazer: houve outra alteração depois desta')
        await restaurar(ultima.foto)
        ultima = undefined
        return send(200, { ok: true })
      }
      const foto = await fotografar(path === '/api/logo')
      const codigo = randomUUID()
      desfazer = codigo
      await rotas(req, res, send)
      // Qualquer alteração bem-sucedida passa a ser a "última"; uma recusada não muda nada.
      if (res.statusCode < 300) ultima = { codigo, foto }
    })
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { erro: e.message })
    if ((e as { code?: string }).code === '23503') return send(400, { erro: 'Quadra inexistente' }) // FK de resultados.quadra
    console.error(e)
    send(500, { erro: 'Erro interno' })
  }
}).listen(PORT, () => console.log(`API em http://localhost:${PORT}`))

async function rotas(req: IncomingMessage, res: ServerResponse, send: (status: number, data: unknown) => void) {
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
    const grupo = j.grupo ?? null
    if (grupo !== null && typeof grupo !== 'string') throw new HttpError(400, 'Grupo inválido')
    await tx(async (c) => {
      if (grupo !== null) {
        await liberarNaipe(c, g)
        if (!(await c.query('select 1 from grupos where genero = $1 and nome = $2', [g, grupo])).rowCount)
          throw new HttpError(400, `Grupo ${grupo} não existe nesta categoria`)
        const qtd = (await c.query('select count(*)::int as n from jogadores where genero = $1 and grupo = $2', [g, grupo])).rows[0].n
        if (qtd >= 4) throw new HttpError(409, `Grupo ${grupo} já tem 4 jogadores`)
      }
      await c.query('insert into jogadores (nome, nivel, genero, grupo) values ($1, $2, $3, $4)', [n, j.nivel, g, grupo])
    })
    return send(201, { ok: true })
  }
  if (route === 'PUT /api/jogadores/:id') {
    const j = await body(req)
    const g = genero(j.genero)
    if (!NIVEIS.includes(j.nivel)) throw new HttpError(400, 'Nível inválido')
    const n = nome(j.nome)
    const grupo = j.grupo ?? null
    if (grupo !== null && typeof grupo !== 'string') throw new HttpError(400, 'Grupo inválido')
    await tx(async (c) => {
      const old = await c.query('select genero, grupo from jogadores where id = $1', [id])
      if (!old.rowCount) throw new HttpError(404, 'Jogador não encontrado')
      const { genero: og, grupo: ogr } = old.rows[0]
      // Só nome/nível não mexe nos grupos; trocar grupo ou categoria segue a mesma regra do cadastro/remoção.
      if (og !== g || ogr !== grupo) {
        if (ogr) await liberarNaipe(c, og)
        if (grupo !== null) {
          await liberarNaipe(c, g)
          if (!(await c.query('select 1 from grupos where genero = $1 and nome = $2', [g, grupo])).rowCount)
            throw new HttpError(400, `Grupo ${grupo} não existe nesta categoria`)
          const qtd = (await c.query('select count(*)::int as n from jogadores where genero = $1 and grupo = $2 and id <> $3', [g, grupo, id])).rows[0].n
          if (qtd >= 4) throw new HttpError(409, `Grupo ${grupo} já tem 4 jogadores`)
        }
      }
      await c.query('update jogadores set nome = $1, nivel = $2, genero = $3, grupo = $4 where id = $5', [n, j.nivel, g, grupo, id])
    })
    return send(200, { ok: true })
  }
  if (route === 'DELETE /api/jogadores/:id') {
    await tx(async (c) => {
      const j = await c.query('select genero, grupo from jogadores where id = $1', [id])
      if (!j.rowCount) throw new HttpError(404, 'Jogador não encontrado')
      if (j.rows[0].grupo) await liberarNaipe(c, j.rows[0].genero)
      await c.query('delete from jogadores where id = $1', [id])
    })
    return send(200, { ok: true })
  }
  if (route === 'POST /api/grupos') {
    const b = await body(req)
    const g = genero(b.genero)
    const n = typeof b.nome === 'string' ? grupoNome(b.nome) : ''
    if (!GRUPO_NOME.test(n)) throw new HttpError(400, 'O nome do grupo deve ser uma letra (A–Z) ou um número (1–99)')
    const r = await db.query('insert into grupos (genero, nome) values ($1, $2) on conflict do nothing', [g, n])
    return r.rowCount ? send(201, { ok: true }) : send(409, { erro: `Grupo ${n} já existe` })
  }
  if (route === 'DELETE /api/grupos/:id') {
    await tx(async (c) => {
      const gr = await c.query('select genero, nome from grupos where id = $1', [id])
      if (!gr.rowCount) throw new HttpError(404, 'Grupo não encontrado')
      const { genero: g, nome: n } = gr.rows[0]
      if ((await c.query('select 1 from jogadores where genero = $1 and grupo = $2 limit 1', [g, n])).rowCount) {
        await liberarNaipe(c, g)
        await c.query('update jogadores set grupo = null where genero = $1 and grupo = $2', [g, n])
      }
      await c.query('delete from grupos where id = $1', [id])
    })
    return send(200, { ok: true })
  }
  // Sorteio automático: substitui os grupos do naipe por A, B, C... equilibrados por nível.
  if (route === 'POST /api/grupos/sorteio') {
    const g = genero((await body(req)).genero)
    await tx(async (c) => {
      await liberarNaipe(c, g)
      const js = (await c.query('select id, nome, nivel, genero, grupo from jogadores where genero = $1', [g])).rows
      let grupos
      try { grupos = sortearGrupos(js) } catch (err) { throw new HttpError(409, (err as Error).message) }
      await c.query('delete from grupos where genero = $1', [g])
      for (const x of grupos) await c.query('update jogadores set grupo = $1 where id = $2', [x.grupo, x.id])
      await syncGrupos(c)
    })
    return send(200, { ok: true })
  }
  // Sorteio das duplas mistas (Ouro e Prata), depois de todos os jogos de grupo dos dois naipes.
  if (route === 'POST /api/sorteio') {
    await tx(async (c) => {
      await c.query('lock table jogadores, duplas in exclusive mode') // evita dois sorteios simultâneos
      const e = await estado(c)
      if (e.duplas.length) throw new HttpError(409, 'As chaves já foram sorteadas')
      let duplas
      try { duplas = sortear(e.jogadores, e.resultados) } catch (err) { throw new HttpError(409, (err as Error).message) }
      for (const d of duplas)
        await c.query('insert into duplas (jogador1, jogador2, categoria, posicao) values ($1, $2, $3, $4)',
          [d.jogador1, d.jogador2, d.categoria, d.posicao])
    })
    return send(200, { ok: true })
  }
  if (route === 'GET /api/logo') {
    const r = await db.query('select tipo, dados from logo')
    if (!r.rowCount) return send(404, { erro: 'Sem logo' })
    res.writeHead(200, {
      'content-type': r.rows[0].tipo,
      'cache-control': 'public, max-age=31536000, immutable', // a URL leva ?v=versao
      'x-content-type-options': 'nosniff',
      // SVG aberto direto na aba poderia rodar script; isto bloqueia (dentro de <img> já não roda).
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
    })
    return res.end(r.rows[0].dados)
  }
  if (route === 'PUT /api/logo') {
    const tipo = (req.headers['content-type'] ?? '').split(';')[0].trim()
    if (!TIPOS_LOGO.includes(tipo)) throw new HttpError(400, 'Formato não suportado (use PNG, JPG, WebP, GIF ou SVG)')
    const dados = await bytes(req, LOGO_MAX_MB * 1024 * 1024)
    if (!dados.length) throw new HttpError(400, 'Imagem vazia')
    await db.query(`insert into logo (tipo, dados, versao) values ($1, $2, $3)
      on conflict (id) do update set tipo = excluded.tipo, dados = excluded.dados, versao = excluded.versao`, [tipo, dados, Date.now()])
    return send(200, { ok: true })
  }
  if (route === 'DELETE /api/logo') {
    await db.query('delete from logo')
    return send(200, { ok: true })
  }
  // Nome do torneio; vazio volta ao nome padrão. Como a logo, não é apagado por "Zerar"/"Esvaziar banco".
  if (route === 'PUT /api/nome') {
    const { nome: n } = await body(req)
    const s = typeof n === 'string' ? n.trim() : ''
    if (s.length > NOME_MAX) throw new HttpError(400, `Nome grande demais (máx. ${NOME_MAX} caracteres)`)
    if (!s) await db.query('delete from identidade')
    else await db.query('insert into identidade (nome) values ($1) on conflict (id) do update set nome = excluded.nome', [s])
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
  // Zerar: volta o torneio para o início da fase de grupos. Apaga todos os resultados (placar, status e quadra de todos
  // os jogos, de grupos e de chaves) e desfaz o sorteio das duplas mistas. Jogadores, grupos, quadras, nome e logo ficam.
  if (route === 'POST /api/zerar') {
    await tx(async (c) => {
      await c.query('lock table duplas, resultados in exclusive mode')
      await c.query('delete from resultados')
      await c.query('delete from duplas')
    })
    return send(200, { ok: true })
  }
  send(404, { erro: 'Não encontrado' })
}

