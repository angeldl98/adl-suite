import axios from 'axios';

type Bar = { t: string; o: number; h: number; l: number; c: number; v: number };

export async function fetchBars(symbol: string, limit = 50, timeframe = '5Min'): Promise<Bar[]> {
  const key = process.env.ALPACA_KEY_ID;
  const secret = process.env.ALPACA_SECRET_KEY;
  const dataBase = (process.env.ALPACA_DATA_URL || 'https://data.alpaca.markets').replace(/\/+$/, '');
  if (!key || !secret) throw new Error('alpaca_keys_missing');
  const url = `${dataBase}/v2/stocks/${symbol}/bars`;
  const res = await axios.get(url, {
    params: { timeframe, limit },
    headers: { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret }
  });
  return (res.data?.bars || []).map((b: any) => ({
    t: b.t,
    o: Number(b.o),
    h: Number(b.h),
    l: Number(b.l),
    c: Number(b.c),
    v: Number(b.v)
  }));
}

