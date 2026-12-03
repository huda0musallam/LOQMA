import { QuantityUnit } from '../../generated/prisma/enums.js';
import { endOfSyrianDay, startOfSyrianDay, syrianDate } from '../../lib/syriaTime.js';
import { impactRepository } from './impact.repository.js';

/**
 * What was actually delivered today (the Syrian day): the quantities charities confirmed as
 * received. The units are different things (a meal is not a kilogram), so each one has its own
 * total and they are never added together; `meals` is the MEAL total alone.
 */
export async function today() {
  const now = new Date();
  const totals = await impactRepository.receivedBetween(startOfSyrianDay(now), endOfSyrianDay(now));

  // Every unit is reported, with 0 when nothing was received in it.
  const received = Object.fromEntries(
    Object.values(QuantityUnit).map((unit) => [unit, 0]),
  ) as Record<QuantityUnit, number>;
  let completedReservations = 0;
  for (const total of totals) {
    received[total.quantityUnit] = total.quantity;
    completedReservations += total.reservations;
  }

  return { date: syrianDate(now), meals: received.MEAL, received, completedReservations };
}
