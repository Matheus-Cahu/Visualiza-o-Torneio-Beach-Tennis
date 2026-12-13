# Visualiza-o-Torneio-Beach-Tennis

## Rodando

```sh
cd torneio && npm run all   # tudo de uma vez: Postgres, API e front (Ctrl+C para a API e o front)
```

Ou separado:

```sh
docker compose up -d        # Postgres
cd torneio
npm run server              # API em :3000 (cria as tabelas e o mock na 1ª vez; reinicia sozinha ao editar o código)
npm run dev                 # front; /api é redirecionado para a API
```

Admin em `#/admin` (abas Feminino, Masculino, Chave Ouro, Chave Prata e Identidade do torneio, logo abaixo do topo). Aba "Identidade do torneio": nome do torneio (até 80 caracteres;
aparece no topo e na aba do navegador; vazio volta ao padrão) e logo (PNG/JPG/WebP/GIF/SVG até 10 MB; aparece no topo
e na troca automática de tela da tela principal); nome e logo não são apagados por "Zerar"/"Esvaziar banco".
Abas Feminino/Masculino: cadastro de grupos (uma letra A–Z ou um número 1–99), jogadores (nome, nível,
categoria e grupo, escolhido num dropdown; máx. 4 por grupo) e quadras, ou "Sortear grupos automaticamente" (grupos de 4
equilibrados por nível; 8, 12, 16, 20, 24… jogadores; substitui os grupos atuais), quadra e placar de cada jogo,
"Sortear chaves" (após todos os jogos de grupo dos dois naipes), "Zerar" (volta à fase de grupos: apaga os resultados de
todos os jogos, inclusive quadra marcada, e desfaz o sorteio das duplas mistas; jogadores, grupos e quadras ficam) e
"Esvaziar banco" (apaga tudo). Dados de exemplo (mock) só são carregados sozinhos quando o banco é criado.
Mudar quem está num grupo (cadastrar/remover jogador com grupo, remover grupo) só é permitido antes de algum jogo da categoria começar.

Toda ação do admin (cadastrar/remover, sortear, lançar placar, quadra, logo, nome, zerar/esvaziar) mostra um aviso
por 5 s com "Desfazer" e uma barra listrada que encolhe até ele sumir. Desfazer restaura o banco como estava antes
da ação; só vale para a última alteração (se alguém mudou algo depois, é recusado). Os códigos de desfazer ficam
na memória da API: reiniciá-la descarta o desfazer pendente.

Chaves de duplas mistas: "Sortear chaves" forma duplas de uma jogadora + um jogador. Ouro = 1º e 2º de cada grupo,
Prata = 3º e 4º (Feminino e Masculino). Os dois naipes precisam ter o mesmo número de grupos (ex.: 6 grupos cada →
12 duplas por chave). Se o número de duplas não for potência de 2, a chave usa a próxima (12 → 16 vagas) e algumas duplas
avançam de folga na 1ª rodada, espalhadas para cada folga enfrentar um vencedor. A folga vai para as duplas com a melhor
média dos dois jogadores na fase de grupos (vitórias, depois saldo, depois games); a 1ª e a 2ª melhores ficam em metades opostas. Cada chave tem sua aba/tela: "Chave Ouro" e "Chave Prata".

Tela principal (telão): rodízio automático em pares (Feminino ↔ Masculino nos grupos, Chave Ouro ↔ Chave Prata nas chaves; troca-se de par pelo seletor), letreiro com os jogos nas quadras, placar que pulsa ao
mudar, grupo em destaque em rodízio, classificação animada, aviso de fim de jogo (confete na final) e fundo animado.
Quem usa "reduzir movimento" no sistema vê as mesmas informações sem as animações.
Em celulares e tablets (até 1024px) o layout se adapta: topo em linhas, grupos em 1–2 colunas, chave deslizando uma
rodada por vez e cards do admin empilhados; no PC/telão nada muda.
