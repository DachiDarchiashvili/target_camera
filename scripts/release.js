#!/usr/bin/env node
/**
 * Bump the app version, commit it and create the matching git tag.
 *
 *   npm run release -- patch            1.0.0 -> 1.0.1
 *   npm run release -- minor            1.0.0 -> 1.1.0
 *   npm run release -- major            1.0.0 -> 2.0.0
 *   npm run release -- 1.4.0            explicit version
 *   npm run release -- patch --push     also push the commit and tag (this starts the Play Store release)
 *   npm run release -- patch --dry-run  show what would happen, change nothing
 */
const fs = require('fs');
const { execFileSync } = require('child_process');

const args = process.argv.slice(2);
const push = args.includes('--push');
const dryRun = args.includes('--dry-run');
const bump = args.find((a) => !a.startsWith('--'));

const fail = (msg) => { console.error(`error: ${msg}`); process.exit(1); };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

if (!bump) fail('usage: npm run release -- <patch|minor|major|x.y.z> [--push] [--dry-run]');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n');

const app = readJson('app.json');
const pkg = readJson('package.json');
const current = app.expo.version;
if (!/^\d+\.\d+\.\d+$/.test(current)) fail(`app.json version "${current}" is not MAJOR.MINOR.PATCH`);

let next;
if (/^\d+\.\d+\.\d+$/.test(bump)) {
  next = bump;
} else {
  const [maj, min, pat] = current.split('.').map(Number);
  if (bump === 'major') next = `${maj + 1}.0.0`;
  else if (bump === 'minor') next = `${maj}.${min + 1}.0`;
  else if (bump === 'patch') next = `${maj}.${min}.${pat + 1}`;
  else fail(`"${bump}" is not patch, minor, major or x.y.z`);
}

const tag = `v${next}`;
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
const dirty = git('status', '--porcelain', '--untracked-files=no');
const tagExists = git('tag', '--list', tag) !== '';

if (tagExists) fail(`tag ${tag} already exists`);
if (dirty) fail('tracked files have uncommitted changes; commit or stash them first');
if (branch !== 'main') fail(`releases are made from main (currently on ${branch})`);

console.log(`${current} -> ${next}  (tag ${tag}${push ? ', will push' : ''})`);
if (dryRun) { console.log('dry run: nothing changed'); process.exit(0); }

app.expo.version = next;
pkg.version = next;
writeJson('app.json', app);
writeJson('package.json', pkg);
const lock = readJson('package-lock.json');
lock.version = next;
lock.packages[''].version = next;
writeJson('package-lock.json', lock);

git('add', 'app.json', 'package.json', 'package-lock.json');
git('commit', '-m', `Release ${tag}`);
git('tag', '-a', tag, '-m', `Release ${tag}`);
console.log(`committed and tagged ${tag}`);

if (push) {
  git('push', 'origin', branch);
  git('push', 'origin', tag);
  console.log('pushed: the GitHub Action will now build and submit to Google Play');
} else {
  console.log(`not pushed. To release: git push origin ${branch} ${tag}`);
}
