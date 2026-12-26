const currencyMarker = String.raw`(?:\b(?:USD|INR|GBP|EUR|CAD|AUD)\b|\b(?:US|CA|AU|C|A)\$|[$€£₹])`;
const markedPrice = new RegExp(String.raw`(${currencyMarker})\s*(?=[+-]?\d)|\d\s*(${currencyMarker})`, 'giu');
const markerCurrencies = {
  '₹': ['INR'],
  '€': ['EUR'],
  '£': ['GBP'],
  '$': ['USD', 'CAD', 'AUD'],
  'US$': ['USD'],
  'CA$': ['CAD'],
  'C$': ['CAD'],
  'AU$': ['AUD'],
  'A$': ['AUD'],
};

const amount = String.raw`(?:${currencyMarker}\s*)?(?<amount>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s*${currencyMarker})?`;
const basis = String.raw`(?<basis>each|per (?:item|unit)|in total|total)`;
const priceRequests = [
  // Amount-first shorthand is a unit price unless it explicitly says total.
  { pattern: new RegExp(String.raw`^${amount}(?:\s+${basis})?\s+for\s+(?<item>.+?)\s*[.!?]?$`, 'iu'), defaultBasis: 'each' },
  { pattern: new RegExp(String.raw`^(?:(?:set|change|update)\s+)?(?:the\s+)?unit price\s+(?:for|of)\s+(?<item>.+?)\s+(?:to|is|=)\s*${amount}\s*[.!?]?$`, 'iu'), defaultBasis: 'each' },
  { pattern: new RegExp(String.raw`^(?<item>.+?)\s+(?:costs?|should\s+(?:cost|be)|is|are|at|for)\s+${amount}(?:\s+${basis})?\s*[.!?]?$`, 'iu') },
];

export function requestCurrencyError(text, currency) {
  for (const [, prefix, suffix] of text.matchAll(markedPrice)) {
    const marker = (prefix ?? suffix).toUpperCase();
    const acceptedCurrencies = markerCurrencies[marker] ?? [marker];
    if (!currency) return `Select a document currency before applying a price marked ${marker}.`;
    if (!acceptedCurrencies.includes(currency)) {
      return `${marker} does not match the document currency (${currency}). Enter a ${currency} price or change the document currency.`;
    }
  }
  return null;
}

function words(text) {
  return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function sameItemWord(left, right) {
  return left === right || `${left}s` === right || `${right}s` === left
    || `${left}es` === right || `${right}es` === left;
}

export function matchingItems(name, items) {
  const target = words(name.replace(/^\s*(?:the|all(?:\s+the)?)\s+/iu, ''));
  if (!target.length) return [];

  return items.filter(item => {
    const candidate = words(item.name).slice(-target.length);
    return candidate.length === target.length && candidate.every((word, index) =>
      index === target.length - 1 ? sameItemWord(word, target[index]) : word === target[index]);
  });
}

export function priceClarification(name, matchCount) {
  if (matchCount > 1) {
    return `Which line for ${name} should I update? Enter the price directly in that row.`;
  }
  return `Is the amount for ${name} per item or for the whole line? Include “each” or “total” in your request.`;
}

export function resolvePriceCorrection(text, items) {
  if (!items.length) return null;

  for (const { pattern, defaultBasis } of priceRequests) {
    const match = pattern.exec(text);
    if (!match) continue;

    const matches = matchingItems(match.groups.item, items);
    if (!matches.length) continue;
    if (matches.length > 1) {
      return { question: priceClarification(match.groups.item, matches.length) };
    }

    const [item] = matches;
    const priceBasis = match.groups.basis?.toLowerCase() ?? defaultBasis;
    if (!priceBasis || (priceBasis === 'each' && !match.groups.basis && /^all\b/iu.test(match.groups.item))) {
      return { question: priceClarification(item.name) };
    }

    const cents = Math.round(Number(match.groups.amount.replace(/[^\d.]/g, '')) * 100);
    const perItem = priceBasis.endsWith('total') ? cents / (item.quantity ?? NaN) : cents;
    if (!Number.isSafeInteger(perItem)) {
      return { question: `Enter an exact unit price for ${item.name}. The line total needs a valid quantity and must divide into cents.` };
    }

    return { item, price: perItem / 100 };
  }

  return null;
}
