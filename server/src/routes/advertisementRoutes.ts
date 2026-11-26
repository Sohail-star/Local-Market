import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  getPublicAdvertisementByIdHandler,
  listPublicAdvertisementsHandler,
  recordAdvertisementClickHandler,
  recordAdvertisementImpressionHandler,
  trackAdEventSchema,
} from '../controllers/advertisementController.ts';
import { validateRequest } from '../middleware/validateRequest.ts';
import { sendError } from '../utils/apiResponse.ts';

const advertisementRoutes = Router();

const adTrackingLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 180,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, res) {
    sendError(res, 429, 'Too many tracking requests.');
  },
});

advertisementRoutes.get('/', listPublicAdvertisementsHandler);
advertisementRoutes.get('/:id', getPublicAdvertisementByIdHandler);
advertisementRoutes.post(
  '/:id/impression',
  adTrackingLimiter,
  validateRequest({ body: trackAdEventSchema }),
  recordAdvertisementImpressionHandler
);
advertisementRoutes.post(
  '/:id/click',
  adTrackingLimiter,
  validateRequest({ body: trackAdEventSchema }),
  recordAdvertisementClickHandler
);

export { advertisementRoutes };
