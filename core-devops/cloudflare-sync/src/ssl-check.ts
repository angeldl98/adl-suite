import axios from 'axios';

async function checkUrl(url: string): Promise<void> {
  try {
    const resp = await axios.get(url, { timeout: 8000, validateStatus: () => true });
    console.log(`SSL check ${url}: status ${resp.status}`);
  } catch (err) {
    console.warn(`SSL check failed for ${url}`);
  }
}

export async function sslCheck(domains: string[]): Promise<void> {
  for (const d of domains) {
    await checkUrl(`https://${d}`);
  }
}
