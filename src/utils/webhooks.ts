import { WebhookConfig } from '../types';

export interface WebhookPurchaseData {
  type: 'purchase';
  customer: {
    name: string;
    phone: string;
  };
  purchase: {
    amount: number;
    points_earned: number;
  };
  store: {
    name: string;
  };
  timestamp: string;
}

export interface WebhookRequestData {
  type: 'request_approved';
  customer: {
    name: string;
    phone: string;
  };
  request: {
    product: string;
    approved_at: string;
    expires_at: string;
  };
  store: {
    name: string;
  };
}

export interface WebhookBirthdayData {
  type: 'birthday';
  customer: {
    name: string;
    phone: string;
    last_purchase?: string;
  };
  message: string;
  credits_amount: number;
  store: {
    name: string;
  };
}

export type WebhookData = WebhookPurchaseData | WebhookRequestData | WebhookBirthdayData;

export async function sendWebhook(url: string, data: WebhookData): Promise<boolean> {
  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Fideliza.AI-Webhook/1.0',
      },
      body: JSON.stringify(data),
      mode: 'no-cors', // Allow cross-origin requests
    });

    // With no-cors mode, we can't read the response, so we assume success if no error was thrown
    console.log(`✅ Webhook enviado com sucesso para: ${url}`);
    return true;
  } catch (error) {
    console.error(`❌ Erro ao enviar webhook para ${url}:`, error);
    return false;
  }
}

export async function triggerPurchaseWebhook(
  config: WebhookConfig,
  customerName: string,
  customerPhone: string,
  amount: number,
  pointsEarned: number,
  storeName: string
): Promise<void> {
  if (!config.purchases.enabled || !config.purchases.url) {
    return;
  }

  const webhookData: WebhookPurchaseData = {
    type: 'purchase',
    customer: {
      name: customerName,
      phone: customerPhone,
    },
    purchase: {
      amount,
      points_earned: pointsEarned,
    },
    store: {
      name: storeName,
    },
    timestamp: new Date().toISOString(),
  };

  await sendWebhook(config.purchases.url, webhookData);
}

export async function triggerRequestWebhook(
  config: WebhookConfig,
  customerName: string,
  customerPhone: string,
  productName: string,
  storeName: string,
  expiresAt?: Date
): Promise<void> {
  if (!config.requests.enabled || !config.requests.url) {
    return;
  }

  const webhookData: WebhookRequestData = {
    type: 'request_approved',
    customer: {
      name: customerName,
      phone: customerPhone,
    },
    request: {
      product: productName,
      approved_at: new Date().toISOString(),
      expires_at: expiresAt ? expiresAt.toISOString() : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    },
    store: {
      name: storeName,
    },
  };

  await sendWebhook(config.requests.url, webhookData);
}

export async function triggerBirthdayWebhook(
  config: WebhookConfig,
  customerName: string,
  customerPhone: string,
  storeName: string,
  lastPurchase?: string
): Promise<void> {
  if (!config.birthdays.enabled || !config.birthdays.url) {
    return;
  }

  const message = config.birthdays.message
    .replace('{nome_do_cliente}', customerName)
    .replace('{valor_de_creditos}', config.birthdays.creditsAmount.toString());

  const webhookData: WebhookBirthdayData = {
    type: 'birthday',
    customer: {
      name: customerName,
      phone: customerPhone,
      last_purchase: lastPurchase,
    },
    message,
    credits_amount: config.birthdays.creditsAmount,
    store: {
      name: storeName,
    },
  };

  await sendWebhook(config.birthdays.url, webhookData);
}
