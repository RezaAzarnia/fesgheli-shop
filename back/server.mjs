import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load environment variables from .env.local or .env
function loadEnv() {
  const envFiles = [
    path.join(__dirname, '.env.local'),
    path.join(__dirname, '.env')
  ];
  for (const f of envFiles) {
    if (fs.existsSync(f)) {
      const content = fs.readFileSync(f, 'utf8');
      content.split(/\r?\n/).forEach(line => {
        const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m && !process.env[m[1]]) {
          process.env[m[1]] = m[2];
        }
      });
    }
  }
}
loadEnv();

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;
const API_TOKEN = (process.env.PMI_API_TOKEN || '').trim();

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/health' || pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'fesgholi-backend', hasApiToken: Boolean(API_TOKEN) }));
    return;
  }

  // 1. Reverse Geocoding Proxy
  if (pathname === '/api/parsimap/geocode/reverse') {
    const lat = reqUrl.searchParams.get('lat');
    const lng = reqUrl.searchParams.get('lng');

    if (!lat || !lng) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Missing lat or lng query parameter' }));
      return;
    }

    if (!API_TOKEN) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Server PMI_API_TOKEN not configured' }));
      return;
    }

    const targetUrl = `https://api.parsimap.ir/geocode/reverse?key=${encodeURIComponent(API_TOKEN)}&location=${encodeURIComponent(lng)},${encodeURIComponent(lat)}&local_address=true&approx_address=true&subdivision=true&plate=true`;

    try {
      const pmiRes = await fetch(targetUrl);
      const data = await pmiRes.json();

      if (pmiRes.ok && data && data.status === 'OK') {
        const result = {
          status: 'OK',
          address: data.address || '',
          localAddress: data.local_address || data.approximate_address || '',
          province: data.subdivisions?.ostan?.title || data.subdivision_prefix || '',
          city: data.subdivisions?.shahr?.title || data.subdivisions?.shahrestan?.title || data.subdivision_prefix || '',
          district: data.district || '',
          plate: data.plate || '',
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } else {
        res.writeHead(pmiRes.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ERROR', upstream: data }));
      }
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Upstream gateway error: ' + err.message }));
    }
    return;
  }

  // 2. Forward Geocoding / Search Proxy
  if (pathname === '/api/parsimap/geocode/forward') {
    const query = reqUrl.searchParams.get('q') || reqUrl.searchParams.get('query') || '';

    if (!query.trim()) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'OK', results: [] }));
      return;
    }

    if (!API_TOKEN) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Server PMI_API_TOKEN not configured' }));
      return;
    }

    const targetUrl = `https://api.parsimap.ir/geocode/forward?key=${encodeURIComponent(API_TOKEN)}&search_text=${encodeURIComponent(query.trim())}`;

    try {
      const pmiRes = await fetch(targetUrl);
      const data = await pmiRes.json();

      if (pmiRes.ok && data && Array.isArray(data.results)) {
        const results = data.results.map(item => ({
          title: item.geo_location?.title || item.title || '',
          description: item.description || '',
          category: item.geo_location?.category || '',
          lat: item.geo_location?.center?.lat ?? item.lat,
          lng: item.geo_location?.center?.lng ?? item.lng,
        })).filter(r => r.lat && r.lng);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'OK', results }));
      } else {
        res.writeHead(pmiRes.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ERROR', upstream: data }));
      }
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Upstream gateway error: ' + err.message }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ status: 'NOT_FOUND' }));
});

server.listen(PORT, () => {
  console.log(`[Fesgholi Backend] Parsimap proxy running on port ${PORT}`);
});
