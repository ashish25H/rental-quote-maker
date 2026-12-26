import './styles.css';

const byId = id => document.getElementById(id);
const lines = byId('line-items');
const template = byId('line-template');
const request = byId('request');
const extractButton = byId('extract');
const extractionStatus = byId('extraction-status');
const addButton = byId('add-item');
const printButton = byId('print');
const previewItems = byId('preview-items');
const currency = byId('currency');
const documentType = byId('document-type');
const reviewStatus = byId('review-status');
const sample = 'Need 30 folding chairs at 4 each, 3 tables, and delivery for 40.';
let lastExtractedRequest = '';

function addItem(item = { quantity: 1 }, moveFocus = false) {
  const row = template.content.firstElementChild.cloneNode(true);
  for (const input of row.querySelectorAll('input')) {
    input.value = item[input.dataset.field] ?? '';
  }
  lines.append(row);
  if (moveFocus) row.querySelector('input').focus();
  return row;
}

function readItem(row) {
  const name = row.querySelector('[data-field="name"]');
  const quantity = row.querySelector('[data-field="quantity"]');
  const unitPrice = row.querySelector('[data-field="unitPrice"]');
  const hasQuantity = !!quantity.value && quantity.validity.valid;
  const hasPrice = !!unitPrice.value && unitPrice.validity.valid;
  const hasName = !!name.value.trim();
  const empty = !(hasName || unitPrice.value || quantity.validity.badInput || unitPrice.validity.badInput
    || quantity.value && quantity.value !== '1');

  return {
    name: name.value.trim(),
    quantity: hasQuantity ? quantity.valueAsNumber : null,
    unitCents: hasPrice ? Math.round(unitPrice.valueAsNumber * 100) : null,
    amountCents: hasName && hasQuantity && hasPrice
      ? quantity.valueAsNumber * Math.round(unitPrice.valueAsNumber * 100) : null,
    missing: empty ? null : [name, quantity, unitPrice].find((_, index) => ![hasName, hasQuantity, hasPrice][index]),
    empty,
  };
}

function appendPreviewRow(values) {
  const row = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }
  previewItems.append(row);
}

function renderDocument() {
  const type = documentType.value;
  const label = type === 'quote' ? 'Quote' : 'Invoice';
  const number = new Intl.NumberFormat(undefined, {
    ...(currency.value && { style: 'currency', currency: currency.value }),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const format = cents => cents === null ? '—' : number.format(cents / 100);
  const date = byId('event-date').value;
  const customer = byId('customer').value.trim();
  const business = byId('business').value.trim();
  const reference = byId('reference').value.trim();

  byId('page-heading').textContent = `Build a rental ${type}`;
  byId('page-description').textContent = `Turn a customer’s party-rental request into a clear, itemized ${type}.`;
  byId('preview-type').textContent = label;
  printButton.textContent = `Print ${type}`;
  byId('preview-business').textContent = business;
  byId('preview-business').hidden = !business;
  byId('preview-reference').textContent = reference;
  byId('preview-reference').hidden = !reference;
  byId('preview-details').hidden = !customer && !date;
  byId('customer-detail').hidden = !customer;
  byId('preview-customer').textContent = customer;
  byId('date-detail').hidden = !date;
  byId('preview-date').textContent = date ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
    .format(new Date(`${date}T00:00:00`)) : '';

  let total = 0;
  let itemCount = 0;
  let incompleteCount = 0;
  let firstIncomplete;
  previewItems.replaceChildren();

  for (const row of lines.children) {
    const item = readItem(row);
    row.querySelector('output').value = format(item.amountCents);
    if (item.empty) continue;

    itemCount++;
    total += item.amountCents ?? 0;
    if (item.missing) {
      incompleteCount++;
      firstIncomplete ??= item.missing;
    }
    appendPreviewRow([item.name || 'Untitled item', item.quantity ?? '—', format(item.unitCents), format(item.amountCents)]);
  }

  if (!itemCount) {
    appendPreviewRow(['Your items will appear here.']);
    previewItems.querySelector('td').colSpan = 4;
    previewItems.firstElementChild.className = 'empty-row';
  }

  byId('total').textContent = format(total);
  let status = `Add an item to print your ${type}.`;
  if (itemCount) {
    status = incompleteCount
      ? `Complete ${incompleteCount === 1 ? '1 line item' : `${incompleteCount} line items`} before printing.`
      : `Ready to print your ${type}.`;
  }
  if (reviewStatus.textContent !== status) reviewStatus.textContent = status;
  reviewStatus.dataset.state = incompleteCount ? 'review' : itemCount ? 'ready' : 'empty';
  return { itemCount, firstIncomplete };
}

function showExtractionStatus(message, state) {
  extractionStatus.textContent = message;
  extractionStatus.dataset.state = state;
}

request.addEventListener('input', () => {
  extractButton.disabled = request.value.trim() === lastExtractedRequest && !!lastExtractedRequest;
  showExtractionStatus('', '');
});

byId('example').addEventListener('click', () => {
  request.value = sample;
  request.dispatchEvent(new Event('input'));
  request.focus();
});

extractButton.addEventListener('click', async () => {
  const text = request.value.trim();
  if (!text) {
    showExtractionStatus('Paste a customer request or use the example first.', 'error');
    request.focus();
    return;
  }

  extractButton.disabled = true;
  request.readOnly = true;
  byId('example').disabled = true;
  showExtractionStatus('Reading the request…', 'pending');

  try {
    const response = await fetch('/.netlify/functions/extract-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    if (!result.items.length) {
      showExtractionStatus('No rental items found. Try a more specific request or add an item.', 'error');
      return;
    }

    for (const row of Array.from(lines.children)) {
      if (readItem(row).empty) row.remove();
    }
    for (const item of result.items) addItem(item);
    renderDocument();
    lastExtractedRequest = text;
    const count = result.items.length;
    showExtractionStatus(`${count} ${count === 1 ? 'item' : 'items'} added. Review the quantities and prices below.`, 'success');
  } catch (error) {
    const message = error instanceof Error && /AI|rental request/.test(error.message)
      ? error.message : 'Extraction is unavailable. Try again or add items by hand.';
    showExtractionStatus(message, 'error');
  } finally {
    extractButton.disabled = request.value.trim() === lastExtractedRequest;
    request.readOnly = false;
    byId('example').disabled = false;
  }
});

addButton.addEventListener('click', () => addItem(undefined, true));

lines.addEventListener('input', renderDocument);
lines.addEventListener('click', event => {
  const button = event.target.closest('.remove-item');
  if (!button) return;

  const row = button.closest('.line-item');
  const nextTarget = row.nextElementSibling ?? row.previousElementSibling;
  row.remove();
  if (nextTarget) nextTarget.querySelector('.remove-item').focus();
  else addButton.focus();
  renderDocument();
});

document.querySelector('.details-fields').addEventListener('input', renderDocument);

printButton.addEventListener('click', () => {
  const { itemCount, firstIncomplete } = renderDocument();
  if (!itemCount) {
    const row = lines.firstElementChild ?? addItem();
    row.querySelector('[data-field="name"]').focus();
  } else if (firstIncomplete) {
    firstIncomplete.focus();
  } else {
    window.print();
  }
});

addItem();
renderDocument();
