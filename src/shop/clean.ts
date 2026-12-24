// Sales that were written down wrong, and the step that puts them right again in a query.
/** Which kinds of slips each one gets wrong. */
const SPOILS: Record<string, string[]> = {
  copied: ['count', 'bought', 'favorite', 'unshipped', 'owes', 'kits', 'passed', 'complete', 'supplied', 'net', 'cameback', 'since'],
  named: ['bought', 'buyers', 'favorite', 'unshipped', 'owes', 'passed', 'complete', 'net', 'since', 'before', 'again'],
  tests: ['count', 'buyers', 'quiet', 'streak', 'kits', 'supplied'],
  blank: ['count', 'bought', 'favorite', 'owes', 'kits', 'passed', 'complete', 'supplied', 'net', 'since'],
};
/** The ones where the mistake nearly always changes the answer. */
const SURE: Record<string, string[]> = { copied: ['count', 'bought', 'unshipped', 'owes', 'supplied', 'net', 'since'], named: ['bought', 'buyers', 'favorite', 'unshipped', 'owes', 'passed', 'net', 'since'], tests: ['count', 'buyers', 'supplied'], blank: ['count', 'bought', 'owes', 'supplied', 'net', 'since'] };
/** The dirt in sales that matters for this kind of slip. */
export const spoiledBy = (job: string, ids: string[]) => ids.filter((x) => SPOILS[x]?.includes(job)), surely = (id: string, job: string) => !!SURE[id]?.includes(job);
/** `clean_sales`, for in a `with`. `columns` are the ones the rest of the query needs. */
export function salesStep(dirt: string[], columns: string[]): string {
  const has = (x: string) => dirt.includes(x), own = has('copied') && !columns.includes('receipt') ? ['receipt', ...columns] : columns;
  return `clean_sales as (\n    select${has('copied') ? ' distinct' : ''}\n        ${own.map((c) => (c === 'customer' && has('named') ? 'lower(trim(customer)) as customer' : c === 'qty' && has('blank') ? 'coalesce(qty, 1) as qty' : c)).join(',\n        ')}\n    from sales${has('tests') ? "\n    where customer <> 'test'" : ''}\n)`;
}
/** The same query on clean sales. */
export function cleaned(sql: string, dirt: string[], columns: string[]): string {
  if (!dirt.length) return sql; let to = sql.replace(/\bsales\b/g, 'clean_sales');
  if (dirt.includes('named')) to = to.replace(/(?<!members\.)\bcustomer = '[^']*'/g, (x) => x.toLowerCase()).replace(/(?<!members\.)\bcustomer in \([^)]*\)/g, (x) => x.toLowerCase()).replace(/= members\.customer/g, '= lower(members.customer)');
  return `with ${salesStep(dirt, columns)}${to.startsWith('with ') ? `,\n\n${to.slice(5)}` : `\n\n${to}`}`;
}
