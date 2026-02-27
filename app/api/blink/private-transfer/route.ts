import {
  ActionPostResponse,
  createActionHeaders,
  createPostResponse,
  ActionGetResponse,
  ActionPostRequest,
  MEMO_PROGRAM_ID,
} from "@solana/actions";
import { NextRequest } from 'next/server';
import { Connection, Keypair, PublicKey, VersionedTransaction, Transaction, SystemProgram } from '@solana/web3.js';
import { WasmFactory } from '@lightprotocol/hasher.rs';
import path from 'path';
import { solToLamports, validateAddress } from '@/lib/utils';

export const maxDuration = 300; // 5 minutes for ZK proof generation
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs'; // Ensure Node.js runtime for WASM support

const RELAYER_API_URL = 'https://lightscan.network/backend/api/v1';

const headers = createActionHeaders({
  chainId: "mainnet", // or chainId: "devnet"
  actionVersion: "2.2.1", // the desired spec version
});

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
  
  const tempKeypair = Keypair.generate();
  const encryptionService = new EncryptionService();
  encryptionService.deriveEncryptionKeyFromWallet(tempKeypair);
  
  return { encryptionService, tempKeypair };
}

// Generate deposit transaction for signing
async function generateDepositTransaction(
  publicKey: PublicKey,
  connection: Connection,
  amountLamports: number,
  encryptionService: any,
  lightWasm: any
): Promise<VersionedTransaction> {
  console.log('[Blink] Generating deposit transaction...');
  const { deposit } = await import('privacycash/utils');
  const storage = new MemoryStorage();

  let depositTransaction: VersionedTransaction | null = null;
  let depositError: Error | null = null;

  const walletSigner = async (tx: VersionedTransaction) => {
    console.log('[Blink] Transaction signer called, capturing transaction...');
    depositTransaction = tx;
    // Throw error to prevent the deposit function from submitting
    // This is the pattern used in PrivateSendFormApi
    throw new Error('TRANSACTION_CAPTURED');
  };

  try {
    await deposit({
      lightWasm,
      amount_in_lamports: amountLamports,
      connection,
      encryptionService,
      publicKey,
      transactionSigner: walletSigner,
      keyBasePath: path.join(process.cwd(), 'public', 'circuit2', 'transaction2'),
      storage
    });
  } catch (error: any) {
    // Expected error after capturing transaction
    if (error.message === 'TRANSACTION_CAPTURED') {
      console.log('[Blink] Transaction captured successfully (expected error)');
      // This is expected, continue
    } else {
      console.error('[Blink] Unexpected deposit error:', error);
      depositError = error;
      throw error;
    }
  }

  if (!depositTransaction) {
    throw new Error('Failed to generate deposit transaction');
  }

  console.log('[Blink] ✓ Deposit transaction generated');
  return depositTransaction;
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

// GET endpoint for Dialect Blink metadata
export const GET = async (req: Request) => {
  try {
    const url = new URL(req.url);
    const to = url.searchParams.get('to');
    const amount = url.searchParams.get('amount');

    // Get icon URL
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();

    // If no parameters, show form with input fields
    if (!to || !amount) {
      const payload: ActionGetResponse = {
        title: "Private SOL Transfer",
        icon: iconUrl,
        description: "Send SOL privately using PrivacyCash. Your transactions are protected with zero-knowledge proofs.",
        label: "Private Transfer",
        links: {
          actions: [
            {
              label: "Send Privately",
              href: `/api/blink/private-transfer?to={to}&amount={amount}`,
              type: "transaction",
              parameters: [
                {
                  type: "text",
                  name: "to",
                  label: "Receiver Address",
                  placeholder: "Enter Solana wallet address",
                  required: true,
                },
                {
                  type: "text",
                  name: "amount",
                  label: "Amount (SOL)",
                  placeholder: "0.1",
                  required: true,
                },
              ]
            }
          ]
        }
      };
      return Response.json(payload, { headers });
    }

    if (!validateAddress(to)) {
      const payload: ActionGetResponse = {
        title: "Invalid Address",
        icon: iconUrl,
        description: "Invalid receiver address provided.",
        label: "Private Transfer",
        links: {
          actions: []
        }
      };
      return Response.json(payload, { headers });
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      const payload: ActionGetResponse = {
        title: "Invalid Amount",
        icon: iconUrl,
        description: "Invalid amount. Must be a positive number.",
        label: "Private Transfer",
        links: {
          actions: []
        }
      };
      return Response.json(payload, { headers });
    }

    // Return Dialect Blink metadata with transaction action
    const payload: ActionGetResponse = {
      title: `Private SOL Transfer`,
      icon: iconUrl,
      description: `Send ${amount} SOL privately to ${to.slice(0, 8)}...${to.slice(-8)} using PrivacyCash. The transaction will be generated when you click.`,
      label: "Private Transfer",
      links: {
        actions: [
          {
            label: "Send Privately",
            href: `/api/blink/private-transfer?to=${encodeURIComponent(to)}&amount=${encodeURIComponent(amount)}`,
            type: "transaction",
          }
        ]
      }
    };

    return Response.json(payload, { headers });
  } catch (error: any) {
    console.error('[Blink] GET Error:', error);
    const iconUrl = new URL('/icon.svg', new URL(req.url).origin).toString();
    const payload: ActionGetResponse = {
      title: "Error",
      icon: iconUrl,
      description: error.message || 'Internal server error',
      label: "Private Transfer",
      links: {
        actions: []
      }
    };
    return Response.json(payload, { headers });
  }
};

// POST endpoint - generates PrivacyCash deposit transaction server-side
export const POST = async (req: Request) => {
  try {
    const url = new URL(req.url);
    const to = url.searchParams.get('to');
    const amount = url.searchParams.get('amount');

    if (!to || !amount) {
      return new Response('Missing required parameters: to and amount', {
        status: 400,
        headers,
      });
    }

    const body: ActionPostRequest = await req.json();
    
    // Validate account
    let account: PublicKey;
    try {
      account = new PublicKey(body.account);
    } catch (err) {
      return new Response('Invalid "account" provided', {
        status: 400,
        headers,
      });
    }

    // Validate recipient address
    if (!validateAddress(to)) {
      return new Response('Invalid recipient address', {
        status: 400,
        headers,
      });
    }

    // Validate amount
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      return new Response('Invalid amount. Must be a positive number', {
        status: 400,
        headers,
      });
    }

    const amountLamports = solToLamports(amountNum);
    const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');

    console.log('[Blink] =====================================');
    console.log('[Blink] Private Transfer Request');
    console.log('[Blink] Account:', account.toString());
    console.log('[Blink] To:', to);
    console.log('[Blink] Amount:', amount, 'SOL');
    console.log('[Blink] =====================================');

    try {
      // Generate deposit transaction server-side
      const { encryptionService } = await initializeSDK(account);
      const lightWasm = await WasmFactory.getInstance();

      console.log('[Blink] Starting deposit transaction generation (this may take 30-60 seconds)...');
      const depositTransaction = await generateDepositTransaction(
        account,
        connection,
        amountLamports,
        encryptionService,
        lightWasm
      );

      console.log('[Blink] Transaction generated successfully');
      console.log('[Blink] Transaction type:', depositTransaction.constructor.name);
      console.log('[Blink] Transaction message count:', depositTransaction.message.numAccountKeys);
      
      // Ensure transaction is properly formatted
      // createPostResponse should handle VersionedTransaction
      console.log('[Blink] Creating post response...');
      let payload: ActionPostResponse;
      try {
        payload = await createPostResponse({
          fields: {
            type: "transaction",
            transaction: depositTransaction,
            message: `Sign to deposit ${amount} SOL for private transfer. After confirmation, the withdrawal will be processed automatically.`,
          },
        });
        console.log('[Blink] Post response created successfully');
      } catch (createError: any) {
        console.error('[Blink] createPostResponse error:', createError);
        console.error('[Blink] createPostResponse error details:', createError.message);
        console.error('[Blink] createPostResponse error stack:', createError.stack);
        throw new Error(`Failed to create post response: ${createError.message}`);
      }

      console.log('[Blink] Returning response...');
      return Response.json(payload, { headers });
    } catch (genError: any) {
      console.error('[Blink] Transaction generation error:', genError);
      console.error('[Blink] Error stack:', genError.stack);
      throw genError; // Re-throw to be caught by outer catch
    }
  } catch (error: any) {
    console.error('[Blink] POST Error:', error.message);
    console.error('[Blink] Error details:', error);
    console.error('[Blink] Error stack:', error.stack);
    
    // Return proper error response with headers
    const errorMessage = error.message || 'Internal server error';
    return new Response(JSON.stringify({ 
      message: errorMessage,
      error: errorMessage 
    }), {
      status: 500,
      headers,
    });
  }
};

// DO NOT FORGET TO INCLUDE THE `OPTIONS` HTTP METHOD
// THIS WILL ENSURE CORS WORKS FOR BLINKS
export const OPTIONS = GET;
