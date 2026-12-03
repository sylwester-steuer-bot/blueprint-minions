import { test } from 'node:test';
import assert from 'node:assert/strict';
import { command } from '../src/process.js';

test('ostrzeżenie na stderr nie zanieczyszcza listy plików zwracanej na stdout', async () => {
  const output = await command(process.execPath, ['-e', 'process.stderr.write("warning: Git for Windows\\n");process.stdout.write("formularz/public/locales/pl.json\\0")']);
  assert.equal(output, 'formularz/public/locales/pl.json\0');
});

test('nieudane polecenie nadal zwraca diagnostykę stderr', async () => {
  await assert.rejects(command(process.execPath, ['-e', 'process.stderr.write("test failure");process.exit(2)']), /test failure/);
});
