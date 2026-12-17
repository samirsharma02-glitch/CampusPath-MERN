import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateAptitudeQuestions,
  generateCodingPrompt,
  generateInterviewQuestions,
  generateMockTestQuestions,
} from './assessmentGenerator.js';

test('generates valid aptitude questions with a correct answer for each', () => {
  const questions = generateAptitudeQuestions('Software Engineer', () => 0.4);

  assert.equal(questions.length, 5);
  for (const question of questions) {
    assert.ok(question.text.length > 0);
    assert.equal(question.options.length, 4);
    assert.ok(Number.isInteger(question.answer));
    assert.ok(question.answer >= 0 && question.answer < question.options.length);
  }
});

test('generates a unique, valid timed mock test', () => {
  const questions = generateMockTestQuestions('Software Engineer', () => 0.4);

  assert.equal(questions.length, 10);
  assert.equal(new Set(questions.map((question) => question.text)).size, questions.length);
  for (const question of questions) {
    assert.equal(question.options.length, 4);
    assert.ok(Number.isInteger(question.answer));
    assert.ok(question.answer >= 0 && question.answer < question.options.length);
  }
});

test('generates a role-specific coding prompt', () => {
  const dataPrompt = generateCodingPrompt('Data Analyst');
  const softwarePrompt = generateCodingPrompt('Software Engineer');
  const businessPrompt = generateCodingPrompt('Sales Associate');

  assert.match(dataPrompt, /Data Analyst/);
  assert.match(dataPrompt, /transaction records/);
  assert.match(softwarePrompt, /array of integers/);
  assert.match(businessPrompt, /customer order amounts/);
});

test('generates interview preparation questions for the selected role', () => {
  const questions = generateInterviewQuestions('Frontend Engineer', () => 0.4);

  assert.equal(questions.length, 7);
  assert.ok(questions[0].includes('Frontend Engineer'));
  assert.ok(questions.some((question) => question.includes('components')));
});
