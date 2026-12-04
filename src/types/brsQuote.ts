export type BrsQuote = Partial<Record<'pc' | 'mv' | 'z' | 'eps' | 'pe' | 'pmin_1y' | 'pmax_1y' | 'pcp', number>>
  & { date?: string; observedOn?: string; m_board?: string };
