import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

test('imports locais respeitam a grafia e distinguem componentes de módulos homônimos', () => {
  const src = new URL('../src/', import.meta.url);
  const files = readdirSync(src);
  for (const file of files.filter(name => /\.[jt]sx?$/.test(name))) {
    const source = readFileSync(new URL(file, src), 'utf8');
    for (const [, path] of source.matchAll(/\b(?:from|import)\s*['"]\.\/([^'"/]+)['"]/g)) {
      const context = file + ' → ' + path;
      if (extname(path)) {
        assert.ok(files.includes(path), context + ' deve coincidir com o nome em disco');
        continue;
      }
      const candidates = files.filter(name =>
        name.slice(0, -extname(name).length).toLowerCase() === path.toLowerCase()
      );
      assert.equal(candidates.length, 1, context + ' exige caminho com extensão explícita');
      assert.ok(candidates[0].startsWith(path + '.'), context + ' tem capitalização incorreta');
    }
  }
});
