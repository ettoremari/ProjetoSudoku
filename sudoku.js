(function (root) {
  'use strict';

  const SIZE = 9;
  const CELL_COUNT = SIZE * SIZE;
  const ALL_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  function shuffled(values, random = Math.random) {
    const result = values.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function shuffledGroupOrder(random = Math.random) {
    const groups = shuffled([0, 1, 2], random);
    return groups.flatMap((group) => shuffled([0, 1, 2], random).map((offset) => group * 3 + offset));
  }

  function generateSolution(random = Math.random) {
    const rows = shuffledGroupOrder(random);
    const columns = shuffledGroupOrder(random);
    const values = shuffled(ALL_VALUES, random);
    const baseValue = (row, column) => (row * 3 + Math.floor(row / 3) + column) % SIZE;
    return rows.map((row) => columns.map((column) => values[baseValue(row, column)]));
  }

  function generatePuzzle(clueCount, random = Math.random) {
    const count = Number(clueCount);
    if (!Number.isInteger(count) || count < 17 || count > CELL_COUNT) {
      throw new RangeError('A quantidade de pistas deve estar entre 17 e 81.');
    }
    const solution = generateSolution(random);
    const puzzle = solution.map((row) => row.slice());
    const positions = shuffled(Array.from({ length: CELL_COUNT }, (_, index) => index), random);
    const givens = new Set(positions.slice(0, count));
    for (let index = 0; index < CELL_COUNT; index += 1) {
      if (!givens.has(index)) puzzle[Math.floor(index / SIZE)][index % SIZE] = 0;
    }
    return { puzzle, solution, givens };
  }

  function buildGraph() {
    return Array.from({ length: CELL_COUNT }, (_, vertex) => {
      const row = Math.floor(vertex / SIZE);
      const column = vertex % SIZE;
      const neighbors = new Set();
      for (let index = 0; index < SIZE; index += 1) {
        neighbors.add(row * SIZE + index);
        neighbors.add(index * SIZE + column);
      }
      const firstRow = Math.floor(row / 3) * 3;
      const firstColumn = Math.floor(column / 3) * 3;
      for (let r = firstRow; r < firstRow + 3; r += 1) {
        for (let c = firstColumn; c < firstColumn + 3; c += 1) neighbors.add(r * SIZE + c);
      }
      neighbors.delete(vertex);
      return [...neighbors];
    });
  }

  const GRAPH = buildGraph();

  function flatten(board) {
    if (!Array.isArray(board) || board.length !== SIZE ||
        board.some((row) => !Array.isArray(row) || row.length !== SIZE)) {
      throw new TypeError('O tabuleiro deve possuir 9 linhas e 9 colunas.');
    }
    const values = board.flat();
    if (values.some((value) => !Number.isInteger(value) || value < 0 || value > 9)) {
      throw new RangeError('Cada célula deve conter um inteiro entre 0 e 9.');
    }
    return values;
  }

  function findConflicts(board) {
    const values = flatten(board);
    const conflicts = new Set();
    values.forEach((value, vertex) => {
      if (value === 0) return;
      for (const neighbor of GRAPH[vertex]) {
        if (neighbor > vertex && values[neighbor] === value) {
          conflicts.add(vertex);
          conflicts.add(neighbor);
        }
      }
    });
    return conflicts;
  }

  function isSolved(board) {
    return flatten(board).every((value) => value !== 0) && findConflicts(board).size === 0;
  }

  function availableColors(board, vertex) {
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= CELL_COUNT) {
      throw new RangeError('O vértice deve estar entre 0 e 80.');
    }
    const values = flatten(board);
    if (values[vertex] !== 0) return [];
    const unavailable = new Set(GRAPH[vertex].map((neighbor) => values[neighbor]).filter(Boolean));
    return ALL_VALUES.filter((color) => !unavailable.has(color));
  }

  function solve(board) {
    const values = flatten(board);
    const original = values.slice();
    const metrics = { attempts: 0, backtracks: 0 };
    if (findConflicts(board).size > 0) return { solution: null, ...metrics };

    const domains = values.map((value) => value ? [value] : ALL_VALUES.slice());
    for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
      if (values[vertex] === 0) continue;
      for (const neighbor of GRAPH[vertex]) {
        if (values[neighbor] === 0) {
          domains[neighbor] = domains[neighbor].filter((candidate) => candidate !== values[vertex]);
          if (domains[neighbor].length === 0) return { solution: null, ...metrics };
        }
      }
    }
    let remaining = values.reduce((total, value) => total + (value === 0 ? 1 : 0), 0);
    const path = [];
    let coloringOrder = [];

    function search() {
      if (remaining === 0) {
        coloringOrder = path.slice();
        return true;
      }

      let selected = -1;
      let selectedDomain = null;
      let selectedDegree = -1;
      for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
        if (values[vertex] !== 0) continue;
        const domain = domains[vertex];
        let degree = 0;
        for (const neighbor of GRAPH[vertex]) if (values[neighbor] === 0) degree += 1;
        if (selected === -1 || domain.length < selectedDomain.length ||
            (domain.length === selectedDomain.length && degree > selectedDegree)) {
          selected = vertex;
          selectedDomain = domain;
          selectedDegree = degree;
        }
      }
      if (selected === -1 || selectedDomain.length === 0) return false;

      for (const color of selectedDomain.slice()) {
        metrics.attempts += 1;
        values[selected] = color;
        remaining -= 1;
        const changed = [];
        let consistent = true;
        for (const neighbor of GRAPH[selected]) {
          if (values[neighbor] !== 0 || !domains[neighbor].includes(color)) continue;
          const previous = domains[neighbor];
          const updated = previous.filter((candidate) => candidate !== color);
          changed.push([neighbor, previous]);
          domains[neighbor] = updated;
          if (updated.length === 0) consistent = false;
        }
        path.push(selected);
        if (consistent && search()) return true;
        path.pop();
        for (let index = changed.length - 1; index >= 0; index -= 1) {
          const [neighbor, previous] = changed[index];
          domains[neighbor] = previous;
        }
        values[selected] = 0;
        remaining += 1;
        metrics.backtracks += 1;
      }
      return false;
    }

    if (!search()) return { solution: null, ...metrics };
    for (let index = 0; index < CELL_COUNT; index += 1) {
      if (original[index] && values[index] !== original[index]) {
        return { solution: null, ...metrics };
      }
    }
    const solution = Array.from({ length: SIZE }, (_, row) => values.slice(row * SIZE, (row + 1) * SIZE));
    return { solution, coloringOrder, ...metrics };
  }

  const api = { SIZE, CELL_COUNT, GRAPH, buildGraph, generatePuzzle, generateSolution, availableColors, findConflicts, isSolved, solve };
  root.Sudoku = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
