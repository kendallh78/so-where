// Dated summaries of operator pages, retrieved by matching the proposed leg's
// direction and mode. A route listing cannot establish inventory for a date.
const checked = '2026-12-18';
const documents = [
  { id: 'lis-bcn-bus', from: 'LIS', to: 'BCN', mode: 'Bus', name: 'FlixBus · Lisbon to Barcelona',
    url: 'https://global.flixbus.com/bus-routes/bus-lisbon-barcelona',
    passage: 'The route page lists a minimum journey of 16 hours and at least two daily departures.' },
  { id: 'bcn-cdg-train', from: 'BCN', to: 'CDG', mode: 'Train', name: 'SNCF Connect · Barcelona to Paris',
    url: 'https://www.sncf-connect.com/en-en/train/route/barcelona/paris',
    passage: 'The route page lists two daily trains, with the earliest leaving at 09:20 and the quickest taking 6 hours 52 minutes.' },
  { id: 'hkt-lgk-first', from: 'HKT', to: 'LGK', mode: 'Ferry', name: 'SmartEnPlus · Phuket to Koh Lipe',
    url: 'https://www.smartenplus.co.th/trips/phuket/koh-lipe',
    passage: 'A seasonal 08:30 departure from Rassada Pier reaches Pattaya Beach at 13:30 local time.',
    start: '2026-10-16', end: '2027-04-30', arrive: '13:30' },
  { id: 'hkt-lgk-second', from: 'HKT', to: 'LGK', mode: 'Ferry', name: 'Telaga Terminal · Koh Lipe to Langkawi',
    url: 'https://telagaterminal.com/ferry-trips.html',
    passage: 'The peak-season 16:00 departure from Koh Lipe reaches Langkawi at 18:30 Malaysia time. Check-in closes 30 minutes before departure.',
    start: '2026-11-01', end: '2027-04-15', depart: '16:00', checkIn: 30 },
].map(document => ({ ...document, checked }));

function clock(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function connectionEvidence(trip) {
  return trip.legs.map(leg => {
    const sources = documents.filter(doc => doc.from === leg.from && doc.to === leg.to && doc.mode === leg.mode);
    if (!sources.length) return { from: leg.from, to: leg.to, mode: leg.mode, status: 'Unknown',
      explanation: 'No operator schedule in the catalog for this leg. Ticket availability and transfers need verification.', sources };
    if (leg.mode === 'Ferry') {
      const [first, second] = sources;
      const day = leg.depart.slice(0, 10);
      const inSeason = sources.every(doc => day >= doc.start && day <= doc.end);
      const spare = clock(second.depart) - second.checkIn - clock(first.arrive);
      const matches = leg.depart.endsWith('08:30') && inSeason && spare > 0;
      const status = matches ? 'Published connection' : 'Needs verification';
      const explanation = matches ? `The published services leave ${spare} minutes before onward check-in closes on Koh Lipe. Confirm both tickets and the pier transfer.`
        : 'The bundled departures do not support this precise sample connection. Check date, pier and sailing availability.';
      return { from: leg.from, to: leg.to, mode: leg.mode, status, explanation, sources };
    }
    return { from: leg.from, to: leg.to, mode: leg.mode, status: 'Route listed',
      explanation: 'The operator lists this connection. Check the exact departure and availability before booking.', sources };
  });
}
