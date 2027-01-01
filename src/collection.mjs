// Keep every invoice intact. Collect the largest oldest-first prefix whose
// gross and publisher share are both exact USD cents.
export function collectionPlan(invoices) {
  let gross = 0;
  let publisher = 0;
  let plan = null;
  for (const [index, invoice] of invoices.entries()) {
    if (
      invoice.currency !== "USD" ||
      ![invoice.grossMicros, invoice.publisherMicros, invoice.feeMicros].every(
        (v) => Number.isSafeInteger(v) && v >= 0,
      ) ||
      invoice.grossMicros !== invoice.publisherMicros + invoice.feeMicros
    )
      throw new TypeError("Invalid invoice amounts.");
    gross += invoice.grossMicros;
    publisher += invoice.publisherMicros;
    if (gross > 99999999 * 10000) break;
    if (
      gross >= 500000 &&
      gross % 10000 === 0 &&
      publisher % 10000 === 0 &&
      publisher > 0
    )
      plan = {
        count: index + 1,
        amount: gross / 10000,
        publisherAmount: publisher / 10000,
      };
  }
  return plan;
}
