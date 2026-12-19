import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-[#111418] hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        ホーム画面に追加
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/14 transition-colors whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5" />
          ホームに追加
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-white/15 bg-[#161a20] p-5 text-slate-100 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <h3 className="text-sm font-semibold">iPad / iPhone 全画面起動</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="閉じる"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                <li>1. Safariのツールバーにある「共有」ボタンをタップします。</li>
                <li>2. メニューを下へスクロールし「ホーム画面に追加」を選択します。</li>
                <li>3. 追加されたアイコンから起動すると、アドレスバー無しの全画面で表示されます。</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[40px] rounded-lg bg-amber-500 text-xs font-semibold text-[#111418] hover:bg-amber-400 transition-colors"
              >
                閉じる
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
