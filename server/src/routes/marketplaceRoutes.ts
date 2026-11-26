import { Router } from 'express';
import {
  createProductHandler,
  createProductSchema,
  createServiceHandler,
  createServiceSchema,
  deleteProductHandler,
  deleteServiceHandler,
  getProductByIdHandler,
  getServiceByIdHandler,
  listProviderDashboardServicesHandler,
  listPublicProductsHandler,
  listPublicServicesHandler,
  listSellerDashboardProductsHandler,
  updateProductHandler,
  updateProductSchema,
  updateServiceHandler,
  updateServiceSchema,
} from '../controllers/marketplaceController.ts';
import { requireUserAuth } from '../middleware/userAuthMiddleware.ts';
import { validateRequest } from '../middleware/validateRequest.ts';

const productRoutes = Router();
productRoutes.get('/', listPublicProductsHandler);
productRoutes.get('/:id', getProductByIdHandler);
productRoutes.post('/', requireUserAuth, validateRequest({ body: createProductSchema }), createProductHandler);
productRoutes.patch('/:id', requireUserAuth, validateRequest({ body: updateProductSchema }), updateProductHandler);
productRoutes.delete('/:id', requireUserAuth, deleteProductHandler);

const serviceRoutes = Router();
serviceRoutes.get('/', listPublicServicesHandler);
serviceRoutes.get('/:id', getServiceByIdHandler);
serviceRoutes.post('/', requireUserAuth, validateRequest({ body: createServiceSchema }), createServiceHandler);
serviceRoutes.patch('/:id', requireUserAuth, validateRequest({ body: updateServiceSchema }), updateServiceHandler);
serviceRoutes.delete('/:id', requireUserAuth, deleteServiceHandler);

const dashboardRoutes = Router();
dashboardRoutes.get('/seller/products', requireUserAuth, listSellerDashboardProductsHandler);
dashboardRoutes.get('/provider/services', requireUserAuth, listProviderDashboardServicesHandler);

export { dashboardRoutes, productRoutes, serviceRoutes };
