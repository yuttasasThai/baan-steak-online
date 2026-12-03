import express from 'express';
import { registerSharedApiRoutes } from '../src/server/apiRoutes';

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

registerSharedApiRoutes(app);

export default app;
