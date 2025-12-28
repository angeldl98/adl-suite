import { Pool } from 'pg';

const DEFAULT_URL = 'postgres://adl:60DBhWsncNzkTpTb8L8oEBNBtmOCCZwh@adl-postgres:5432/adl_core';
const connectionString = process.env.TRADING_DATABASE_URL || process.env.DATABASE_URL || DEFAULT_URL;

export const pool = new Pool({ connectionString });

