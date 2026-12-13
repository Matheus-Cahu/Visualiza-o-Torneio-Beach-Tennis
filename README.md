# Visualiza-o-Torneio-Beach-Tennis

## Rodando

```sh
cd torneio && npm run all   # tudo de uma vez: Postgres, API e front (Ctrl+C para a API e o front)
```

Ou separado:

```sh
docker compose up -d        # Postgres
cd torneio
npm run server              # API em :3000 (cria as tabelas e o mock na 1ª vez)
npm run dev                 # front; /api é redirecionado para a API
```

Admin em `#/admin` (escolha Feminino/Masculino no topo): cadastro de jogadores (nome, nível, categoria) e quadras,
"Sortear grupos" (grupos de 4 equilibrados por nível; 8, 16, 32… jogadores), quadra e placar de cada jogo,
"Sortear chaves" (após todos os jogos de grupo), "Restaurar mock" e "Esvaziar banco" (apaga tudo; o mock só é
carregado sozinho quando o banco é criado).
Cadastrar/remover jogador desfaz os grupos daquela categoria e só é permitido antes de algum jogo começar.
