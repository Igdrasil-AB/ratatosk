export interface PageInvoice {
  id: string;
  number: string;
  date_text: string;
  amount_text: string;
  pdf_url?: string;
}
export type PageConfig = Record<string, unknown>;
export function row(invoice: PageInvoice, config: PageConfig): string;
export function listShell(rows: string, config: PageConfig): string;
