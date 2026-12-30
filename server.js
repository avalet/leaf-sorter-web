const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const selfsigned = require('selfsigned');
const QRCode = require('qrcode');

const HTTP_PORT = process.env.HTTP_PORT || 8080;
const HTTPS_PORT = process.env.HTTPS_PORT || 8443;
const PUBLIC_DIR = path.join(__dirname, 'docs');
const CERT_DIR = path.join(__dirname, '.certs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

function getLanIps() {
  const interfaces = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push({ name, address: iface.address });
      }
    }
  }
  return ips;
}

function getOrCreateCerts(lanIps) {
  fs.mkdirSync(CERT_DIR, { recursive: true });
  const keyPath = path.join(CERT_DIR, 'key.pem');
  const certPath = path.join(CERT_DIR, 'cert.pem');
  const metaPath = path.join(CERT_DIR, 'ips.json');

  const ipList = lanIps.map((i) => i.address).sort();
  if (fs.existsSync(keyPath) && fs.existsSync(certPath) && fs.existsSync(metaPath)) {
    try {
      const savedIps = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (JSON.stringify(savedIps) === JSON.stringify(ipList)) {
        return {
          key: fs.readFileSync(keyPath, 'utf8'),
          cert: fs.readFileSync(certPath, 'utf8')
        };
      }
    } catch (_) {
      // regenerate
    }
  }

  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 7, ip: '127.0.0.1' },
    ...ipList.map((ip) => ({ type: 7, ip }))
  ];

  const attrs = [{ name: 'commonName', value: ipList[0] || 'localhost' }];
  const pems = selfsigned.generate(attrs, {
    keySize: 2048,
    days: 365,
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: true },
      { name: 'subjectAltName', altNames }
    ]
  });

  fs.writeFileSync(keyPath, pems.private);
  fs.writeFileSync(certPath, pems.cert);
  fs.writeFileSync(metaPath, JSON.stringify(ipList));

  return { key: pems.private, cert: pems.cert };
}

async function handleRequest(req, res, primaryHttpsUrl, lanIps) {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/info') {
    try {
      const qrDataUrl = await QRCode.toDataURL(primaryHttpsUrl, {
        width: 280,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' }
      });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          httpsUrl: primaryHttpsUrl,
          localhostUrl: `https://localhost:${HTTPS_PORT}`,
          lanIps: lanIps.map((i) => ({
            name: i.name,
            url: `https://${i.address}:${HTTPS_PORT}`
          })),
          qrDataUrl
        })
      );
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  let filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (urlPath === '/connect') {
    filePath = path.join(PUBLIC_DIR, 'connect.html');
  }

  const normalizedPublic = path.resolve(PUBLIC_DIR);
  const normalizedTarget = path.resolve(filePath);
  if (!normalizedTarget.startsWith(normalizedPublic)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(normalizedTarget, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(normalizedTarget).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
}

function start() {
  const lanIps = getLanIps();
  const primaryIp =
    lanIps.find((i) => i.address.startsWith('192.168.'))?.address ||
    lanIps.find((i) => i.address.startsWith('10.'))?.address ||
    lanIps[0]?.address ||
    'localhost';
  const primaryHttpsUrl = `https://${primaryIp}:${HTTPS_PORT}`;
  const certs = getOrCreateCerts(lanIps);

  const httpsServer = https.createServer(certs, (req, res) =>
    handleRequest(req, res, primaryHttpsUrl, lanIps)
  );
  const httpServer = http.createServer((req, res) =>
    handleRequest(req, res, primaryHttpsUrl, lanIps)
  );

  httpsServer.listen(HTTPS_PORT, '0.0.0.0', () => {
    console.log('');
    console.log('====================================================');
    console.log('  LeafSort Vision — Mobile Web Recognizer Ready');
    console.log('====================================================');
    console.log(`  Phone URL (HTTPS):   ${primaryHttpsUrl}`);
    console.log(`  PC QR Connect Page:  http://localhost:${HTTP_PORT}/connect`);
    console.log(`  PC App (HTTPS):      https://localhost:${HTTPS_PORT}`);
    console.log('====================================================');
    console.log('');
  });

  httpServer.listen(HTTP_PORT, '0.0.0.0');
}

start();
