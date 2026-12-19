import { useRef, useState } from 'react';
import { Button, Input, Spinner } from '@fluentui/react-components';
import { CameraAddRegular, DeleteRegular, ImageAddRegular } from '@fluentui/react-icons';
import type { Photo } from '../domain/types';
import { fileToPhoto } from '../lib/photos';
import { useApp } from '../AppState';

interface Props {
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
}

/** Fotos vor Ort aufnehmen (Kamera) oder aus der Galerie wählen, mit Bildunterschrift. */
export function PhotoCapture({ photos, onChange }: Props) {
  const { position } = useApp();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const added = await Promise.all(Array.from(files).map((f) => fileToPhoto(f, position)));
      onChange([...photos, ...added]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="photos">
      <div className="photo-actions">
        <Button icon={<CameraAddRegular />} appearance="primary" onClick={() => cameraRef.current?.click()}>
          Foto aufnehmen
        </Button>
        <Button icon={<ImageAddRegular />} onClick={() => galleryRef.current?.click()}>
          Aus Galerie
        </Button>
        {busy && <Spinner size="tiny" />}
      </div>
      <input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={(e) => { void handleFiles(e.target.files); e.target.value = ''; }} />
      <input ref={galleryRef} hidden type="file" accept="image/*" multiple onChange={(e) => { void handleFiles(e.target.files); e.target.value = ''; }} />
      {photos.length > 0 && (
        <div className="photo-grid">
          {photos.map((p) => (
            <figure key={p.id} className="photo-card">
              <img src={p.dataUrl} alt={p.caption || p.fileName} />
              <Button
                className="photo-delete"
                size="small"
                shape="circular"
                icon={<DeleteRegular />}
                aria-label="Foto entfernen"
                onClick={() => onChange(photos.filter((x) => x.id !== p.id))}
              />
              <Input
                size="small"
                placeholder="Bildunterschrift"
                value={p.caption ?? ''}
                onChange={(_, d) => onChange(photos.map((x) => (x.id === p.id ? { ...x, caption: d.value } : x)))}
              />
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
