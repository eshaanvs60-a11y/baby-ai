// Digital Baby server for phones and tablets.
// Phones only allow the camera on https:// pages, so this serves the app folder over https
// on your home Wi-Fi (port 8443), using a self-made certificate created the first time it runs.
// Only devices on the same Wi-Fi can reach it. Close the window to stop.
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const PORT = 8443;
const dir = __dirname;
const root = path.join(dir, 'app');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json',
                '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };
const pfxFile = path.join(dir, 'baby-cert.pfx');
const PASS = 'digital-baby';

// 1. one-time certificate (Windows built-in tool; the copy in the Windows store is removed again)
if (!fs.existsSync(pfxFile)) {
  console.log('Creating a security certificate for phones (one time only)...');
  const ps = `
    $c = New-SelfSignedCertificate -DnsName 'digital-baby.local','localhost' -CertStoreLocation Cert:\\CurrentUser\\My ` +
    `-NotAfter (Get-Date).AddYears(5) -KeyExportPolicy Exportable -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm sha256;
    $p = ConvertTo-SecureString -String '${PASS}' -Force -AsPlainText;
    try { Export-PfxCertificate -Cert $c -FilePath '${pfxFile.replace(/'/g, "''")}' -Password $p -CryptoAlgorithmOption AES256_SHA256 | Out-Null }
    catch { Export-PfxCertificate -Cert $c -FilePath '${pfxFile.replace(/'/g, "''")}' -Password $p | Out-Null }
    Remove-Item ('Cert:\\CurrentUser\\My\\' + $c.Thumbprint)`;
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { stdio: 'inherit' });
}

// 2. serve the page
function handler(req, res) {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (url === '/') url = '/index.html';
  const full = path.resolve(root, '.' + url);
  if (!full.startsWith(root + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(fs.readFileSync(full));
}

// 3. find this PC's Wi-Fi / network addresses
function addresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push({ name, ip: a.address });
    }
  }
  // real Wi-Fi / Ethernet first, virtual adapters last
  return out.sort((a, b) => (/vethernet|virtual|vmware|vbox|hyper-v/i.test(a.name) ? 1 : 0) - (/vethernet|virtual|vmware|vbox|hyper-v/i.test(b.name) ? 1 : 0));
}

const server = https.createServer({ pfx: fs.readFileSync(pfxFile), passphrase: PASS }, handler);
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.log(`\nPort ${PORT} is already in use. The phone server is probably already running in another window.`);
  else console.log('\nCould not start: ' + e.message);
  process.exitCode = 1;
});
server.listen(PORT, '0.0.0.0', () => {
  const list = addresses();
  console.log('\n  Digital Baby is ready for phones and tablets!\n');
  console.log('  1. Connect your phone / iPad to the SAME Wi-Fi as this computer.');
  console.log('  2. On the phone, open Safari (iPhone/iPad) or Chrome (Android) and type:\n');
  if (!list.length) console.log('     (no network found: is this PC connected to Wi-Fi?)');
  for (const a of list) console.log(`        https://${a.ip}:${PORT}        (${a.name})`);
  console.log('\n  3. You will see a "not private" warning, because the certificate was made by this PC');
  console.log('     and not by a company. It is safe here:');
  console.log('       iPhone/iPad: tap "Show Details" -> "visit this website" -> "Visit Website"');
  console.log('       Android:     tap "Advanced" -> "Proceed"');
  console.log('  4. Tap "Wake the baby up" and allow Camera and Microphone.\n');
  console.log('  If Windows asks about the firewall, click "Allow" so the phone can connect.');
  console.log('  Keep this window open while you play. Close it to stop.\n');
});
