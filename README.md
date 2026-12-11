# Sudoku Graph Lab

Aplicação web responsiva de coloração de grafos com quatro modalidades disponíveis desde o início. Cada valor é uma cor; vértices conectados não podem compartilhar a mesma cor.

## Fases

- **Mini 4×4:** Sudoku compacto com quatro cores e regiões 2×2. Ao selecionar uma célula, suas conexões acendem no tabuleiro e no grafo local.
- **Jigsaw 9×9:** regiões irregulares e conectadas. O botão **Raio-X** revela suas fronteiras assimétricas.
- **Grafo Livre:** doze nós flutuantes ligados por dezoito arestas, sem grade. A paleta tem quatro cores.
- **Sudoku clássico 9×9:** com blocos 3×3.

Você pode abrir as quatro modalidades em qualquer ordem. A conclusão das três fases fica salva no navegador, sem bloquear outros modos; o Clássico não altera esse progresso.

## Jogar online

Acesse o [Sudoku Graph Lab no GitHub Pages](https://ettoremari.github.io/ProjetoSudoku/). O site é publicado automaticamente quando há atualização na branch `main`.

Na primeira publicação, configure o repositório em **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Baixar e jogar offline

[Baixar o Sudoku Graph Lab em um único HTML](https://github.com/ettoremari/ProjetoSudoku/raw/refs/heads/main/sudoku-graph-lab.html). Salve o arquivo e abra-o em um navegador moderno. A estrutura, os estilos e os scripts estão incorporados; não é necessário instalar dependências ou iniciar um servidor. As fontes Google são opcionais e há alternativas locais.

Para executar a versão com arquivos separados, abra `index.html` ou inicie um servidor estático:

```sh
python3 -m http.server 8000
```

Acesse `http://localhost:8000`.

## Como jogar

Selecione uma célula ou nó editável e digite uma cor pelo teclado do aparelho. O celular abre o teclado numérico ao selecionar um espaço vazio. Use `1`–`4` no Mini e no Grafo Livre, ou `1`–`9` nas grades 9×9. `Backspace`, `Delete` ou `0` apaga o valor. As pistas não podem ser alteradas; conflitos entre vizinhos aparecem destacados.

Use **Resolver por coloração** para animar a solução ou **Reiniciar simulação** para restaurar o puzzle. O cronômetro começa na primeira jogada, para quando o puzzle é concluído e zera ao reiniciar, gerar outro puzzle ou trocar de modalidade. Nas grades, o controle de pistas escolhe a quantidade exata de valores iniciais. No Jigsaw, ligue o **Raio-X** para ver os limites das regiões.

## Modelagem e algoritmo

`game-modes.js` define os mapas de regiões e as arestas do Grafo Livre. Constrói grafos não direcionados e oferece detecção de conflitos, domínios de cores disponíveis, geração de puzzles e um solucionador genérico. O solver usa MRV, desempate por grau e forward checking. A interface exibe uma sequência de atribuições para acompanhar a coloração.

`sudoku.js` preserva a API e os testes da implementação clássica 9×9. Todos os testes podem ser executados sem dependências adicionais:

```sh
node --test tests/*.test.js
```

## Arquivos principais

- `index.html`, `style.css` e `app.js`: interface, estilos e interação.
- `game-modes.js`: modos, grafos, geração de puzzles e solver genérico.
- `sudoku.js`: lógica e API do Sudoku clássico.
- `sudoku-graph-lab.html`: versão autônoma para download e teste.
- `tests/`: testes matemáticos para os modos novos e para o Sudoku clássico.
