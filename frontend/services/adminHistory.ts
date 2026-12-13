// Immutable receipts only. A duplicate UUID must never silently change its body.
const canonical = (value: any): string => value === null || typeof value !== 'object' ? JSON.stringify(value) :
  Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']' :
    '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
export function mergeAdminHistory<T extends { operation_id: string }>(current: T[], incoming: T[]): T[] {
  const result = [...current], known = new Map(current.map(row => [row.operation_id, row]));
  for (const row of incoming) {
    const previous = known.get(row.operation_id);
    if (previous && canonical(previous) !== canonical(row)) throw Error('Conflicting immutable history');
    if (!previous) { result.push(row); known.set(row.operation_id, row); }
  }
  return result;
}
