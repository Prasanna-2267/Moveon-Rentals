export interface BookingCancellation {
  date: string | null;
  by: string | null;
  note: string | null;
}

export function cancellationLabel(by: unknown) {
  return by === 'moveon' ? 'Cancelled by Moveon' : 'Cancelled';
}
