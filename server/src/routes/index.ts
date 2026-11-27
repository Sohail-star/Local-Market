import { Router } from 'express';
import { adminRoutes } from './adminRoutes.ts';
import { advertisementRoutes } from './advertisementRoutes.ts';
import { authRoutes } from './authRoutes.ts';
import { chatRoutes } from './chatRoutes.ts';
import { healthRoutes } from './healthRoutes.ts';
import { locationRoutes } from './locationRoutes.ts';
import { dashboardRoutes, productRoutes, serviceRoutes } from './marketplaceRoutes.ts';

const apiRouter = Router();

apiRouter.use('/health', healthRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/chat', chatRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/advertisements', advertisementRoutes);
apiRouter.use('/locations', locationRoutes);
apiRouter.use('/products', productRoutes);
apiRouter.use('/services', serviceRoutes);
apiRouter.use('/dashboard', dashboardRoutes);

export { apiRouter };
