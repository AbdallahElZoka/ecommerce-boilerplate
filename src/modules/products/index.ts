/**
 * Public interface of the Products module.
 * Orders calls productService.checkAndReserveStock.
 * Cart calls productService.getSnapshotsByIds.
 * Neither module queries products tables.
 */
export { productService } from './services/product.service.js';
export { createProductsRouter } from './routes.js';