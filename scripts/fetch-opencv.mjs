#!/usr/bin/env node
// Gets OpenCV.js 5.1.0 for the scan from the official release, checks it and keeps it under node_modules (D-55).
// Run: node scripts/fetch-opencv.mjs. The program `unzip` has to be there.
/* global fetch */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ADDRESS = 'https://github.com/opencv/opencv/releases/download/5.1.0/opencv-5.1.0-docs.zip';
const ZIP = '62ad86c8154efc3974bcca0afc92503f6402e23ffa30bf3d478253d914a2c49f';
const FILE = 'efa9e76529df8bf21fd8256be99ee11add2c4ca60a76d76585d58c9cb8ea1f64';
const folder = join('node_modules', '.cache', 'opencv-5.1.0');
const target = join(folder, 'opencv.js');
const zip = join(folder, 'docs.zip');

/** Stops when the bytes are not the ones that were reviewed. */
function check(bytes, wanted, name) {
  const found = createHash('sha256').update(bytes).digest('hex');
  if (found !== wanted) throw new Error(`${name} has the checksum ${found}, expected ${wanted}`);
  return bytes;
}

if (existsSync(target)) {
  check(readFileSync(target), FILE, target);
  console.log('OpenCV.js 5.1.0 is there.');
} else {
  mkdirSync(folder, { recursive: true });
  const answer = await fetch(ADDRESS);
  if (!answer.ok) throw new Error(`${ADDRESS} answered ${answer.status}`);
  writeFileSync(zip, check(Buffer.from(await answer.arrayBuffer()), ZIP, 'the release file'));
  const file = execFileSync('unzip', ['-p', zip, 'js/bin/opencv.js'], { maxBuffer: 64 * 1024 * 1024 });
  rmSync(zip);
  writeFileSync(target, check(file, FILE, 'opencv.js'));
  console.log('OpenCV.js 5.1.0 was fetched and checked.');
}
