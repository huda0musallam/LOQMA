import { getPrisma } from '../../db/prisma.js';

interface CompletedTotals {
  completedDonations: number;
  mealsReceived: number;
  estimatedPeopleServed: number;
  charitiesServed: number;
  donorsContributing: number;
}

export const impactRepository = {
  /**
   * Totals over COMPLETED reservations only, using the quantity the charity confirmed it
   * received. Reserved, handed-over-but-unconfirmed, cancelled and expired quantities never count.
   * People served is estimated per listing: received × servesPeople / totalQuantity (rounded down).
   */
  completedTotals: async (): Promise<CompletedTotals> => {
    const rows = await getPrisma().$queryRaw<CompletedTotals[]>`
      SELECT
        COUNT(*)::int AS "completedDonations",
        COALESCE(SUM(r."received_quantity"), 0)::int AS "mealsReceived",
        COALESCE(SUM(FLOOR(r."received_quantity"::numeric * l."serves_people" / l."total_quantity")), 0)::int
          AS "estimatedPeopleServed",
        COUNT(DISTINCT r."charity_organization_id")::int AS "charitiesServed",
        COUNT(DISTINCT l."organization_id")::int AS "donorsContributing"
      FROM "pickup_reservations" r
      JOIN "food_listings" l ON l."id" = r."listing_id"
      WHERE r."status" = 'COMPLETED' AND r."received_quantity" IS NOT NULL`;
    return (
      rows[0] ?? {
        completedDonations: 0,
        mealsReceived: 0,
        estimatedPeopleServed: 0,
        charitiesServed: 0,
        donorsContributing: 0,
      }
    );
  },

  approvedOrganizations: async () => {
    const groups = await getPrisma().organization.groupBy({
      by: ['type'],
      where: { verificationStatus: 'APPROVED' },
      _count: { _all: true },
    });
    const count = (types: string[]) =>
      groups.filter((g) => types.includes(g.type)).reduce((sum, g) => sum + g._count._all, 0);
    return { approvedDonors: count(['RESTAURANT', 'BAKERY']), approvedCharities: count(['CHARITY']) };
  },
};
