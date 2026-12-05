'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const CrackedSudoku = require('../cracked.js');

function seededRandom(seed = 0x5eed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function countClues(board) {
  return board.flat().filter((value) => value !== 0).length;
}

test('gera layout com 81 polígonos, nove grupos e runs válidos', () => {
  const generated = CrackedSudoku.generatePuzzle(45, seededRandom());
  const { layout } = generated;
  assert.equal(layout.width, 900);
  assert.equal(layout.height, 900);
  assert.equal(layout.cells.length, 81);
  assert.equal(layout.groups.length, 9);
  for (const cell of layout.cells) {
    assert.ok(cell.polygon.length >= 3);
    assert.ok(Number.isFinite(cell.centroid.x) && Number.isFinite(cell.centroid.y));
    assert.equal(cell.neighborsBySide.length, cell.polygon.length);
    assert.ok(cell.neighborsBySide.every((id) => id === null || (Number.isInteger(id) && id >= 0 && id < 81)));
  }
  layout.groups.forEach((group, index) => {
    assert.equal(group.length, 9);
    assert.equal(new Set(group).size, 9);
    assert.ok(group.every((id) => layout.cells[id].groupId === index));
  });
  assert.ok(layout.runs.length > 0);
  for (const run of layout.runs) {
    assert.ok(run.length >= 2 && run.length <= 9);
    assert.equal(new Set(run).size, run.length);
    assert.ok(run.every((id) => Number.isInteger(id) && id >= 0 && id < 81));
    assert.equal(new Set(run.map((id) => generated.solution[Math.floor(id / 9)][id % 9])).size, run.length);
  }
  for (let vertex = 0; vertex < 81; vertex += 1) {
    assert.equal(new Set(layout.graph[vertex]).size, layout.graph[vertex].length);
    for (const neighbor of layout.graph[vertex]) assert.ok(layout.graph[neighbor].includes(vertex));
  }
});

test('conflitos, cores disponíveis e estado resolvido usam o grafo', () => {
  const { layout } = CrackedSudoku.generatePuzzle(81, seededRandom(17));
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  const [first, second] = layout.groups[0];
  board[Math.floor(first / 9)][first % 9] = 4;
  board[Math.floor(second / 9)][second % 9] = 4;
  const conflicts = CrackedSudoku.findConflicts(board, layout.graph);
  assert.ok(conflicts.has(first));
  assert.ok(conflicts.has(second));
  assert.ok(!CrackedSudoku.availableColors(board, second, layout.graph).includes(4));
  assert.equal(CrackedSudoku.isSolved(board, layout.graph), false);
});

test('solver completa puzzle e preserva todas as pistas', () => {
  const generated = CrackedSudoku.generatePuzzle(42, seededRandom(2026));
  const result = CrackedSudoku.solve(generated.puzzle, generated.layout.graph);
  assert.ok(result.solution, `solver não encontrou solução (tentativas ${result.attempts})`);
  assert.ok(Array.isArray(result.coloringOrder));
  assert.ok(Number.isInteger(result.attempts) && result.attempts >= 0);
  assert.ok(Number.isInteger(result.backtracks) && result.backtracks >= 0);
  assert.equal(CrackedSudoku.findConflicts(result.solution, generated.layout.graph).size, 0);
  assert.equal(CrackedSudoku.isSolved(result.solution, generated.layout.graph), true);
  for (const id of generated.givens) {
    assert.equal(result.solution[Math.floor(id / 9)][id % 9], generated.puzzle[Math.floor(id / 9)][id % 9]);
  }
  assert.equal(countClues(generated.puzzle), 42);
  for (let row = 0; row < 9; row += 1) {
    for (let column = 0; column < 9; column += 1) {
      if (generated.puzzle[row][column] !== 0) {
        assert.equal(generated.puzzle[row][column], generated.solution[row][column]);
      }
    }
  }
});

test('valida limites da quantidade de pistas', () => {
  assert.throws(() => CrackedSudoku.generatePuzzle(16), RangeError);
  assert.throws(() => CrackedSudoku.generatePuzzle(82), RangeError);
  assert.equal(countClues(CrackedSudoku.generatePuzzle(81, seededRandom(1)).puzzle), 81);
});
