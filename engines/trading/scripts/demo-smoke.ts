import axios from 'axios';
import { v4 as uuid } from 'uuid';

const base = process.env.TRADING_URL || 'http://localhost:4101';
const reconciler = process.env.RECONCILER_URL || 'http://localhost:4315';

async function main() {
  const account = await axios.post(`${base}/accounts`, { name: 'demo-account', base_currency: 'USD' }).then(r => r.data.account);
  const portfolio = await axios
    .post(`${base}/portfolios`, { account_id: account.id, name: 'demo-portfolio' })
    .then(r => r.data.portfolio);

  await axios.post(`${base}/risk/limits`, {
    account_id: account.id,
    limits: {
      max_position_pct_nav: 50,
      max_gross_exposure_pct_nav: 100,
      max_daily_loss: 5000,
      max_open_orders: 10,
      allowlist: ['AAPL'],
      nav_start: 100000
    }
  });

  await axios.post(`${base}/cash/seed`, { portfolio_id: portfolio.id, amount: 100000, reason: 'demo-seed' });
  await axios.post(`${base}/prices`, { symbol: 'AAPL', price: 100 });

  await axios.post(`${base}/signals`, { portfolio_id: portfolio.id, symbol: 'AAPL', side: 'BUY', strength: 0.7, source: 'demo' });

  const idem = uuid();
  const order = await axios
    .post(`${base}/orders`, {
      portfolio_id: portfolio.id,
      account_id: account.id,
      symbol: 'AAPL',
      side: 'BUY',
      type: 'MARKET',
      quantity: 10,
      idempotency_key: idem
    })
    .then(r => r.data.order);

  console.log('order created', order);
  await new Promise(res => setTimeout(res, 1500)); // allow outbox + broker-sim

  const orderDetail = await axios.get(`${base}/orders/${order.id}`).then(r => r.data);
  console.log('order detail', orderDetail);

  const portfolioSnap = await axios.get(`${base}/portfolio`, { params: { portfolio_id: portfolio.id } }).then(r => r.data);
  console.log('portfolio', portfolioSnap);

  const reconOk = await axios.post(`${reconciler}/reconcile/run`, { portfolio_id: portfolio.id }).then(r => r.data);
  console.log('reconcile (expected none)', reconOk);

  // inject mismatch via reconciler testing flag
  const reconMismatch = await axios
    .post(`${reconciler}/reconcile/run`, { portfolio_id: portfolio.id, inject_mismatch: true })
    .then(r => r.data);
  console.log('reconcile (with injected mismatch)', reconMismatch);
}

main().catch(err => {
  console.error(err.response?.data || err.message);
  process.exit(1);
});

