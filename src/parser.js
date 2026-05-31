/**
 * Helper to clean numeric values from strings (e.g. "$1,234.56" -> 1234.56)
 * 
 * @param {string} val
 * @returns {number}
 */
function parseNumeric(val) {
  if (typeof val !== 'string') return NaN;
  // Remove non-digit, non-decimal points (keeps decimals and numbers)
  const clean = val.replace(/[^0-9.]/g, '');
  return parseFloat(clean);
}

/**
 * Helper to clean integer values from strings (e.g. "45 customers" -> 45)
 * 
 * @param {string} val
 * @returns {number}
 */
function parseInteger(val) {
  if (typeof val !== 'string') return NaN;
  const clean = val.replace(/[^0-9]/g, '');
  return parseInt(clean, 10);
}

/**
 * Normalizes date string to YYYY-MM-DD if possible
 * 
 * @param {string} dateStr
 * @returns {string|null}
 */
function normalizeDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return d.toISOString().split('T')[0];
  }
  return dateStr.trim();
}

/**
 * Extracts shop name from subject if possible
 * e.g. "Sales Report - Downtown" -> "Downtown"
 * 
 * @param {string} subject
 * @returns {string|null}
 */
function extractShopFromSubject(subject) {
  if (!subject) return null;
  // Match patterns like "- ShopName", ": ShopName", "for ShopName"
  const patterns = [
    /-\s*([a-zA-Z0-9\s_]+)$/,
    /:\s*([a-zA-Z0-9\s_]+)$/,
    /for\s+([a-zA-Z0-9\s_]+)/i
  ];
  for (const regex of patterns) {
    const match = subject.match(regex);
    if (match && match[1]) {
      const name = match[1].trim();
      // Exclude generic subject line keywords
      if (!['report', 'sales', 'update', 'email', 'excel', 'daily'].includes(name.toLowerCase())) {
        return name;
      }
    }
  }
  return null;
}

/**
 * Parses email subject and body, returning an array of extracted sales records.
 * 
 * @param {Object} emailData
 * @param {string} emailData.subject - Email subject.
 * @param {string} emailData.body - Email plain text body.
 * @param {string|Date} [emailData.date] - Email date header.
 * @param {string} [emailData.emailId] - Unique ID of the email.
 * @returns {Array<Object>} List of parsed records.
 */
function parseEmailContent({ subject, body, date, emailId }) {
  const records = [];
  const defaultDate = normalizeDate(date) || new Date().toISOString().split('T')[0];
  const subjectShop = extractShopFromSubject(subject);

  if (!body) {
    return records;
  }

  // Split lines, clean up whitespace, remove empty lines
  const lines = body
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);

  // Check for tabular layout (CSV / TSV / pipe-delimited)
  let isTabular = false;
  let shopIdx = -1, salesIdx = -1, custIdx = -1, dateIdx = -1;

  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const line = lines[i];
    const parts = line.split(/[,\t|]/).map(p => p.trim().toLowerCase());
    
    // Check if current row looks like a header
    const hasShop = parts.some(p => p.includes('shop') || p.includes('store') || p.includes('location'));
    const hasSales = parts.some(p => p.includes('sales') || p.includes('revenue') || p.includes('amount'));
    const hasCust = parts.some(p => p.includes('customer') || p.includes('count') || p.includes('transaction'));

    if (hasShop && (hasSales || hasCust)) {
      isTabular = true;
      shopIdx = parts.findIndex(p => p.includes('shop') || p.includes('store') || p.includes('location'));
      salesIdx = parts.findIndex(p => p.includes('sales') || p.includes('revenue') || p.includes('amount'));
      custIdx = parts.findIndex(p => p.includes('customer') || p.includes('count') || p.includes('transaction'));
      dateIdx = parts.findIndex(p => p.includes('date'));
      
      // Remove header row and all preceding lines from list
      lines.splice(0, i + 1);
      break;
    }
  }

  if (isTabular) {
    for (const line of lines) {
      const parts = line.split(/[,\t|]/).map(p => p.trim());
      if (parts.length < 2) continue; // Skip separator lines or empty lines

      const shopName = shopIdx !== -1 ? parts[shopIdx] : (subjectShop || 'Unknown');
      const sales = salesIdx !== -1 ? parseNumeric(parts[salesIdx]) : NaN;
      const customers = custIdx !== -1 ? parseInteger(parts[custIdx]) : NaN;
      const reportDate = dateIdx !== -1 && parts[dateIdx] ? normalizeDate(parts[dateIdx]) : defaultDate;

      if (shopName && (!isNaN(sales) || !isNaN(customers))) {
        records.push({
          shopName,
          sales: isNaN(sales) ? 0 : sales,
          customers: isNaN(customers) ? 0 : customers,
          reportDate: reportDate || defaultDate,
          emailId
        });
      }
    }
    return records;
  }

  // Key-Value extraction algorithm (multi-block or single-block)
  let currentRecord = null;

  for (const line of lines) {
    // Regex matching for labels
    const shopMatch = line.match(/^(?:shop|store|location)(?:\s*name)?\s*[:=-]\s*(.+)$/i);
    const salesMatch = line.match(/^(?:sales|revenue|amount|total)\s*[:=-]\s*(.+)$/i);
    const custMatch = line.match(/^(?:customer(?:s|s?\s*count)?|count|transactions?)\s*[:=-]\s*(.+)$/i);
    const dateMatch = line.match(/^(?:report\s*)?date\s*[:=-]\s*(.+)$/i);

    if (shopMatch) {
      // Save previously aggregated block if it has details
      if (currentRecord && (currentRecord.sales !== undefined || currentRecord.customers !== undefined)) {
        records.push(currentRecord);
      }
      currentRecord = {
        shopName: shopMatch[1].trim(),
        reportDate: defaultDate,
        emailId
      };
    } else if (salesMatch) {
      if (!currentRecord) {
        currentRecord = { shopName: subjectShop || 'Unknown', reportDate: defaultDate, emailId };
      }
      currentRecord.sales = parseNumeric(salesMatch[1]);
    } else if (custMatch) {
      if (!currentRecord) {
        currentRecord = { shopName: subjectShop || 'Unknown', reportDate: defaultDate, emailId };
      }
      currentRecord.customers = parseInteger(custMatch[1]);
    } else if (dateMatch) {
      if (!currentRecord) {
        currentRecord = { shopName: subjectShop || 'Unknown', emailId };
      }
      currentRecord.reportDate = normalizeDate(dateMatch[1]) || defaultDate;
    }
  }

  if (currentRecord) {
    records.push(currentRecord);
  }

  // Fallback: If no structured keys were matched, look loosely for number fields in body
  if (records.length === 0) {
    let sales = NaN;
    let customers = NaN;
    let reportDate = defaultDate;

    for (const line of lines) {
      if (/sales|revenue|total/i.test(line)) {
        const valMatch = line.match(/[\d.,]+/);
        if (valMatch) sales = parseNumeric(valMatch[0]);
      }
      if (/customer|count|transactions/i.test(line)) {
        const valMatch = line.match(/\d+/);
        if (valMatch) customers = parseInteger(valMatch[0]);
      }
      if (/date/i.test(line)) {
        const valMatch = line.match(/\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4}/);
        if (valMatch) reportDate = normalizeDate(valMatch[0]) || defaultDate;
      }
    }

    if (!isNaN(sales) || !isNaN(customers)) {
      records.push({
        shopName: subjectShop || 'Unknown Shop',
        sales: isNaN(sales) ? 0 : sales,
        customers: isNaN(customers) ? 0 : customers,
        reportDate: reportDate || defaultDate,
        emailId
      });
    }
  }

  // Ensure all returned records are clean and normalized
  return records.map(r => ({
    shopName: r.shopName || subjectShop || 'Unknown Shop',
    sales: typeof r.sales === 'number' && !isNaN(r.sales) ? r.sales : 0,
    customers: typeof r.customers === 'number' && !isNaN(r.customers) ? r.customers : 0,
    reportDate: r.reportDate || defaultDate,
    emailId
  }));
}

module.exports = { parseEmailContent };
