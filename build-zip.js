const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const OUTPUT_ZIP = path.join(__dirname, "smartscaff-pro-cloudflare-pwa.zip");
const INCLUDE_FILES = [
  "ANTIGRAVITY_MASTER_GUIDE.md", "wrangler.jsonc", "package.json", "build-zip.js", ".env.example",
  "src/index.js", "public/index.html", "public/manifest.webmanifest", "public/sw.js", "public/icon.svg",
  "gas/Code.gs", "gas/appsscript.json"
];
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const localChunks = [], centralChunks = []; let offset = 0;
for (const relPath of INCLUDE_FILES) {
  const absPath = path.join(__dirname, relPath);
  if (!fs.existsSync(absPath)) continue;
  const raw = fs.readFileSync(absPath);
  const comp = zlib.deflateRawSync(raw, { level: 9 });
  const nameBuf = Buffer.from(relPath, "utf8");
  const crc = crc32(raw);
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
  lh.writeUInt16LE(0x21, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18);
  lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
  localChunks.push(lh, nameBuf, comp);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
  ch.writeUInt16LE(8, 10); ch.writeUInt16LE(0x21, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20);
  ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
  centralChunks.push(ch, nameBuf);
  offset += lh.length + nameBuf.length + comp.length;
}
const cd = Buffer.concat(centralChunks);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(centralChunks.length / 2, 8);
eocd.writeUInt16LE(centralChunks.length / 2, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
fs.writeFileSync(OUTPUT_ZIP, Buffer.concat([...localChunks, cd, eocd]));
console.log("Generated:", OUTPUT_ZIP);