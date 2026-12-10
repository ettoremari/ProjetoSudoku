(function () {
  'use strict';

  const boardElement = document.getElementById('sudoku-board');
  const voronoiBoard = document.getElementById('voronoi-board');
  const modeSelect = document.getElementById('game-mode');
  const boardTitle = document.getElementById('board-title');
  const graphCopy = document.querySelector('.graph-panel .section-copy');
  const clueSlider = document.getElementById('clue-count');
  const clueOutput = document.getElementById('clue-output');
  const generateButton = document.getElementById('generate-button');
  const solveButton = document.getElementById('solve-button');
  const resetButton = document.getElementById('reset-button');
  const graphView = document.getElementById('graph-view');
  const numberPad = document.getElementById('number-pad');
  const eraseKey = document.getElementById('erase-key');
  const numberPadHint = document.getElementById('number-pad-hint');
  const threeDView = document.getElementById('sudoku-3d-view');
  const threeDCanvas = document.getElementById('sudoku-3d-canvas');
  const threeDContext = threeDCanvas.getContext('2d');
  const boardViewToggle = document.getElementById('board-view-toggle');
  const boardViewReset = document.getElementById('board-view-reset');
  const boardViewHint = document.getElementById('board-view-hint');
  const cells = [];
  let mode = 'classic';
  let puzzle;
  let givens;
  let crackedPuzzle = null;
  let selected = null;
  let busy = false;
  let threeDActive = false;
  let threeDYaw = -0.58;
  let threeDTilt = 0.72;
  let threeDPolygons = [];
  let threeDPointer = null;

  function setText(id, value) {
    document.getElementById(id).textContent = value;
  }

  function setStatus(label, state = '') {
    const pill = document.getElementById('status-pill');
    pill.className = `status-pill ${state}`.trim();
    setText('status-text', label);
  }

  function refreshActionButtons() {
    const locked = selected === null || busy || givens.has(selected);
    numberPad.querySelectorAll('button[data-value]').forEach((button) => {
      button.disabled = locked;
    });
    eraseKey.disabled = locked;
    numberPadHint.textContent = busy ? 'Aguarde a conclusão da resolução.' :
      (selected === null ? 'Selecione uma célula editável para começar.' :
        (givens.has(selected) ? 'Esta pista original não pode ser alterada.' :
          `Célula selecionada: V${selected + 1}.`));
  }

  function setBusy(value) {
    busy = value;
    generateButton.disabled = value;
    solveButton.disabled = value;
    resetButton.disabled = value;
    modeSelect.disabled = value;
    refreshActionButtons();
  }

  function currentBoard() {
    return Array.from({ length: 9 }, (_, row) =>
      Array.from({ length: 9 }, (_, column) => Number(cells[row * 9 + column].dataset.value) || 0));
  }

  function currentGraph() {
    return mode === 'cracked' ? crackedPuzzle.layout.graph : Sudoku.GRAPH;
  }

  function projectThreeDPoint(x, y, z, unit, centerX, centerY) {
    const cosYaw = Math.cos(threeDYaw);
    const sinYaw = Math.sin(threeDYaw);
    const rotatedX = x * cosYaw - y * sinYaw;
    const rotatedY = x * sinYaw + y * cosYaw;
    return {
      x: centerX + rotatedX * unit,
      y: centerY + rotatedY * unit * Math.sin(threeDTilt) - z * unit * Math.cos(threeDTilt),
      depth: rotatedY * Math.cos(threeDTilt) + z * Math.sin(threeDTilt),
    };
  }

  function drawThreeDPolygon(points, fill, stroke = null, lineWidth = 1) {
    threeDContext.beginPath();
    threeDContext.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      threeDContext.lineTo(points[index].x, points[index].y);
    }
    threeDContext.closePath();
    threeDContext.fillStyle = fill;
    threeDContext.fill();
    if (stroke) {
      threeDContext.strokeStyle = stroke;
      threeDContext.lineWidth = lineWidth;
      threeDContext.stroke();
    }
  }

  function pointInPolygon(x, y, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const a = polygon[i];
      const b = polygon[j];
      const crosses = (a.y > y) !== (b.y > y) &&
        x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function drawThreeDBoard(board = currentBoard(), conflicts = findConflicts(board)) {
    if (!threeDActive || !threeDContext) return;
    const rect = threeDCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const backingWidth = Math.round(rect.width * pixelRatio);
    const backingHeight = Math.round(rect.height * pixelRatio);
    if (threeDCanvas.width !== backingWidth || threeDCanvas.height !== backingHeight) {
      threeDCanvas.width = backingWidth;
      threeDCanvas.height = backingHeight;
    }
    threeDContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    threeDContext.clearRect(0, 0, rect.width, rect.height);

    const unit = Math.min(rect.width / 13.5, rect.height / 9.2);
    const centerX = rect.width / 2;
    const centerY = rect.height * 0.48;
    const neighbors = new Set(selected === null ? [] : currentGraph()[selected]);
    const baseCorners = [
      [-4.58, -4.58], [4.58, -4.58], [4.58, 4.58], [-4.58, 4.58],
    ];
    const baseTop = baseCorners.map(([x, y]) => projectThreeDPoint(x, y, 0, unit, centerX, centerY));
    const baseBottom = baseCorners.map(([x, y]) => projectThreeDPoint(x, y, -0.24, unit, centerX, centerY));
    threeDContext.shadowColor = 'rgba(0, 0, 0, .42)';
    threeDContext.shadowBlur = unit * 0.3;
    threeDContext.shadowOffsetY = unit * 0.18;
    for (let edge = 0; edge < 4; edge += 1) {
      const next = (edge + 1) % 4;
      drawThreeDPolygon([baseTop[edge], baseTop[next], baseBottom[next], baseBottom[edge]], '#101a28', '#080e18', 1);
    }
    drawThreeDPolygon(baseTop, '#1a2636', '#53647a', Math.max(1, unit * 0.045));
    threeDContext.shadowColor = 'transparent';
    threeDContext.shadowBlur = 0;
    threeDContext.shadowOffsetY = 0;

    const drawOrder = Array.from({ length: 81 }, (_, index) => {
      const row = Math.floor(index / 9);
      const column = index % 9;
      const depth = (column - 4) * Math.sin(threeDYaw) + (row - 4) * Math.cos(threeDYaw);
      return { index, row, column, depth };
    }).sort((a, b) => a.depth - b.depth);
    threeDPolygons = [];
    const valueColors = ['', '#39c9c2', '#79d2a8', '#d7d66f', '#f2a85f', '#ef7e7e', '#e47bc0', '#b597ff', '#81aaff', '#75c6e8'];

    drawOrder.forEach(({ index, row, column }) => {
      const value = board[row][column];
      const isSelected = index === selected;
      const isNeighbor = neighbors.has(index);
      const isConflict = conflicts.has(index);
      const height = isSelected ? 0.5 : (isConflict ? 0.34 : 0.27);
      const left = column - 4.5;
      const right = column - 3.5;
      const top = row - 4.5;
      const bottom = row - 3.5;
      const coordinates = [[left, top], [right, top], [right, bottom], [left, bottom]];
      const topFace = coordinates.map(([x, y]) => projectThreeDPoint(x, y, height, unit, centerX, centerY));
      const baseFace = coordinates.map(([x, y]) => projectThreeDPoint(x, y, 0.02, unit, centerX, centerY));
      const sideFill = isSelected ? '#39291b' : (isConflict ? '#391b27' : (isNeighbor ? '#142838' : '#101a28'));
      for (let edge = 0; edge < 4; edge += 1) {
        const next = (edge + 1) % 4;
        drawThreeDPolygon([topFace[edge], topFace[next], baseFace[next], baseFace[edge]], sideFill, '#080f19', 0.8);
      }

      const topFill = isSelected ? '#493722' : (isConflict ? '#52202e' : (isNeighbor ? '#1b3445' : (value ? '#14222e' : '#111c2b')));
      const outline = isSelected ? '#ffe0ad' : (isConflict ? '#ff929e' : (isNeighbor ? '#3d6879' : '#34465a'));
      drawThreeDPolygon(topFace, topFill, outline, isSelected ? 2 : (isConflict ? 1.8 : 1));
      threeDPolygons.push({ index, polygon: topFace.map(({ x, y }) => ({ x, y })) });

      if (value) {
        const center = projectThreeDPoint(column - 4, row - 4, height + 0.018, unit, centerX, centerY);
        threeDContext.fillStyle = isSelected ? '#fff1d6' : (cells[index].classList.contains('solved') ? '#d5c5ff' : valueColors[value]);
        threeDContext.font = `600 ${Math.max(12, unit * 0.43)}px 'DM Mono', monospace`;
        threeDContext.textAlign = 'center';
        threeDContext.textBaseline = 'middle';
        threeDContext.fillText(String(value), center.x, center.y);
      }
    });

    threeDCanvas.setAttribute('aria-label', selected === null
      ? 'Tabuleiro tridimensional. Arraste para girar e toque em uma peça para selecionar.'
      : `Tabuleiro tridimensional. ${cellLabel(selected)}. Arraste para girar; use as setas do teclado para navegar.`);
  }

  function resizeThreeDBoard() {
    if (threeDActive) drawThreeDBoard();
  }

  function setThreeDView(active) {
    threeDActive = Boolean(active && mode === 'classic');
    boardElement.style.display = threeDActive ? 'none' : (mode === 'classic' ? 'grid' : 'none');
    threeDView.hidden = !threeDActive;
    boardViewToggle.setAttribute('aria-pressed', String(threeDActive));
    boardViewToggle.textContent = threeDActive ? 'Voltar à vista 2D' : 'Ativar vista 3D';
    boardViewReset.hidden = !threeDActive;
    boardViewHint.textContent = mode === 'cracked'
      ? 'O modo Voronoi permanece na vista 2D.'
      : (threeDActive ? 'Arraste o tabuleiro para girar.' : 'Disponível no Sudoku clássico 9×9.');
    if (threeDActive) window.requestAnimationFrame(resizeThreeDBoard);
  }

  function findConflicts(board) {
    return mode === 'cracked'
      ? CrackedSudoku.findConflicts(board, currentGraph())
      : Sudoku.findConflicts(board);
  }

  function availableColors(board, vertex) {
    return mode === 'cracked'
      ? CrackedSudoku.availableColors(board, vertex, currentGraph())
      : Sudoku.availableColors(board, vertex);
  }

  function isSolved(board) {
    return mode === 'cracked'
      ? CrackedSudoku.isSolved(board, currentGraph())
      : Sudoku.isSolved(board);
  }

  function solve(board) {
    return mode === 'cracked'
      ? CrackedSudoku.solve(board, currentGraph())
      : Sudoku.solve(board);
  }

  function cellLabel(index, value = Number(cells[index].dataset.value) || 0) {
    const origin = givens.has(index) ? ', pista original' : (cells[index].classList.contains('solved') ? ', calculado pelo solucionador' : '');
    const conflict = cells[index].classList.contains('conflict') ? ', em conflito com um vizinho' : '';
    if (mode === 'cracked') return `Célula Voronoi ${index + 1}: ${value || 'vazia'}${origin}${conflict}`;
    const row = Math.floor(index / 9) + 1;
    const column = (index % 9) + 1;
    return `Vértice ${index + 1}, linha ${row}, coluna ${column}: ${value || 'vazio'}${origin}${conflict}`;
  }

  function renderBoard() {
    const board = currentBoard();
    const conflicts = findConflicts(board);
    const graph = currentGraph();
    cells.forEach((cell, index) => {
      const value = board[Math.floor(index / 9)][index % 9];
      const isPeer = selected !== null && graph[selected].includes(index);
      cell.textContent = value || '';
      cell.classList.toggle('conflict', conflicts.has(index));
      cell.classList.toggle('selected', selected === index);
      cell.classList.toggle('peer', isPeer);
      cell.classList.toggle('peer-filled', isPeer && value !== 0);
      cell.classList.toggle('peer-empty', isPeer && value === 0);
      cell.setAttribute('aria-label', cellLabel(index, value));
      cell.setAttribute('aria-selected', String(selected === index));
      cell.dataset.value = value || '';
    });
    setText('conflict-count', String(conflicts.size));
    setText('colored-count', `${board.flat().filter(Boolean).length} / 81`);
    setText('clue-summary', `${givens.size} pistas originais`);
    const solved = isSolved(board);
    setStatus(conflicts.size ? 'CONFLITO' : (solved ? 'CONCLUÍDO' : 'PRONTO'),
      conflicts.size ? 'error' : (solved ? 'solved' : ''));
    if (mode === 'cracked') renderVoronoi(board, conflicts);
    drawThreeDBoard(board, conflicts);
    refreshActionButtons();
  }

  function createSvgElement(namespace, tag, attributes = {}) {
    const element = document.createElementNS(namespace, tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
    return element;
  }

  function renderVoronoi(board, conflicts) {
    const namespace = 'http://www.w3.org/2000/svg';
    const layout = crackedPuzzle.layout;
    voronoiBoard.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
    voronoiBoard.replaceChildren();
    layout.cells.forEach((cellData, index) => {
      const value = board[Math.floor(index / 9)][index % 9];
      const group = createSvgElement(namespace, 'g', {
        class: `voronoi-cell${givens.has(index) ? ' given' : ''}${cells[index].classList.contains('solved') ? ' solved' : ''}${selected === index ? ' selected' : ''}${selected !== null && currentGraph()[selected].includes(index) ? ' peer' : ''}${conflicts.has(index) ? ' conflict' : ''}`,
        tabindex: 0,
        role: 'gridcell',
        'aria-selected': selected === index,
        'aria-label': cellLabel(index, value),
        'data-vertex': index,
      });
      group.append(createSvgElement(namespace, 'polygon', {
        points: cellData.polygon.map((point) => `${point.x},${point.y}`).join(' '),
        class: 'voronoi-cell-shape',
      }));
      group.addEventListener('click', () => selectCell(index));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectCell(index);
        }
      });
      voronoiBoard.append(group);
    });

    layout.runs.forEach((run, runIndex) => {
      const points = run.map((vertex) => {
        const { x, y } = layout.cells[vertex].centroid;
        return `${x},${y}`;
      }).join(' ');
      voronoiBoard.append(createSvgElement(namespace, 'polyline', {
        points,
        class: 'voronoi-run',
        stroke: `hsl(${(runIndex * 137.508) % 360} 72% 63%)`,
        'aria-hidden': 'true',
      }));
    });

    layout.cells.forEach((cellData, index) => {
      cellData.neighborsBySide.forEach((neighbor, side) => {
        if (neighbor === null || neighbor < index || cellData.groupId === layout.cells[neighbor].groupId) return;
        const start = cellData.polygon[side];
        const end = cellData.polygon[(side + 1) % cellData.polygon.length];
        voronoiBoard.append(createSvgElement(namespace, 'line', {
          x1: start.x, y1: start.y, x2: end.x, y2: end.y,
          class: 'voronoi-group-edge',
        }));
      });
    });

    layout.cells.forEach((cellData, index) => {
      const value = board[Math.floor(index / 9)][index % 9];
      if (!value) return;
      const label = createSvgElement(namespace, 'text', {
        x: cellData.centroid.x,
        y: cellData.centroid.y,
        class: `voronoi-cell-value${givens.has(index) ? ' given' : (cells[index].classList.contains('solved') ? ' solved' : '')}`,
        'aria-hidden': 'true',
      });
      label.textContent = String(value);
      voronoiBoard.append(label);
    });
  }

  function updateGraph() {
    const namespace = 'http://www.w3.org/2000/svg';
    const compactGraph = window.matchMedia('(max-width: 760px)').matches;
    const centerX = compactGraph ? 70 : 110;
    const centerY = compactGraph ? 75 : 88;
    const radius = compactGraph ? 53 : 67;
    graphView.setAttribute('viewBox', compactGraph ? '0 0 140 150' : '0 0 220 180');
    graphView.replaceChildren();
    if (selected === null) {
      graphView.setAttribute('aria-label', 'Grafo local: selecione uma célula no tabuleiro.');
      setText('graph-caption', 'Selecione qualquer vértice no tabuleiro.');
      return;
    }

    const board = currentBoard();
    const conflicts = findConflicts(board);
    const neighbors = currentGraph()[selected];
    const selectedRow = Math.floor(selected / 9) + 1;
    const selectedColumn = (selected % 9) + 1;
    const points = neighbors.map((vertex, index) => {
      const angle = (2 * Math.PI * index / neighbors.length) - Math.PI / 2;
      return { vertex, x: centerX + radius * Math.cos(angle), y: centerY + radius * Math.sin(angle) };
    });
    const edgeGroup = createSvgElement(namespace, 'g', { 'aria-hidden': 'true' });
    points.forEach(({ x, y, vertex }) => {
      edgeGroup.append(createSvgElement(namespace, 'line', {
        x1: centerX, y1: centerY, x2: x, y2: y,
        class: `graph-edge${board[Math.floor(vertex / 9)][vertex % 9] ? ' graph-edge-filled' : ''}`,
      }));
    });
    graphView.append(edgeGroup);

    function addVertex(vertex, x, y, isCenter = false) {
      const row = Math.floor(vertex / 9) + 1;
      const column = (vertex % 9) + 1;
      const value = board[row - 1][column - 1];
      const group = createSvgElement(namespace, 'g', {
        class: `graph-vertex${isCenter ? ' graph-vertex-selected' : ''}${conflicts.has(vertex) ? ' graph-vertex-conflict' : ''}`,
        tabindex: 0,
        role: 'button',
        'data-vertex': vertex,
        'data-value': value || '',
        'aria-pressed': vertex === selected,
        'aria-label': `${cellLabel(vertex, value)}${isCenter ? ', selecionado' : ', vizinho'}`,
      });
      group.append(createSvgElement(namespace, 'circle', { cx: x, cy: y, r: isCenter ? 12 : 7.2, class: 'graph-hit-area' }));
      group.append(createSvgElement(namespace, 'circle', { cx: x, cy: y, r: isCenter ? 9 : 5.2, class: `graph-node${value ? ` graph-value-${value}` : ' graph-node-empty'}${givens.has(vertex) ? ' graph-node-given' : (cells[vertex].classList.contains('solved') ? ' graph-node-solved' : '')}${conflicts.has(vertex) ? ' graph-node-conflict' : ''}` }));
      if (value) {
        const label = createSvgElement(namespace, 'text', { x, y: y + (isCenter ? 3 : 2.1), class: 'graph-node-label', 'aria-hidden': 'true' });
        label.textContent = String(value);
        group.append(label);
      }
      const title = createSvgElement(namespace, 'title');
      title.textContent = cellLabel(vertex, value);
      group.append(title);
      group.addEventListener('click', () => selectCell(vertex));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectCell(vertex);
        }
      });
      graphView.append(group);
    }

    points.forEach(({ x, y, vertex }) => addVertex(vertex, x, y));
    addVertex(selected, centerX, centerY, true);
    const filledNeighbors = neighbors.filter((vertex) => board[Math.floor(vertex / 9)][vertex % 9] !== 0).length;
    const location = mode === 'cracked' ? `Célula Voronoi ${selected + 1}` : `V${selected + 1} · L${selectedRow} C${selectedColumn}`;
    graphView.setAttribute('aria-label', `${location}, com ${neighbors.length} vizinhos: ${filledNeighbors} preenchidos e ${neighbors.length - filledNeighbors} vazios.`);
    setText('graph-caption', `${location} · ${neighbors.length} conexões · ${filledNeighbors} preenchidos`);
  }

  function describeSelection(index, value, board) {
    const row = Math.floor(index / 9) + 1;
    const column = (index % 9) + 1;
    const neighbors = currentGraph()[index];
    const filledNeighbors = neighbors.filter((vertex) => board[Math.floor(vertex / 9)][vertex % 9] !== 0).length;
    const location = mode === 'cracked' ? `Célula Voronoi ${index + 1}` : `V${index + 1} (L${row}, C${column})`;
    if (value) return `${location} · cor ${value} · ${filledNeighbors}/${neighbors.length} vizinhos preenchidos.`;
    const colors = availableColors(board, index);
    return `${location} · cores disponíveis: ${colors.join(', ') || 'nenhuma'} · ${filledNeighbors}/${neighbors.length} vizinhos preenchidos.`;
  }

  function selectCell(index) {
    selected = index;
    renderBoard();
    updateGraph();
    setText('board-message', describeSelection(index, Number(cells[index].dataset.value) || 0, currentBoard()));
  }

  function setCellValue(index, value) {
    if (index === null || givens.has(index) || busy || !Number.isInteger(value) || value < 0 || value > 9) return;
    const cell = cells[index];
    cell.dataset.value = value ? String(value) : '';
    cell.classList.remove('solved');
    renderBoard();
    updateGraph();
    const conflicts = findConflicts(currentBoard());
    const detail = describeSelection(index, value, currentBoard());
    setText('board-message', conflicts.size
      ? `${detail} Jogada em conflito: confira os vizinhos destacados.`
      : `${detail} ${value ? 'Jogada válida até o momento.' : 'Célula limpa.'}`);
  }

  function initializeBoard() {
    const generated = mode === 'cracked'
      ? CrackedSudoku.generatePuzzle(Number(clueSlider.value))
      : Sudoku.generatePuzzle(Number(clueSlider.value));
    if (mode === 'cracked') threeDActive = false;
    crackedPuzzle = mode === 'cracked' ? generated : null;
    puzzle = generated.puzzle.map((row) => row.slice());
    givens = generated.givens;
    selected = Array.from({ length: 81 }, (_, index) => index).find((index) => !givens.has(index)) ?? 0;
    boardViewToggle.disabled = mode !== 'classic';
    boardElement.style.display = mode === 'classic' && !threeDActive ? 'grid' : 'none';
    threeDView.hidden = !threeDActive;
    boardViewToggle.setAttribute('aria-pressed', String(threeDActive));
    boardViewToggle.textContent = threeDActive ? 'Voltar à vista 2D' : 'Ativar vista 3D';
    boardViewReset.hidden = !threeDActive;
    boardViewHint.textContent = mode === 'cracked'
      ? 'O modo Voronoi permanece na vista 2D.'
      : (threeDActive ? 'Arraste o tabuleiro para girar.' : 'Disponível no Sudoku clássico 9×9.');
    voronoiBoard.style.display = mode === 'cracked' ? 'block' : 'none';
    boardTitle.textContent = mode === 'cracked' ? 'Tabuleiro Voronoi' : 'Tabuleiro';
    graphCopy.textContent = mode === 'cracked'
      ? 'Vizinhos compartilham grupo ou linha colorida. Selecione uma célula para explorar o grafo.'
      : 'Cada ponto é uma célula ligada por linha, coluna ou bloco. Selecione um ponto para ir até a célula no tabuleiro.';
    boardElement.replaceChildren();
    cells.length = 0;
    for (let index = 0; index < 81; index += 1) {
      const cell = document.createElement('button');
      const row = Math.floor(index / 9);
      const column = index % 9;
      cell.type = 'button';
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-rowindex', String(row + 1));
      cell.setAttribute('aria-colindex', String(column + 1));
      cell.dataset.value = puzzle[row][column] || '';
      if (givens.has(index)) cell.classList.add('given');
      cell.addEventListener('click', () => selectCell(index));
      boardElement.append(cell);
      cells.push(cell);
    }
    setText('attempt-count', '0');
    setText('backtrack-count', '0');
    setText('elapsed-time', '—');
    renderBoard();
    updateGraph();
    setText('board-message', describeSelection(selected, Number(cells[selected].dataset.value) || 0, currentBoard()));
    if (threeDActive) window.requestAnimationFrame(resizeThreeDBoard);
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
    updateGraph();
  }

  function solveBoard() {
    const board = currentBoard();
    if (findConflicts(board).size) {
      setText('board-message', 'Corrija os conflitos antes de iniciar a resolução.');
      setStatus('CONFLITO', 'error');
      return;
    }
    setBusy(true);
    setStatus('COLORINDO');
    setText('board-message', mode === 'cracked'
      ? 'O solucionador aplica as restrições dos grupos e linhas coloridas.'
      : 'MRV seleciona um vértice; grau desempata e forward checking propaga domínios.');
    const start = performance.now();
    window.setTimeout(() => {
      const result = solve(board);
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
          const colors = availableColors(currentBoard(), index);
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
        updateGraph();
        setBusy(false);
        setStatus('CONCLUÍDO', 'solved');
        setText('board-message', isSolved(currentBoard())
          ? (mode === 'cracked' ? 'Solução validada: grupos e linhas coloridas sem repetições.' : 'Solução validada: linhas, colunas e blocos sem conflitos.')
          : 'A solução encontrou um conflito.');
      };
      revealNextColor();
    }, 20);
  }

  modeSelect.addEventListener('change', () => {
    mode = modeSelect.value;
    initializeBoard();
  });
  clueSlider.addEventListener('input', () => { clueOutput.value = clueSlider.value; });
  numberPad.addEventListener('click', (event) => {
    const key = event.target.closest('button[data-value]');
    if (key) setCellValue(selected, Number(key.dataset.value));
  });
  eraseKey.addEventListener('click', () => setCellValue(selected, 0));
  generateButton.addEventListener('click', initializeBoard);
  solveButton.addEventListener('click', solveBoard);
  resetButton.addEventListener('click', resetSimulation);
  boardViewToggle.addEventListener('click', () => setThreeDView(!threeDActive));
  boardViewReset.addEventListener('click', () => {
    threeDYaw = -0.58;
    threeDTilt = 0.72;
    resizeThreeDBoard();
  });
  threeDCanvas.addEventListener('pointerdown', (event) => {
    if (!threeDActive || (event.pointerType === 'mouse' && event.button !== 0)) return;
    threeDCanvas.focus({ preventScroll: true });
    threeDPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
    threeDCanvas.setPointerCapture(event.pointerId);
  });
  threeDCanvas.addEventListener('pointermove', (event) => {
    if (!threeDPointer || threeDPointer.id !== event.pointerId) return;
    const deltaX = event.clientX - threeDPointer.lastX;
    const deltaY = event.clientY - threeDPointer.lastY;
    if (Math.hypot(event.clientX - threeDPointer.x, event.clientY - threeDPointer.y) > 4) threeDPointer.moved = true;
    if (threeDPointer.moved) {
      threeDYaw += deltaX * 0.009;
      threeDTilt = Math.max(0.28, Math.min(1.16, threeDTilt + deltaY * 0.008));
      resizeThreeDBoard();
    }
    threeDPointer.lastX = event.clientX;
    threeDPointer.lastY = event.clientY;
  });
  function finishThreeDPointer(event) {
    if (!threeDPointer || threeDPointer.id !== event.pointerId) return;
    const pointer = threeDPointer;
    threeDPointer = null;
    if (!pointer.moved) {
      const rect = threeDCanvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      for (let index = threeDPolygons.length - 1; index >= 0; index -= 1) {
        const face = threeDPolygons[index];
        if (pointInPolygon(x, y, face.polygon)) {
          selectCell(face.index);
          break;
        }
      }
    }
    if (threeDCanvas.hasPointerCapture(event.pointerId)) threeDCanvas.releasePointerCapture(event.pointerId);
  }
  threeDCanvas.addEventListener('pointerup', finishThreeDPointer);
  threeDCanvas.addEventListener('pointercancel', () => { threeDPointer = null; });
  threeDCanvas.addEventListener('keydown', (event) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const index = selected ?? 0;
    const row = Math.floor(index / 9);
    const column = index % 9;
    const next = event.key === 'ArrowUp' ? Math.max(0, index - 9)
      : event.key === 'ArrowDown' ? Math.min(80, index + 9)
        : event.key === 'ArrowLeft' ? row * 9 + Math.max(0, column - 1)
          : row * 9 + Math.min(8, column + 1);
    selectCell(next);
  });
  window.addEventListener('resize', () => {
    updateGraph();
    resizeThreeDBoard();
  });
  document.addEventListener('keydown', (event) => {
    if (selected === null || busy || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.target.closest && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const target = event.target;
    const sudokuControl = target.closest && target.closest('.cell, .graph-vertex, .number-key');
    const otherControl = target.closest && target.closest('button, a, [role="button"]') && !sudokuControl;
    if (otherControl) return;
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      setCellValue(selected, Number(event.key));
    } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      setCellValue(selected, 0);
    }
  }, true);

  initializeBoard();
}());
