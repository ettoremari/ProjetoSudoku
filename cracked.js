'use strict';

(function attachCrackedSudoku(root) {
  const SIZE = 9;
  const CELL_COUNT = SIZE * SIZE;
  const COLORS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const WIDTH = 900;
  const HEIGHT = 900;
  const SPACING = WIDTH / SIZE;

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

  function validateGraph(graph) {
    if (!Array.isArray(graph) || graph.length !== CELL_COUNT || graph.some((row) => !Array.isArray(row))) {
      throw new TypeError('O grafo deve conter 81 listas de vizinhos.');
    }
    for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
      for (const neighbor of graph[vertex]) {
        if (!Number.isInteger(neighbor) || neighbor < 0 || neighbor >= CELL_COUNT || neighbor === vertex) {
          throw new RangeError('O grafo contém um vizinho inválido.');
        }
      }
    }
  }

  function findConflicts(board, graph) {
    const values = flatten(board);
    validateGraph(graph);
    const conflicts = new Set();
    for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
      if (values[vertex] === 0) continue;
      for (const neighbor of graph[vertex]) {
        if (values[neighbor] === values[vertex]) {
          conflicts.add(vertex);
          conflicts.add(neighbor);
        }
      }
    }
    return conflicts;
  }

  function availableColors(board, vertex, graph) {
    const values = flatten(board);
    validateGraph(graph);
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= CELL_COUNT) {
      throw new RangeError('O vértice deve estar entre 0 e 80.');
    }
    if (values[vertex] !== 0) return [];
    const unavailable = new Set(graph[vertex].map((neighbor) => values[neighbor]).filter(Boolean));
    return COLORS.filter((color) => !unavailable.has(color));
  }

  function isSolved(board, graph) {
    return flatten(board).every((value) => value !== 0) && findConflicts(board, graph).size === 0;
  }

  function clipPolygon(polygon, a, b, c) {
    const result = [];
    const valueAt = (point) => a * point.x + b * point.y - c;
    for (let index = 0; index < polygon.length; index += 1) {
      const current = polygon[index];
      const next = polygon[(index + 1) % polygon.length];
      const currentValue = valueAt(current);
      const nextValue = valueAt(next);
      const currentInside = currentValue <= 1e-8;
      const nextInside = nextValue <= 1e-8;
      if (currentInside) result.push(current);
      if (currentInside !== nextInside) {
        const fraction = currentValue / (currentValue - nextValue);
        result.push({
          x: current.x + fraction * (next.x - current.x),
          y: current.y + fraction * (next.y - current.y),
        });
      }
    }
    const cleaned = [];
    for (const point of result) {
      const previous = cleaned[cleaned.length - 1];
      if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) > 1e-7) cleaned.push(point);
    }
    if (cleaned.length > 1 && Math.hypot(cleaned[0].x - cleaned.at(-1).x, cleaned[0].y - cleaned.at(-1).y) <= 1e-7) {
      cleaned.pop();
    }
    return cleaned;
  }

  function polygonCentroid(polygon) {
    let twiceArea = 0;
    let xSum = 0;
    let ySum = 0;
    for (let index = 0; index < polygon.length; index += 1) {
      const current = polygon[index];
      const next = polygon[(index + 1) % polygon.length];
      const cross = current.x * next.y - next.x * current.y;
      twiceArea += cross;
      xSum += (current.x + next.x) * cross;
      ySum += (current.y + next.y) * cross;
    }
    if (Math.abs(twiceArea) < 1e-9) throw new Error('Polígono Voronoi degenerado.');
    return { x: xSum / (3 * twiceArea), y: ySum / (3 * twiceArea) };
  }

  function makeSeeds(random) {
    const jitter = SPACING * 0.18;
    return Array.from({ length: CELL_COUNT }, (_, id) => {
      const row = Math.floor(id / SIZE);
      const column = id % SIZE;
      return {
        x: (column + 0.5) * SPACING + (random() * 2 - 1) * jitter,
        y: (row + 0.5) * SPACING + (random() * 2 - 1) * jitter,
      };
    });
  }

  function isSameVirtualUnit(ids) {
    if (ids.length < 2) return false;
    const rows = new Set(ids.map((id) => Math.floor(id / SIZE)));
    const columns = new Set(ids.map((id) => id % SIZE));
    const blocks = new Set(ids.map((id) => Math.floor(Math.floor(id / SIZE) / 3) * 3 + Math.floor((id % SIZE) / 3)));
    return rows.size === 1 || columns.size === 1 || blocks.size === 1;
  }

  function traceDirection(start, previous, cells) {
    const path = [];
    let current = start;
    let prior = previous;
    const seen = new Set([previous]);
    while (current !== null && path.length < SIZE && !seen.has(current)) {
      path.push(current);
      seen.add(current);
      const cell = cells[current];
      const sideCount = cell.neighborsBySide.length;
      if (sideCount % 2 !== 0) break;
      const incomingSide = cell.neighborsBySide.indexOf(prior);
      if (incomingSide < 0) break;
      const opposite = cell.neighborsBySide[(incomingSide + sideCount / 2) % sideCount];
      if (opposite === null || seen.has(opposite)) break;
      prior = current;
      current = opposite;
    }
    return path;
  }

  function deriveRuns(cells) {
    const runs = [];
    const seenRuns = new Set();
    function addRun(ids) {
      if (ids.length < 2 || ids.length > SIZE || new Set(ids).size !== ids.length || !isSameVirtualUnit(ids)) return;
      const forward = ids.join(',');
      const backward = ids.slice().reverse().join(',');
      const key = forward < backward ? forward : backward;
      if (!seenRuns.has(key)) {
        seenRuns.add(key);
        runs.push(ids.slice());
      }
    }
    for (let id = 0; id < CELL_COUNT; id += 1) {
      const sides = cells[id].neighborsBySide;
      if (sides.length % 2 !== 0) continue;
      for (let side = 0; side < sides.length / 2; side += 1) {
        const first = sides[side];
        const second = sides[side + sides.length / 2];
        if (first === null && second === null) continue;
        const firstPath = first === null ? [] : traceDirection(first, id, cells);
        const secondPath = second === null ? [] : traceDirection(second, id, cells);
        addRun(firstPath.slice().reverse().concat(id, secondPath));
        if (first === null || second === null) addRun((firstPath.length ? firstPath.slice().reverse() : [id]).concat(secondPath));
      }
    }
    return runs;
  }

  function buildLayout(random) {
    const seeds = makeSeeds(random);
    const cells = seeds.map((seed, id) => {
      let polygon = [
        { x: 0, y: 0 }, { x: WIDTH, y: 0 }, { x: WIDTH, y: HEIGHT }, { x: 0, y: HEIGHT },
      ];
      for (let otherId = 0; otherId < CELL_COUNT && polygon.length; otherId += 1) {
        if (otherId === id) continue;
        const other = seeds[otherId];
        const a = 2 * (other.x - seed.x);
        const b = 2 * (other.y - seed.y);
        const c = other.x * other.x + other.y * other.y - seed.x * seed.x - seed.y * seed.y;
        polygon = clipPolygon(polygon, a, b, c);
      }
      const neighborsBySide = polygon.map((point, side) => {
        const next = polygon[(side + 1) % polygon.length];
        const midpoint = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 };
        const ownDistance = (midpoint.x - seed.x) ** 2 + (midpoint.y - seed.y) ** 2;
        let nearest = null;
        let difference = Infinity;
        for (let otherId = 0; otherId < CELL_COUNT; otherId += 1) {
          if (otherId === id) continue;
          const other = seeds[otherId];
          const distance = (midpoint.x - other.x) ** 2 + (midpoint.y - other.y) ** 2;
          const delta = Math.abs(distance - ownDistance);
          if (delta < difference) {
            difference = delta;
            nearest = otherId;
          }
        }
        return difference < 1e-3 ? nearest : null;
      });
      return { polygon, centroid: polygonCentroid(polygon), groupId: Math.floor(Math.floor(id / SIZE) / 3) * 3 + Math.floor((id % SIZE) / 3), neighborsBySide };
    });

    const groups = Array.from({ length: 9 }, (_, groupId) => cells
      .map((cell, id) => cell.groupId === groupId ? id : -1)
      .filter((id) => id >= 0));
    const runs = deriveRuns(cells);
    const adjacency = Array.from({ length: CELL_COUNT }, () => new Set());
    for (const unit of groups.concat(runs)) {
      for (let i = 0; i < unit.length; i += 1) {
        for (let j = i + 1; j < unit.length; j += 1) {
          adjacency[unit[i]].add(unit[j]);
          adjacency[unit[j]].add(unit[i]);
        }
      }
    }
    return {
      width: WIDTH,
      height: HEIGHT,
      cells,
      groups,
      runs,
      graph: adjacency.map((neighbors) => [...neighbors].sort((a, b) => a - b)),
    };
  }

  function generateSolution(random) {
    if (root.Sudoku && typeof root.Sudoku.generateSolution === 'function') {
      return root.Sudoku.generateSolution(random);
    }
    if (typeof module !== 'undefined' && module.exports && typeof require === 'function') {
      try {
        const sudoku = require('./sudoku.js');
        if (sudoku && typeof sudoku.generateSolution === 'function') return sudoku.generateSolution(random);
      } catch (_) {
        // Fall through to an equivalent standalone Sudoku generator.
      }
    }
    const shuffled = (items) => {
      const result = items.slice();
      for (let i = result.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    };
    const shuffledBands = () => shuffled([0, 1, 2]).flatMap((band) => shuffled([0, 1, 2]).map((offset) => band * 3 + offset));
    const rows = shuffledBands();
    const columns = shuffledBands();
    const values = shuffled(COLORS);
    return rows.map((row) => columns.map((column) => values[(row * 3 + Math.floor(row / 3) + column) % SIZE]));
  }

  function generatePuzzle(clueCount, random = Math.random) {
    const count = Number(clueCount);
    if (!Number.isInteger(count) || count < 17 || count > CELL_COUNT) {
      throw new RangeError('A quantidade de pistas deve estar entre 17 e 81.');
    }
    let layout;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      layout = buildLayout(random);
      if (layout.runs.length > 0) break;
    }
    const solution = generateSolution(random);
    const puzzle = solution.map((row) => row.slice());
    const positions = Array.from({ length: CELL_COUNT }, (_, index) => index);
    for (let index = positions.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [positions[index], positions[swap]] = [positions[swap], positions[index]];
    }
    const givens = new Set(positions.slice(0, count));
    for (let id = 0; id < CELL_COUNT; id += 1) {
      if (!givens.has(id)) puzzle[Math.floor(id / SIZE)][id % SIZE] = 0;
    }
    return { puzzle, solution, givens, layout };
  }

  function solve(board, graph) {
    const values = flatten(board);
    validateGraph(graph);
    const initial = values.slice();
    const metrics = { attempts: 0, backtracks: 0 };
    const coloringOrder = [];
    const assigned = [];
    const neighbors = graph.map((list) => [...new Set(list)]);

    for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
      if (!values[vertex]) continue;
      for (const neighbor of neighbors[vertex]) {
        if (values[neighbor] === values[vertex]) return { solution: null, coloringOrder: [], ...metrics };
      }
    }

    function domainOf(vertex) {
      const blocked = new Set();
      for (const neighbor of neighbors[vertex]) if (values[neighbor]) blocked.add(values[neighbor]);
      return COLORS.filter((color) => !blocked.has(color));
    }

    function propagate() {
      let changed = true;
      while (changed) {
        changed = false;
        for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
          if (values[vertex] !== 0) continue;
          const domain = domainOf(vertex);
          if (domain.length === 0) return false;
          if (domain.length === 1) {
            values[vertex] = domain[0];
            assigned.push(vertex);
            coloringOrder.push(vertex);
            changed = true;
          }
        }
      }
      return true;
    }

    function selectVertex() {
      let selected = -1;
      let options = null;
      let degree = -1;
      for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
        if (values[vertex] !== 0) continue;
        const domain = domainOf(vertex);
        if (domain.length === 0) return { vertex, options: [] };
        let uncoloredNeighbors = 0;
        for (const neighbor of neighbors[vertex]) if (values[neighbor] === 0) uncoloredNeighbors += 1;
        if (selected < 0 || domain.length < options.length ||
            (domain.length === options.length && uncoloredNeighbors > degree)) {
          selected = vertex;
          options = domain;
          degree = uncoloredNeighbors;
        }
      }
      return { vertex: selected, options: options || [] };
    }

    function search() {
      const frameStart = assigned.length;
      const orderStart = coloringOrder.length;
      if (!propagate()) {
        for (let i = assigned.length - 1; i >= frameStart; i -= 1) values[assigned[i]] = 0;
        assigned.length = frameStart;
        coloringOrder.length = orderStart;
        return false;
      }
      const choice = selectVertex();
      if (choice.vertex < 0) return true;
      if (choice.options.length === 0) {
        for (let i = assigned.length - 1; i >= frameStart; i -= 1) values[assigned[i]] = 0;
        assigned.length = frameStart;
        coloringOrder.length = orderStart;
        return false;
      }
      for (const color of choice.options) {
        metrics.attempts += 1;
        const branchStart = assigned.length;
        const branchOrderStart = coloringOrder.length;
        values[choice.vertex] = color;
        assigned.push(choice.vertex);
        coloringOrder.push(choice.vertex);
        if (search()) return true;
        for (let i = assigned.length - 1; i >= branchStart; i -= 1) values[assigned[i]] = 0;
        assigned.length = branchStart;
        coloringOrder.length = branchOrderStart;
        metrics.backtracks += 1;
      }
      for (let i = assigned.length - 1; i >= frameStart; i -= 1) values[assigned[i]] = 0;
      assigned.length = frameStart;
      coloringOrder.length = orderStart;
      return false;
    }

    if (!search()) return { solution: null, coloringOrder: [], ...metrics };
    for (let vertex = 0; vertex < CELL_COUNT; vertex += 1) {
      if (initial[vertex] !== 0 && values[vertex] !== initial[vertex]) {
        return { solution: null, coloringOrder: [], ...metrics };
      }
    }
    const solution = Array.from({ length: SIZE }, (_, row) => values.slice(row * SIZE, (row + 1) * SIZE));
    return { solution, coloringOrder, ...metrics };
  }

  const api = { generatePuzzle, findConflicts, availableColors, isSolved, solve };
  root.CrackedSudoku = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
