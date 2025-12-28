import { v4 as uuid } from 'uuid';
import { fetchBars } from './price';

export type DetectedSignal = {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  confidence: number;
  reason: string;
  features: any;
};

function breakout(bars: any[]): DetectedSignal | null {
  if (bars.length < 20) return null;
  const recent = bars.slice(-20);
  const high20 = Math.max(...recent.map(b => b.h));
  const volAvg = recent.reduce((a, b) => a + b.v, 0) / recent.length;
  const last = bars[bars.length - 1];
  if (last.c > high20 * 1.001 && last.v > volAvg * 1.1) {
    return {
      id: uuid(),
      symbol: '',
      side: 'BUY',
      confidence: 0.85,
      reason: 'breakout_high20',
      features: { high20, lastClose: last.c, vol: last.v, volAvg }
    };
  }
  return null;
}

function pullback(bars: any[]): DetectedSignal | null {
  if (bars.length < 50) return null;
  const last = bars[bars.length - 1];
  const ma20 = bars.slice(-20).reduce((a, b) => a + b.c, 0) / 20;
  const ma50 = bars.slice(-50).reduce((a, b) => a + b.c, 0) / 50;
  if (ma20 <= ma50) return null;
  const dist = Math.abs(last.c - ma20) / ma20;
  if (dist < 0.002 && last.c > ma20) {
    return {
      id: uuid(),
      symbol: '',
      side: 'BUY',
      confidence: 0.8,
      reason: 'pullback_ma20_trend_up',
      features: { ma20, ma50, lastClose: last.c, dist }
    };
  }
  return null;
}

function momentum(bars: any[]): DetectedSignal | null {
  if (bars.length < 10) return null;
  const last = bars[bars.length - 1];
  const ma10 = bars.slice(-10).reduce((a, b) => a + b.c, 0) / 10;
  if (last.c > ma10 * 1.002) {
    return {
      id: uuid(),
      symbol: '',
      side: 'BUY',
      confidence: 0.78,
      reason: 'momentum_above_ma10',
      features: { ma10, lastClose: last.c }
    };
  }
  return null;
}

export async function detectForSymbol(symbol: string, presetBars?: any[]): Promise<{ signal: DetectedSignal | null; bars: any[] }> {
  const bars = presetBars && presetBars.length ? presetBars : await fetchBars(symbol, 60, '5Min');
  if (!bars || bars.length < 10) return { signal: null, bars };
  const detectors = [breakout, pullback, momentum];
  for (const det of detectors) {
    const sig = det(bars);
    if (sig) {
      sig.symbol = symbol;
      return { signal: sig, bars };
    }
  }
  return { signal: null, bars };
}

