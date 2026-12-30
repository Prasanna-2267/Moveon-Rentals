export type RentalPeriod = 'daily' | 'weekly' | 'monthly' | 'event';

export function rentalUnits(days: number, period: RentalPeriod, monthDays: number) {
  return period === 'event' ? 1 : Math.ceil(days / { daily: 1, weekly: 7, monthly: monthDays }[period]);
}
