const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../frontend/public/demo');
fs.mkdirSync(path.join(root, 'avatars'), { recursive: true }); fs.mkdirSync(path.join(root, 'stickers'), { recursive: true });
const names = ['mira', 'ren', 'aya', 'sora', 'lumen'];
const palettes = [['#c393fa', '#2b1359'], ['#64dcca', '#0c394b'], ['#efadcc', '#522956'], ['#98aaff', '#233373'], ['#e9c17c', '#4e2946']];
names.forEach((name, i) => fs.writeFileSync(path.join(root, 'avatars', name + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="a" x2="1" y2="1"><stop stop-color="${palettes[i][0]}"/><stop offset="1" stop-color="${palettes[i][1]}"/></linearGradient></defs><rect width="128" height="128" rx="64" fill="url(#a)"/><circle cx="95" cy="23" r="51" fill="#fff" opacity=".1"/><path d="M-20 115Q60 20 147 85" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="26"/><text x="64" y="84" text-anchor="middle" fill="#fff" font-family="Verdana" font-size="57">${name[0].toUpperCase()}</text></svg>`));
fs.writeFileSync(path.join(root, 'night-study.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640"><defs><linearGradient id="bg" x2=".8" y2="1"><stop stop-color="#080b23"/><stop offset="1" stop-color="#552775"/></linearGradient><radialGradient id="glow"><stop stop-color="#bc82f8" stop-opacity=".7"/><stop offset="1" stop-color="#bc82f8" stop-opacity="0"/></radialGradient></defs><rect width="960" height="640" fill="url(#bg)"/><circle cx="650" cy="180" r="250" fill="url(#glow)"/><circle cx="650" cy="180" r="62" fill="#e2d3fc"/><path d="M0 640V380l190-160 170 250 170-170 210 200 220-190v330" fill="#11132e"/><path d="M0 640V500l210-145 180 180 230-120 340 180v45" fill="#080b18"/><g fill="#bd8df8" opacity=".5"><rect x="190" y="350" width="3" height="170"/><rect x="213" y="390" width="2" height="120"/><rect x="720" y="370" width="2" height="230"/></g><text x="50" y="76" fill="#c6b8e2" font-size="18" font-family="Verdana" letter-spacing="7">NIGHT STUDY / KIRI DEMO</text></svg>`);
for (const pack of ['kirinet-pulse', 'studio-notes']) for (const [i, label] of ['spark', 'heart', 'hello', 'done'].entries()) {
  const shape = ['<path d="M128 20l23 77 77 31-77 23-23 85-23-85-77-23 77-31z"/>', '<path d="M128 210C-10 120 40 10 128 82c88-72 138 38 0 128"/>', '<text x="128" y="155" text-anchor="middle" font-size="60" font-family="Verdana" font-weight="bold">Hi!</text>', '<path d="M52 125l50 50 105-105" fill="none" stroke="#d5b1ff" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>'][i];
  fs.writeFileSync(path.join(root, 'stickers', pack + '-' + label + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><defs><radialGradient id="a"><stop stop-color="#773ac1" stop-opacity=".65"/><stop offset="1" stop-color="#773ac1" stop-opacity="0"/></radialGradient></defs><circle cx="128" cy="128" r="126" fill="url(#a)"/><g fill="${pack === 'kirinet-pulse' ? '#bc88fa' : '#87d8db'}">${shape}</g></svg>`);
}
function wave(name, seconds, frequencies) {
  const rate = 22050, samples = seconds * rate, data = Buffer.alloc(44 + samples * 2);
  data.write('RIFF'); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) {
    const t = i / rate, envelope = Math.min(1, t * 2, (seconds - t) * 2);
    const value = frequencies.reduce((sum, f, j) => sum + Math.sin(2 * Math.PI * f * t + .35 * Math.sin(t * (j + 1))) / (j + 2), 0);
    data.writeInt16LE(Math.round(value * .22 * envelope * (0.6 + .4 * Math.pow(Math.sin(t * Math.PI * 1.8), 2)) * 32767), 44 + i * 2);
  }
  fs.writeFileSync(path.join(root, name + '.wav'), data);
}
wave('glass-signals', 12, [146.83, 220, 293.66, 440]); wave('afterlight', 12, [130.81, 196, 261.63, 329.63]); wave('audio-note', 4, [220, 330]);
// The small synthetic motion fixture is already checked in with the demo assets.
if (!fs.existsSync(path.join(root, 'motion-sketch.mp4'))) throw new Error('Missing checked-in synthetic video fixture');
console.log('Fictional avatars, original synthetic tones, stickers and known synthetic video fixture prepared.');
