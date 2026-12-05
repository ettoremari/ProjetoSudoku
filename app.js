(function () {
  'use strict';

  const boardElement = document.getElementById('sudoku-board');
  const clueSlider = document.getElementById('clue-count');
  const clueOutput = document.getElementById('clue-output');
  const generateButton = document.getElementById('generate-button');
  const solveButton = document.getElementById('solve-button');
  const resetButton = document.getElementById('reset-button');
  const graphView = document.getElementById('graph-view');
  const cells = [];
  let puzzle;
  let givens;
  let selected = null;
  let busy = false;

  function setText(id, value) {
    document.getElementById(id).textContent = value;
  }

  function setStatus(label, state = '') {
    const pill = document.getElementById('status-pill');
    pill.className = `status-pill ${state}`.trim();
    setText('status-text', label);
  }

  function setBusy(value) {
    busy = value;
    generateButton.disabled = value;
    solveButton.disabled = value;
    resetButton.disabled = value;
  }

  function currentBoard() {
    return Array.from({ length: 9 }, (_, row) =>
      Array.from({ length: 9 }, (_, column) => Number(cells[row * 9 + column].dataset.value) || 0));
  }

  function renderBoard() {
    const board = currentBoard();
    const conflicts = Sudoku.findConflicts(board);
    cells.forEach((cell, index) => {
      const value = board[Math.floor(index / 9)][index % 9];
      cell.textContent = value || '';
      cell.classList.toggle('conflict', conflicts.has(index));
      cell.classList.toggle('selected', selected === index);
      cell.classList.toggle('peer', selected !== null && Sudoku.GRAPH[selected].includes(index));
      cell.setAttribute('aria-label', `Linha ${Math.floor(index / 9) + 1}, coluna ${index % 9 + 1}: ${value || 'vazia'}${givens.has(index) ? ', pista original' : ''}`);
      cell.dataset.value = value || '';
    });
    setText('conflict-count', String(conflicts.size));
    setText('colored-count', `${board.flat().filter(Boolean).length} / 81`);
    setText('clue-summary', `${givens.size} pistas originais`);
    setStatus(conflicts.size ? 'CONFLITO' : (Sudoku.isSolved(board) ? 'CONCLUÍDO' : 'PRONTO'),
      conflicts.size ? 'error' : (Sudoku.isSolved(board) ? 'solved' : ''));
  }

  function updateGraph() {
    const namespace = 'http://www.w3.org/2000/svg';
    graphView.replaceChildren();
    if (selected === null) {
      setText('graph-caption', 'Selecione qualquer vértice.');
      return;
    }
    const neighbors = Sudoku.GRAPH[selected];
    const points = neighbors.map((vertex, index) => {
      const angle = (2 * Math.PI * index / neighbors.length) - Math.PI / 2;
      return { vertex, x: 110 + 66 * Math.cos(angle), y: 88 + 66 * Math.sin(angle) };
    });
    points.forEach(({ x, y }) => {
      const edge = document.createElementNS(namespace, 'line');
      edge.setAttribute('x1', '110');
      edge.setAttribute('y1', '88');
      edge.setAttribute('x2', String(x));
      edge.setAttribute('y2', String(y));
      edge.setAttribute('class', 'graph-edge');
      graphView.append(edge);
    });
    points.forEach(({ x, y, vertex }) => {
      const node = document.createElementNS(namespace, 'circle');
      node.setAttribute('cx', String(x));
      node.setAttribute('cy', String(y));
      node.setAttribute('r', '3.2');
      node.setAttribute('class', 'graph-node');
      node.setAttribute('aria-label', `Vértice ${vertex + 1}`);
      graphView.append(node);
    });
    const center = document.createElementNS(namespace, 'circle');
    center.setAttribute('cx', '110');
    center.setAttribute('cy', '88');
    center.setAttribute('r', '9');
    center.setAttribute('class', 'graph-node active');
    graphView.append(center);
    setText('graph-caption', `V${selected + 1} · ${neighbors.length} arestas`);
  }

  function selectCell(index) {
    selected = index;
    renderBoard();
    updateGraph();
    const value = Number(cells[index].dataset.value) || 0;
    const colors = value ? [] : Sudoku.availableColors(currentBoard(), index);
    setText('board-message', value ? `Vértice ${index + 1}: cor ${value}.` :
      `Vértice ${index + 1}: cores disponíveis ${colors.join(', ') || 'nenhuma'}; ${Sudoku.GRAPH[index].length} vizinhos.`);
  }

  function setCellValue(index, value) {
    if (givens.has(index) || busy) return;
    const cell = cells[index];
    cell.dataset.value = value ? String(value) : '';
    cell.classList.remove('solved');
    renderBoard();
    if (Sudoku.findConflicts(currentBoard()).size) {
      setText('board-message', 'Jogada em conflito: revise linha, coluna ou bloco.');
    } else {
      setText('board-message', value ? 'Jogada válida até o momento.' : 'Célula limpa.');
    }
  }

  function initializeBoard() {
    const generated = Sudoku.generatePuzzle(Number(clueSlider.value));
    puzzle = generated.puzzle.map((row) => row.slice());
    givens = generated.givens;
    selected = null;
    boardElement.replaceChildren();
    cells.length = 0;
    for (let index = 0; index < 81; index += 1) {
      const cell = document.createElement('button');
      const row = Math.floor(index / 9);
      const column = index % 9;
      cell.type = 'button';
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      cell.dataset.value = puzzle[row][column] || '';
      if (givens.has(index)) cell.classList.add('given');
      cell.addEventListener('click', () => selectCell(index));
      cell.addEventListener('keydown', (event) => {
        if (/^[1-9]$/.test(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          selectCell(index);
          setCellValue(index, Number(event.key));
        } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
          event.preventDefault();
          event.stopPropagation();
          selectCell(index);
          setCellValue(index, 0);
        }
      });
      boardElement.append(cell);
      cells.push(cell);
    }
    setText('attempt-count', '0');
    setText('backtrack-count', '0');
    setText('elapsed-time', '—');
    setText('board-message', 'Selecione uma célula para inspecionar seu vértice.');
    renderBoard();
    updateGraph();
  }

  function resetSimulation() {
    cells.forEach((cell, index) => {
      const row = Math.floor(index / 9);
      const column = index % 9;
      cell.dataset.value = puzzle[row][column] || '';
      cell.classList.toggle('given', givens.has(index));
      cell.classList.remove('solved', 'conflict');
    });
    setText('attempt-count', '0');
    setText('backtrack-count', '0');
    setText('elapsed-time', '—');
    setText('board-message', 'Tabuleiro restaurado às pistas originais.');
    renderBoard();
  }

  function solveBoard() {
    const board = currentBoard();
    if (Sudoku.findConflicts(board).size) {
      setText('board-message', 'Corrija os conflitos antes de iniciar a resolução.');
      setStatus('CONFLITO', 'error');
      return;
    }
    setBusy(true);
    setStatus('COLORINDO');
    setText('board-message', 'MRV seleciona um vértice; grau desempata e forward checking propaga domínios.');
    const start = performance.now();
    window.setTimeout(() => {
      const result = Sudoku.solve(board);
      const elapsed = performance.now() - start;
      setText('attempt-count', String(result.attempts));
      setText('backtrack-count', String(result.backtracks));
      setText('elapsed-time', `${elapsed.toFixed(2)} ms`);
      if (!result.solution) {
        setBusy(false);
        setStatus('SEM SOLUÇÃO', 'error');
        setText('board-message', 'Este tabuleiro não possui solução válida. As pistas foram preservadas.');
        return;
      }
      let step = 0;
      const revealNextColor = () => {
        if (step < result.coloringOrder.length) {
          const index = result.coloringOrder[step];
          const row = Math.floor(index / 9);
          const column = index % 9;
          const colors = Sudoku.availableColors(currentBoard(), index);
          selected = index;
          cells[index].dataset.value = String(result.solution[row][column]);
          cells[index].classList.add('solved');
          renderBoard();
          updateGraph();
          setStatus('COLORINDO');
          setText('board-message', `Vértice ${index + 1} · opções ${colors.join(', ')} · cor ${result.solution[row][column]}.`);
          step += 1;
          window.setTimeout(revealNextColor, 16);
          return;
        }
        renderBoard();
        setBusy(false);
        setStatus('CONCLUÍDO', 'solved');
        setText('board-message', Sudoku.isSolved(currentBoard()) ? 'Solução validada: linhas, colunas e blocos sem conflitos.' : 'A solução encontrou um conflito.');
      };
      revealNextColor();
    }, 20);
  }

  clueSlider.addEventListener('input', () => { clueOutput.value = clueSlider.value; });
  generateButton.addEventListener('click', initializeBoard);
  solveButton.addEventListener('click', solveBoard);
  resetButton.addEventListener('click', resetSimulation);
  document.addEventListener('keydown', (event) => {
    if (selected === null || event.target.matches('input, textarea, select')) return;
    if (/^[1-9]$/.test(event.key)) setCellValue(selected, Number(event.key));
    else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') setCellValue(selected, 0);
  });
  initializeBoard();
}());
