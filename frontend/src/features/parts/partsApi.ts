import { enhancedApi } from './partsApi.generated';

/**
 * Parts endpoints: generated from OpenAPI, plus the stock effects of each action. Anything that
 * moves stock refreshes stock levels and the ledger; issues/returns also change the job card.
 */
const STOCK = ['StockItem', 'StockMovement'] as const;

export const partsApi = enhancedApi
  .enhanceEndpoints({ addTagTypes: ['JobCard'] })
  .enhanceEndpoints({
    endpoints: {
      receiveStock: { invalidatesTags: ['GoodsReceipt', 'Store', ...STOCK] },
      issueStock: { invalidatesTags: ['Store', 'JobCard', ...STOCK] },
      importParts: { invalidatesTags: ['Part'] },
      addPart: { invalidatesTags: ['Part', 'Store'] },
      changePart: { invalidatesTags: ['Part', 'Store'] },
      changePrices: { invalidatesTags: ['Part', 'Store'] },
      removePart: { invalidatesTags: ['Part', 'Store'] },
      receiveGoods: { invalidatesTags: ['PurchaseOrder', 'GoodsReceipt', ...STOCK] },
      transitionPurchaseOrder: { invalidatesTags: ['PurchaseOrder'] },
      // The job card knows which of its parts the store has still to issue.
      createPartsRequest: { invalidatesTags: ['PartsRequest', 'JobCard'] },
      transitionPartsRequest: { invalidatesTags: ['PartsRequest', 'JobCard', ...STOCK] },
      issueParts: { invalidatesTags: ['PartsRequest', 'JobCard', ...STOCK] },
      acceptIssuedParts: { invalidatesTags: ['PartsRequest', 'JobCard'] },
      returnParts: { invalidatesTags: ['PartsRequest', 'JobCard', ...STOCK] },
      transitionStockTransfer: { invalidatesTags: ['StockTransfer', ...STOCK] },
      transitionStockAdjustment: { invalidatesTags: ['StockAdjustment', ...STOCK] },
      listStockMovements: { keepUnusedDataFor: 30 },
    },
  });

export * from './partsApi.generated';
