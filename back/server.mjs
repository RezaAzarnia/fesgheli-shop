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

// Isolated: nothing in the project starts this server (the storefront has its own development proxy).
// It has open CORS, no sign-in and a limit that is lost at every restart. The API replaces it in Phase 4.
if (process.env.NODE_ENV === 'production' || process.env.ALLOW_LEGACY_MAP_SERVER !== 'local-only') {
  console.error('The legacy map server is switched off. For a local test only: ALLOW_LEGACY_MAP_SERVER=local-only (never in production).');
  process.exit(1);
}

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;
const NESHAN_API_KEY = (process.env.NESHAN_SERVICE_API_KEY || '').trim();

// Simple in-memory rate limiting tracker (per IP, max 60 req/min)
const rateLimitMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxReq = 60;
  const record = rateLimitMap.get(ip) || { count: 0, resetTime: now + windowMs };

  if (now > record.resetTime) {
    record.count = 1;
    record.resetTime = now + windowMs;
    rateLimitMap.set(ip, record);
    return false;
  }

  record.count += 1;
  rateLimitMap.set(ip, record);
  return record.count > maxReq;
}

const server = http.createServer(async (req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Api-Key');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const clientIp = req.socket.remoteAddress || '127.0.0.1';
  if (isRateLimited(clientIp)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ERROR', message: 'Rate limit exceeded' }));
    return;
  }

  // "GET //" is not a valid URL. Without this check one request stopped the whole process.
  const reqUrl = URL.canParse(req.url, 'http://localhost') ? new URL(req.url, 'http://localhost') : null;
  if (!reqUrl) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ERROR', message: 'Bad request' }));
    return;
  }
  const pathname = reqUrl.pathname;

  if (pathname === '/health' || pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      service: 'fesgholi-backend',
      provider: 'neshan',
      hasApiKey: Boolean(NESHAN_API_KEY)
    }));
    return;
  }

  // 1. Neshan Reverse Geocoding Proxy (v5 API)
  if (pathname === '/api/neshan/geocode/reverse') {
    const lat = reqUrl.searchParams.get('lat');
    const lng = reqUrl.searchParams.get('lng');

    if (!lat || !lng) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Missing lat or lng query parameter' }));
      return;
    }

    if (!NESHAN_API_KEY) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'NESHAN_SERVICE_API_KEY not configured on server' }));
      return;
    }

    const targetUrl = `https://api.neshan.org/v5/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`;

    try {
      const neshanRes = await fetch(targetUrl, {
        headers: {
          'Api-Key': NESHAN_API_KEY,
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(8000)
      });

      const data = await neshanRes.json().catch(() => ({}));

      if (neshanRes.ok && data && (data.status === 'OK' || data.formatted_address)) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          status: 'OK',
          formatted_address: data.formatted_address || '',
          address: data.formatted_address || '',
          route_name: data.route_name || '',
          street: data.route_name || '',
          neighbourhood: data.neighbourhood || '',
          neighborhood: data.neighbourhood || '',
          city: data.city || '',
          state: data.state || '',
          province: data.state || '',
          municipality_zone: data.municipality_zone || '',
          in_traffic_zone: Boolean(data.in_traffic_zone),
          in_odd_even_zone: Boolean(data.in_odd_even_zone),
          county: data.county || '',
          district: data.district || '',
        }));
      } else {
        res.writeHead(neshanRes.status || 502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ERROR', upstream: data }));
      }
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'Upstream gateway error: ' + err.message }));
    }
    return;
  }

  // 2. Neshan Search API Proxy (v3 Search API)
  if (pathname === '/api/neshan/geocode/search' || pathname === '/api/neshan/geocode/forward') {
    const term = reqUrl.searchParams.get('term') || reqUrl.searchParams.get('q') || '';
    const lat = parseFloat(reqUrl.searchParams.get('lat') || '35.6892');
    const lng = parseFloat(reqUrl.searchParams.get('lng') || '51.389');

    if (!term.trim()) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'OK', items: [] }));
      return;
    }

    if (!NESHAN_API_KEY) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ERROR', message: 'NESHAN_SERVICE_API_KEY not configured on server' }));
      return;
    }

    const queryObj = {
      term: term.trim(),
      center: {
        latitude: lat,
        longitude: lng
      }
    };
    const encodedQuery = encodeURIComponent(JSON.stringify(queryObj));
    const targetUrl = `https://api.neshan.org/v3/search?q=${encodedQuery}`;

    try {
      const neshanRes = await fetch(targetUrl, {
        headers: {
          'Api-Key': NESHAN_API_KEY,
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(8000)
      });

      const data = await neshanRes.json().catch(() => ({}));

      if (neshanRes.ok && data && Array.isArray(data.items)) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          status: 'OK',
          count: data.count || data.items.length,
          items: data.items
        }));
      } else {
        res.writeHead(neshanRes.status || 502, { 'Content-Type': 'application/json' });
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

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Fesgholi Backend] Neshan Maps proxy server running on port ${PORT}`);
});
