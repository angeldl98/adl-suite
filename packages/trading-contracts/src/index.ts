export type OrderSide = 'BUY' | 'SELL';
export type OrderType = 'MARKET' | 'LIMIT';
export type OrderStatus =
  | 'NEW'
  | 'RISK_APPROVED'
  | 'RISK_REJECTED'
  | 'SENT'
  | 'ACK'
  | 'PARTIAL'
  | 'FILLED'
  | 'COMPLETED'
  | 'CANCELLED';

export type OrderEventType =
  | 'ORDER_CREATED'
  | 'RISK_APPROVED'
  | 'RISK_REJECTED'
  | 'ORDER_SENT'
  | 'ORDER_ACK'
  | 'ORDER_FILLED'
  | 'ORDER_COMPLETED'
  | 'ORDER_CANCELLED';

export type SignalPayload = {
  id: string;
  portfolioId: string;
  symbol: string;
  side: OrderSide;
  strength?: number;
  source?: string;
  note?: string;
  createdAt: string;
};

export type OrderInput = {
  portfolioId: string;
  accountId: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number | null;
  idempotencyKey: string;
  signalId?: string;
};

export type OrderView = OrderInput & {
  id: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
};

export type RiskDecision = {
  allow: boolean;
  reason?: string;
  breachedRules?: string[];
  metrics: {
    nav: number;
    cash: number;
    grossExposure: number;
    positionExposure: number;
    projectedGrossExposure: number;
    projectedPositionExposure: number;
  };
};

export type PriceSnapshot = {
  symbol: string;
  price: number;
  asOf: string;
  source?: string;
};

export const EventTopics = {
  trading: {
    signalCreated: 'trading.signal.created',
    signalDetected: 'trading.signal.detected',
    signalApproved: 'trading.signal.approved',
    signalRejected: 'trading.signal.rejected',
    orderCreated: 'trading.order.created',
    orderRiskApproved: 'trading.order.risk_approved',
    orderRiskRejected: 'trading.order.risk_rejected',
    orderSent: 'trading.order.sent',
    orderAck: 'trading.order.ack',
    orderFill: 'trading.order.fill',
    orderRejected: 'trading.order.rejected'
  },
  portfolio: {
    positionUpdated: 'portfolio.position.updated',
    equityUpdated: 'portfolio.equity.updated'
  },
  risk: {
    breach: 'risk.breach'
  },
  reconcile: {
    orderMismatch: 'reconcile.order.mismatch',
    positionMismatch: 'reconcile.position.mismatch',
    cashMismatch: 'reconcile.cash.mismatch'
  }
} as const;

export const RiskRules = {
  MAX_POSITION_PCT_NAV: 'max_position_pct_nav',
  MAX_GROSS_EXPOSURE_PCT_NAV: 'max_gross_exposure_pct_nav',
  MAX_DAILY_LOSS: 'max_daily_loss',
  MAX_OPEN_ORDERS: 'max_open_orders',
  ALLOWLIST: 'allowlist',
  DENYLIST: 'denylist'
} as const;

