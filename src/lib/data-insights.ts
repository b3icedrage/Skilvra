export type DatasetProfile = {
  fileName: string;
  format: string;
  rows: number;
  columns: string[];
  preview: string[][];
  numeric: Array<{ column: string; count: number; min: number; max: number; average: number; samples: number[] }>;
  notes: string[];
};

function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (char === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(cell); cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(cell); cell = '';
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

export function profileDataset(fileName: string, input: string): DatasetProfile {
  const extension = fileName.split('.').pop()?.toLowerCase() || 'text';
  const notes: string[] = [];
  let rows: string[][] = [];
  if (extension === 'csv') {
    rows = parseCsv(input);
  } else if (extension === 'json') {
    try {
      const parsed: unknown = JSON.parse(input);
      const records = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : [];
      const objects = records.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item));
      const columns = [...new Set(objects.flatMap(item => Object.keys(item)))];
      rows = [columns, ...objects.map(item => columns.map(column => String(item[column] ?? '')))];
      if (!objects.length) notes.push('JSON is valid but does not contain an array of objects to tabulate.');
    } catch {
      notes.push('JSON parsing failed; the raw text is still available to the AI for inspection.');
    }
  } else {
    rows = input.split(/\r?\n/).filter(line => line.trim()).map(line => [line]);
    notes.push('This is text content, not a structured table. Row and column counts are approximate.');
  }

  const headers = rows[0] || [];
  const dataRows = rows.slice(1);
  const numeric = headers.map((header, index) => {
    const values = dataRows.map(row => row[index]?.trim() ?? '').filter(Boolean).map(Number).filter(Number.isFinite);
    if (!values.length) return null;
    return {
      column: header || `Column ${index + 1}`,
      count: values.length,
      min: values.reduce((minimum, value) => Math.min(minimum, value), Number.POSITIVE_INFINITY),
      max: values.reduce((maximum, value) => Math.max(maximum, value), Number.NEGATIVE_INFINITY),
      average: values.reduce((sum, value) => sum + value, 0) / values.length,
      samples: values.slice(0, 16),
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  if (!rows.length) notes.push('No non-empty rows were detected.');
  if (rows.length > 1 && rows.some(row => row.length !== headers.length)) notes.push('Some rows have a different number of fields from the header row.');
  if (input.length >= 40_000) notes.push('Only the first 40,000 characters are included in this browser-side preview and AI context.');
  return {
    fileName,
    format: extension.toUpperCase(),
    rows: Math.max(0, rows.length - 1),
    columns: headers,
    preview: rows.slice(0, 6),
    numeric,
    notes,
  };
}

export function formatDatasetProfile(profile: DatasetProfile): string {
  const lines = [
    `File: ${profile.fileName} (${profile.format})`,
    `Approximate data rows: ${profile.rows}`,
    `Columns: ${profile.columns.join(', ') || 'Not detected'}`,
    profile.numeric.length ? 'Numeric column summaries:' : 'Numeric column summaries: none detected',
    ...profile.numeric.map(item => `- ${item.column}: n=${item.count}, min=${item.min}, max=${item.max}, average=${item.average.toFixed(3)}`),
    ...profile.notes.map(note => `Note: ${note}`),
    'Preview:',
    ...profile.preview.map(row => row.join(' | ')),
  ];
  return lines.join('\n');
}
