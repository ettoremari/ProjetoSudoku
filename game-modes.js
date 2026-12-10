'use strict';

(function exposeGameModes(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameModes = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function createGameModes() {
  const MINI_REGIONS = Array.from({ length: 16 }, (_, index) => {
    const row = Math.floor(index / 4);
    const column = index % 4;
    return Math.floor(row / 2) * 2 + Math.floor(column / 2);
  });

  // Each three-row band uses the same connected, nine-cell region pattern.
  const JIGSAW_BAND = ['AAABBBCCC', 'AABBBBCCC', 'AAAABBCCC'];
  const JIGSAW_REGIONS = [];
  for (let band = 0; band < 3; band += 1) {
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 9; column += 1) {
        JIGSAW_REGIONS.push(band * 3 + JIGSAW_BAND[row].charCodeAt(column) - 65);
      }
    }
  }

  const CLASSIC_REGIONS = Array.from({ length: 81 }, (_, index) => {
    const row = Math.floor(index / 9);
    const column = index % 9;
    return Math.floor(row / 3) * 3 + Math.floor(column / 3);
  });

  const FREE_GRAPH_NODES = Array.from({ length: 12 }, (_, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / 12;
    const radius = index % 2 === 0 ? 0.42 : 0.48;
    return {
      x: Number((0.5 + radius * Math.cos(angle)).toFixed(4)),
      y: Number((0.5 + radius * Math.sin(angle)).toFixed(4)),
    };
  });
  const FREE_GRAPH_EDGES = [];
  for (let vertex = 0; vertex < FREE_GRAPH_NODES.length; vertex += 1) {
    FREE_GRAPH_EDGES.push([vertex, (vertex + 1) % FREE_GRAPH_NODES.length]);
  }
  // Chords add meaningful graph constraints while keeping the graph 4-colorable.
  for (const [first, second] of [[0, 3], [2, 5], [4, 7], [6, 9], [8, 11], [10, 1]]) {
    FREE_GRAPH_EDGES.push([first, second]);
  }

  const STAGES = [
    {
      id: 'mini', title: 'Mini 4×4', size: 4, colorCount: 4, kind: 'grid',
      clueMin: 4, clueMax: 16, defaultClues: 8, regionMap: MINI_REGIONS,
    },
    {
      id: 'jigsaw', title: 'Jigsaw 9×9', size: 9, colorCount: 9, kind: 'grid',
      clueMin: 17, clueMax: 81, defaultClues: 36, regionMap: JIGSAW_REGIONS,
    },
    {
      id: 'graph', title: 'Grafo Livre', size: 12, colorCount: 4, kind: 'graph',
      clueMin: 0, clueMax: 0, defaultClues: 0,
      nodes: FREE_GRAPH_NODES, edges: FREE_GRAPH_EDGES,
    },
  ];

  const CLASSIC = {
    id: 'classic', title: 'Sudoku Clássico 9×9', size: 9, colorCount: 9, kind: 'grid',
    clueMin: 17, clueMax: 81, defaultClues: 36, regionMap: CLASSIC_REGIONS,
  };

  const MODES_BY_ID = new Map([...STAGES, CLASSIC].map((mode) => [mode.id, mode]));

  function getMode(id) {
    return MODES_BY_ID.get(id) || null;
  }

  function buildGraph(mode) {
    if (!mode || !['grid', 'graph'].includes(mode.kind)) {
      throw new TypeError('buildGraph espera um modo de grade ou de grafo.');
    }
    const vertexCount = mode.kind === 'graph' ? mode.nodes.length : mode.size * mode.size;
    const adjacency = Array.from({ length: vertexCount }, () => new Set());
    const addEdge = (first, second) => {
      if (!Number.isInteger(first) || !Number.isInteger(second)
        || first < 0 || second < 0 || first >= vertexCount || second >= vertexCount) {
        throw new RangeError('A aresta contém um índice de vértice inválido.');
      }
      if (first === second) return;
      adjacency[first].add(second);
      adjacency[second].add(first);
    };

    if (mode.kind === 'graph') {
      for (const edge of mode.edges || []) {
        if (!Array.isArray(edge) || edge.length !== 2) throw new TypeError('Cada aresta deve ser um par de índices.');
        addEdge(edge[0], edge[1]);
      }
    } else {
      const { size, regionMap } = mode;
      if (!Number.isInteger(size) || size < 1 || !Array.isArray(regionMap) || regionMap.length !== vertexCount) {
        throw new TypeError('O modo de grade precisa de size e regionMap compatíveis.');
      }
      for (let first = 0; first < vertexCount; first += 1) {
        const row = Math.floor(first / size);
        const column = first % size;
        for (let second = first + 1; second < vertexCount; second += 1) {
          const otherRow = Math.floor(second / size);
          const otherColumn = second % size;
          if (row === otherRow || column === otherColumn || regionMap[first] === regionMap[second]) {
            addEdge(first, second);
          }
        }
      }
    }
    return adjacency.map((neighbors) => [...neighbors].sort((a, b) => a - b));
  }

  function flattenValues(values) {
    if (!Array.isArray(values)) throw new TypeError('values deve ser um array.');
    const nested = values.length > 0 && Array.isArray(values[0]);
    if (!nested) return { flat: values.slice(), nested: false, rowLength: 0 };
    const rowLength = values[0].length;
    if (values.some((row) => !Array.isArray(row) || row.length !== rowLength)) {
      throw new TypeError('O tabuleiro 2D deve ser retangular.');
    }
    return { flat: values.flat(), nested: true, rowLength };
  }

  function restoreShape(flat, shape) {
    if (!shape.nested) return flat;
    const rows = [];
    for (let offset = 0; offset < flat.length; offset += shape.rowLength) {
      rows.push(flat.slice(offset, offset + shape.rowLength));
    }
    return rows;
  }

  function graphNeighbors(graph) {
    const adjacency = Array.isArray(graph) ? graph : graph && (graph.adjacency || graph.neighbors);
    if (!Array.isArray(adjacency)) throw new TypeError('graph deve ser uma lista de adjacências.');
    return adjacency;
  }

  function findConflicts(values, graph) {
    const { flat } = flattenValues(values);
    const adjacency = graphNeighbors(graph);
    if (flat.length !== adjacency.length) throw new RangeError('values e graph devem ter o mesmo número de vértices.');
    const conflicts = new Set();
    for (let vertex = 0; vertex < adjacency.length; vertex += 1) {
      const value = flat[vertex];
      if (value === 0 || value == null) continue;
      for (const neighbor of adjacency[vertex]) {
        if (neighbor > vertex && flat[neighbor] === value) {
          conflicts.add(vertex);
          conflicts.add(neighbor);
        }
      }
    }
    return conflicts;
  }

  function availableColors(values, graph, vertex, colorCount) {
    const { flat } = flattenValues(values);
    const adjacency = graphNeighbors(graph);
    if (flat.length !== adjacency.length) throw new RangeError('values e graph devem ter o mesmo número de vértices.');
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= flat.length) throw new RangeError('Vértice inválido.');
    if (!Number.isInteger(colorCount) || colorCount < 1) throw new RangeError('colorCount deve ser um inteiro positivo.');
    const blocked = new Set();
    for (const neighbor of adjacency[vertex]) {
      const value = flat[neighbor];
      if (Number.isInteger(value) && value >= 1 && value <= colorCount) blocked.add(value);
    }
    const colors = [];
    for (let color = 1; color <= colorCount; color += 1) {
      if (!blocked.has(color)) colors.push(color);
    }
    return colors;
  }

  function solveGraph(values, graph, colorCount) {
    const shape = flattenValues(values);
    const assignment = shape.flat;
    const adjacency = graphNeighbors(graph);
    if (assignment.length !== adjacency.length) throw new RangeError('values e graph devem ter o mesmo número de vértices.');
    if (!Number.isInteger(colorCount) || colorCount < 1) throw new RangeError('colorCount deve ser um inteiro positivo.');
    if (assignment.some((value) => value !== 0 && value != null
      && (!Number.isInteger(value) || value < 1 || value > colorCount))) return null;
    if (findConflicts(assignment, adjacency).size > 0) return null;

    const current = assignment.map((value) => value == null ? 0 : value);
    const degrees = adjacency.map((neighbors) => new Set(neighbors).size);

    function search(remaining) {
      if (remaining === 0) return true;
      let selected = -1;
      let candidates = null;
      let selectedDegree = -1;
      for (let vertex = 0; vertex < current.length; vertex += 1) {
        if (current[vertex] !== 0) continue;
        const available = availableColors(current, adjacency, vertex, colorCount);
        if (available.length === 0) return false;
        const degree = degrees[vertex];
        if (candidates === null || available.length < candidates.length
          || (available.length === candidates.length && degree > selectedDegree)) {
          selected = vertex;
          candidates = available;
          selectedDegree = degree;
        }
      }
      if (selected < 0) return true;

      // Forward checking: after each tentative color, every uncolored neighbor must retain a color.
      for (const color of candidates) {
        current[selected] = color;
        let viable = true;
        for (const neighbor of adjacency[selected]) {
          if (current[neighbor] === 0
            && availableColors(current, adjacency, neighbor, colorCount).length === 0) {
            viable = false;
            break;
          }
        }
        if (viable && search(remaining - 1)) return true;
        current[selected] = 0;
      }
      return false;
    }

    const blankCount = current.reduce((count, value) => count + (value === 0 ? 1 : 0), 0);
    if (!search(blankCount)) return null;
    return restoreShape(current, shape);
  }

  function shuffledIndices(length, random) {
    const indices = Array.from({ length }, (_, index) => index);
    for (let index = length - 1; index > 0; index -= 1) {
      const sample = Number(random());
      const normalized = Number.isFinite(sample) ? Math.min(Math.max(sample, 0), 1 - Number.EPSILON) : 0;
      const other = Math.floor(normalized * (index + 1));
      [indices[index], indices[other]] = [indices[other], indices[index]];
    }
    return indices;
  }

  function generatePuzzle(mode, clueCount, random = Math.random) {
    if (!mode || !['grid', 'graph'].includes(mode.kind)) throw new TypeError('Modo inválido.');
    if (typeof random !== 'function') throw new TypeError('random deve ser uma função.');
    const size = mode.kind === 'graph' ? mode.nodes.length : mode.size;
    const vertexCount = size * (mode.kind === 'grid' ? size : 1);
    const givens = new Set();
    if (mode.kind === 'graph') {
      return { puzzle: Array(vertexCount).fill(0), solution: null, givens };
    }
    if (!Number.isInteger(clueCount) || clueCount < mode.clueMin || clueCount > mode.clueMax) {
      throw new RangeError(`clueCount deve estar entre ${mode.clueMin} e ${mode.clueMax}.`);
    }
    const graph = buildGraph(mode);
    const solution = solveGraph(Array(vertexCount).fill(0), graph, mode.colorCount);
    if (!solution) throw new Error(`Não foi possível colorir o modo ${mode.id}.`);
    for (const index of shuffledIndices(vertexCount, random).slice(0, clueCount)) givens.add(index);
    const puzzle = solution.map((value, index) => givens.has(index) ? value : 0);
    const toGrid = (flat) => Array.from({ length: size }, (_, row) => flat.slice(row * size, (row + 1) * size));
    return { puzzle: toGrid(puzzle), solution: toGrid(solution), givens };
  }

  return {
    STAGES,
    CLASSIC,
    getMode,
    buildGraph,
    findConflicts,
    availableColors,
    solveGraph,
    generatePuzzle,
  };
}));
