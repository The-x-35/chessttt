'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Connection, PublicKey, VersionedTransaction } from '@solana/web3.js';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { solToLamports } from '@/lib/utils';

export default function GenerateTxPage() {
  const searchParams = useSearchParams();
  const { publicKey, signTransaction, connected } = useWallet();
  const { connection } = useConnection();
  const [status, setStatus] = useState<'idle' | 'loading' | 'generating' | 'signing' | 'submitting' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [depositSignature, setDepositSignature] = useState<string | null>(null);
  const [withdrawSignature, setWithdrawSignature] = useState<string | null>(null);

  const to = searchParams.get('to');
  const amount = searchParams.get('amount');

  useEffect(() => {
    if (!connected || !publicKey || !to || !amount) {
      return;
    }

    const generateAndSubmit = async () => {
      try {
        setStatus('generating');
        setMessage('Generating ZK proof (this may take 30-60 seconds)...');

        const { deposit } = await import('privacycash/utils');
        const { WasmFactory } = await import('@lightprotocol/hasher.rs');
        const { EncryptionService } = await import('privacycash/utils');
        const { Keypair } = await import('@solana/web3.js');

        const lightWasm = await WasmFactory.getInstance();
        const tempKeypair = Keypair.generate();
        const encryptionService = new EncryptionService();
        encryptionService.deriveEncryptionKeyFromWallet(tempKeypair);

        const amountLamports = solToLamports(parseFloat(amount));
        let depositTransaction: VersionedTransaction | null = null;

        const walletSigner = async (tx: VersionedTransaction) => {
          depositTransaction = tx;
          throw new Error('TRANSACTION_CAPTURED');
        };

        try {
          await deposit({
            lightWasm,
            amount_in_lamports: amountLamports,
            connection: connection!,
            encryptionService,
            publicKey,
            transactionSigner: walletSigner,
            keyBasePath: '/circuit2/transaction2',
            storage: typeof window !== 'undefined' ? window.localStorage : ({} as any)
          });
        } catch (error: any) {
          if (error.message !== 'TRANSACTION_CAPTURED') {
            throw error;
          }
        }

        if (!depositTransaction) {
          throw new Error('Failed to generate deposit transaction');
        }

        setStatus('signing');
        setMessage('Please sign the deposit transaction...');
        const signedTx = await signTransaction!(depositTransaction);

        setStatus('submitting');
        setMessage('Submitting deposit and processing withdrawal...');

        const signedTxBase64 = Buffer.from(signedTx.serialize()).toString('base64');

        const response = await fetch('/api/blink/private-transfer/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            signedTransaction: signedTxBase64,
            to,
            amount: amountLamports,
            publicKey: publicKey.toString()
          })
        });

        const result = await response.json();
        if (!result.success) {
          throw new Error(result.error || 'Submission failed');
        }

        setDepositSignature(result.depositSignature);
        setWithdrawSignature(result.withdrawSignature);
        setStatus('success');
        setMessage(`Successfully sent ${amount} SOL privately!`);
      } catch (error: any) {
        setStatus('error');
        setMessage(error.message || 'Transaction failed');
        console.error('Error:', error);
      }
    };

    generateAndSubmit();
  }, [connected, publicKey, to, amount, connection, signTransaction]);

  if (!to || !amount) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-white">
        <div className="text-center">
          <h1 className="text-2xl mb-4">Missing Parameters</h1>
          <p>Please provide 'to' and 'amount' parameters</p>
        </div>
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-white">
        <div className="text-center">
          <h1 className="text-2xl mb-4">Wallet Not Connected</h1>
          <p>Please connect your wallet to continue</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black flex items-center justify-center text-white">
      <div className="text-center max-w-md">
        <h1 className="text-2xl mb-4">Private SOL Transfer</h1>
        <p className="mb-2">To: {to.slice(0, 8)}...{to.slice(-8)}</p>
        <p className="mb-6">Amount: {amount} SOL</p>

        {status === 'generating' && (
          <div>
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-500 mx-auto mb-4"></div>
            <p>{message}</p>
          </div>
        )}

        {status === 'signing' && (
          <div>
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-500 mx-auto mb-4"></div>
            <p>{message}</p>
          </div>
        )}

        {status === 'submitting' && (
          <div>
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-500 mx-auto mb-4"></div>
            <p>{message}</p>
          </div>
        )}

        {status === 'success' && (
          <div className="text-green-400">
            <p className="mb-4">{message}</p>
            {depositSignature && (
              <a
                href={`https://solscan.io/tx/${depositSignature}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline block mb-2"
              >
                View Deposit →
              </a>
            )}
            {withdrawSignature && (
              <a
                href={`https://solscan.io/tx/${withdrawSignature}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-green-400 hover:underline block"
              >
                View Withdrawal →
              </a>
            )}
          </div>
        )}

        {status === 'error' && (
          <div className="text-red-400">
            <p>{message}</p>
          </div>
        )}
      </div>
    </div>
  );
}
