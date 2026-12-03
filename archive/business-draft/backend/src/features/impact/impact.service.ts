import { closeOverdueListings } from '../listings/listing.lifecycle.js';
import { impactRepository } from './impact.repository.js';

export async function getImpact() {
  await closeOverdueListings();
  const [totals, organizations] = await Promise.all([
    impactRepository.completedTotals(),
    impactRepository.approvedOrganizations(),
  ]);
  return { ...totals, ...organizations };
}
