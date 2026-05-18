import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import adminRoutes from './routes/admin';
import portalRoutes from './routes/portal';

dotenv.config();

const app = express();
const frontendDistPath = path.resolve(process.cwd(), '../frontend/dist');

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', portalRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ message: 'Backend университетского портала работает.' });
});

if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));

  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.json({ message: 'Backend университетского портала работает.' });
  });
}

const PORT = Number(process.env.PORT || 5000);
app.listen(PORT, () => {
  console.log(`Backend запущен на http://localhost:${PORT}`);
});
