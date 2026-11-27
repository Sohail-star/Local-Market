import { Router } from 'express';
import { nearbyListingsHandler, reverseGeocodeHandler } from '../controllers/locationController.ts';

const locationRoutes = Router();

locationRoutes.get('/reverse-geocode', reverseGeocodeHandler);
locationRoutes.get('/nearby', nearbyListingsHandler);

export { locationRoutes };
