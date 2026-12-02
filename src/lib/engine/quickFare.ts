export const QUICK_FARE_PASSENGERS = [
  { id: 'Adult', label: 'Adult' },
  { id: 'Railcard', label: 'National Railcard / Gold Card' },
  { id: 'DisabledPersonsRailcard', label: 'Disabled Persons Railcard' },
  { id: 'Age5To10', label: '5–10 Zip Oyster' },
  { id: 'Age11To15', label: '11–15 Zip Oyster' },
  { id: 'Age16To18', label: '16+ Zip Oyster' },
  { id: 'Student18Plus', label: '18+ Student Oyster' },
  { id: 'Apprentice', label: 'Apprentice Oyster' },
  { id: 'JobCentrePlus', label: 'Jobcentre Plus Travel Discount' },
] as const;

export type QuickFarePassenger = (typeof QUICK_FARE_PASSENGERS)[number]['id'];

interface FareMessage {
  messageText?: string;
}

interface FareTicket {
  ticketType?: { type?: string; description?: string };
  ticketTime?: { type?: string; description?: string };
  cost?: string | number;
  messages?: FareMessage[];
}

interface FareRow {
  passengerType?: string;
  startDate?: string;
  endDate?: string;
  routeDescription?: string;
  displayName?: string;
  displayOrder?: number;
  contactlessPAYGOnlyFare?: boolean;
  ticketsAvailable?: FareTicket[];
  messages?: FareMessage[];
}

interface FareSection {
  rows?: FareRow[];
}

export interface QuickFareTicket {
  label: string;
  amount: number;
  timing: string;
  notes: string[];
}

interface QuickFareRoute {
  title: string;
  description: string;
  contactlessOnly?: boolean;
  payAsYouGo: QuickFareTicket[];
  otherTickets: QuickFareTicket[];
  notes: string[];
}

export interface QuickFare {
  routes: QuickFareRoute[];
}

export function quickFareQuote(fare: QuickFare, stationRequiresContactless: boolean, passenger: QuickFarePassenger) {
  const route = fare.routes.find(route => /^default route$/i.test(route.title))
    ?? fare.routes.find(route => !/^alternative route$/i.test(route.title));
  const contactlessOnly = route?.contactlessOnly ?? stationRequiresContactless;
  if (!route?.payAsYouGo.length || (contactlessOnly && passenger !== 'Adult')) return null;

  const prices: Record<string, number> = Object.create(null);
  for (const { label, amount } of route.payAsYouGo) {
    // Preserve distinct fare bands, including additional time periods returned by TfL.
    const periods = label === 'Anytime' ? ['Peak', 'Off-peak'] : [label];
    for (const period of periods) prices[period] = Math.max(prices[period] ?? amount, amount);
  }
  return { prices, contactlessOnly };
}

function plainText(value?: string): string {
  return typeof value === 'string' ? value
    .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim() : '';
}

function getNotes(messages?: FareMessage[]): string[] {
  return Array.isArray(messages)
    ? [...new Set(messages.map(message => plainText(message?.messageText)).filter(Boolean))]
    : [];
}

function farePeriod(type?: string): string {
  const label = plainText(type);
  switch (label.toLowerCase()) {
    case 'peak': return 'Peak';
    case 'off peak':
    case 'off-peak': return 'Off-peak';
    case 'anytime': return 'Anytime';
    default: return label || 'Pay as you go';
  }
}

export function parseQuickFare(sections: unknown[], passenger: QuickFarePassenger, now = Date.now()): QuickFare {
  const routes: { order: number; route: QuickFareRoute }[] = [];

  for (const entry of sections) {
    const section = entry as FareSection | null;
    if (!Array.isArray(section?.rows)) continue;
    for (const row of section.rows) {
      if (typeof row?.passengerType !== 'string' || row.passengerType.toLowerCase() !== passenger.toLowerCase()) continue;
      if (!Array.isArray(row.ticketsAvailable)) continue;
      if ((row.startDate && Date.parse(row.startDate) > now) || (row.endDate && Date.parse(row.endDate) <= now)) continue;

      const payAsYouGo: QuickFareTicket[] = [];
      const otherTickets: QuickFareTicket[] = [];
      for (const ticket of row.ticketsAvailable) {
        const amount = Number(ticket?.cost);
        if (ticket?.cost == null || !String(ticket.cost).trim() || !Number.isFinite(amount) || amount < 0) continue;
        const type = plainText(ticket.ticketType?.type || ticket.ticketType?.description);
        const isPayAsYouGo = /pay as you go|\bpayg\b|^oyster$/i.test(type);
        const label = isPayAsYouGo
          ? farePeriod(ticket.ticketTime?.type || ticket.ticketTime?.description)
          : /^cash\s*single$/i.test(type) ? 'Paper single' : plainText(ticket.ticketType?.description) || type || 'Ticket';
        const timing = plainText(ticket.ticketTime?.description).replace(/\b([01]\d|2[0-3])([0-5]\d)\b/g, '$1:$2');
        const list = isPayAsYouGo ? payAsYouGo : otherTickets;
        list.push({ label, amount, timing: timing === label ? '' : timing, notes: getNotes(ticket.messages) });
      }

      if (!payAsYouGo.length && !otherTickets.length) continue;

      const title = plainText(row.displayName) || 'Route';
      const description = plainText(row.routeDescription);
      routes.push({
        order: row.displayOrder ?? routes.length,
        route: {
          title,
          description: title.toLowerCase() === description.toLowerCase() ? '' : description,
          contactlessOnly: row.contactlessPAYGOnlyFare,
          payAsYouGo: payAsYouGo.sort((a, b) => Number(b.label === 'Peak') - Number(a.label === 'Peak')),
          otherTickets,
          notes: getNotes(row.messages),
        },
      });
    }
  }

  return { routes: routes.sort((a, b) => a.order - b.order).map(({ route }) => route) };
}
