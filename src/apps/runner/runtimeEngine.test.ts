import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRuntimeLanguage,
  executeBashScript,
  executeBatchScript,
  executeJavaSubset,
  executePythonOffline,
  inspectBinaryBytes,
  parseDesktopEntry,
  type VfsScriptAdapter,
} from './runtimeEngine';

function createMockVfs(): VfsScriptAdapter {
  const files = new Map<string, string>([['readme.txt', 'hello from lurax']]);
  const dirs = new Set<string>(['~', '~/Documents']);
  let cur = '~';
  return {
    cwd: () => cur,
    ls: async () => ['Documents/', ...files.keys()],
    cd: async (dir) => {
      cur = dir === '~' ? '~' : `${cur}/${dir}`;
      return cur;
    },
    cat: async (name) => files.get(name) ?? null,
    mkdir: async (name) => {
      dirs.add(`${cur}/${name}`);
    },
    touch: async (name, content = '') => {
      files.set(name, content);
    },
    rm: async (name) => files.delete(name),
    whoami: () => 'tester',
  };
}

test('detectRuntimeLanguage classifies Python, Java, Bash, Batch, and Binary files', () => {
  assert.equal(detectRuntimeLanguage('hello.py'), 'python');
  assert.equal(detectRuntimeLanguage('Main.java'), 'java');
  assert.equal(detectRuntimeLanguage('setup.sh'), 'bash');
  assert.equal(detectRuntimeLanguage('launch.bat'), 'batch');
  assert.equal(detectRuntimeLanguage('app.desktop'), 'desktop');
  assert.equal(detectRuntimeLanguage('installer.exe'), 'binary');
});

test('executePythonOffline runs functions, loops, lists, and f-strings', () => {
  const res = executePythonOffline(`
def square(n):
    return n * n

total = 0
for i in range(1, 5):
    total += square(i)

print(f"Sum={total}")
`);
  assert.equal(res.ok, true);
  assert.equal(res.stdout, 'Sum=30');
});

test('executeJavaSubset runs public static void main and helper methods', () => {
  const res = executeJavaSubset(`
public class Hello {
  static int add(int a, int b) {
    return a + b;
  }
  public static void main(String[] args) {
    int result = add(14, 28);
    System.out.println("Java Output: " + result);
  }
}
`);
  assert.equal(res.ok, true);
  assert.equal(res.stdout, 'Java Output: 42');
});

test('executeBashScript expands variables and reads VFS files', async () => {
  const vfs = createMockVfs();
  const res = await executeBashScript(
    `
#!/bin/bash
NAME="Lurax"
echo "Hi $NAME"
cat readme.txt
`,
    vfs
  );
  assert.equal(res.ok, true);
  assert.ok(res.stdout.includes('Hi Lurax'));
  assert.ok(res.stdout.includes('hello from lurax'));
});

test('executeBatchScript handles Windows batch variables, echo, and ver', async () => {
  const vfs = createMockVfs();
  const res = await executeBatchScript(
    `
@echo off
set APP=LuraxRunner
echo Running %APP%
ver
`,
    vfs
  );
  assert.equal(res.ok, true);
  assert.ok(res.stdout.includes('Running LuraxRunner'));
  assert.ok(res.stdout.includes('Windows Batch Compatibility'));
});

test('parseDesktopEntry and inspectBinaryBytes parse Linux .desktop & PE MZ headers', () => {
  const entry = parseDesktopEntry(`[Desktop Entry]\nName=Python IDE\nExec=runner\nComment=Run Python\n`);
  assert.equal(entry.name, 'Python IDE');
  assert.equal(entry.exec, 'runner');

  const mz = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]).buffer;
  const info = inspectBinaryBytes('setup.exe', mz);
  assert.ok(info.includes('Windows PE/MZ Executable'));
});
