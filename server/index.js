import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3001);
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname) || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 300 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^(image|video)\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('仅支持图片或视频文件'));
  },
});

const app = express();
app.use(express.json({ limit: '8mb' }));

// ---------- 项目存储（发布到后台的作品） ----------
const dataDir = path.join(__dirname, 'data');
const projectsFile = path.join(dataDir, 'projects.json');
fs.mkdirSync(dataDir, { recursive: true });

function loadProjectStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(projectsFile, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const projectStore = loadProjectStore();

function persistProjectStore() {
  const tmp = `${projectsFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(projectStore, null, 2));
  fs.renameSync(tmp, projectsFile);
}

// ---------- 评论存储 ----------
const commentsFile = path.join(dataDir, 'comments.json');

function loadCommentStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(commentsFile, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const commentStore = loadCommentStore();

function persistCommentStore() {
  const tmp = `${commentsFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(commentStore, null, 2));
  fs.renameSync(tmp, commentsFile);
}

function isValidId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

app.get('/api/projects', (_req, res) => {
  const list = Object.values(projectStore)
    .map((project) => ({
      id: project.id,
      title: project.title,
      author: project.author || '匿名',
      description: project.description || '',
      cover: project.cover || '',
      likes: project.likes || 0,
      commentCount: Array.isArray(commentStore[project.id]) ? commentStore[project.id].length : 0,
      updatedAt: project.updatedAt,
      createdAt: project.createdAt,
      nodeCount: Array.isArray(project.nodes) ? project.nodes.length : 0,
    }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  res.json(list);
});

app.post('/api/projects/:id/like', (req, res) => {
  const project = projectStore[req.params.id];
  if (!project) {
    res.status(404).json({ error: '项目不存在或尚未发布' });
    return;
  }
  project.likes = (project.likes || 0) + 1;
  persistProjectStore();
  res.json({ likes: project.likes });
});

// ---------- 评论接口 ----------
app.get('/api/projects/:id/comments', (req, res) => {
  if (!projectStore[req.params.id]) {
    res.status(404).json({ error: '项目不存在或尚未发布' });
    return;
  }
  res.json(commentStore[req.params.id] || []);
});

app.post('/api/projects/:id/comments', (req, res) => {
  const { id } = req.params;
  if (!projectStore[id]) {
    res.status(404).json({ error: '项目不存在或尚未发布' });
    return;
  }
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    res.status(400).json({ error: '评论内容不能为空' });
    return;
  }
  if (text.length > 200) {
    res.status(400).json({ error: '评论最多 200 字' });
    return;
  }
  const comment = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text,
    at: Date.now(),
  };
  const list = Array.isArray(commentStore[id]) ? commentStore[id] : [];
  list.unshift(comment);
  commentStore[id] = list.slice(0, 300);
  persistCommentStore();
  res.json({ comment, count: commentStore[id].length });
});

app.get('/api/projects/:id', (req, res) => {
  const project = projectStore[req.params.id];
  if (!project) {
    res.status(404).json({ error: '项目不存在或尚未发布' });
    return;
  }
  res.json(project);
});

app.put('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    res.status(400).json({ error: '项目 ID 不合法' });
    return;
  }
  const body = req.body;
  if (!body || typeof body !== 'object' || !Array.isArray(body.nodes)) {
    res.status(400).json({ error: '项目数据不完整' });
    return;
  }
  if (body.nodes.length > 5000) {
    res.status(400).json({ error: '节点数量超出限制' });
    return;
  }
  const project = { ...body, id, updatedAt: new Date().toISOString() };
  if (!project.author) project.author = '匿名';
  const existing = projectStore[id];
  project.likes = existing?.likes ?? project.likes ?? 0;
  project.createdAt = existing?.createdAt ?? project.createdAt ?? project.updatedAt;
  projectStore[id] = project;
  persistProjectStore();
  res.json({ id, url: `/play.html?id=${encodeURIComponent(id)}`, updatedAt: project.updatedAt });
});

app.delete('/api/projects/:id', (req, res) => {
  const { id } = req.params;
  if (!projectStore[id]) {
    res.status(404).json({ error: '项目不存在' });
    return;
  }
  delete projectStore[id];
  persistProjectStore();
  delete commentStore[id];
  persistCommentStore();
  res.json({ ok: true });
});

app.post('/api/media', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.message });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: '没有收到文件' });
      return;
    }
    res.json({
      id: req.file.filename,
      name: req.file.originalname,
      kind: req.file.mimetype.startsWith('video/') ? 'video' : 'image',
      size: req.file.size,
      url: `/uploads/${req.file.filename}`,
    });
  });
});

app.get('/api/media', (_req, res) => {
  const files = fs
    .readdirSync(uploadDir)
    .map((filename) => {
      const stat = fs.statSync(path.join(uploadDir, filename));
      return { filename, size: stat.size, mtime: stat.mtimeMs, url: `/uploads/${filename}` };
    })
    .sort((a, b) => b.mtime - a.mtime);
  res.json(files);
});

app.delete('/api/media/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const target = path.join(uploadDir, filename);
  if (!fs.existsSync(target)) {
    res.status(404).json({ error: '文件不存在' });
    return;
  }
  fs.unlinkSync(target);
  res.json({ ok: true });
});

app.use('/uploads', express.static(uploadDir, { maxAge: '7d', immutable: true }));

// 生产环境下同时托管前端构建产物
const distDir = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
}

app.listen(port, () => {
  console.log(`[api] http://127.0.0.1:${port}  (uploads: ${uploadDir})`);
});
