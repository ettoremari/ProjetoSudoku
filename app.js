(function () {
  'use strict';

  const MODES = window.GameModes;
  const boardElement = document.getElementById('sudoku-board');
  const freeGraphElement = document.getElementById('free-graph-board');
  const clueSlider = document.getElementById('clue-count');
  const clueOutput = document.getElementById('clue-output');
  const generateButton = document.getElementById('generate-button');
  const solveButton = document.getElementById('solve-button');
  const resetButton = document.getElementById('reset-button');
  const graphView = document.getElementById('graph-view');
  const numberPad = document.getElementById('number-pad');
  const eraseKey = document.getElementById('erase-key');
  const numberPadHint = document.getElementById('number-pad-hint');
  const xrayToggle = document.getElementById('xray-toggle');
  const phaseButtons = [...document.querySelectorAll('[data-phase]')];
  const cells = [];
  const stageIds = MODES.STAGES.map((stage) => stage.id);
  const phaseToMode = { mini: 'mini', jigsaw: 'jigsaw', free: 'graph', classic: 'classic' };
  const phaseForMode = { mini: 'mini', jigsaw: 'jigsaw', graph: 'free', classic: 'classic' };
  const solvedStorageKey = 'sudoku-graph-lab-completed-stages-v1';
  let completedStages = new Set();
  let unlockedStages = new Set(['mini']);
  let mode = MODES.getMode('mini');
  let graph = MODES.buildGraph(mode);
  let values = [];
  let puzzle = [];
  let givens = new Set();
  let solvedVertices = new Set();
  let selected = null;
  let busy = false;
  let xrayActive = false;

  try {
    const saved = JSON.parse(localStorage.getItem(solvedStorageKey) || '{}');
    completedStages = new Set(Array.isArray(saved.completed) ? saved.completed.filter((id) => stageIds.includes(id)) : []);
    unlockedStages = new Set(['mini', ...completedStages]);
    for (let index = 0; index < stageIds.length; index += 1) {
      if (completedStages.has(stageIds[index]) && stageIds[index + 1]) unlockedStages.add(stageIds[index + 1]);
    }
  } catch (_) {
    completedStages = new Set();
    unlockedStages = new Set(['mini']);
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function setStatus(label, state = '') {
    const pill = document.getElementById('status-pill');
    pill.className = `status-pill ${state}`.trim();
    setText('status-text', label);
  }

  function valueCount() {
    return values.length;
  }

  function currentConflicts(board = values) {
    return MODES.findConflicts(board, graph);
  }

  function availableColors(vertex, board = values) {
    return MODES.availableColors(board, graph, vertex, mode.colorCount);
  }

  function solved(board = values) {
    return board.length === valueCount() && board.every((value) => value > 0) && currentConflicts(board).size === 0;
  }

  function stageIndex() {
    return stageIds.indexOf(mode.id);
  }

  function saveProgress() {
    try {
      localStorage.setItem(solvedStorageKey, JSON.stringify({ completed: [...completedStages] }));
    } catch (_) {
      // The current session still retains progress when storage is unavailable.
    }
  }

  function updatePhaseButtons() {
    phaseButtons.forEach((button) => {
      const modeId = phaseToMode[button.dataset.phase];
      const index = stageIds.indexOf(modeId);
      const locked = index >= 0 && !unlockedStages.has(modeId);
      button.disabled = locked || busy;
      button.classList.toggle('active', modeId === mode.id);
      button.classList.toggle('complete', completedStages.has(modeId));
      if (modeId === mode.id) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    const index = stageIndex();
    const progress = document.getElementById('phase-progress');
    if (mode.id === 'classic') {
      progress.textContent = 'Modo livre: jogue ou gere um Sudoku clássico sem alterar o progresso das fases.';
    } else if (completedStages.has(mode.id)) {
      progress.textContent = index < stageIds.length - 1
        ? `${mode.title} concluído. A próxima fase está liberada.`
        : 'Trilha concluída. Você pode repetir as fases ou abrir o Sudoku clássico.';
    } else if (mode.id === 'graph') {
      progress.textContent = 'Pinte todos os nós sem repetir cores entre vértices conectados.';
    } else {
      progress.textContent = `Complete ${mode.title} para liberar a próxima fase.`;
    }
  }

  function registerCompletion() {
    if (!stageIds.includes(mode.id) || !solved() || completedStages.has(mode.id)) return;
    completedStages.add(mode.id);
    const next = stageIds[stageIndex() + 1];
    if (next) unlockedStages.add(next);
    saveProgress();
    updatePhaseButtons();
  }

  function setBusy(value) {
    busy = value;
    generateButton.disabled = value;
    solveButton.disabled = value;
    resetButton.disabled = value;
    clueSlider.disabled = value || mode.kind === 'graph';
    xrayToggle.disabled = value;
    updatePhaseButtons();
    refreshActionButtons();
  }

  function vertexLabel(index) {
    if (mode.kind === 'graph') return `Nó ${index + 1}`;
    const row = Math.floor(index / mode.size) + 1;
    const column = (index % mode.size) + 1;
    return `Vértice ${index + 1}, linha ${row}, coluna ${column}`;
  }

  function cellLabel(index) {
    const value = values[index] || 0;
    const origin = givens.has(index) ? ', pista original' : (solvedVertices.has(index) ? ', calculado pelo solucionador' : '');
    const conflict = currentConflicts().has(index) ? ', em conflito com um vizinho' : '';
    return `${vertexLabel(index)}: ${value || 'vazio'}${origin}${conflict}`;
  }

  function refreshActionButtons() {
    const locked = selected === null || busy || givens.has(selected);
    numberPad.querySelectorAll('button[data-value]').forEach((button) => {
      button.disabled = locked;
    });
    eraseKey.disabled = locked;
    if (busy) numberPadHint.textContent = 'Aguarde a conclusão da coloração.';
    else if (selected === null) numberPadHint.textContent = 'Selecione uma célula ou nó editável.';
    else if (givens.has(selected)) numberPadHint.textContent = 'Esta pista original não pode ser alterada.';
    else numberPadHint.textContent = `${vertexLabel(selected)} · cores disponíveis: ${availableColors(selected).join(', ') || 'nenhuma'}.`;
  }

  function buildNumberPad() {
    numberPad.dataset.colors = String(mode.colorCount);
    numberPad.setAttribute('aria-label', `Cores de 1 a ${mode.colorCount}`);
    document.getElementById('number-pad-wrap').setAttribute('aria-label', 'Paleta de cores');
    document.getElementById('number-pad-label').textContent = `ESCOLHA UMA COR · ${mode.colorCount} DISPONÍVEIS`;
    const keys = Array.from({ length: mode.colorCount }, (_, index) => {
      const value = index + 1;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'number-key';
      button.dataset.value = String(value);
      button.setAttribute('aria-label', `Inserir cor ${value}`);
      button.textContent = String(value);
      return button;
    });
    numberPad.replaceChildren(...keys, eraseKey);
    document.querySelector('.keyboard-hint').innerHTML = `Selecione um vértice e use a paleta ou as teclas <kbd>1</kbd>–<kbd>${mode.colorCount}</kbd>. Apague com <kbd>Backspace</kbd> ou <kbd>Delete</kbd>.`;
    refreshActionButtons();
  }

  function updateControls() {
    const isGraph = mode.kind === 'graph';
    const rangeLabel = document.querySelector('.range-label');
    const rangeEnds = document.querySelector('.range-ends');
    rangeLabel.hidden = isGraph;
    clueSlider.hidden = isGraph;
    rangeEnds.hidden = isGraph;
    clueSlider.min = String(mode.clueMin);
    clueSlider.max = String(mode.clueMax);
    clueSlider.value = String(isGraph ? 0 : mode.defaultClues);
    clueSlider.disabled = isGraph || busy;
    clueOutput.value = isGraph ? '—' : String(mode.defaultClues);
    document.querySelector('.range-ends span:first-child').textContent = `${mode.clueMin} · MÍNIMO`;
    document.querySelector('.range-ends span:last-child').textContent = `${mode.clueMax} · MÁXIMO`;
    generateButton.hidden = isGraph;
    const clueHint = document.getElementById('clue-hint');
    clueHint.hidden = mode.id !== 'jigsaw' && !isGraph;
    clueHint.textContent = isGraph
      ? 'Grafo sem pistas: escolha as cores manualmente ou use o solucionador.'
      : 'As fronteiras assimétricas ficam ocultas até ativar o Raio-X acima do tabuleiro.';
    xrayToggle.hidden = mode.id !== 'jigsaw';
    xrayActive = false;
    boardElement.classList.remove('xray-active');
    xrayToggle.setAttribute('aria-pressed', 'false');
    xrayToggle.textContent = 'Ativar Raio-X';
    boardElement.hidden = isGraph;
    freeGraphElement.toggleAttribute('hidden', !isGraph);
    document.querySelector('.workspace').classList.toggle('free-mode', isGraph);
    document.querySelector('.graph-panel').hidden = isGraph;
    document.getElementById('board-title').textContent = mode.title;
    document.getElementById('stage-index').textContent = mode.id === 'classic' ? 'CL' : String(stageIndex() + 1).padStart(2, '0');
    boardElement.setAttribute('aria-label', `${mode.title}, tabuleiro de ${mode.size} por ${mode.size}`);
    setText('graph-caption', 'Selecione qualquer vértice para inspecionar suas conexões.');
    setText('graph-legend', `Cores 1–${mode.colorCount} = valores · contorno vermelho = conflito · cinza = vazio`);
    document.querySelector('.footer').innerHTML = 'MRV · GRAU · FORWARD CHECKING <span>—</span> COLORAÇÃO POR GRAFO';
    buildNumberPad();
  }

  function configureBoard(puzzleData) {
    puzzle = Array.isArray(puzzleData.puzzle[0]) ? puzzleData.puzzle.flat() : puzzleData.puzzle.slice();
    values = puzzle.slice();
    givens = new Set(puzzleData.givens);
    solvedVertices = new Set();
    selected = values.findIndex((value, index) => !givens.has(index));
    if (selected < 0 && values.length) selected = 0;
    cells.length = 0;
    boardElement.replaceChildren();
    if (mode.kind === 'grid') {
      boardElement.style.gridTemplateColumns = `repeat(${mode.size}, minmax(0, 1fr))`;
      boardElement.dataset.size = String(mode.size);
      boardElement.classList.toggle('jigsaw-board', mode.id === 'jigsaw');
      for (let index = 0; index < values.length; index += 1) {
        const row = Math.floor(index / mode.size);
        const column = index % mode.size;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cell';
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-rowindex', String(row + 1));
        cell.setAttribute('aria-colindex', String(column + 1));
        if (givens.has(index)) cell.classList.add('given');
        if (column < mode.size - 1 && mode.regionMap[index] !== mode.regionMap[index + 1]) cell.classList.add('region-right');
        if (row < mode.size - 1 && mode.regionMap[index] !== mode.regionMap[index + mode.size]) cell.classList.add('region-bottom');
        cell.addEventListener('click', () => selectVertex(index));
        boardElement.append(cell);
        cells.push(cell);
      }
    } else {
      boardElement.classList.remove('jigsaw-board');
      boardElement.removeAttribute('data-size');
    }
    setText('elapsed-time', '—');
    render();
    updateGraph();
    setText('board-message', mode.kind === 'graph'
      ? 'Grafo livre: selecione um nó e atribua uma cor.'
      : `Puzzle carregado com ${givens.size} pistas. Selecione uma célula para inspecionar o grafo.`);
  }

  function loadMode(modeId) {
    const nextMode = MODES.getMode(modeId);
    if (!nextMode || busy) return;
    mode = nextMode;
    graph = MODES.buildGraph(mode);
    const generated = MODES.generatePuzzle(mode, mode.kind === 'graph' ? 0 : mode.defaultClues);
    setStatus('PRONTO');
    configureBoard(generated);
    updateControls();
    updatePhaseButtons();
  }

  function createSvgElement(tag, attributes = {}) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, String(value)));
    return element;
  }

  function renderGrid(board, conflicts) {
    cells.forEach((cell, index) => {
      const value = board[index] || 0;
      const isPeer = selected !== null && graph[selected].includes(index);
      cell.textContent = value || '';
      cell.dataset.value = value || '';
      cell.classList.toggle('conflict', conflicts.has(index));
      cell.classList.toggle('selected', selected === index);
      cell.classList.toggle('peer', isPeer);
      cell.classList.toggle('peer-filled', isPeer && value !== 0);
      cell.classList.toggle('peer-empty', isPeer && value === 0);
      cell.classList.toggle('solved', solvedVertices.has(index));
      cell.classList.toggle('given', givens.has(index));
      cell.classList.toggle('xray-peer', mode.id === 'mini' && selected !== null && isPeer);
      cell.setAttribute('aria-label', cellLabel(index));
      cell.setAttribute('aria-selected', String(selected === index));
      cell.setAttribute('aria-readonly', String(givens.has(index)));
    });
  }

  function renderFreeGraph(board, conflicts) {
    const nodePositions = mode.nodes;
    freeGraphElement.replaceChildren();
    const edges = createSvgElement('g', { 'aria-hidden': 'true' });
    graph.forEach((neighbors, vertex) => neighbors.forEach((neighbor) => {
      if (neighbor <= vertex) return;
      const first = nodePositions[vertex];
      const second = nodePositions[neighbor];
      const sharedValueConflict = board[vertex] > 0 && board[vertex] === board[neighbor];
      const line = createSvgElement('line', {
        x1: first.x * 520, y1: first.y * 400, x2: second.x * 520, y2: second.y * 400,
        class: `free-edge${vertex === selected || neighbor === selected ? ' active' : ''}${sharedValueConflict ? ' conflict' : ''}`,
      });
      edges.append(line);
    }));
    freeGraphElement.append(edges);
    nodePositions.forEach((position, vertex) => {
      const value = board[vertex] || 0;
      const group = createSvgElement('g', {
        class: `free-node${selected === vertex ? ' selected' : ''}${conflicts.has(vertex) ? ' conflict' : ''}${value ? ` color-${value}` : ''}`,
        tabindex: '0', role: 'button', 'data-vertex': vertex,
        'aria-pressed': String(selected === vertex), 'aria-label': `${cellLabel(vertex)}${selected === vertex ? ', selecionado' : ''}`,
      });
      const x = position.x * 520;
      const y = position.y * 400;
      group.append(createSvgElement('circle', { cx: x, cy: y, r: selected === vertex ? 24 : 20, class: 'free-node-halo' }));
      const text = createSvgElement('text', { x, y: y + 1, 'aria-hidden': 'true' });
      text.textContent = value ? String(value) : '·';
      group.append(text);
      const label = createSvgElement('text', { x, y: y + 34, class: 'node-index', 'aria-hidden': 'true' });
      label.textContent = `N${vertex + 1}`;
      group.append(label);
      const title = createSvgElement('title');
      title.textContent = cellLabel(vertex);
      group.append(title);
      group.addEventListener('click', () => selectVertex(vertex));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectVertex(vertex);
        }
      });
      freeGraphElement.append(group);
    });
  }

  function render() {
    const conflicts = currentConflicts();
    if (mode.kind === 'grid') renderGrid(values, conflicts);
    else renderFreeGraph(values, conflicts);
    setText('conflict-count', String(conflicts.size));
    setText('colored-count', `${values.filter(Boolean).length} / ${valueCount()}`);
    setText('vertex-count', String(valueCount()));
    setText('edge-count', String(graph.reduce((total, neighbors) => total + neighbors.length, 0) / 2));
    setText('clue-summary', mode.kind === 'graph' ? '12 nós · 18 conexões' : `${givens.size} pistas originais`);
    const complete = solved();
    setStatus(conflicts.size ? 'CONFLITO' : (complete ? 'CONCLUÍDO' : 'PRONTO'), conflicts.size ? 'error' : (complete ? 'solved' : ''));
    registerCompletion();
    refreshActionButtons();
  }

  function updateGraph() {
    graphView.replaceChildren();
    if (selected === null || mode.kind === 'graph') {
      graphView.setAttribute('aria-label', mode.kind === 'graph'
        ? 'O Grafo Livre principal mostra todos os vértices e conexões.'
        : 'Selecione uma célula para inspecionar suas conexões.');
      setText('graph-caption', mode.kind === 'graph' ? 'O grafo completo está no tabuleiro.' : 'Selecione qualquer vértice no tabuleiro.');
      return;
    }
    const neighbors = graph[selected];
    const centerX = 110;
    const centerY = 88;
    const radius = window.matchMedia('(max-width: 760px)').matches ? 55 : 67;
    graphView.setAttribute('viewBox', '0 0 220 180');
    const points = neighbors.map((vertex, index) => {
      const angle = (2 * Math.PI * index / Math.max(neighbors.length, 1)) - Math.PI / 2;
      return { vertex, x: centerX + radius * Math.cos(angle), y: centerY + radius * Math.sin(angle) };
    });
    points.forEach(({ x, y, vertex }) => graphView.append(createSvgElement('line', {
      x1: centerX, y1: centerY, x2: x, y2: y,
      class: `graph-edge${values[vertex] ? ' graph-edge-filled' : ''}`,
    })));

    function addVertex(vertex, x, y, isCenter = false) {
      const value = values[vertex] || 0;
      const group = createSvgElement('g', {
        class: `graph-vertex${isCenter ? ' graph-vertex-selected' : ''}${currentConflicts().has(vertex) ? ' graph-vertex-conflict' : ''}`,
        tabindex: '0', role: 'button', 'data-vertex': vertex, 'aria-pressed': String(vertex === selected),
        'aria-label': `${cellLabel(vertex)}${isCenter ? ', selecionado' : ', vizinho'}`,
      });
      group.append(createSvgElement('circle', { cx: x, cy: y, r: isCenter ? 12 : 7.2, class: 'graph-hit-area' }));
      group.append(createSvgElement('circle', { cx: x, cy: y, r: isCenter ? 9 : 5.2, class: `graph-node${value ? ` graph-value-${value}` : ' graph-node-empty'}${givens.has(vertex) ? ' graph-node-given' : (solvedVertices.has(vertex) ? ' graph-node-solved' : '')}${currentConflicts().has(vertex) ? ' graph-node-conflict' : ''}` }));
      const label = createSvgElement('text', { x, y: y + (isCenter ? 3 : 2.1), class: 'graph-node-label', 'aria-hidden': 'true' });
      label.textContent = value ? String(value) : String(vertex + 1);
      group.append(label);
      const title = createSvgElement('title');
      title.textContent = cellLabel(vertex);
      group.append(title);
      group.addEventListener('click', () => selectVertex(vertex));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectVertex(vertex);
        }
      });
      graphView.append(group);
    }
    points.forEach(({ x, y, vertex }) => addVertex(vertex, x, y));
    addVertex(selected, centerX, centerY, true);
    const filledNeighbors = neighbors.filter((vertex) => values[vertex] !== 0).length;
    graphView.setAttribute('aria-label', `${vertexLabel(selected)}, ${neighbors.length} conexões: ${filledNeighbors} preenchidas.`);
    setText('graph-caption', `${vertexLabel(selected)} · ${neighbors.length} conexões · ${filledNeighbors} coloridas`);
  }

  function describeSelection(index) {
    const neighbors = graph[index];
    const filled = neighbors.filter((vertex) => values[vertex] > 0).length;
    if (values[index]) return `${vertexLabel(index)} · cor ${values[index]} · ${filled}/${neighbors.length} vizinhos coloridos.`;
    return `${vertexLabel(index)} · cores disponíveis: ${availableColors(index).join(', ') || 'nenhuma'} · ${filled}/${neighbors.length} vizinhos coloridos.`;
  }

  function selectVertex(index) {
    selected = index;
    render();
    updateGraph();
    setText('board-message', describeSelection(index));
  }

  function setVertexValue(index, value) {
    if (index === null || givens.has(index) || busy || !Number.isInteger(value) || value < 0 || value > mode.colorCount) return;
    values[index] = value;
    solvedVertices.delete(index);
    render();
    updateGraph();
    const conflict = currentConflicts().size > 0;
    setText('board-message', conflict
      ? `${describeSelection(index)} Jogada em conflito: confira os vizinhos destacados.`
      : `${describeSelection(index)} ${value ? 'Jogada válida até o momento.' : 'Vértice limpo.'}`);
  }

  function resetPuzzle() {
    values = puzzle.slice();
    solvedVertices = new Set();
    selected = values.findIndex((value, index) => !givens.has(index));
    if (selected < 0 && values.length) selected = 0;
    setText('elapsed-time', '—');
    render();
    updateGraph();
    setText('board-message', 'Tabuleiro restaurado às pistas originais.');
  }

  function coloringOrder(initial, solution) {
    const temporary = initial.slice();
    const remaining = new Set(temporary.map((value, index) => value === 0 ? index : -1).filter((index) => index >= 0));
    const order = [];
    while (remaining.size) {
      let choice = -1;
      let choices = null;
      let degree = -1;
      for (const vertex of remaining) {
        const available = MODES.availableColors(temporary, graph, vertex, mode.colorCount);
        const uncoloredDegree = graph[vertex].filter((neighbor) => remaining.has(neighbor)).length;
        if (choice < 0 || available.length < choices.length || (available.length === choices.length && uncoloredDegree > degree)) {
          choice = vertex;
          choices = available;
          degree = uncoloredDegree;
        }
      }
      order.push(choice);
      temporary[choice] = solution[choice];
      remaining.delete(choice);
    }
    return order;
  }

  function solveBoard() {
    if (currentConflicts().size) {
      setText('board-message', 'Corrija os conflitos antes de iniciar a resolução.');
      setStatus('CONFLITO', 'error');
      return;
    }
    const startingValues = values.slice();
    const start = performance.now();
    setBusy(true);
    setStatus('COLORINDO');
    setText('board-message', 'MRV seleciona o vértice; grau desempata e forward checking valida as cores vizinhas.');
    window.setTimeout(() => {
      const solution = MODES.solveGraph(startingValues, graph, mode.colorCount);
      const elapsed = performance.now() - start;
      setText('elapsed-time', `${elapsed.toFixed(2)} ms`);
      if (!solution) {
        setBusy(false);
        setStatus('SEM SOLUÇÃO', 'error');
        setText('board-message', 'Este grafo não possui coloração válida com as cores disponíveis.');
        return;
      }
      const order = coloringOrder(startingValues, solution);
      let step = 0;
      const reveal = () => {
        if (step >= order.length) {
          setBusy(false);
          render();
          updateGraph();
          setStatus('CONCLUÍDO', 'solved');
          setText('board-message', 'Coloração validada: não há cores repetidas entre vértices conectados.');
          return;
        }
        const vertex = order[step];
        const options = availableColors(vertex);
        values[vertex] = solution[vertex];
        solvedVertices.add(vertex);
        selected = vertex;
        render();
        updateGraph();
        setStatus('COLORINDO');
        setText('board-message', `${vertexLabel(vertex)} · opções válidas: ${options.join(', ')} · cor atribuída: ${solution[vertex]}.`);
        step += 1;
        window.setTimeout(reveal, 20);
      };
      reveal();
    }, 20);
  }

  clueSlider.addEventListener('input', () => { clueOutput.value = clueSlider.value; });
  numberPad.addEventListener('click', (event) => {
    const key = event.target.closest('button[data-value]');
    if (key) setVertexValue(selected, Number(key.dataset.value));
  });
  eraseKey.addEventListener('click', () => setVertexValue(selected, 0));
  generateButton.addEventListener('click', () => {
    if (mode.kind !== 'grid' || busy) return;
    const generated = MODES.generatePuzzle(mode, Number(clueSlider.value));
    configureBoard(generated);
  });
  solveButton.addEventListener('click', solveBoard);
  resetButton.addEventListener('click', resetPuzzle);
  phaseButtons.forEach((button) => button.addEventListener('click', () => {
    const target = phaseToMode[button.dataset.phase];
    if (target && !button.disabled) loadMode(target);
  }));
  xrayToggle.addEventListener('click', () => {
    xrayActive = !xrayActive;
    boardElement.classList.toggle('xray-active', xrayActive);
    xrayToggle.setAttribute('aria-pressed', String(xrayActive));
    xrayToggle.textContent = xrayActive ? 'Desativar Raio-X' : 'Ativar Raio-X';
    if (selected !== null) setText('board-message', xrayActive
      ? 'Raio-X ativo: fronteiras assimétricas das regiões Jigsaw estão destacadas.'
      : 'Raio-X desligado: fronteiras das regiões ficam ocultas.');
  });
  window.addEventListener('resize', updateGraph);
  document.addEventListener('keydown', (event) => {
    if (selected === null || busy || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (event.target.closest && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const target = event.target;
    const sudokuControl = target.closest && target.closest('.cell, .graph-vertex, .free-node, .number-key');
    const otherControl = target.closest && target.closest('button, a, [role="button"]') && !sudokuControl;
    if (otherControl) return;
    const maxColor = mode.colorCount;
    if (/^[1-9]$/.test(event.key) && Number(event.key) <= maxColor) {
      event.preventDefault();
      setVertexValue(selected, Number(event.key));
    } else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') {
      event.preventDefault();
      setVertexValue(selected, 0);
    }
  }, true);

  updatePhaseButtons();
  loadMode('mini');
}());
