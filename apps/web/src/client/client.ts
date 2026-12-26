import type { Reservation, ReservationRequest } from '@shurfa/core';

/** Everything the page asks of the outside world. The components never know who answers. */
export interface SalesClient {
  /** True if there is no server and all data is made up. */
  readonly demo: boolean;
  /** Calls back with the flats that are gone, at once and after every change. */
  watch(onTaken: (taken: ReadonlySet<string>) => void): () => void;
  /** Rejects with FlatTaken if somebody was faster, or with ConnectionLost. */
  reserve(request: ReservationRequest): Promise<Reservation>;
  release(id: string): Promise<void>;
}

export class ConnectionLost extends Error {}
