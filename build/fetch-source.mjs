import { execSync } from 'node:child_process';
import { rmSync, mkdirSync, cpSync, existsSync } from 'node:fs';

const REPO = 'https://github.com/ZuodaoTech/everyone-can-use-english.git';
const TMP = '.tmp-ecu';

rmSync(TMP, { recursive: true, force: true });
console.log('Cloning (sparse) …');
execSync(`git clone --depth 1 --filter=blob:none --sparse ${REPO} ${TMP}`, { stdio: 'inherit' });
execSync(`git -C ${TMP} sparse-checkout set book`, { stdio: 'inherit' });

if (!existsSync(`${TMP}/book`)) {
  throw new Error('未找到 book/ 目录，仓库结构可能已变更');
}

rmSync('book-src', { recursive: true, force: true });
mkdirSync('book-src', { recursive: true });
cpSync(`${TMP}/book`, 'book-src', { recursive: true });
rmSync(TMP, { recursive: true, force: true });
console.log('Fetched /book → book-src/');
