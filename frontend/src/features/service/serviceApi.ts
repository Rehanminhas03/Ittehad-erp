import { enhancedApi } from './serviceApi.generated';

/**
 * Service endpoints: generated from OpenAPI, plus the cross-entity effects of workshop actions
 * (a job card moves its visit; an approved estimate adds job card lines; hand-back advances the
 * vehicle's schedule).
 */
export const serviceApi = enhancedApi
  .enhanceEndpoints({ addTagTypes: ['Vehicle', 'Search', 'Invoice'] })
  .enhanceEndpoints({
    endpoints: {
      registerVehicleAtCheckIn: { invalidatesTags: ['Vehicle', 'Search'] },
      createVisit: { invalidatesTags: ['Visit', 'Vehicle', 'VehicleSchedule'] },
      transitionVisit: { invalidatesTags: ['Visit', 'JobCard', 'Vehicle', 'VehicleSchedule'] },
      openJobCard: { invalidatesTags: ['JobCard', 'Visit'] },
      // Closing a job card makes its invoice (and reopening or cancelling it cancels the draft).
      transitionJobCard: { invalidatesTags: ['JobCard', 'Visit', 'Invoice'] },
      transitionEstimate: { invalidatesTags: ['Estimate', 'JobCard'] },
      createEstimate: { invalidatesTags: ['Estimate', 'JobCard'] },
      previewCheckIn: { keepUnusedDataFor: 0 },
    },
  });

export * from './serviceApi.generated';
