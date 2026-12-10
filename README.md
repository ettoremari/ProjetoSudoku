# Sudoku Graph Lab

Aplicação web responsiva com dois modos: Sudoku clássico 9×9 e uma variante experimental com células baseadas em diagramas de Voronoi. Em ambos, cada célula é um vértice, os valores de 1 a 9 são as cores e o grafo representa as restrições ativas.

## Versão em um único HTML

[Baixar o Sudoku Graph Lab executável em um único arquivo HTML](https://github.com/ettoremari/ProjetoSudoku/raw/refs/heads/feature/sudoku-3d-view/sudoku-graph-lab.html). O arquivo incorpora a estrutura da página, os estilos e os scripts do jogo; baixe-o e abra-o em um navegador moderno, sem instalação ou servidor. As fontes Google são opcionais e usam fontes de sistema como alternativa quando estiver offline.

## Executar

Abra `index.html` em um navegador moderno. Não há dependências, etapa de compilação ou servidor obrigatório. Para servir os arquivos localmente:

```sh
python3 -m http.server 8000
```

Depois, acesse `http://localhost:8000`. Os arquivos estáticos também podem ser publicados diretamente no GitHub Pages; ainda não há um endereço publicado.

## Usar

- Escolha entre 17 e 81 pistas e gere um novo tabuleiro. A quantidade selecionada é preservada exatamente.
- Selecione uma célula para inspecionar seu vértice e seus 20 vizinhos; em células vazias, a interface mostra as cores disponíveis. Selecione também qualquer vértice do grafo para sincronizar a seleção com a célula correspondente.
- Para jogar manualmente em celular ou computador, selecione uma célula editável e use o teclado numérico virtual ou digite `1`–`9`; use `Backspace`, `Delete` ou `0` para limpar. As pistas originais ficam protegidas; conflitos em linhas, colunas e blocos são destacados.
- Use **Tipo de tabuleiro** para alternar entre Sudoku clássico e o modo experimental Voronoi, inspirado em Cracked Sudoku. O modo alternativo desenha 81 células poligonais, nove grupos de nove células e linhas coloridas; valores repetidos em um grupo ou em uma linha são sinalizados como conflito.
- O grafo local permanece sincronizado com os valores do tabuleiro: cores representam os números, células vazias são cinza e vértices em conflito ficam vermelhos. As conexões ligam o vértice selecionado a seus vizinhos.
- No Sudoku clássico, use **Ativar vista 3D** para alternar entre o tabuleiro plano e peças em perspectiva. Arraste para girar; toque ou clique em uma peça para selecionar a célula e realçar seus vizinhos. As setas do teclado também movem a seleção. O modo Voronoi permanece em 2D.
- Em celulares e tablets, o tabuleiro e o grafo ficam lado a lado; os controles e as estatísticas podem ser acessados abaixo.
- Use **Resolver por coloração** para executar o algoritmo e ver os vértices coloridos progressivamente. As pistas originais não são alteradas.
- **Reiniciar simulação** restaura o tabuleiro gerado, mantendo as pistas originais.

## Modelagem e algoritmo

`sudoku.js` contém a geração, a construção do grafo, a validação e o solucionador. Cada vértice armazena como vizinhos todas as células da mesma linha, coluna ou bloco, sem duplicatas nem laços: o grafo tem 81 vértices e grau 20 em cada vértice.

O gerador constrói primeiro uma solução completa por uma permutação válida de linhas, colunas e dígitos. Em seguida, escolhe aleatoriamente a quantidade exata de posições que serão pistas e substitui as demais por `0`; logo, cada tabuleiro gerado tem ao menos uma solução.

O solucionador usa as restrições do grafo e backtracking:

1. As pistas e valores já preenchidos são vértices pré-coloridos. Domínios iniciais são reduzidos de acordo com as cores dos vizinhos.
2. **MRV** escolhe o vértice não colorido com menos cores disponíveis.
3. **Grau** desempata priorizando o vértice com mais vizinhos ainda não coloridos.
4. **Forward checking** remove a cor escolhida dos domínios dos vizinhos e detecta domínios vazios.
5. Se uma atribuição não puder levar à solução, o algoritmo restaura os domínios e retrocede.

A solução final é validada verificando todas as arestas; a interface também informa tentativas, retrocessos, células preenchidas, tempo e conflitos. Valores preexistentes nunca são modificados pelo solucionador. O código pode ser exercitado diretamente com Node.js (`require('./sudoku.js')`), sem dependências.

## Arquivos

- `index.html`: estrutura e controles da aplicação.
- `style.css`: tema escuro e layouts responsivos.
- `sudoku.js`: geração, grafo de restrições, domínios, validação e backtracking.
- `cracked.js`: layout de células Voronoi, grupos, linhas, geração e solução do modo alternativo.
- `app.js`: interação, desenho dos tabuleiros 2D/3D e visualização local do grafo.
- `sudoku-graph-lab.html`: versão executável autônoma com CSS e JavaScript incorporados.
- `tests/sudoku.test.js` e `tests/cracked.test.js`: testes matemáticos sem dependências para os dois modos. Execute com `node --test`.

O modo alternativo é uma implementação independente inspirada no conceito de Cracked Sudoku descrito por [Daniel Hooper](https://danielchasehooper.com/posts/cracked-sudoku/); não incorpora o código-fonte da página original.
