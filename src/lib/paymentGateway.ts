import {auth} from './firebase';
import {PaymentMethod} from '../types';

export interface GatewayConfigResponse {
  provider: 'razorpay';
  configured: boolean;
  keyId: string | null;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
  };
  handler: (response: RazorpaySuccessResponse) => void;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: {error?: {description?: string}}) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpaySdk(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {'Content-Type': 'application/json'};
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchGatewayConfig(): Promise<GatewayConfigResponse> {
  try {
    const res = await fetch('/api/payments/gateway-config', {
      headers: await getAuthHeaders(),
    });
    if (!res.ok) {
      return {provider: 'razorpay', configured: false, keyId: null};
    }
    const data = (await res.json()) as Partial<GatewayConfigResponse>;
    return {
      provider: 'razorpay',
      configured: Boolean(data.configured && data.keyId),
      keyId: data.keyId || null,
    };
  } catch {
    return {provider: 'razorpay', configured: false, keyId: null};
  }
}

export async function processRazorpayPayment(params: {
  amountInr: number;
  paymentType: 'booking_deposit' | 'monthly_rent';
  paymentMethod: PaymentMethod;
  roomId?: string;
  bookingId?: string;
  description: string;
  customerName?: string;
  customerEmail?: string;
}): Promise<{transactionRef: string; orderId: string}> {
  const headers = await getAuthHeaders();
  const orderRes = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      amount: Math.round(params.amountInr),
      paymentType: params.paymentType,
      roomId: params.roomId,
      bookingId: params.bookingId,
    }),
  });

  const orderData = (await orderRes.json().catch(() => ({}))) as {
    orderId?: string;
    amount?: number;
    currency?: string;
    keyId?: string;
    error?: string;
  };

  if (!orderRes.ok || !orderData.orderId || !orderData.keyId) {
    throw new Error(orderData.error || 'Could not initialize payment order.');
  }

  const loaded = await loadRazorpaySdk();
  if (!loaded || !window.Razorpay) {
    throw new Error('Unable to load Razorpay Checkout. Check your internet connection and retry.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const rzp = new window.Razorpay!({
      key: orderData.keyId!,
      amount: orderData.amount || Math.round(params.amountInr) * 100,
      currency: orderData.currency || 'INR',
      name: 'NearRoom',
      description: params.description.slice(0, 140),
      order_id: orderData.orderId!,
      prefill: {
        name: params.customerName || undefined,
        email: params.customerEmail || undefined,
      },
      notes: {
        preferredMethod: params.paymentMethod,
      },
      theme: {
        color: '#0D9488',
      },
      modal: {
        ondismiss: () => {
          if (!settled) {
            settled = true;
            reject(new Error('Payment window was closed before completion.'));
          }
        },
      },
      handler: async (response) => {
        try {
          const verifyHeaders = await getAuthHeaders();
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: verifyHeaders,
            body: JSON.stringify(response),
          });
          const verifyData = (await verifyRes.json().catch(() => ({}))) as {
            verified?: boolean;
            transactionRef?: string;
            orderId?: string;
            error?: string;
          };
          if (!verifyRes.ok || !verifyData.verified || !verifyData.transactionRef) {
            throw new Error(verifyData.error || 'Payment signature verification failed.');
          }
          settled = true;
          resolve({
            transactionRef: verifyData.transactionRef,
            orderId: verifyData.orderId || response.razorpay_order_id,
          });
        } catch (err) {
          settled = true;
          reject(err instanceof Error ? err : new Error('Payment verification failed.'));
        }
      },
    });

    rzp.on('payment.failed', (failure) => {
      if (!settled) {
        settled = true;
        reject(new Error(failure.error?.description || 'Payment failed at gateway.'));
      }
    });

    rzp.open();
  });
}
