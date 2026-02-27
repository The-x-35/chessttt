import { NextRequest, NextResponse } from 'next/server';
import { Connection, PublicKey } from '@solana/web3.js';
import { WasmFactory } from '@lightprotocol/hasher.rs';
import path from 'path';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const RELAYER_API_URL = 'https://lightscan.network/backend/api/v1';

// In-memory storage stub for SDK
class MemoryStorage implements Storage {
  private store: Map<string, string> = new Map();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.get(key) || null;
  }

  key(index: number): string | null {
    const keys = Array.from(this.store.keys());
    return keys[index] || null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

// Helper function to initialize PrivacyCash SDK components
async function initializeSDK(publicKey: PublicKey) {
  const { EncryptionService } = await import('privacycash/utils');
  const { Keypair } = await import('@solana/web3.js');
  
  const tempKeypair = Keypair.generate();
  const encryptionService = new EncryptionService();
  encryptionService.deriveEncryptionKeyFromWallet(tempKeypair);
  
  return { encryptionService, tempKeypair };
}

// Function to relay deposit to indexer
async function relayDepositToIndexer(signedTransaction: string, publicKey: PublicKey): Promise<string> {
  console.log('[Blink] Relaying SOL deposit to indexer...');
  const response = await fetch(`${RELAYER_API_URL}/deposit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      signedTransaction,
      senderAddress: publicKey.toString()
    })
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Deposit relay failed: ${errorText}`);
  }

  const result = await response.json() as { signature: string, success: boolean };
  console.log('[Blink] ✓ Deposit submitted:', result.signature);
  return result.signature;
}

// Function to submit withdraw to indexer
async function submitWithdrawToIndexer(params: any): Promise<string> {
  console.log('[Blink] Submitting SOL withdraw to indexer...');
  const response = await fetch(`${RELAYER_API_URL}/withdraw`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params)
  });

  if (!response.ok) {
    const errorData = await response.json() as { error?: string };
    throw new Error(errorData.error || 'Withdraw submission failed');
  }

  const result = await response.json() as { signature: string, success: boolean };
  console.log('[Blink] ✓ Withdraw submitted:', result.signature);
  return result.signature;
}

// Prepare withdraw parameters (SOL)
async function prepareWithdraw(
  publicKey: PublicKey,
  connection: Connection,
  amount: number,
  recipientAddress: string,
  encryptionService: any,
  lightWasm: any
): Promise<any> {
  console.log('[Blink] Preparing SOL withdraw...');
  const { withdraw } = await import('privacycash/utils');
  const storage = new MemoryStorage();
  const recipient = new PublicKey(recipientAddress);

  const originalFetch = global.fetch;
  let capturedParams: any = null;

  try {
    global.fetch = async (url: any, options: any) => {
      if (typeof url === 'string' && url.includes('/withdraw')) {
        const body = JSON.parse(options.body);
        capturedParams = body;
        return new Response(JSON.stringify({ signature: 'mock', success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return originalFetch(url, options);
    };

    await withdraw({
      recipient,
      lightWasm,
      storage,
      publicKey,
      connection,
      amount_in_lamports: amount,
      encryptionService,
      keyBasePath: path.join(process.cwd(), 'public', 'circuit2', 'transaction2')
    });

    if (capturedParams) {
      console.log('[Blink] ✓ SOL withdraw params prepared');
      return capturedParams;
    }
  } finally {
    global.fetch = originalFetch;
  }

  throw new Error('Failed to prepare withdraw parameters');
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { signedTransaction, to, amount, publicKey: publicKeyStr } = body;

    if (!signedTransaction || !to || !amount || !publicKeyStr) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const publicKey = new PublicKey(publicKeyStr);
    const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');

    // STEP 1: Submit deposit
    console.log('[Blink] [1/4] Submitting deposit transaction...');
    const depositSignature = await relayDepositToIndexer(signedTransaction, publicKey);

    // STEP 2: Wait for settlement
    console.log('[Blink] [2/4] Waiting 2 seconds for deposit settlement...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // STEP 3: Prepare withdrawal
    console.log('[Blink] [3/4] Preparing automatic withdrawal...');
    const { encryptionService } = await initializeSDK(publicKey);
    const lightWasm = await WasmFactory.getInstance();

    const withdrawParams = await prepareWithdraw(
      publicKey,
      connection,
      amount,
      to,
      encryptionService,
      lightWasm
    );

    // STEP 4: Submit withdrawal
    console.log('[Blink] [4/4] Submitting withdrawal...');
    const withdrawSignature = await submitWithdrawToIndexer(withdrawParams);

    console.log('[Blink] =====================================');
    console.log('[Blink] ✓ Private Transfer Complete!');
    console.log('[Blink] Deposit:', depositSignature);
    console.log('[Blink] Withdraw:', withdrawSignature);
    console.log('[Blink] =====================================');

    return NextResponse.json({
      success: true,
      depositSignature,
      withdrawSignature
    });
  } catch (error: any) {
    console.error('[Blink] Submit Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
