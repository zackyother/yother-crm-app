// Reads a whole list. Supabase hands over at most 1,000 rows at a time and says nothing about the rest,
// so a long list is read in pages. Give the question an order that never ties (end with the id).
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
export async function everyRow<T>(ask: () => { range: (from: number, to: number) => Page<T> }, size = 1000): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await ask().range(rows.length, rows.length + size - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}
