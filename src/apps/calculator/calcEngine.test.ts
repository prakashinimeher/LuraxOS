import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExpression } from './calcEngine';

test('basic arithmetic and order of operations', () => {
  assert.equal(evaluateExpression('2 + 3 * 4'), '14');
  assert.equal(evaluateExpression('(2 + 3) * 4'), '20');
  assert.equal(evaluateExpression('0.1 + 0.2'), '0.3');
  assert.equal(evaluateExpression('15 / 3 - 2'), '3');
});

test('percentage and scientific functions', () => {
  assert.equal(evaluateExpression('200 * 15%'), '30');
  assert.equal(evaluateExpression('sqrt(144)'), '12');
  assert.equal(evaluateExpression('2^10'), '1024');
  assert.equal(evaluateExpression('sin(90)', 'deg'), '1');
  assert.equal(evaluateExpression('log(1000)'), '3');
  assert.equal(evaluateExpression('fact(5)'), '120');
});

test('throws cleanly on division by zero or invalid syntax', () => {
  assert.throws(() => evaluateExpression('10 / 0'), /Division by zero/);
  assert.throws(() => evaluateExpression('sqrt(-4)'), /Invalid square root/);
  assert.throws(() => evaluateExpression('2 + (3'), /Missing closing parenthesis/);
});
