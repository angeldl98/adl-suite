import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bodyParser from 'body-parser';
import morgan from 'morgan';
import routes, { refreshSummary } from './internal/api/routes';
import fetch from 'node-fetch';

const app = express();
const port = Number(process.env.PORT || 4314);

app.use(helmet());
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));
app.use(morgan('combined'));

app.use(routes);

setInterval(async () => {
  try {
    await refreshSummary();
  } catch (err: any) {
    await fetch('http://core-observability:4312/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'insights.error', error: err?.message, ts: new Date().toISOString() })
    }).catch(() => {});
  }
}, 15000);

app.listen(port, () => {
  console.log(`core-insights listening on ${port}`);
  refreshSummary().catch(()=>{});
});
