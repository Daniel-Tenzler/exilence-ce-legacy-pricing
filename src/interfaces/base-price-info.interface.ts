export interface IBasePriceQuote {
  ilvl: number;
  influence?: string;
  chaos: number;
  count: number;
}

export interface IBasePriceInfo {
  baseName: string;
  exact: IBasePriceQuote;
  otherItemLevel?: IBasePriceQuote;
  otherInfluence?: IBasePriceQuote;
}
