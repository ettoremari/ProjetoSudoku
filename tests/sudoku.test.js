'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Sudoku = require('../sudoku.js');

function assertValidSolution(board) {
  assert.equal(board.length, 9);
  for (const row of board) {
    assert.deepEqual([...row].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  }
  for (let column = 0; column < 9; column += 1) {
    assert.deepEqual(board.map((row) => row[column]).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  }
  for (let firstRow = 0; firstRow < 9; firstRow += 3) {
    for (let firstColumn = 0; firstColumn < 9; firstColumn += 3) {
      const values = [];
      for (let row = firstRow; row < firstRow + 3; row += 1) {
        for (let column = firstColumn; column < firstColumn + 3; column += 1) values.push(board[row][column]);
      }
      assert.deepEqual(values.sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    }
  }
}

test('grafo representa 81 vértices, sem laços ou vizinhos duplicados, com grau 20', () => {
  assert.equal(Sudoku.GRAPH.length, 81);
  Sudoku.GRAPH.forEach((neighbors, vertex) => {
    assert.equal(neighbors.length, 20, `grau do vértice ${vertex}`);
    assert.equal(new Set(neighbors).size, 20, `vizinhos distintos do vértice ${vertex}`);
    assert.equal(neighbors.includes(vertex), false, `sem laço no vértice ${vertex}`);
    neighbors.forEach((neighbor) => assert.ok(Sudoku.GRAPH[neighbor].includes(vertex), 'adjacência simétrica'));
  });
});

test('geração respeita contagem exata de pistas e produz solução válida para os limites', () => {
  for (const clueCount of [17, 40, 81]) {
    const { puzzle, solution, givens } = Sudoku.generatePuzzle(clueCount);
    assert.equal(givens.size, clueCount);
    assertValidSolution(solution);
    for (let index = 0; index < 81; index += 1) {
      const row = Math.floor(index / 9);
      const column = index % 9;
      assert.equal(Boolean(puzzle[row][column]), givens.has(index));
      if (givens.has(index)) assert.equal(puzzle[row][column], solution[row][column]);
    }
    assert.equal(Sudoku.findConflicts(puzzle).size, 0);
  }
});

test('detecção de conflitos identifica células com o mesmo valor em uma aresta', () => {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  board[0][0] = 4;
  board[0][1] = 4;
  board[1][0] = 4;
  const conflicts = Sudoku.findConflicts(board);
  assert.ok(conflicts.has(0));
  assert.ok(conflicts.has(1));
  assert.ok(conflicts.has(9));
  assert.ok(conflicts.size >= 3);
});

test('cores disponíveis excluem valores dos vizinhos sem alterar o tabuleiro', () => {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  board[0][0] = 1;
  board[0][1] = 2;
  const before = board.map((row) => row.slice());
  const colors = Sudoku.availableColors(board, 2);
  assert.equal(colors.includes(1), false);
  assert.equal(colors.includes(2), false);
  assert.deepEqual(board, before);
});

test('solucionador resolve o puzzle e preserva todas as pistas de entrada', () => {
  const { puzzle, givens } = Sudoku.generatePuzzle(40);
  const original = puzzle.map((row) => row.slice());
  const result = Sudoku.solve(puzzle);
  assert.ok(result.solution, 'deve encontrar uma solução');
  assertValidSolution(result.solution);
  assert.equal(Sudoku.isSolved(result.solution), true);
  for (const index of givens) {
    const row = Math.floor(index / 9);
    const column = index % 9;
    assert.equal(result.solution[row][column], original[row][column]);
  }
  assert.deepEqual(puzzle, original, 'o solucionador não muta o puzzle original');
  assert.equal(result.coloringOrder.length, 81 - givens.size);
});

test('solucionador recusa pré-cores conflitantes', () => {
  const board = Array.from({ length: 9 }, () => Array(9).fill(0));
  board[0][0] = 7;
  board[0][1] = 7;
  assert.equal(Sudoku.solve(board).solution, null);
});
