'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const GameModes = require('../game-modes.js');

function connectedRegionCells(mode, regionId) {
  const indices = mode.regionMap.flatMap((id, index) => (id === regionId ? [index] : []));
  const visited = new Set([indices[0]]);
  const queue = [indices[0]];
  while (queue.length) {
    const current = queue.shift();
    const row = Math.floor(current / mode.size);
    const column = current % mode.size;
    for (const neighbor of [current - mode.size, current + mode.size, current - 1, current + 1]) {
      if (!indices.includes(neighbor) || visited.has(neighbor)) continue;
      const neighborRow = Math.floor(neighbor / mode.size);
      const neighborColumn = neighbor % mode.size;
      if (Math.abs(row - neighborRow) + Math.abs(column - neighborColumn) !== 1) continue;
      visited.add(neighbor);
      queue.push(neighbor);
    }
  }
  return visited.size === indices.length;
}

function assertValidColoring(solution, graph, colorCount) {
  assert.equal(solution.length, graph.length);
  solution.forEach((color, vertex) => {
    assert.ok(Number.isInteger(color) && color >= 1 && color <= colorCount);
    for (const neighbor of graph[vertex]) assert.notEqual(color, solution[neighbor]);
  });
}

test('expõe os modos pedidos e dimensões esperadas', () => {
  assert.deepEqual(GameModes.STAGES.map((mode) => mode.id), ['mini', 'jigsaw', 'graph']);
  assert.equal(GameModes.getMode('mini').size, 4);
  assert.equal(GameModes.getMode('jigsaw').size, 9);
  assert.equal(GameModes.getMode('graph').nodes.length, 12);
  assert.equal(GameModes.CLASSIC.size, 9);
  assert.equal(GameModes.CLASSIC.kind, 'grid');
  assert.equal(GameModes.getMode('classic'), GameModes.CLASSIC);
  assert.equal(GameModes.getMode('inexistente'), null);
  assert.equal(globalThis.GameModes, GameModes);
});

test('regiões Mini, Jigsaw e Clássico têm tamanho correto; regiões Jigsaw são ortogonalmente conectadas', () => {
  for (const mode of [GameModes.getMode('mini'), GameModes.getMode('jigsaw'), GameModes.CLASSIC]) {
    assert.equal(mode.regionMap.length, mode.size * mode.size);
    const regions = new Map();
    mode.regionMap.forEach((id) => regions.set(id, (regions.get(id) || 0) + 1));
    assert.equal(regions.size, mode.size);
    for (const count of regions.values()) assert.equal(count, mode.size);
  }
  const jigsaw = GameModes.getMode('jigsaw');
  for (const regionId of new Set(jigsaw.regionMap)) assert.ok(connectedRegionCells(jigsaw, regionId), `região ${regionId} conectada`);
});

test('buildGraph retorna vizinhança simétrica, sem laços/duplicatas, incluindo linha, coluna e região', () => {
  for (const mode of [GameModes.getMode('mini'), GameModes.getMode('jigsaw'), GameModes.getMode('graph'), GameModes.CLASSIC]) {
    const graph = GameModes.buildGraph(mode);
    assert.equal(graph.length, mode.kind === 'grid' ? mode.size * mode.size : mode.nodes.length);
    graph.forEach((neighbors, vertex) => {
      assert.equal(neighbors.includes(vertex), false);
      assert.equal(new Set(neighbors).size, neighbors.length);
      neighbors.forEach((neighbor) => assert.ok(graph[neighbor].includes(vertex)));
    });
    if (mode.kind === 'graph') {
      const visited = new Set([0]);
      const queue = [0];
      while (queue.length) {
        for (const neighbor of graph[queue.shift()]) {
          if (!visited.has(neighbor)) { visited.add(neighbor); queue.push(neighbor); }
        }
      }
      assert.equal(visited.size, mode.nodes.length, 'grafo livre conexo');
    } else {
      const size = mode.size;
      for (let first = 0; first < size * size; first += 1) {
        for (let second = first + 1; second < size * size; second += 1) {
          const sameRow = Math.floor(first / size) === Math.floor(second / size);
          const sameColumn = first % size === second % size;
          const sameRegion = mode.regionMap[first] === mode.regionMap[second];
          assert.equal(graph[first].includes(second), sameRow || sameColumn || sameRegion);
        }
      }
    }
  }
});

test('conflitos, cores disponíveis e solver genérico', () => {
  const graph = GameModes.buildGraph(GameModes.getMode('mini'));
  const values = Array(16).fill(0);
  values[0] = 1;
  values[1] = 2;
  const before = values.slice();
  assert.equal(GameModes.findConflicts(values, graph).size, 0);
  assert.deepEqual(GameModes.availableColors(values, graph, 2, 4), [3, 4]);
  assert.deepEqual(values, before, 'consultas não alteram os valores');

  const partial = values.slice();
  const solution = GameModes.solveGraph(partial, graph, 4);
  assert.ok(solution);
  assertValidColoring(solution, graph, 4);
  assert.equal(solution[0], 1);
  assert.equal(solution[1], 2);
  assert.deepEqual(partial, before, 'solver não altera a entrada');

  const conflict = Array(16).fill(0);
  conflict[0] = conflict[1] = 3;
  assert.deepEqual([...GameModes.findConflicts(conflict, graph)].sort((a, b) => a - b), [0, 1]);
  assert.equal(GameModes.solveGraph(conflict, graph, 4), null);
});

test('soluções das grades respeitam arestas para Mini, Jigsaw e Clássico', () => {
  for (const mode of [GameModes.getMode('mini'), GameModes.getMode('jigsaw'), GameModes.CLASSIC]) {
    const count = mode.size * mode.size;
    const solution = GameModes.solveGraph(Array(count).fill(0), GameModes.buildGraph(mode), mode.colorCount);
    assert.ok(solution, `solver encontra solução de ${mode.id}`);
    assertValidColoring(solution, GameModes.buildGraph(mode), mode.colorCount);
  }
});

test('generatePuzzle escolhe exatamente as pistas solicitadas e retorna o grafo livre vazio', () => {
  for (const [mode, clueCounts] of [
    [GameModes.getMode('mini'), [4, 8, 16]],
    [GameModes.getMode('jigsaw'), [17, 36, 81]],
    [GameModes.CLASSIC, [17, 40, 81]],
  ]) {
    for (const clueCount of clueCounts) {
      const { puzzle, solution, givens } = GameModes.generatePuzzle(mode, clueCount, () => 0.37);
      const graph = GameModes.buildGraph(mode);
      const flatPuzzle = puzzle.flat();
      const flatSolution = solution.flat();
      assert.equal(givens.size, clueCount);
      assertValidColoring(flatSolution, graph, mode.colorCount);
      for (let index = 0; index < flatPuzzle.length; index += 1) {
        assert.equal(flatPuzzle[index] !== 0, givens.has(index));
        if (givens.has(index)) assert.equal(flatPuzzle[index], flatSolution[index]);
      }
    }
  }
  const graphMode = GameModes.getMode('graph');
  const generated = GameModes.generatePuzzle(graphMode, 0);
  assert.deepEqual(generated.puzzle, Array(12).fill(0));
  assert.equal(generated.givens.size, 0);
  assert.equal(generated.solution, null);
});
