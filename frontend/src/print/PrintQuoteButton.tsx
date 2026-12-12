import { LoaderCircle, Printer } from 'lucide-react';
import { useState } from 'react';
import { quoteCode, type PrintableQuote } from './quotePrint';

interface Props {
  load: () => Promise<PrintableQuote>;
  disabled?: boolean;
  disabledReason?: string;
  label?: string;
}

function openPreview() {
  const origin = window.location.origin;
  const tab = window.open(import.meta.env.BASE_URL + 'quote-preview.html', '_blank');
  if (!tab) return null;
  const ready = new Promise<boolean>(resolve => {
    function finish(success: boolean) {
      window.removeEventListener('message', received);
      window.clearTimeout(timeout);
      resolve(success);
    }
    function received(event: MessageEvent) {
      if (event.source === tab && event.origin === origin && event.data?.type === 'stoneform:quote-preview-ready') finish(true);
    }
    const timeout = window.setTimeout(() => finish(false), 12000);
    window.addEventListener('message', received);
  });
  const send = (message: { error: string } | { url: string; filename: string; code: string }) => {
    tab.postMessage({ type: 'stoneform:quote-pdf', ...message }, origin);
  };
  return { tab, ready, send };
}

function releaseWhenClosed(tab: Window, url: string) {
  const timer = window.setInterval(() => {
    if (!tab.closed) return;
    window.clearInterval(timer);
    URL.revokeObjectURL(url);
  }, 2000);
}

export function PrintQuoteButton({ load, disabled, disabledReason, label }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function print() {
    const viewer = openPreview();
    setBusy(true);
    setError('');
    try {
      const [quote, { generateQuotePdf }] = await Promise.all([load(), import('./generateQuotePdf')]);
      if (viewer?.tab.closed) return;
      const code = quoteCode(quote);
      const filename = 'stoneform-' + code.toLowerCase() + '.pdf';
      const bytes = await generateQuotePdf(quote);
      if (viewer?.tab.closed) return;
      if (viewer && !await viewer.ready) throw new Error('The preview tab did not load. Try printing again.');
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (viewer) {
        viewer.send({ url, filename, code });
        releaseWhenClosed(viewer.tab, url);
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'The quote PDF could not be prepared.';
      setError(message);
      if (viewer && !viewer.tab.closed && await viewer.ready) viewer.send({ error: message });
    } finally {
      setBusy(false);
    }
  }

  return <div className="quote-print-action">
    <button type="button" className="button secondary print-quote-button"
      title={disabled ? disabledReason : 'Open a two-page quote PDF'}
      aria-label={busy ? 'Preparing quote PDF' : label ?? 'Print quote'}
      disabled={disabled || busy} onClick={() => { void print(); }}>
      {busy ? <LoaderCircle className="print-spinner" size={16} /> : <Printer size={16} />}
      <span>{busy ? 'Preparing…' : 'Print quote'}</span>
    </button>
    {error && <span className="print-message notice error" role="alert">{error}</span>}
  </div>;
}
