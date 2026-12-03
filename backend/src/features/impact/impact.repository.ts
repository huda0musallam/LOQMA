import { getPrisma } from '../../db/prisma.js';
import type { QuantityUnit } from '../../generated/prisma/enums.js';

export interface ReceivedTotal {
  quantityUnit: QuantityUnit;
  /** Sum of the confirmed received quantities. */
  quantity: number;
  /** Number of confirmed receipts. */
  reservations: number;
}

export const impactRepository = {
  /**
   * What charities confirmed as received in [from, to), added up per unit of the donation.
   * Only COMPLETED reservations count: a quantity that is reserved or handed over was not
   * confirmed. Prisma cannot group by a column of a related table, hence the raw query; it has
   * no user input, only the two dates as parameters.
   */
  receivedBetween: (from: Date, to: Date) =>
    getPrisma().$queryRaw<ReceivedTotal[]>`
      SELECT l."quantity_unit" AS "quantityUnit",
             SUM(r."received_quantity")::int AS "quantity",
             COUNT(*)::int AS "reservations"
      FROM "pickup_reservations" r
      JOIN "food_listings" l ON l."id" = r."listing_id"
      WHERE r."status" = 'COMPLETED'
        AND r."completed_at" >= ${from}
        AND r."completed_at" < ${to}
      GROUP BY l."quantity_unit"`,
};
