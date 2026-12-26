import { useEffect, useMemo, useState } from 'react';
import { Modal, useToast } from './ui';
import { canShareFile, downloadBlob, reportBlob, type ReportData } from '../lib/report';

/** Preview of the post-match picture, with Share (WhatsApp and the rest of the share sheet) and Download. */
export function ReportModal({ data, fileName, onClose }: { data: ReportData; fileName: string; onClose: () => void }) {
  const toast = useToast();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    reportBlob(data)
      .then((b) => {
        if (!alive) return;
        made = URL.createObjectURL(b);
        setBlob(b);
        setUrl(made);
      })
      .catch((e: Error) => alive && setErr(e.message));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [data]);

  // The file is made before the tap, so Safari still counts the Share tap as the user's own gesture.
  const file = useMemo(() => (blob ? new File([blob], fileName, { type: 'image/png' }) : null), [blob, fileName]);
  const shareable = file ? canShareFile(file) : false;

  const share = async () => {
    if (!file || !blob) return;
    try {
      await navigator.share({ files: [file], title: fileName.replace(/\.png$/, '') });
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return;
      downloadBlob(blob, fileName);
      toast('Sharing did not work here, so the picture was downloaded instead.');
    }
  };

  return (
    <Modal
      title="Match report picture"
      onClose={onClose}
      size="wide"
      footer={
        <>
          {shareable && (
            <button className="btn primary" onClick={share} data-testid="report-share">
              Share (WhatsApp…)
            </button>
          )}
          <button className={`btn ${shareable ? '' : 'primary'}`} disabled={!blob} onClick={() => blob && downloadBlob(blob, fileName)} data-testid="report-download">
            Download picture
          </button>
        </>
      }
    >
      {err ? (
        <p className="muted">{err}</p>
      ) : url ? (
        <img className="report-preview" src={url} alt="Match report: score, players, key stats and the plus-minus line" data-testid="report-preview" />
      ) : (
        <p className="muted">Making the picture…</p>
      )}
      <p className="small muted">
        {shareable
          ? 'Share opens the share sheet: pick WhatsApp, then the group.'
          : 'This browser cannot share pictures directly. Download it, then send it from WhatsApp.'}
      </p>
    </Modal>
  );
}
