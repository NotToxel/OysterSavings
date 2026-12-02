import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuickFare } from '../src/lib/engine/quickFare.ts';

const now = Date.parse('2026-12-02T12:00:00Z');

function ticket(type, period, cost, timing = period) {
  return {
    ticketType: { type },
    ticketTime: { type: period, description: timing },
    cost,
  };
}

test('preserves fare periods, same-price routes, restrictions and paper singles', () => {
  const ticketsAvailable = [
    ticket('Pay as you go', 'Off Peak', '4.10', 'At all other times including public holidays.'),
    ticket('Pay as you go', 'Peak ', '3.70', 'Monday to Friday from 0630 to 0930.'),
    ticket('Pay as you go', 'Evening', '5.10', 'From 1600 to 1900.'),
    ticket('CashSingle', 'Anytime', '7.00'),
  ];
  const fare = parseQuickFare([{ rows: [
    { passengerType: 'Adult', displayOrder: 1, displayName: 'Alternative Route', routeDescription: 'Via a pink reader', contactlessPAYGOnlyFare: true, ticketsAvailable },
    { passengerType: 'Adult', displayOrder: 0, displayName: 'Default Route', ticketsAvailable },
  ] }], 'Adult', now);

  assert.equal(fare.routes.length, 2);
  assert.equal(fare.routes[0].title, 'Default Route');
  assert.deepEqual(fare.routes[0].payAsYouGo.map(({ label, amount }) => [label, amount]), [
    ['Peak', 3.7], ['Off-peak', 4.1], ['Evening', 5.1],
  ]);
  assert.equal(fare.routes[0].payAsYouGo[0].timing, 'Monday to Friday from 06:30 to 09:30.');
  assert.equal(fare.routes[0].otherTickets[0].label, 'Paper single');
  assert.equal(fare.routes[1].description, 'Via a pink reader');
  assert.equal(fare.routes[1].contactlessOnly, true);
});

test('returns only current fares for the selected passenger and keeps free tickets', () => {
  const ticketsAvailable = [
    ticket('Oyster', 'Anytime', ''),
    ticket('Oyster', 'Anytime', '4.20 invalid'),
    ticket('Oyster', 'Anytime', '0.00'),
  ];
  const fare = parseQuickFare([{
    rows: [
      { passengerType: 'Adult', ticketsAvailable },
      { passengerType: 'JobcentrePlus', endDate: '2026-12-01T00:00:00Z', ticketsAvailable },
      { passengerType: 'JobcentrePlus', startDate: '2027-01-01T00:00:00Z', ticketsAvailable },
      { passengerType: 'JobcentrePlus', ticketsAvailable, messages: [{ messageText: 'Use the same card. <a href="#">More</a>' }] },
    ],
  }], 'JobCentrePlus', now);

  assert.equal(fare.routes.length, 1);
  assert.deepEqual(fare.routes[0].payAsYouGo, [{ label: 'Anytime', amount: 0, timing: '', notes: [] }]);
  assert.deepEqual(fare.routes[0].notes, ['Use the same card.']);
});
