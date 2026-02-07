// server.cjs
const express = require('express');
const path = require('path');
const compression = require('compression');
const helmet = require('helmet');
const fs = require('fs');

const app = express();                   // 1) cria o app ANTES de usar
app.set('trust proxy', true);            // 2) agora pode configurar
const PORT = process.env.PORT || 3001;

// Log simples
app.use((req, _res, next) => {
  const ts = new Date().toISOString();
  console.log(`${ts} - ${req.method} ${req.url} - ${req.ip}`);
  next();
});

// Helmet com CSP (libera Supabase e WS)
const isProd = process.env.NODE_ENV === 'production';
const SUPABASE_WILDCARD = '*.supabase.co';
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https:"],
      scriptSrc: isProd ? ["'self'"] : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      imgSrc: isProd ? ["'self'", "data:", "https:"] : ["'self'", "data:", "https:", "http:"],
      connectSrc: isProd
        ? ["'self'", "https:", "wss:", `https://${SUPABASE_WILDCARD}`, `wss://${SUPABASE_WILDCARD}`]
        : ["'self'", "https:", "http:", "ws:", "wss:"],
      fontSrc: ["'self'", "https:", "data:"],
      objectSrc: ["'none'"],
      mediaSrc: isProd ? ["'self'", "https:"] : ["'self'", "https:", "http:"],
      frameSrc: ["'self'"],
    },
  },
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// Compressão
app.use(compression());

// Health e teste
app.get('/health', (_req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.version
  });
});
app.get('/api/test', (_req, res) => {
  res.json({ message: 'Fideliza.AI API is working!', timestamp: new Date().toISOString() });
});

// Paths do build
const distPath = path.join(__dirname, 'dist');
const indexPath = path.join(distPath, 'index.html');

if (!fs.existsSync(indexPath)) {
  console.error('❌ dist/index.html não encontrado. Rode: npm run build');
  process.exit(1);
}
console.log('✅ Static files found in dist directory');

// Arquivos estáticos + cache forte pra JS/CSS
app.use(express.static(distPath, {
  maxAge: '1d',
  etag: true,
  lastModified: true,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    } else if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));

// SPA fallback
app.get('*', (req, res) => {
  console.log(`Serving index.html for route: ${req.url}`);
  res.sendFile(indexPath, (err) => {
    if (err) {
      console.error('Error serving index.html:', err);
      res.status(500).send('Internal Server Error');
    }
  });
});

// Handler de erro
app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message,
    timestamp: new Date().toISOString()
  });
});

// Start
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log('🚀 Fideliza.AI Server started successfully!');
  console.log(`📍 Server running on: http://0.0.0.0:${PORT}`);
  console.log(`🌐 Local access: http://127.0.0.1:${PORT}`);
  console.log(`📁 Serving static files from: ${distPath}`);
  console.log(`🔗 Health check: http://127.0.0.1:${PORT}/health`);
  console.log(`🧪 API test: http://127.0.0.1:${PORT}/api/test`);
  console.log('⚡ Ready for production!');
});

// Erros do servidor
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use!`);
    console.log(`💡 Try running: sudo fuser -k ${PORT}/tcp`);
  } else {
    console.error('❌ Server error:', err);
  }
  process.exit(1);
});

// Encerramento gracioso
const shutdown = () => {
  console.log('Received shutdown signal, closing server gracefully...');
  server.close(() => {
    console.log('✅ Server closed successfully');
    process.exit(0);
  });
  setTimeout(() => {
    console.log('❌ Forcing server shutdown');
    process.exit(1);
  }, 10000);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = app;
