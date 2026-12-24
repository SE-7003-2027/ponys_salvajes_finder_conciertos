interface TicketmasterImage {
  ratio?: string;
  url: string;
  width?: number;
  height?: number;
}

export interface TicketmasterClassification {
  primary?: boolean;
  segment?: { name?: string };
  genre?: { name?: string };
  subGenre?: { name?: string };
}

export interface TicketmasterAttraction {
  id: string;
  name: string;
  images?: TicketmasterImage[];
  classifications?: TicketmasterClassification[];
  info?: string;
  description?: string;
}

export interface TicketmasterEvent {
  id: string;
  name: string;
  url?: string;
  images?: TicketmasterImage[];
  priceRanges?: Array<{ min: number; max: number; currency?: string }>;
  dates?: {
    start?: {
      localDate?: string;
    };
  };
  classifications?: TicketmasterClassification[];
  _embedded?: {
    attractions?: TicketmasterAttraction[];
    venues?: Array<{
      name: string;
      city?: { name?: string };
      address?: { line1?: string };
    }>;
  };
  place?: {
    city?: { name?: string };
  };
}