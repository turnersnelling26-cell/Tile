// A film straight from the phone: the small server that is open for one film (server/phone.ts), its code, and the whole way in the real app.
// Everything here listens on this PC only. That a real phone gets in over real Wi-Fi, and past the Windows firewall, no test can show.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright-core';
import { Client } from '../server/client.ts';
import { PHONE_SPANISH } from '../server/phoneSpanish.ts';
import { homeAddresses, isPrivate, Phone, sameNetwork, type Address, type PhoneState } from '../server/phone.ts';
import { Scans } from '../server/scans.ts';
import { startServer } from '../server/server.ts';
import { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';
import { qr } from '../src/core/qr.ts';
import { dist, ending, jobs } from './home.ts';

const root = fileURLToPath(new URL('../../', import.meta.url)), python = join(root, '.venv', ...process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']);
const HERE: Address[] = [{ address: '127.0.0.1', name: 'Wi-Fi', netmask: '255.0.0.0' }, { address: '127.0.0.2', name: 'Cable', netmask: '255.0.0.0' }], addresses = () => HERE;
// In place of the scan: finds the same shower of 1500 x 900 x 2100 mm in every film, taken for a tenth too large.
const fake = join(mkdtempSync(join(tmpdir(), 'tile-phone-')), 'scan.mjs'), k = 1.1, corners = Object.fromEntries(['back', 'front'].flatMap(a => ['left', 'right'].flatMap(b => ['floor', 'ceiling'].map(c => [`${a} ${b} ${c}`, [b === 'right' ? 1500 * k : 0, a === 'front' ? -900 * k : 0, c === 'ceiling' ? 2100 * k : 0]]))));
writeFileSync(fake, `import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[process.argv.indexOf('--out') + 1], ${JSON.stringify(JSON.stringify({ mm: 1, sizedBy: 'guess', about: 0.2, aboutOnceSized: 0.03, warnings: [], corners, walls: ['back', 'left', 'right', 'floor'], sizes: { width: { mm: 1500 * k, between: 'walls' }, depth: { mm: 900 * k, between: 'walls' }, height: { mm: 2100 * k, between: 'walls' } }, tile: { across: 155 * k, up: 79 * k, apart: 0 } }))});`);
const scanner = [process.execPath, fake], until = async (what: () => boolean) => { for (let i = 0; !what(); i++) { assert.ok(i < 200, 'waited too long'); await new Promise(done => setTimeout(done, 25)); } };
const door = (more: { addresses?: () => Address[]; minutes?: number } = {}) => { const folder = mkdtempSync(join(tmpdir(), 'tile-phone-')), scans = new Scans(folder, () => {}, scanner); ending.push(async () => scans.close()); const phone = new Phone(scans, () => {}, { addresses, ...more }); ending.push(async () => void phone.close()); return { folder, scans, phone }; };
/** A question with headers a browser would not let a page set. */
const raw = (url: string, headers: Record<string, string>, localAddress = '127.0.0.1') => new Promise<number>((done, fail) => { const u = new URL(url); request({ host: u.hostname, port: u.port, path: u.pathname, headers, localAddress, agent: false }, r => { r.resume(); done(r.statusCode!); }).on('error', fail).end(); });
const gone = (url: string) => assert.rejects(fetch(url), 'nobody answers any more');

test('the code is read by another program, whatever the address', () => {
  const texts = ['http://10.0.0.2:49152/abcd-efgh', 'http://192.168.100.100:65535/k7mq-2xhd', 'http://172.16.4.20:51234/zzzz-2222', 'A', 'long '.repeat(20)];
  const read = execFileSync(python, ['-c', 'import sys,json,cv2,numpy as np\nfor m in json.load(sys.stdin): print(json.dumps(cv2.QRCodeDetector().detectAndDecode(np.kron(np.pad(1-np.array(m,np.uint8),4,constant_values=1)*255,np.ones((8,8),np.uint8)).astype(np.uint8))[0]))'], { input: JSON.stringify(texts.map(t => qr(t).map(r => r.map(Number)))), encoding: 'utf8' });
  assert.deepEqual(read.trim().split(/\r?\n/).map(l => JSON.parse(l)), texts); assert.throws(() => qr('x'.repeat(107)), /Too long/);
});

test('only addresses in a home network are used, and only devices in it are answered', () => {
  const v4 = (address: string, netmask = '255.255.255.0', internal = false) => ({ address, netmask, internal, family: 'IPv4' as const, mac: '', cidr: null });
  assert.deepEqual(homeAddresses({ 'vEthernet (WSL)': [v4('172.20.1.1')], Loopback: [v4('127.0.0.1', '255.0.0.0', true)], Modem: [v4('81.2.69.160')], 'Wi-Fi': [v4('192.168.1.20')] }).map(a => a.address), ['192.168.1.20', '172.20.1.1']);
  assert.deepEqual(['10.1.2.3', '172.15.0.1', '172.31.0.1', '192.168.0.9', '8.8.8.8', '169.254.3.4'].map(isPrivate), [true, false, true, true, false, false]);
  assert.ok(sameNetwork('192.168.1.7', '192.168.1.200', '255.255.255.0')); assert.ok(!sameNetwork('192.168.2.7', '192.168.1.200', '255.255.255.0')); assert.ok(!sameNetwork('fe80::1', '192.168.1.200', '255.255.255.0'));
});

test('a film comes in with its code, and then the door is shut', async () => {
  const { folder, scans, phone } = door(), { url } = await phone.open('in'); assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[a-z2-9]{4}-[a-z2-9]{4}$/);
  const page = await fetch(url), text = await page.text(); assert.match(text, /Walk slowly sideways/); assert.match(page.headers.get('content-security-policy')!, /default-src 'none'/); assert.ok(phone.state().seen);
  assert.equal((await (await fetch(`${url}/size?width=${encodeURIComponent('5\' 0 1/2"')}`)).json()).words, '60 1/2 in'); assert.equal((await fetch(`${url}/size?width=soap`)).status, 422);
  // What cannot be used leaves it open for another try.
  assert.equal((await fetch(`${url}/film?name=plan.pdf`, { method: 'POST', body: 'x' })).status, 415); assert.equal((await fetch(`${url}/film?name=a.mp4&width=1`, { method: 'POST', body: 'x' })).status, 422); assert.ok(phone.state().open); assert.equal(phone.state().coming, null);
  const film = Buffer.alloc(3_000_000, 7), sent = await fetch(`${url}/film?name=${encodeURIComponent('..\\..\\Bad: bath')}&width=60.5`, { method: 'POST', body: film, headers: { 'Content-Type': 'video/quicktime' } }); assert.equal(sent.status, 201);
  await until(() => !phone.state().open); const s = scans.get(phone.state().got!); assert.equal(s.name, '....Bad bath.mov'); assert.equal(s.width, 1536.7); assert.deepEqual(readFileSync(join(folder, '_scans', s.id, 'film.mov')), film); await gone(url);
  await until(() => scans.get(s.id).state === 'done');
});

test('nothing else is given out, and guessing codes shuts it', async () => {
  const { phone } = door(), { url } = await phone.open('mm'), base = new URL(url).origin, host = new URL(url).host;
  for (const path of ['', '/', '/api/hello', '/api/jobs', '/api/scans', '/index.html', '/favicon.ico', '/../package.json', `${new URL(url).pathname}/jobs`, `${new URL(url).pathname}/film/x`]) assert.equal((await fetch(base + path)).status, 404, path);
  assert.equal(await raw(url, { Host: 'evil.example' }), 403, 'another name that points here'); assert.equal(await raw(url, { Host: host, Origin: 'http://evil.example' }), 403, 'a page of another site'); assert.equal(await raw(url, { Host: host }), 200);
  for (let i = 0; i < 19; i++) await fetch(`${base}/aaaa-${1000 + i}`); assert.ok(phone.state().open); await fetch(`${base}/aaaa-aaaa`).catch(() => {}); assert.equal(phone.state().open, false); assert.match(phone.state().problem, /many wrong codes/); await gone(url);
  // A new one has a new code and a new place.
  const again = await phone.open('mm'); assert.notEqual(new URL(again.url).pathname, new URL(url).pathname); assert.equal(again.problem, '');
  const other = await phone.open('mm', '127.0.0.2'); assert.equal(other.address, '127.0.0.2'); assert.deepEqual(other.others, [{ address: '127.0.0.1', name: 'Wi-Fi' }]); await gone(again.url); phone.close(); await gone(other.url);
  await assert.rejects(door({ addresses: () => [] }).phone.open('in'), /not in a home network/);
  const far = door({ addresses: () => [{ address: '127.0.0.1', name: 'x', netmask: '255.255.255.255' }] }).phone; const { url: near } = await far.open('in'), name = { Host: new URL(near).host }; assert.equal(await raw(near, name), 200); await assert.rejects(raw(near, name, '127.0.0.9'), 'a device of another network'); far.close();
  const short = door({ minutes: 0.005 }).phone, was = await short.open('in'); await until(() => !short.state().open); assert.match(short.state().problem, /no video came/); await gone(was.url);
});

test('a phone that goes away half way leaves nothing behind, and may send again', async () => {
  const { folder, scans, phone } = door(), { url } = await phone.open('in'), u = new URL(url), s = connect(Number(u.port), u.hostname); s.on('error', () => {});
  s.write(`POST ${u.pathname}/film?name=bath.mp4 HTTP/1.1\r\nHost: ${u.host}\r\nContent-Length: 1000000\r\n\r\n`); s.write(Buffer.alloc(200_000)); await until(() => phone.state().coming !== null);
  assert.deepEqual(scans.list(), [], 'half a film is not put in the line'); assert.equal((await fetch(`${url}/film?name=two.mp4`, { method: 'POST', body: 'x' })).status, 409);
  s.destroy(); await until(() => phone.state().coming === null); assert.ok(phone.state().open); await until(() => readdirSync(join(folder, '_scans')).length === 0);
  assert.equal((await fetch(`${url}/film?name=bath.mp4`, { method: 'POST', body: 'whole' })).status, 201); assert.equal(scans.list().length, 1);
});

test('from the code on the screen to a shower with the size that was taped', async () => {
  const server = await startServer({ port: 0, jobs, dist, version: 't', scanner, phone: { addresses } }), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => server.close(), () => browser.close());
  const shot = (p: typeof page, name: string) => process.env.SCREENSHOTS ? p.screenshot({ path: join(process.env.SCREENSHOTS, `${name}.png`) }) : null, mcp = new Client(server.url, 'mcp:t'), state = () => mcp.phone(), eyes = new Eyes(server.url), tool = makeTools({ client: mcp, eyes, open: () => {} }).find(t => t.name === 'scan_space')!, scanSpace = (a: object) => tool.run(tool.input.parse(a)); ending.push(() => eyes.close());
  assert.match((await scanSpace({})).text, /Send it from your phone/);
  assert.equal((await fetch(`${server.url}api/phone`, { method: 'PUT', headers: { 'X-Tile-By': 'mcp:t' }, body: '{"open":true}' })).status, 403, 'a program cannot open it');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }); page.on('pageerror', e => { throw e; }); page.on('dialog', d => d.accept());
  await page.goto(server.url); await page.getByRole('button', { name: /Scan a room/ }).click(); await shot(page, 'phone-before');
  await page.getByRole('button', { name: 'Send it from your phone' }).click(); await page.getByRole('img', { name: /Code with the address/ }).waitFor();
  const { url }: PhoneState = await state(); await page.getByText(url.replace('http://', '')).waitFor(); await shot(page, 'phone-code');
  // Leaving the screen shuts it.
  await page.getByRole('button', { name: 'Start page' }).click(); await page.getByRole('button', { name: /Scan a room/ }).waitFor(); for (let i = 0; (await state()).open; i++) assert.ok(i < 100); await gone(url);
  await page.getByRole('button', { name: /Scan a room/ }).click(); await page.getByRole('button', { name: 'Send it from your phone' }).click(); await page.getByText('The page does not open on the phone').click(); await page.getByRole('button', { name: 'Use 127.0.0.2' }).waitFor();
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.setViewportSize({ width: 1024, height: 700 }); await shot(page, 'phone-code-dark'); await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  const phone = await (await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'en-US' } as object)).newPage(); phone.on('pageerror', e => { throw e; });
  assert.match((await scanSpace({})).text, /waiting for a video from the user's phone/);
  await phone.goto((await state()).url); await page.getByText('Your phone is connected').waitFor(); if (process.env.SCREENSHOTS) await phone.screenshot({ path: join(process.env.SCREENSHOTS, 'phone-page.png'), fullPage: true });
  await phone.getByLabel(/^Width/).fill('soap'); await phone.getByText('That is not a width').waitFor(); await phone.getByLabel(/^Width/).fill(`4' 11 1/16"`); await phone.getByText('Read as 59 1/16 in').waitFor();
  await phone.getByLabel('Choose the video').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('no') }); await phone.getByRole('alert').getByText('is not a video').waitFor();
  await phone.getByLabel('Choose the video').setInputFiles({ name: 'IMG_0042.MOV', mimeType: 'video/quicktime', buffer: Buffer.alloc(5_000_000, 1) }); await phone.getByText('The PC has it.').waitFor(); if (process.env.SCREENSHOTS) await phone.screenshot({ path: join(process.env.SCREENSHOTS, 'phone-sent.png') });
  // The PC goes on by itself, with the width that came along.
  await page.getByRole('heading', { name: 'How large is it?' }).waitFor(); await page.getByText('was measured by tape and came with the video').waitFor(); assert.match(await page.getByLabel('Width', { exact: true }).inputValue(), /^59 1\/16( in)?$/); await shot(page, 'phone-found');
  assert.ok(await page.getByRole('button', { name: /^Start the job/ }).isEnabled()); assert.equal((await state()).open, false);
  const [s] = await mcp.scans(); assert.equal(s.name, 'IMG_0042.MOV'); assert.ok(Math.abs(s.width! - 59.0625 * 25.4) < 1e-6);
  const said = (await scanSpace({ scan: s.id })).text; assert.match(said, /59 1\/16 in wide/); assert.match(said, /measured by tape and came with the video/); await assert.rejects(scanSpace({ scan: s.id, box: { width: '5 ft' } }), /came with the video/);
});

test('the page speaks Spanish on a Spanish phone, all of it, and English at a press', async () => {
  const { phone } = door(), { url } = await phone.open('in'), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })); ending.push(() => browser.close());
  const page = await (await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'es-MX' } as object)).newPage(); page.on('pageerror', e => { throw e; });
  const words = () => page.evaluate(() => { const out: string[] = [document.title], walk = document.createTreeWalker(document.querySelector('main')!, 4); while (walk.nextNode()) { const t = walk.currentNode.nodeValue!.trim(); if (t) out.push(t); } for (const e of document.querySelectorAll('[aria-label]')) out.push(e.getAttribute('aria-label')!); return out; });
  await page.goto(url); await page.getByRole('heading', { name: 'Grabe la ducha, la tina o el cuarto' }).waitFor(); assert.equal(await page.getAttribute('html', 'lang'), 'es'); if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, 'phone-spanish.png'), fullPage: true });
  await page.getByLabel(/^Ancho/).fill('jabón'); await page.getByText('Eso no es un ancho entre dos paredes').waitFor(); await page.getByLabel(/^Ancho/).fill(`4' 11 1/16"`); await page.getByText('Se entendió: 59 1/16 pulg').waitFor();
  await page.getByLabel('Elegir el video').setInputFiles({ name: 'notas.txt', mimeType: 'text/plain', buffer: Buffer.from('no') }); await page.getByRole('alert').getByText('“notas.txt” no es un video').waitFor();
  const spanish = await words(); await page.getByRole('button', { name: 'English' }).click(); await page.getByRole('heading', { name: 'Film the shower, tub or room' }).waitFor(); await page.getByText('Read as 59 1/16 in').waitFor(); await page.getByRole('alert').getByText('is not a video').waitFor();
  const english = await words(); assert.equal(spanish.length, english.length); assert.ok(spanish.length > 25); assert.deepEqual(english.filter((w, i) => w === spanish[i]), [], 'the same in both languages');
  await page.getByRole('button', { name: 'Español' }).click(); await page.getByLabel('Elegir el video').setInputFiles({ name: 'a.mov', mimeType: 'video/quicktime', buffer: Buffer.alloc(5000, 1) }); await page.getByText('La computadora ya lo tiene.').waitFor();
  // In millimetres too, and what the PC may answer besides.
  const metric = await phone.open('mm'); await page.goto(metric.url); await page.getByLabel('Ancho en mm').fill('1525'); await page.getByText('Se entendió: 1525 mm').waitFor();
  const book = Object.keys(PHONE_SPANISH), source = ['phone', 'scans'].map(f => readFileSync(new URL(`../server/${f}.ts`, import.meta.url), 'utf8')).join('');
  for (const w of ['A video is on its way already.', 'The video did not arrive whole. Send it again.', 'That video is too large.', 'The file is empty.', 'Not here.']) { assert.ok(book.includes(w), w); assert.ok(source.includes(w), `the PC no longer says “${w}”`); }
});
