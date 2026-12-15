import express from 'express';
import { registerSharedApiRoutes } from './_apiRoutes.js';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

registerSharedApiRoutes(app);

export default app;
