'use client';

import { useState } from 'react';

export default function Home() {
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [blinkUrl, setBlinkUrl] = useState('');

  const generateBlinkUrl = () => {
    if (!to || !amount) {
      alert('Please enter receiver address and amount');
      return;
    }

    // Validate Solana address (basic check)
    if (to.length < 32 || to.length > 44) {
      alert('Invalid Solana address');
      return;
    }

    // Validate amount
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Invalid amount. Must be a positive number');
      return;
    }

    // Get current origin
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = `${origin}/api/blink/private-transfer?to=${encodeURIComponent(to)}&amount=${encodeURIComponent(amount)}`;
    setBlinkUrl(url);
  };

  const copyBlinkUrl = () => {
    if (blinkUrl) {
      navigator.clipboard.writeText(blinkUrl);
      alert('Blink URL copied to clipboard!');
    }
  };

  return (
    <div>
      <section className="relative h-screen bg-black pt-12 overflow-hidden sm:pt-16">
        <div className="relative px-4 mx-auto sm:px-6 lg:px-8 max-w-7xl">
          <div className="max-w-4xl mx-auto text-center">
            <p className="text-sm font-normal tracking-widest uppercase">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-500 to-pink-500 text-2xl">
                🔒 Private & Secure
              </span>
            </p>
            <h1 className="mt-8 text-4xl font-normal text-white sm:text-5xl lg:text-6xl xl:text-7xl">
              Private SOL Transfer
            </h1>
            <p className="mt-6 text-lg text-gray-400 max-w-2xl mx-auto">
              Send SOL privately using PrivacyCash. Your transactions are protected with zero-knowledge proofs.
            </p>

            <div className="mt-12 max-w-md mx-auto space-y-4">
              <div>
                <label className="block text-left text-sm font-medium text-gray-300 mb-2">
                  Receiver Address
                </label>
                <input
                  type="text"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  placeholder="Enter Solana wallet address"
                  className="w-full px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-left text-sm font-medium text-gray-300 mb-2">
                  Amount (SOL)
                </label>
                <input
                  type="number"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.1"
                  className="w-full px-4 py-3 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="flex flex-col items-center justify-center pt-4 space-y-4">
                <div className="relative inline-flex items-center justify-center sm:w-auto group">
                  <div className="absolute transition-all duration-200 rounded-full -inset-px bg-gradient-to-r from-purple-500 to-pink-500 group-hover:shadow-lg group-hover:shadow-purple-500/50"></div>
                  <button
                    onClick={generateBlinkUrl}
                    className="relative inline-flex items-center justify-center px-8 py-3 text-base font-normal text-white bg-black border border-transparent rounded-full"
                  >
                    Generate Blink URL
                  </button>
                </div>

                {blinkUrl && (
                  <div className="w-full space-y-2">
                    <div className="p-4 bg-gray-900 border border-gray-700 rounded-lg">
                      <p className="text-xs text-gray-400 mb-2">Your Blink URL:</p>
                      <p className="text-sm text-white break-all">{blinkUrl}</p>
                    </div>
                    <button
                      onClick={copyBlinkUrl}
                      className="w-full px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors"
                    >
                      Copy URL
                    </button>
                    <div className="relative inline-flex items-center justify-center w-full group">
                      <div className="absolute transition-all duration-200 rounded-full -inset-px bg-gradient-to-r from-purple-500 to-pink-500 group-hover:shadow-lg group-hover:shadow-purple-500/50"></div>
                      <a
                        href={`https://dial.to/?action=solana-action%3A${encodeURIComponent(blinkUrl)}&cluster=mainnet`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative inline-flex items-center justify-center w-full px-8 py-3 text-base font-normal text-white bg-black border border-transparent rounded-full"
                      >
                        Open in Dialect →
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-16 text-sm text-gray-500">
              <p>Powered by PrivacyCash & Dialect Blinks</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
